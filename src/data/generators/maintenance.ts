import { EQUIPMENT, FAULTS, ROOM_FAULTS } from '../seed/reference'
import type { Equipment, WorkOrder } from '../types/shared'
import { atHour, dayAt, hoursBefore, round, type Gen } from './gen'
import { signerOf, staffOf } from './people'
import { PLANTED } from './planted'

/** Work orders past their due date, per unit (spec 7.3: "some overdue"). The hotel's six are a planted story. */
const OVERDUE: Record<string, number> = {
  [PLANTED.hotel.unitId]: PLANTED.hotel.overdueWorkOrders,
  'mlin-centar': 1,
  dim: 1,
  'klub-orbita': 2,
}

const HOUR = 3_600_000

/** Equipment and work orders (spec 7.3: 20 to 80 pieces of equipment per unit). */
export function generateMaintenance(gen: Gen): void {
  const { anchor, today } = gen
  for (const unit of gen.world.units) {
    const rng = gen.rng.fork(`maintenance/${unit.id}`)
    const equipment: Equipment[] = []
    let serial = 1000
    for (const [name, category, location, count, monitored] of EQUIPMENT[unit.industry]) {
      for (let index = 0; index < count; index++) {
        equipment.push({
          id: gen.id('eq', unit.code),
          unitId: unit.id,
          name: count > 1 ? `${name} ${index + 1}` : name,
          category,
          location,
          serial: `SN-${unit.code}-${++serial}`,
          installedAt: dayAt(today, -rng.int(200, 3200)),
          status: 'in-service',
          nextServiceAt: dayAt(today, rng.int(12, 300)),
          monitored: monitored ? { minC: monitored[0], maxC: monitored[1], checkEveryHours: monitored[2] } : undefined,
        })
      }
    }

    const rooms = gen.world.hotels[unit.id]?.rooms ?? []
    const technicians = staffOf(gen, unit.id, 'Maintenance')
    const orders: WorkOrder[] = []
    let number = 1000

    const raise = (fields: Pick<WorkOrder, 'title' | 'description' | 'kind' | 'priority' | 'status' | 'reportedAt' | 'dueAt'> & Partial<WorkOrder>): WorkOrder => {
      const order: WorkOrder = {
        id: gen.id('wo', unit.code),
        number: `WO-${unit.code}-${++number}`,
        unitId: unit.id,
        reportedBy: signerOf(gen, rng, unit.id),
        assigneeId: technicians.length > 0 && (fields.status !== 'open' || rng.chance(0.6)) ? rng.pick(technicians).id : undefined,
        ...fields,
      }
      orders.push(order)
      return order
    }

    /** A fault on a room (hotel) or on a piece of equipment. */
    const subject = (): Pick<WorkOrder, 'title' | 'description' | 'equipmentId' | 'roomId'> => {
      if (rooms.length > 0 && rng.chance(0.5)) {
        const room = rng.pick(rooms.filter((entry) => entry.number !== PLANTED.hotel.roomOutOfOrder))
        const fault = rng.pick(ROOM_FAULTS.slice(1))
        return { title: `Room ${room.number}: ${fault.toLowerCase()}`, description: `${fault}. Reported after the room was cleaned.`, roomId: room.id }
      }
      const item = rng.pick(equipment)
      const fault = rng.pick(FAULTS[item.category] ?? FAULTS.default)
      return { title: `${item.name}: ${fault.toLowerCase()}`, description: `${fault}. Location: ${item.location}.`, equipmentId: item.id }
    }

    const total = Math.round(equipment.length * 0.6) + (rooms.length > 0 ? 14 : 0)
    const overdue = OVERDUE[unit.id] ?? 0
    const upcoming = Math.max(3, Math.round(total * 0.18))

    // Finished work.
    for (let index = 0; index < total - overdue - upcoming; index++) {
      const reportedAt = hoursBefore(anchor, rng.float(60, 80 * 24))
      const preventive = rng.chance(0.35)
      const completedAt = new Date(Math.min(anchor.getTime() - HOUR, reportedAt.getTime() + rng.float(3, 96) * HOUR))
      if (preventive) {
        const item = rng.pick(equipment)
        raise({ title: `${item.name}: scheduled service`, description: `Planned service of ${item.name.toLowerCase()} in ${item.location.toLowerCase()}.`, equipmentId: item.id, kind: 'preventive', priority: 'normal', status: 'done', reportedAt, dueAt: new Date(reportedAt.getTime() + rng.int(3, 10) * 24 * HOUR), completedAt, cost: round(rng.float(40, 380), 2) })
      } else {
        raise({ ...subject(), kind: 'fault', priority: rng.weighted([['low', 2], ['normal', 5], ['high', 2], ['urgent', 1]]), status: 'done', reportedAt, dueAt: new Date(reportedAt.getTime() + rng.int(1, 5) * 24 * HOUR), completedAt, cost: rng.chance(0.6) ? round(rng.float(12, 520), 2) : 0 })
      }
    }

    // Open, and still inside its due date.
    for (let index = 0; index < upcoming; index++) {
      const reportedAt = hoursBefore(anchor, rng.float(2, 90))
      const due = new Date(anchor.getTime() + rng.float(8, 9 * 24) * HOUR)
      if (index % 3 === 2) {
        const item = rng.pick(equipment)
        raise({ title: `${item.name}: scheduled service`, description: `Planned service of ${item.name.toLowerCase()} in ${item.location.toLowerCase()}.`, equipmentId: item.id, kind: 'preventive', priority: 'normal', status: 'open', reportedAt, dueAt: due })
      } else {
        raise({ ...subject(), kind: 'fault', priority: rng.weighted([['low', 2], ['normal', 5], ['high', 2]]), status: rng.weighted([['open', 5], ['in-progress', 3], ['waiting-parts', 1]]), reportedAt, dueAt: due })
      }
    }

    // Past its due date and not done.
    let planted = 0
    if (unit.id === PLANTED.hotel.unitId) {
      const room = rooms.find((entry) => entry.number === PLANTED.hotel.roomOutOfOrder)
      if (room) {
        const unitInRoom: Equipment = {
          id: gen.id('eq', unit.code),
          unitId: unit.id,
          name: `Air conditioner, room ${room.number}`,
          category: 'Ventilation',
          location: `Room ${room.number}`,
          roomId: room.id,
          serial: `SN-${unit.code}-${++serial}`,
          installedAt: dayAt(today, -1460),
          status: 'out-of-service',
          nextServiceAt: dayAt(today, 60),
        }
        equipment.push(unitInRoom)
        raise({
          title: `Room ${room.number}: ${PLANTED.hotel.roomFault.toLowerCase()}`,
          description: 'The unit does not cool and trips the breaker. The compressor part is on order; the room stays out of order until it is fitted.',
          equipmentId: unitInRoom.id,
          roomId: room.id,
          kind: 'fault',
          priority: 'high',
          status: 'waiting-parts',
          reportedAt: room.outOfOrder?.since ?? atHour(dayAt(today, -4), 10.25),
          dueAt: atHour(dayAt(today, -2), 12),
        })
        planted = 1
      }
    }
    for (let index = planted; index < overdue; index++) {
      const dueAt = hoursBefore(anchor, rng.float(5, 110))
      const order = raise({ ...subject(), kind: 'fault', priority: rng.weighted([['normal', 4], ['high', 3], ['urgent', 1]]), status: rng.weighted([['open', 4], ['in-progress', 3], ['waiting-parts', 2]]), reportedAt: new Date(dueAt.getTime() - rng.float(24, 150) * HOUR), dueAt })
      const item = equipment.find((entry) => entry.id === order.equipmentId)
      if (item) item.status = 'faulty'
    }

    orders.sort((a, b) => b.reportedAt.getTime() - a.reportedAt.getTime())
    gen.world.equipment.push(...equipment)
    gen.world.workOrders.push(...orders)
  }
}
