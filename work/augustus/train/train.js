// Teaches Augustus to fly with PPO (Schulman et al., 2017), written out in plain JavaScript.
// node train/train.js --rounds 400 --seed 1 --out brain.json [--only-alive]
import { Worker } from 'node:worker_threads'
import { writeFileSync } from 'node:fs'
import { parseArgs } from 'node:util'
import { SIZES, count, pilot } from '../brain.js'
import { Course, dice, scores } from '../course.js'
import { exam } from '../autopilot.js'
const o = parseArgs({ options: { rounds: { type: 'string', default: '400' }, seed: { type: 'string', default: '1' }, out: { type: 'string', default: 'brain.json' }, 'only-alive': { type: 'boolean', default: false }, cores: { type: 'string', default: '4' } } }).values
const cores = +o.cores, seed = +o.seed, rounds = +o.rounds, steps = 256, birds = 8, BATCH = 256, EPOCHS = 6
const pay = o['only-alive'] ? { alive: .05, aim: 0, power: 0, gate: 0, crash: 0 } : scores
const team = Array.from({ length: cores }, (_, id) => new Worker(new URL('./worker.js', import.meta.url), { workerData: { id, steps, birds, pay, seed } }))
for (const t of team) t.on('error', e => { throw e })
const all = msg => Promise.all(team.map(t => new Promise(ok => { t.once('message', ok); t.postMessage(msg) })))
const r = dice(seed), nA = count(), VAL = [...SIZES.slice(0, -1), 1], nV = count(VAL), w = new Float64Array(nA + nV + 4).fill(0)
let p = 0
for (const S of [SIZES, VAL]) for (let l = 1; l < S.length; l++) { const k = (l === S.length - 1 ? (S === SIZES ? .01 : 1) : 1.4) / Math.sqrt(S[l - 1]); for (let i = 0; i < S[l]; i++) { for (let j = 0; j < S[l - 1]; j++) w[p++] = k * r.normal(); p++ } }
w.fill(-.7, nA + nV)
const m1 = new Float64Array(w.length), m2 = new Float64Array(w.length); let t = 0, level = o['only-alive'] ? .3 : .1
const lessons = [], keep = []
const save = () => ({ sizes: SIZES, weights: [...w.subarray(0, nA)].map(v => +v.toFixed(4)) })
const hard = { gap: 1.1, step: 3, gust: 1.2 }, seeds = Array.from({ length: 24 }, (_, i) => 5000 + i)
let best = [-1e9, null]
const began = Date.now()
for (let k = 0; k <= rounds; k++) {
  if (k % 20 === 0) {
    const e = exam(new Course(hard, pay), pilot(w.subarray(0, nA)), seeds), row = { round: k, flights: lessons.reduce((s, l) => s + l.n, 0), hours: +(k * cores * birds * steps / 25 / 3600).toFixed(1), level: +level.toFixed(2), gates: e.gates, finished: e.finished, power: e.power, speed: e.speed }
    keep.push({ ...row, ...save() }); console.log(JSON.stringify(row), JSON.stringify(e.ends), 'sd', [...w.subarray(nA + nV)].map(v => Math.exp(v).toFixed(2)).join(), ((Date.now() - began) / 1000).toFixed(0) + 's')
    const mark = o['only-alive'] ? e.points : e.gates + .001 * e.points; if (mark >= best[0]) best = [mark, save(), row]
    writeFileSync(o.out, JSON.stringify({ best: { ...best[2], ...best[1] }, keep, lessons }))
  }
  if (k === rounds) break
  const f = await all({ do: 'fly', w, level }), n = f.reduce((s, x) => s + x.n, 0), gates = f.reduce((s, x) => s + x.gates, 0) / Math.max(n, 1)
  lessons.push({ n, gates: +gates.toFixed(2), level: +level.toFixed(3) })
  if (!o['only-alive']) { if (gates > 8.5) level = Math.min(1.1, level + .03); else if (gates < 5) level = Math.max(.1, level - .01) }
  const rate = 4e-4 * (1 - .9 * k / rounds); let stop = false
  for (let e = 0; e < EPOCHS && !stop; e++) for (let b = 0; b < steps * birds; b += BATCH) {
    const gs = await all({ do: 'grad', w, from: b, n: BATCH, ent: .001 }), g = new Float64Array(w.length)
    for (const x of gs) for (let i = 0; i < g.length; i++) g[i] += x.g[i] / cores
    let norm = 0; for (const v of g) norm += v * v; const c = Math.min(1, .5 / (Math.sqrt(norm) + 1e-8)); t++
    for (let i = 0; i < g.length; i++) { const q = g[i] * c; m1[i] = .9 * m1[i] + .1 * q; m2[i] = .999 * m2[i] + .001 * q * q; w[i] -= rate * (m1[i] / (1 - .9 ** t)) / (Math.sqrt(m2[i] / (1 - .999 ** t)) + 1e-8) }
    for (let i = nA + nV; i < w.length; i++) w[i] = Math.max(-2.5, Math.min(0, w[i]))
    if (gs.reduce((s, x) => s + x.kl, 0) / cores > .03) { stop = true; break }
  }
}
team.forEach(x => x.terminate())
