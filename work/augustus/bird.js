// Augustus: a body, two wings and a tail, free to move forward, up and in pitch.
// Seen from the side, so there is no rolling or turning yet.
import { Wing } from './wing.js'

const G = 9.81, RHO = 1.225, deg = Math.PI / 180
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v

export const body = {
  mass: .4, inertia: .008,           // kg, kg m^2
  halfSpan: .6, chordRoot: .225, chordTip: .135,
  wingAngle: 5 * deg, wingAhead: -.025, // fixed wing angle on the body, and quarter-chord line, metres ahead of the balance point
  tailArea: .036, tailArm: .36, tailSlope: 3, tailStall: 20 * deg,
  drag: .0034,                       // body drag area, m^2
  half: .16,                         // half the height it needs to pass an edge, body and low wing roots, m
}
// What the brain can move, and how fast the motors can follow.
export const limits = { freq: [0, 5.5], flap: [0, 45 * deg], twist: [0, 35 * deg], tail: [-25 * deg, 25 * deg] }
const lag = { freq: .15, flap: .12, twist: .08, tail: .05 }
export const MAX_STROUHAL = .4       // the wing model is not trusted beyond this, so the drive eases off

export class Bird {
  constructor(over = {}) {
    this.b = { ...body, ...over }
    this.wing = new Wing({ halfSpan: this.b.halfSpan, chordRoot: this.b.chordRoot, chordTip: this.b.chordTip, strips: 8 })
    this.reset()
  }
  reset(s = {}) {
    Object.assign(this, { x: 0, z: 0, vx: 8, vz: 0, pitch: 0, turn: 0, beat: 0, freq: 3, flap: 25 * deg, twist: 15 * deg, tail: 0, wash: .05, energy: 0, power: 0, t: 0 }, s)
    this.aim = { freq: this.freq, flap: this.flap, twist: this.twist, tail: this.tail }
    this.wing.fresh = true
  }
  // Commands from -1 to 1: beat rate, flap size, twist, tail.
  command(a) { ['freq', 'flap', 'twist', 'tail'].forEach((k, i) => { const [lo, hi] = limits[k]; this.aim[k] = lo + (clamp(a[i], -1, 1) + 1) / 2 * (hi - lo) }) }
  step(dt, windX = 0, windZ = 0) {
    const b = this.b, w = this.wing, air = this.vx - windX, rise = this.vz - windZ
    const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch)
    const forward = air * cp + rise * sp, up = rise * cp - air * sp
    for (const k in lag) if (k !== 'flap') this[k] += (this.aim[k] - this[k]) * dt / lag[k]
    const most = MAX_STROUHAL * Math.max(forward, 4) / (2 * .7 * b.halfSpan * Math.max(this.freq, .5))
    const grow = (Math.min(this.aim.flap, most) - this.flap) / lag.flap
    this.flap += grow * dt
    const W = 2 * Math.PI * this.freq; this.beat = (this.beat + W * dt) % (2 * Math.PI)
    const c = Math.cos(this.beat), s = Math.sin(this.beat)
    w.step(dt, {
      forward, up, turn: this.turn, x: b.wingAhead, angle: b.wingAngle,
      flap: this.flap * c, flapV: -this.flap * W * s + grow * c, flapA: -this.flap * W * W * c,
      twist: -this.twist * s, twistV: -this.twist * W * c, twistA: this.twist * W * W * s,
    })
    let fx = 2 * w.thrust, fn = 2 * w.lift, M = 2 * w.moment
    // Tail: a small low wing that feels the wings' downwash, turning speed and its own angle.
    const V2 = forward * forward + up * up, q = .5 * RHO * V2, S = 2 * w.g.area
    const CL = clamp(fn / (.5 * RHO * Math.max(V2, 9) * S), -2, 2)
    this.wash += (2 * CL / (Math.PI * (2 * b.halfSpan) ** 2 / S) - this.wash) * dt / .15
    const at = Math.atan2(-(up - this.turn * b.tailArm), Math.max(forward, .5)) - this.wash + this.tail
    const ct = b.tailSlope * (Math.abs(at) < b.tailStall ? at : Math.sign(at) * Math.max(b.tailStall - (Math.abs(at) - b.tailStall) * .5, .15))
    const lt = q * b.tailArea * ct, dt2 = q * b.tailArea * (.015 + ct * ct / 6)
    fn += lt; fx -= dt2 + lt * this.wash; M -= lt * b.tailArm
    const d = q * b.drag, V = Math.sqrt(V2) || 1
    fx -= d * forward / V; fn -= d * up / V
    this.turn += M / b.inertia * dt
    this.vx += (fx * cp - fn * sp) / b.mass * dt
    this.vz += ((fx * sp + fn * cp) / b.mass - G) * dt
    this.pitch += this.turn * dt; this.x += this.vx * dt; this.z += this.vz * dt; this.t += dt
    this.power = 2 * w.power; this.energy += Math.max(this.power, 0) * dt
    this.speed = V
  }
}
