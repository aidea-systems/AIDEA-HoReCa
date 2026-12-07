import { temperatureWatch } from '../domain/analysis'
import { itemIndex, recipeIndex } from '../domain/costing'
import type { RestaurantData } from '../types/industry'
import type { DemoWorld } from '../types/world'
import { nextId } from '../store'
import { ActionError, found, read, round2, sameDay, sumOf, unitOf, write } from './runtime'
import type { ServicePeriodView } from './restaurant'

/**
 * The back of house of a restaurant: how the menu is laid out, the prep list,
 * what was produced and wasted, and the food-safety records (spec 8.6).
 */

const DAY = 86_400_000
const HOUR = 3_600_000
/** How far back production, waste and temperature readings are listed. */
const RECORD_DAYS = 7

/* ---------- Views ---------- */

export interface MenuSectionView {
  name: string
  course: string
  /** Service periods the section is served in. */
  serviceIds: string[]
  items: number
}

export interface MenuStructureView {
  services: ServicePeriodView[]
  /** In the order of the menu. */
  sections: MenuSectionView[]
  /** By product id: where each dish sits on the menu. */
  items: Record<string, { section: string; course: string; serviceIds: string[] }>
}

export interface PrepTaskView {
  id: string
  station: string
  name: string
  qty: number
  unit: string
  /** The batch recipe the task prepares. */
  recipe?: { id: string; name: string }
  done: boolean
  doneBy?: string
}

export interface KitchenBoardView {
  date: Date
  stations: { name: string; tasks: PrepTaskView[]; done: number; total: number }[]
  done: number
  total: number
  /** Batches produced in the last week, newest first. */
  production: { id: string; at: Date; recipe: { id: string; name: string }; portions: number; by: string }[]
  /** Waste recorded in the last week, newest first, at cost. */
  waste: { id: string; at: Date; item: { id: string; name: string }; qty: number; unit: string; value: number; reason: string; by?: string }[]
  wasteValue: number
  /** What can be produced and what can be recorded as waste. */
  batches: { id: string; name: string; yield: number }[]
  ingredients: { id: string; name: string; unit: string }[]
  /** Guests booked for today by service, to judge the prep against. Counts only: no guest data. */
  covers: { service: string; booked: number }[]
  calculatedAt: Date
}

export interface TemperatureLogView {
  id: string
  equipmentId: string
  equipmentName: string
  at: Date
  valueC: number
  minC: number
  maxC: number
  outOfRange: boolean
  /** What was done about a reading out of range. */
  action?: string
  by: string
}

export interface ColdStorageView {
  id: string
  name: string
  location: string
  minC: number
  maxC: number
  checkEveryHours: number
  last?: { at: Date; valueC: number; by: string }
  /** When the next check is due. */
  dueAt?: Date
  overdue: boolean
  /** The last reading is outside the acceptable range. */
  outOfRange: boolean
}

export interface CleaningTaskView {
  id: string
  area: string
  task: string
  frequency: 'daily' | 'weekly' | 'monthly'
  lastDoneAt: Date
  by: string
  dueAt: Date
  overdue: boolean
}

export interface FoodSafetyView {
  equipment: ColdStorageView[]
  /** Readings of the last week, newest first. */
  logs: TemperatureLogView[]
  cleaning: CleaningTaskView[]
  calculatedAt: Date
}

/* ---------- Helpers ---------- */

const restaurantOf = (world: DemoWorld, unitId: string): RestaurantData => found(world.restaurants[unitId], 'The restaurant')

/** The course a section of the menu is served as. */
const COURSE_OF: Record<string, string> = {
  Breakfast: 'Breakfast',
  Starters: 'Starter',
  Soups: 'Starter',
  'Pasta and risotto': 'Main course',
  Meat: 'Main course',
  Fish: 'Main course',
  Vegetarian: 'Main course',
  Sides: 'Side',
  Desserts: 'Dessert',
  Wine: 'Beverage',
  Drinks: 'Beverage',
}

