/**
 * Seeded random numbers. The same seed always gives the same sequence, so the
 * sample data is identical on every run (spec 7.1). Never use Math.random in a
 * generator.
 */
function hash(text: string): number {
  let h = 1779033703 ^ text.length
  for (let index = 0; index < text.length; index++) {
    h = Math.imul(h ^ text.charCodeAt(index), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  h = Math.imul(h ^ (h >>> 13), 3266489909)
  return (h ^ (h >>> 16)) >>> 0
}

export class Rng {
  private readonly seed: string
  private state: number

  constructor(seed: string) {
    this.seed = seed
    this.state = hash(seed)
  }

  /**
   * An independent stream for one part of the data. Each generator forks its
   * own, so adding a record in one place does not reshuffle everything else.
   */
  fork(label: string): Rng {
    return new Rng(`${this.seed}/${label}`)
  }

  /** 0 inclusive to 1 exclusive (mulberry32). */
  next(): number {
    let t = (this.state += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  float(min: number, max: number): number {
    return min + this.next() * (max - min)
  }

  /** Whole number, both ends included. */
  int(min: number, max: number): number {
    return Math.floor(this.float(min, max + 1))
  }

  chance(probability: number): boolean {
    return this.next() < probability
  }

  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.next() * list.length)]
  }

  weighted<T>(options: readonly (readonly [T, number])[]): T {
    let total = 0
    for (const [, weight] of options) total += weight
    let roll = this.next() * total
    for (const [value, weight] of options) {
      roll -= weight
      if (roll < 0) return value
    }
    return options[options.length - 1][0]
  }

  /** A shuffled copy. */
  shuffle<T>(list: readonly T[]): T[] {
    const copy = [...list]
    for (let index = copy.length - 1; index > 0; index--) {
      const other = Math.floor(this.next() * (index + 1))
      ;[copy[index], copy[other]] = [copy[other], copy[index]]
    }
    return copy
  }

  sample<T>(list: readonly T[], count: number): T[] {
    return this.shuffle(list).slice(0, count)
  }

  /** Standard normal (Box-Muller). */
  gauss(): number {
    const u = Math.max(this.next(), 1e-12)
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * this.next())
  }

  normal(mean: number, deviation: number): number {
    return mean + deviation * this.gauss()
  }

  poisson(lambda: number): number {
    if (lambda <= 0) return 0
    if (lambda > 14) return Math.max(0, Math.round(lambda + Math.sqrt(lambda) * this.gauss()))
    const limit = Math.exp(-lambda)
    let count = 0
    let product = this.next()
    while (product > limit) {
      count++
      product *= this.next()
    }
    return count
  }
}

/** The seed of the demo. Change it and every generated record changes. */
export const DEMO_SEED = 'aidea-horeca-demo-1'
