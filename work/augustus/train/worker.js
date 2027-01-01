// Flies, remembers, and works out which way to nudge the weights. Several of these run side by side.
import { parentPort, workerData } from 'node:worker_threads'
import { Course, dice } from '../course.js'
import { SIZES, count, think } from '../brain.js'
const { id, steps, birds, pay, seed } = workerData, VAL = [SIZES[0], 48, 48, 1], GAMMA = .99, LAMBDA = .95, CLIP = .2
const r = dice(seed * 1000 + id), nA = count(), nV = count(VAL), A = 4
let level = {}, data
const fleet = Array.from({ length: birds }, () => ({ c: null, x: null, sum: 0 }))
const fresh = f => { f.c = new Course(level(), pay); f.x = f.c.reset(Math.floor(r() * 1e9) + 1e6, true); f.sum = 0 }
const pick = L => () => { const k = L * (.5 + .5 * r()); return { gates: 12, gap: 2.6 - 1.55 * k, step: .5 + 3 * k, gust: 1.5 * k } }

function back(w, keep, sizes, d, g, off) {       // d: error at the output
  const at = []; let o = 0
  for (let l = 1; l < sizes.length; l++) { at.push(o); o += sizes[l] * (sizes[l - 1] + 1) }
  for (let l = sizes.length - 1; l > 0; l--) {
    const n = sizes[l], m = sizes[l - 1], a = keep[l - 1], e = l > 1 ? new Float64Array(m) : null
    for (let i = 0, p = at[l - 1]; i < n; i++, p += m + 1) {
      const q = d[i]; if (!q) continue
      for (let j = 0; j < m; j++) { g[off + p + j] += q * a[j]; if (e) e[j] += q * w[p + j] }
      g[off + p + m] += q
    }
    if (e) { for (let j = 0; j < m; j++) e[j] *= 1 - a[j] * a[j]; d = e }
  }
}
function fly(w, L) {
  level = pick(L); const wa = w.subarray(0, nA), wv = w.subarray(nA, nA + nV), sd = w.subarray(nA + nV)
  const D = [], ended = { n: 0, gates: 0, points: 0 }
  for (const f of fleet) {
    if (!f.c) fresh(f)
    const path = []
    for (let k = 0; k < steps; k++) {
      const mu = think(wa, f.x), a = mu.map((m, i) => m + Math.exp(sd[i]) * r.normal()), v = think(wv, f.x, VAL)[0]
      let lp = 0; for (let i = 0; i < A; i++) lp -= .5 * ((a[i] - mu[i]) / Math.exp(sd[i])) ** 2 + sd[i]
      const pts = f.c.act(a); f.sum += pts
      const s = { x: f.x, a, lp, v, r: pts, end: !!f.c.over }; path.push(s)
      if (f.c.over) { if (f.c.over === 'ran out of time') s.r += GAMMA * v; ended.n++; ended.gates += f.c.passed; ended.points += f.sum; fresh(f) } else f.x = f.c.see()
    }
    let next = think(wv, f.x, VAL)[0], adv = 0
    for (let k = steps - 1; k >= 0; k--) { const s = path[k], go = s.end ? 0 : 1; adv = s.r + GAMMA * next * go - s.v + GAMMA * LAMBDA * go * adv; s.adv = adv; s.ret = adv + s.v; next = s.v }
    D.push(...path)
  }
  const m = D.reduce((s, d) => s + d.adv, 0) / D.length, q = Math.sqrt(D.reduce((s, d) => s + (d.adv - m) ** 2, 0) / D.length) + 1e-8
  for (const d of D) d.adv = (d.adv - m) / q
  data = D; return ended
}
function shuffle() { for (let i = data.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1));[data[i], data[j]] = [data[j], data[i]] } }
function grad(w, from, n, ent) {
  const g = new Float64Array(w.length), wa = w.subarray(0, nA), wv = w.subarray(nA, nA + nV), sd = w.subarray(nA + nV), keep = []; let kl = 0
  for (let k = from; k < from + n; k++) {
    const s = data[k], mu = think(wa, s.x, SIZES, keep); let lp = 0; const z = mu.map((m, i) => (s.a[i] - m) / Math.exp(sd[i]))
    for (let i = 0; i < A; i++) lp -= .5 * z[i] ** 2 + sd[i]
    const ratio = Math.exp(lp - s.lp); kl += ratio - 1 - (lp - s.lp)
    const cut = s.adv > 0 ? ratio > 1 + CLIP : ratio < 1 - CLIP, c = cut ? 0 : -s.adv * ratio / n
    // A light pull keeps commands inside their range, where the motors can follow them.
    back(wa, keep, SIZES, z.map((v, i) => c * v / Math.exp(sd[i]) + (Math.abs(mu[i]) > 1 ? .02 * (mu[i] - Math.sign(mu[i])) / n : 0)), g, 0)
    for (let i = 0; i < A; i++) g[nA + nV + i] += c * (z[i] ** 2 - 1) - ent / n
    const v = think(wv, s.x, VAL, keep)[0]; back(wv, keep, VAL, [.5 * (v - s.ret) / n], g, nA)
  }
  return { g, kl: kl / n }
}
parentPort.on('message', m => {
  if (m.do === 'fly') parentPort.postMessage(fly(m.w, m.level))
  else if (m.do === 'grad') { if (m.from === 0) shuffle(); parentPort.postMessage(grad(m.w, m.from, m.n, m.ent)) }
})