const CLEANING_PERIOD_DAYS = { daily: 1, weekly: 7, monthly: 30 }

/* ---------- Reads ---------- */

/** How the menu is laid out: sections, the course each is served as, and the service periods it is on. */
export function getMenuStructure(unitId: string): Promise<MenuStructureView> {
  return read((world) => {
    const restaurant = restaurantOf(world, unitId)
    const every = restaurant.services.map((service) => service.id)
    const sections = new Map<string, MenuSectionView>()
    const items: MenuStructureView['items'] = {}
    for (const product of world.products) {
      if (product.unitId !== unitId) continue
      // A dish with no service period of its own is served all day.
      const serviceIds = product.services.length > 0 ? every.filter((id) => product.services.includes(id)) : every
      const course = COURSE_OF[product.category] ?? 'Other'
      items[product.id] = { section: product.category, course, serviceIds }
      const section = sections.get(product.category) ?? { name: product.category, course, serviceIds: [], items: 0 }
      section.items++
      section.serviceIds = every.filter((id) => section.serviceIds.includes(id) || serviceIds.includes(id))
      sections.set(product.category, section)
    }
    return { services: restaurant.services.map((service) => ({ ...service })), sections: [...sections.values()], items }
  })
}

/** The kitchen today: the prep list by station, and what was produced and wasted in the last week. */
export function getKitchenBoard(unitId: string): Promise<KitchenBoardView> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const restaurant = restaurantOf(world, unitId)
    const recipes = recipeIndex(world.recipes)
    const items = itemIndex(world.stockItems)
    const since = asOf.getTime() - RECORD_DAYS * DAY

    const tasks = restaurant.prepTasks.map((task): PrepTaskView => {
      const recipe = task.recipeId ? recipes.get(task.recipeId) : undefined
      return { id: task.id, station: task.station, name: task.name, qty: task.qty, unit: task.unit, recipe: recipe ? { id: recipe.id, name: recipe.name } : undefined, done: task.done, doneBy: task.doneBy }
    })
    const stations = restaurant.stations.map((name) => {
      const own = tasks.filter((task) => task.station === name)
      return { name, tasks: own, done: own.filter((task) => task.done).length, total: own.length }
    })
    const waste = world.stockMovements
      .filter((movement) => movement.unitId === unitId && movement.type === 'waste' && movement.at.getTime() >= since)
      .flatMap((movement) => {
        const item = items.get(movement.itemId)
        return item ? [{ id: movement.id, at: movement.at, item: { id: item.id, name: item.name }, qty: Math.abs(movement.qty), unit: item.unit, value: round2(Math.abs(movement.qty) * item.cost), reason: movement.note ?? 'Not given', by: movement.by }] : []
      })
      .sort((a, b) => b.at.getTime() - a.at.getTime())
    const booked = restaurant.reservations.filter((entry) => sameDay(entry.at, world.today) && entry.status !== 'cancelled' && entry.status !== 'no-show')

    return {
      date: world.today,
      stations,
      done: tasks.filter((task) => task.done).length,
      total: tasks.length,
      production: restaurant.production
        .filter((record) => record.at.getTime() >= since)
        .flatMap((record) => {
          const recipe = recipes.get(record.recipeId)
          return recipe ? [{ id: record.id, at: record.at, recipe: { id: recipe.id, name: recipe.name }, portions: record.portions, by: record.by }] : []
        })
        .sort((a, b) => b.at.getTime() - a.at.getTime()),
      waste,
      wasteValue: round2(sumOf(waste, (entry) => entry.value)),
      batches: world.recipes.filter((recipe) => recipe.unitId === unitId && recipe.kind === 'sub-recipe').map((recipe) => ({ id: recipe.id, name: recipe.name, yield: recipe.yield })),
      ingredients: world.stockItems
        .filter((item) => item.unitId === unitId && item.perishable)
        .map((item) => ({ id: item.id, name: item.name, unit: item.unit }))
        .sort((a, b) => a.name.localeCompare(b.name)),
      covers: restaurant.services.map((service) => ({ service: service.name, booked: sumOf(booked.filter((entry) => entry.serviceId === service.id), (entry) => entry.partySize) })),
      calculatedAt: asOf,
    }
  })
}

