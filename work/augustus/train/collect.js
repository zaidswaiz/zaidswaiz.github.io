// Turns finished training runs into brains.js for the page, and grades everyone on courses nobody has practiced.
// node train/collect.js run.json tuned-gains.json alive.json
import { readFileSync, writeFileSync } from 'node:fs'
import { Course } from '../course.js'
import { pilot } from '../brain.js'
import { autopilot, exam } from '../autopilot.js'
const [run, gains, alive] = process.argv.slice(2).map(f => JSON.parse(readFileSync(f)))
const hard = { gap: 1.1, step: 3, gust: 1.2 }, fresh = Array.from({ length: 200 }, (_, i) => 20000 + i), fly = (p, L = hard) => exam(new Course(L), p, fresh)
const at = h => run.keep.reduce((a, b) => Math.abs(b.hours - h) < Math.abs(a.hours - h) ? b : a), list = [
  ['First try', run.keep[0], 'No practice at all. Augustus has no idea what the wings are for.'],
  ['2 hours', at(1.8), 'Augustus can stay up now, and is starting to aim.'],
  ['4 hours', at(3.6), 'Getting through a few gaps, but the gusts still win.'],
  [`${Math.round(run.best.hours)} hours`, run.best, 'Fully trained. Try stronger wind than Augustus practiced in.']]
const brains = list.map(([name, b, say]) => ({ name, say, hours: b.hours, weights: b.weights }))
const row = (name, p) => { const e = fly(p), w = fly(p, { ...hard, gust: 2 }); console.log(name, JSON.stringify(e), 'windy', JSON.stringify(w)); return { name, finished: e.finished, gates: e.gates, power: e.power, speed: e.speed, windy: w.finished } }
const results = [...brains.map(b => row(b.name, pilot(Float64Array.from(b.weights)))), row('Autopilot', autopilot(gains))]
if (alive) for (const b of [alive.keep[0], alive.best]) row('only alive ' + b.hours, pilot(Float64Array.from(b.weights)))
writeFileSync(new URL('../brains.js', import.meta.url), `// Made by train/collect.js. Do not edit by hand.\nexport const brains = ${JSON.stringify(brains)}\nexport const tuned = ${JSON.stringify(gains)}\nexport const curve = ${JSON.stringify(run.keep.filter(k => k.round <= run.best.round).map(k => [k.hours, k.gates]))}\nexport const results = ${JSON.stringify(results)}\nexport const pilotGates = ${results.at(-1).gates}\n`)
