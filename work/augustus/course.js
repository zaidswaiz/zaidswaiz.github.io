// The world Augustus flies through: walls with a gap in each, gusts of wind, and the ground.
import { Bird, limits, clamp } from './bird.js'

export const DT = 1 / 300, EVERY = 12       // physics steps a second, and steps between decisions (25 a second)
const FLOOR = -9, ROOF = 9, CLEAR = .3      // metres. CLEAR is the room the body and inner wings need
export const SPACING = 24, FIRST = 30, THICK = .4

// Repeatable random numbers, so everyone can fly the same course.
export function dice(seed) {
  let a = seed >>> 0
  const u = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
  return Object.assign(u, { normal: () => Math.sqrt(-2 * Math.log(1 - u())) * Math.cos(2 * Math.PI * u()) })
}

export const scores = { alive: .02, aim: .03, power: .0015, gate: 1, crash: -3 }

export class Course {
  // level: gates, gap (half height, m), step (largest change between gaps, m), gust (m/s)
  constructor(level = {}, pay = scores) { this.level = { gates: 12, gap: 1.3, step: 2.5, gust: .8, ...level }; this.pay = pay; this.bird = new Bird() }
  reset(seed, rough = false) {
    const r = this.r = dice(seed), L = this.level
    this.gates = []; let z = 0
    for (let i = 0; i < L.gates + 2; i++) { z = clamp(z + (r() * 2 - 1) * L.step, -5, 5); this.gates.push({ x: FIRST + i * SPACING, z, half: L.gap }) }
    this.bird.reset({ beat: r() * 2 * Math.PI, vx: 8, ...(rough && { vx: 6.5 + r() * 3, vz: r() - .5, pitch: (r() - .5) * .3, z: (r() - .5) * 2, turn: (r() - .5) }) })
    this.gx = this.gz = 0; this.next = 0; this.passed = 0; this.counted = 0; this.over = ''
    return this.see()
  }
  // What the brain is told, scaled to be near -1 to 1.
  see() {
    const b = this.bird, g = this.gates[this.next], h = this.gates[this.next + 1] || g, [A, B, C, D] = ['freq', 'flap', 'twist', 'tail'].map(k => (b[k] - limits[k][0]) / (limits[k][1] - limits[k][0]) * 2 - 1)
    return [(g.x - b.x) / 15 - 1, clamp((g.z - b.z) / 2, -3, 3), clamp((h.z - b.z) / 3, -3, 3), (b.vx - 8) / 2, b.vz / 1.5, b.pitch * 3, b.turn / 2,
      Math.sin(b.beat), Math.cos(b.beat), A, B, C, D, (b.z - FLOOR) / 9 - 1]
  }
  // One decision. Returns the points earned.
  act(a) {
    const b = this.bird, L = this.level, P = this.pay, was = b.energy
    b.command(a)
    for (let k = 0; k < EVERY && !this.over; k++) {
      if (L.gust) {                         // wind that wanders, with a memory of about a second
        const s = Math.sqrt(2 * DT)
        this.gx += -this.gx * DT + L.gust * s * this.r.normal(); this.gz += -this.gz * DT / .7 + .6 * L.gust * s * this.r.normal()
      }
      b.step(DT, this.gx, this.gz)
      const g = this.gates[this.next]
      if (b.x > g.x - .25 && Math.abs(b.z - g.z) > g.half - CLEAR) this.over = 'hit the wall'
      else if (b.x > g.x + THICK + .25) { this.next++; this.passed++; if (this.passed >= L.gates) this.over = 'finished' }
      if (b.z < FLOOR + CLEAR) this.over = 'hit the ground'
      else if (b.z > ROOF) this.over = 'flew off the top'
      else if (Math.abs(b.pitch) > 1.3 || !Number.isFinite(b.x)) this.over = 'tumbled'
      else if (b.t > L.gates * 5 + 10) this.over = 'ran out of time'
    }
    const g = this.gates[this.next], done = this.passed - this.counted; this.counted = this.passed
    let pts = P.alive + P.aim * Math.exp(-((g.z - b.z) ** 2)) - P.power * (b.energy - was) / (EVERY * DT) + P.gate * Math.max(done, 0)
    if (this.over && this.over !== 'finished' && this.over !== 'ran out of time') pts += P.crash
    return pts
  }
}