/** Cold storage with its last reading, the readings of the last week, and the cleaning schedule. */
export function getFoodSafety(unitId: string): Promise<FoodSafetyView> {
  return read((world, { asOf }) => {
    unitOf(world, unitId)
    const restaurant = restaurantOf(world, unitId)
    const watches = temperatureWatch(world, unitId, asOf)
    const byId = new Map(watches.map((watch) => [watch.equipment.id, watch]))
    const since = asOf.getTime() - RECORD_DAYS * DAY
    return {
      equipment: watches
        .flatMap((watch): ColdStorageView[] => {
          const range = watch.equipment.monitored
          if (!range) return []
          return [
            {
              id: watch.equipment.id,
              name: watch.equipment.name,
              location: watch.equipment.location,
              minC: range.minC,
              maxC: range.maxC,
              checkEveryHours: range.checkEveryHours,
              last: watch.last ? { at: watch.last.at, valueC: watch.last.valueC, by: watch.last.by } : undefined,
              dueAt: watch.dueAt,
              overdue: watch.overdue,
              outOfRange: watch.outOfRange,
            },
          ]
        })
        .sort((a, b) => Number(b.overdue) - Number(a.overdue) || Number(b.outOfRange) - Number(a.outOfRange) || a.name.localeCompare(b.name)),
      logs: restaurant.temperatureLogs
        .filter((log) => log.at.getTime() >= since)
        .flatMap((log): TemperatureLogView[] => {
          const equipment = byId.get(log.equipmentId)?.equipment
          const range = equipment?.monitored
          if (!equipment || !range) return []
          return [{ id: log.id, equipmentId: equipment.id, equipmentName: equipment.name, at: log.at, valueC: log.valueC, minC: range.minC, maxC: range.maxC, outOfRange: log.valueC < range.minC || log.valueC > range.maxC, action: log.action, by: log.by }]
        })
        .sort((a, b) => b.at.getTime() - a.at.getTime()),
      cleaning: restaurant.cleaning
        .map((task): CleaningTaskView => {
          const dueAt = new Date(task.lastDoneAt.getTime() + CLEANING_PERIOD_DAYS[task.frequency] * DAY)
          return { id: task.id, area: task.area, task: task.task, frequency: task.frequency, lastDoneAt: task.lastDoneAt, by: task.by, dueAt, overdue: dueAt < asOf }
        })
        .sort((a, b) => a.dueAt.getTime() - b.dueAt.getTime()),
      calculatedAt: asOf,
    }
  })
}

/* ---------- Demo actions ---------- */

/** Ticks a prep task off, or opens it again. */
export function setPrepTaskDone(unitId: string, taskId: string, done: boolean, by: string): Promise<PrepTaskView> {
  return write((world) => {
    const restaurant = restaurantOf(world, unitId)
    const task = found(restaurant.prepTasks.find((entry) => entry.id === taskId), 'The prep task')
    task.done = done
    task.doneBy = done ? by : undefined
    const recipe = task.recipeId ? recipeIndex(world.recipes).get(task.recipeId) : undefined
    return { id: task.id, station: task.station, name: task.name, qty: task.qty, unit: task.unit, recipe: recipe ? { id: recipe.id, name: recipe.name } : undefined, done: task.done, doneBy: task.doneBy }
  })
}

/** Records a batch that was produced: which recipe, how many portions, and by whom. */
export function recordProduction(input: { unitId: string; recipeId: string; portions: number; by: string }): Promise<{ recipeName: string; portions: number }> {
  return write((world, { now }) => {
    const restaurant = restaurantOf(world, input.unitId)
    const recipe = found(world.recipes.find((entry) => entry.id === input.recipeId && entry.unitId === input.unitId), 'The recipe')
    if (!(input.portions > 0) || input.portions > 500) throw new ActionError('Enter the portions produced, between 1 and 500.')
    restaurant.production.unshift({ id: nextId(world, 'prod'), unitId: input.unitId, at: now, recipeId: recipe.id, portions: Math.round(input.portions), by: input.by })
    return { recipeName: recipe.name, portions: Math.round(input.portions) }
  })
}

