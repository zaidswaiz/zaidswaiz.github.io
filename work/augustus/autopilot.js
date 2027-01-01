// A hand-written pilot, to see whether learning is worth it. Holds a climb rate with the tail and a speed with the wings.
import { clamp } from './bird.js'
export const gains = { climb: .9, trim: .03, lead: .11, hold: 2.6, damp: .35, drive: .12, push: .3, fast: .25, tail: -.2, speed: 7.8 }
export function autopilot(k = gains) {
  return course => {
    const b = course.bird, g = course.gates[course.next]
    const want = clamp(k.climb * (g.z - b.z), -1.6, 1.3)
    const pitch = k.trim + k.lead * (want - b.vz) + want / 8
    const tail = k.tail + k.hold * (b.pitch - pitch) + k.damp * b.turn
    const drive = k.drive + k.push * want + k.fast * (k.speed - b.vx)
    return [clamp(drive, -1, 1), clamp(.2 + drive * .5, -1, 1), -.1, clamp(tail, -1, 1)]
  }
}
// Flies many courses and sums up.
export function exam(course, pilot, seeds) {
  const out = { gates: 0, finished: 0, power: 0, speed: 0, ends: {}, points: 0 }
  for (const s of seeds) {
    course.reset(s); while (!course.over) out.points += course.act(pilot(course))
    out.gates += course.passed; out.finished += course.over === 'finished'; out.power += course.bird.energy / course.bird.t; out.speed += course.bird.x / course.bird.t
    out.ends[course.over] = (out.ends[course.over] || 0) + 1
  }
  for (const k of ['gates', 'finished', 'power', 'speed', 'points']) out[k] = +(out[k] / seeds.length).toFixed(3)
  return out
}
