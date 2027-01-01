import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Bird } from './bird.js'
import { Course } from './course.js'
import { SIZES, count, think } from './brain.js'
const fly = (set, cmd, T, dt = 1 / 300) => { const b = new Bird(); b.reset(set); b.command(cmd); for (let i = 0; i < T / dt; i++) b.step(dt); return b }
const still = { freq: 0, flap: 0, twist: 0 }

test('a glide settles, sinks, and only loses energy', () => {
  const b = new Bird(); b.reset({ ...still, vx: 7 }); b.command([-1, -1, -1, -.1])
  const E = () => 9.81 * b.z + (b.vx ** 2 + b.vz ** 2) / 2
  let was = E()
  for (let s = 0; s < 30; s++) { for (let i = 0; i < 300; i++) b.step(1 / 300); assert.ok(E() < was + .05, `energy rose at ${s}s`); was = E() }
  assert.ok(b.vz < 0 && Math.abs(b.pitch) < .3, 'steady and sinking')
  const lift = b.b.mass * 9.81 / (.5 * 1.225 * b.speed ** 2 * 2 * b.wing.g.area)
  assert.ok(lift > .2 && lift < 1, `sensible lift coefficient, ${lift}`)
})
test('with no air to push on, it falls like a stone', () => {
  const b = new Bird(); b.reset({ ...still, vx: 0 }); b.command([-1, -1, -1, 0]); for (let i = 0; i < 30; i++) b.step(1 / 300)
  assert.ok(Math.abs(b.vz + .981) < .15, b.vz)
})
test('flapping harder climbs', () => assert.ok(fly({}, [.5, .5, -.1, -.1], 8).z > fly({}, [-.2, 0, -.1, -.1], 8).z + 2))
test('a steady wind carries the whole flight along', () => {
  const a = new Bird(), b = new Bird(); a.reset(); b.reset({ vx: 10 }); for (const q of [a, b]) q.command([0, .3, -.1, -.1])
  for (let i = 0; i < 1500; i++) { a.step(1 / 300); b.step(1 / 300, 2) }
  assert.ok(Math.abs(b.x - a.x - 10) < 1e-6 && Math.abs(b.z - a.z) < 1e-6)
})
test('smaller steps give nearly the same flight', () => {
  const a = fly({}, [0, .3, -.1, -.1], 4), b = fly({}, [0, .3, -.1, -.1], 4, 1 / 1200)
  assert.ok(Math.abs(a.x - b.x) < .3 && Math.abs(a.z - b.z) < .2, `${a.x - b.x} ${a.z - b.z}`)
})
test('the same seed gives the same flight', () => {
  const go = () => { const c = new Course(); c.reset(7); let p = 0; for (let i = 0; i < 60 && !c.over; i++) p += c.act([0, .2, 0, -.1]); return [p, c.bird.x, c.bird.z] }
  assert.deepEqual(go(), go())
})
test('the brain takes what the course tells it', () => { const c = new Course(); assert.equal(c.reset(1).length, SIZES[0]); assert.equal(think(new Float64Array(count()), c.see()).length, 4) })