/** Records waste: the quantity leaves stock as a waste movement, with the reason given. */
export function recordKitchenWaste(input: { unitId: string; itemId: string; qty: number; reason: string; by: string }): Promise<{ itemName: string; value: number }> {
  return write((world, { now }) => {
    restaurantOf(world, input.unitId)
    const item = found(world.stockItems.find((entry) => entry.id === input.itemId && entry.unitId === input.unitId), 'The stock item')
    if (!(input.qty > 0)) throw new ActionError('Enter the quantity that was thrown away.')
    const reason = input.reason.trim()
    if (!reason) throw new ActionError('Say why it was thrown away.')
    // It leaves the store that holds most of it.
    const store = Object.entries(item.balances).sort((a, b) => b[1] - a[1])[0]
    if (!store) throw new ActionError(`${item.name} is not kept in any store of this unit.`)
    const [locationId, onHand] = store
    if (input.qty > onHand) throw new ActionError(`Only ${round2(onHand)} ${item.unit} of ${item.name.toLowerCase()} is on hand.`)
    item.balances[locationId] = round2(onHand - input.qty)
    world.stockMovements.push({ id: nextId(world, 'mov'), unitId: input.unitId, itemId: item.id, locationId, at: now, type: 'waste', qty: -input.qty, note: reason, by: input.by })
    return { itemName: item.name, value: round2(input.qty * item.cost) }
  })
}

/** Records a temperature reading. One out of range needs the corrective action that was taken. */
export function recordTemperature(input: { unitId: string; equipmentId: string; valueC: number; action?: string; by: string }): Promise<TemperatureLogView> {
  return write((world, { now }) => {
    const restaurant = restaurantOf(world, input.unitId)
    const equipment = found(world.equipment.find((entry) => entry.id === input.equipmentId && entry.unitId === input.unitId), 'The equipment')
    const range = equipment.monitored
    if (!range) throw new ActionError(`The temperature of the ${equipment.name.toLowerCase()} is not monitored.`)
    if (!Number.isFinite(input.valueC) || input.valueC < -40 || input.valueC > 60) throw new ActionError('Enter the reading in °C.')
    const outOfRange = input.valueC < range.minC || input.valueC > range.maxC
    const action = input.action?.trim() || undefined
    if (outOfRange && !action) throw new ActionError(`${input.valueC} °C is outside ${range.minC} to ${range.maxC} °C. Say what was done about it.`)
    const log = { id: nextId(world, 'temp'), unitId: input.unitId, equipmentId: equipment.id, at: now, valueC: Math.round(input.valueC * 10) / 10, by: input.by, action }
    restaurant.temperatureLogs.unshift(log)
    return { id: log.id, equipmentId: equipment.id, equipmentName: equipment.name, at: log.at, valueC: log.valueC, minC: range.minC, maxC: range.maxC, outOfRange, action, by: log.by }
  })
}

/** Marks a task of the cleaning schedule as done now. */
export function completeCleaningTask(unitId: string, taskId: string, by: string): Promise<CleaningTaskView> {
  return write((world, { asOf, now }) => {
    const restaurant = restaurantOf(world, unitId)
    const task = found(restaurant.cleaning.find((entry) => entry.id === taskId), 'The cleaning task')
    if (now.getTime() - task.lastDoneAt.getTime() < HOUR / 60) throw new ActionError('This task was marked as done a moment ago.')
    task.lastDoneAt = now
    task.by = by
    const dueAt = new Date(now.getTime() + CLEANING_PERIOD_DAYS[task.frequency] * DAY)
    return { id: task.id, area: task.area, task: task.task, frequency: task.frequency, lastDoneAt: task.lastDoneAt, by: task.by, dueAt, overdue: dueAt < asOf }
  })
}
