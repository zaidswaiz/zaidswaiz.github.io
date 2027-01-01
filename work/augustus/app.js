import { simulate } from './wing.js'
import { cases, techet } from './benchmark.js'
const $ = id => document.getElementById(id), deg = Math.PI / 180, G = 9.81

const fields = [
  // id, label, min, max, step, start, unit
  ['span', 'Wingspan', 40, 200, 5, 120, ' cm'],
  ['chord', 'Average wing width', 6, 40, 1, 18, ' cm'],
  ['freq', 'Beats per second', 1, 8, .1, 3.5, ''],
  ['flap', 'Flap, up and down from level', 5, 60, 1, 35, '°'],
  ['twist', 'Twist at the wingtip', 0, 50, 1, 20, '°'],
  ['speed', 'Airspeed', 3, 15, .5, 8, ' m/s'],
  ['angle', 'Wing angle to the airflow', 0, 14, .5, 7, '°'],
]
$('controls').innerHTML = fields.map(([id, l, a, b, s, v, u]) =>
  `<label for="${id}">${l}<output id="${id}-o" for="${id}"></output><input id="${id}" type="range" min="${a}" max="${b}" step="${s}" value="${v}"></label>`).join('')
  + '<div class="acts"><button id="best" type="button">Find the most efficient twist</button><button id="reset" type="button">Reset</button></div>'
const val = id => +$(id).value

const params = (x = {}) => ({
  halfSpan: val('span') / 200, chordRoot: val('chord') * .0125, chordTip: val('chord') * .0075,
  freq: val('freq'), flap: val('flap') * deg, twist: val('twist') * deg, speed: val('speed'), angle: val('angle') * deg, ...x,
})
const coarse = { steps: 80, strips: 10, beats: 3 }
let run, sweep = [], told = '', peak = 1

function update() {
  for (const [id, , , , s, , u] of fields) $(id + '-o').textContent = (s < 1 ? val(id).toFixed(1) : val(id)) + u
  run = simulate(params())
  const L = run.mean.lift * 2, X = run.mean.thrust * 2, P = run.mean.power * 2, g = L / G * 1000
  $('o-lift').textContent = g < 0 ? 'None' : g < 999.5 ? Math.round(g) + ' g' : (g / 1000).toFixed(1) + ' kg'
  $('l-thrust').textContent = X < 0 ? 'Drag from the wings' : 'Thrust left for the body'
  $('o-thrust').textContent = Math.abs(X).toFixed(2) + ' N'
  $('o-power').textContent = Math.max(P, 0).toFixed(P < 10 ? 1 : 0) + ' W'
  $('o-eff').textContent = X > 0 && P > 0 ? Math.round(run.mean.efficiency * 100) + '%' : 'None'
  const St = 2 * run.params.halfSpan * .7 * run.params.flap * val('freq') / val('speed')
  const off = run.strips.flat().filter(s => s.on < .5).length / run.strips.flat().length
  $('say').textContent = told || (X <= 0 ? 'These wings slow the bird down. Flap faster, flap wider or twist less.'
    : St > .45 ? 'This is harder flapping than the model is good at, so treat these numbers as rough.'
    : off > .15 ? 'Much of the wing is stalling. More twist, or a smaller wing angle, would help.'
    : 'These wings push forward while holding up the weight shown.')
  told = ''
  peak = Math.max(...run.strips.flatMap(r => r.map((s, i) => Math.hypot(s.fx, s.fz)))) || 1
  sweep = []
  for (let f = 1; f <= 8.01; f += .5) sweep.push([f, simulate(params({ freq: f, ...coarse })).mean.thrust * 2])
  $('slow').textContent = `Shown ${Math.round(val('freq') / .5)} times slower than real life`
  charts()
}
let queued = 0
const ask = () => { queued ||= requestAnimationFrame(() => { queued = 0; update(); if (!playing) draw() }) }
$('controls').addEventListener('input', ask)
$('controls').addEventListener('submit', e => e.preventDefault())
$('reset').onclick = () => { for (const f of fields) $(f[0]).value = f[5]; ask() }
$('best').onclick = () => {
  let top = [0, 0]
  for (let t = 0; t <= 50; t += 1) { const e = simulate(params({ twist: t * deg, ...coarse })).mean.efficiency; if (e > top[0]) top = [e, t] }
  if (top[0]) { $('twist').value = top[1]; told = `At ${top[1]}° of twist, the most power goes into thrust. Less twist can push harder, but it costs more power.` }
  else told = 'No amount of twist gives thrust here. Flap faster or wider first.'
  ask()
}

// ---- Charts ----
const ink = '#121214', red = '#c3161c'
const tick_ = (v, s) => v.toFixed(s < 1 ? Math.ceil(-Math.log10(s) - 1e-9) : 0).replace('-', '−')
function ticks(lo, hi) {
  const raw = (hi - lo) / 4, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].find(k => k * m >= raw) * m, t = []
  for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) t.push([+v.toFixed(6), tick_(+v.toFixed(6), s)]); return t
}
const num = v => (Math.abs(v) < .005 ? 0 : v).toFixed(Math.abs(v) >= 10 ? 0 : Math.abs(v) >= 1 ? 1 : 2).replace('-', '−')
function plot(svg, x, series, { fmtX, marks, mark, read }) {
  const W = svg.clientWidth || 500, H = 280, l = 46, r = 62, t = 14, b = 34
  const all = series.flatMap(s => s.y).concat(0); let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * .06 || 1; lo -= pad; hi += pad
  const X = v => l + (v - x[0]) / (x.at(-1) - x[0]) * (W - l - r), Y = v => t + (hi - v) / (hi - lo) * (H - t - b)
  let ends = series.map(s => ({ s, y: Y(s.y.at(-1)) })).sort((a, b) => a.y - b.y)
  if (ends[1] && ends[1].y - ends[0].y < 20) { const m = (ends[0].y + ends[1].y) / 2; ends[0].y = m - 10; ends[1].y = m + 10 }
  svg.innerHTML = ticks(lo, hi).map(([v, s]) => `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${ink}" stroke-opacity="${v ? .15 : .7}"/><text x="${l - 8}" y="${Y(v) + 5}" text-anchor="end" fill="${ink}">${s}</text>`).join('')
    + marks.map(([v, s]) => `<text x="${X(v)}" y="${H - 8}" text-anchor="middle" fill="${ink}">${s}</text>`).join('')
    + series.map(s => `<path d="M${x.map((v, i) => X(v).toFixed(1) + ' ' + Y(s.y[i]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linejoin="round"/>`).join('')
    + ends.map(e => `<text x="${W - r + 8}" y="${e.y + 5}" font-weight="700" fill="${ink}">${e.s.n}</text>`).join('')
    + (mark ? `<circle cx="${X(mark[0])}" cy="${Y(mark[1])}" r="6" fill="${red}" stroke="#d6dade" stroke-width="2"/>` : '')
    + `<g class="hover"></g>`
  const h = svg.querySelector('.hover')
  svg.onpointermove = e => {
    const px = e.clientX - svg.getBoundingClientRect().left, v = x[0] + (px - l) / (W - l - r) * (x.at(-1) - x[0])
    let i = 0; x.forEach((q, j) => { if (Math.abs(q - v) < Math.abs(x[i] - v)) i = j })
    const label = read(i), w = label.length * 7.4 + 16, tx = Math.min(Math.max(X(x[i]) - w / 2, 0), W - w)
    h.innerHTML = `<line x1="${X(x[i])}" x2="${X(x[i])}" y1="${t}" y2="${H - b}" stroke="${ink}"/>` + series.map(s => `<circle cx="${X(x[i])}" cy="${Y(s.y[i])}" r="5" fill="${s.c}" stroke="#d6dade" stroke-width="2"/>`).join('')
      + `<rect x="${tx}" y="0" width="${w}" height="26" rx="5" fill="${ink}"/><text x="${tx + w / 2}" y="18" text-anchor="middle" fill="#fff">${label}</text>`
  }
  svg.onpointerleave = () => h.innerHTML = ''
}
function charts() {
  const lift = run.lift.map(v => v * 2), th = run.thrust.map(v => v * 2)
  plot($('beat'), run.t, [{ n: 'Lift', c: ink, y: lift }, { n: 'Thrust', c: red, y: th }], { marks: [[.25, 'Wings going down'], [.75, 'Going up']], read: i => `Lift ${num(lift[i])} N, thrust ${num(th[i])} N` })
  const y = sweep.map(s => s[1])
  plot($('sweep'), sweep.map(s => s[0]), [{ n: 'Thrust', c: red, y }], { marks: [[1, '1'], [2, '2'], [4, '4'], [6, '6'], [8, '8 beats/s']], mark: [val('freq'), run.mean.thrust * 2], read: i => `${sweep[i][0]} beats per second: ${num(y[i])} N` })
  $('beat').setAttribute('aria-label', `Over one beat, lift runs from ${num(Math.min(...lift))} to ${num(Math.max(...lift))} newtons and thrust from ${num(Math.min(...th))} to ${num(Math.max(...th))}`)
  $('sweep').setAttribute('aria-label', `Average thrust goes from ${num(y[0])} newtons at 1 beat per second to ${num(y.at(-1))} at 8`)
}

// ---- The bird ----
const cv = $('bird'), cx = cv.getContext('2d')
let yaw = .48, tilt = .32, phase = .12, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches
function shapes() {
  const p = run.params, g = run.geometry, k = Math.floor(phase * p.steps) % p.steps, row = run.strips[k], a = 2 * Math.PI * phase
  const fl = p.flap * Math.cos(a), b = p.halfSpan, F = [], A = []
  const body = Math.min(b * .8, .42), fat = body * .13
  // Wings. Corner points along the span, sharing edges so that the twist stays smooth.
  const pt = (r, e) => {
    const s = r / b, c = p.chordRoot + (p.chordTip - p.chordRoot) * s, round = Math.sqrt(Math.max(0, 1 - Math.max(0, (s - .8) / .2) ** 2)) * .75 + .25
    const th = p.angle + p.twist * s * Math.cos(a + Math.PI / 2), x = (e ? -.75 * round : .25 * (.4 + .6 * round)) * c
    const X = x * Math.cos(th), Z = x * Math.sin(th)
    return [X, r * Math.cos(fl) - Z * Math.sin(fl), r * Math.sin(fl) + Z * Math.cos(fl)]
  }
  for (const side of [1, -1]) {
    const m = q => [q[0], q[1] * side, q[2] + fat * .35]
    for (let i = 0; i < p.strips; i++) {
      const r0 = g.edge[i], r1 = g.edge[i + 1], off = 1 - row[i].on
      F.push({ v: [pt(r0, 0), pt(r1, 0), pt(r1, 1), pt(r0, 1)].map(m), c: [214 + 10 * off, 219 - 167 * off, 225 - 167 * off] })
      if (i % 2) {
        const o = m(pt(g.y[i], 0)), s = row[i], len = b * .95 / peak
        A.push([o, [o[0] + s.fx * len, o[1] - s.fz * Math.sin(fl) * len * side, o[2] + s.fz * Math.cos(fl) * len]])
      }
    }
  }
  // Body: rings along a spindle, then a tail fan and a beak.
  const prof = [[-.55, .12], [-.35, .55], [-.1, .95], [.12, 1], [.3, .72], [.38, .62], [.48, .66], [.56, .42], [.6, .16], [.7, .02]], N = 12
  for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < N; j++) {
    const q = (n, jj) => { const t = jj / N * 2 * Math.PI, [x, r] = prof[n]; return [x * body, r * fat * Math.cos(t), r * fat * Math.sin(t) + (x > .3 ? fat * .35 : 0)] }
    F.push({ v: [q(i, j), q(i + 1, j), q(i + 1, j + 1), q(i, j + 1)], c: i > 6 ? [224, 52, 58] : [150, 156, 166] })
  }
  for (let j = -3; j < 3; j++) { const e = n => [-.95 * body - Math.cos(n / 3) * .05 * body, n / 3 * .2 * body, 0]; F.push({ v: [[-.45 * body, 0, 0], e(j), e(j + 1)], c: [190, 196, 204] }) }
  return { F, A, size: b }
}
function draw() {
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2)
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d) }
  cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, W, H)
  const { F, A, size } = shapes(), cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt), k = Math.min(W / 1.95, H / 1.45) / size
  // Turn, tilt, then a gentle perspective. Depth grows away from the viewer.
  const P = ([x, y, z]) => { const a = -x * sy + y * cy, f = -x * cy - y * sy, up = z * ct + f * st, dep = f * ct - z * st, s = k / (1 + dep / size * .18); return [W / 2 + a * s, H * .55 - up * s, dep] }
  const faces = F.map(f => {
    const q = f.v.map(P), [a, b, c] = f.v, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i])
    const n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1
    return { q, c: f.c, z: q.reduce((s, v) => s + v[2], 0) / q.length, s: .5 + .5 * Math.abs((n[0] * .35 + n[1] * .25 + n[2] * .9) / l) }
  }).sort((a, b) => b.z - a.z)
  for (const f of faces) {
    cx.beginPath(); f.q.forEach((q, i) => i ? cx.lineTo(q[0], q[1]) : cx.moveTo(q[0], q[1])); cx.closePath()
    cx.fillStyle = cx.strokeStyle = `rgb(${f.c.map(v => Math.round(v * f.s))})`; cx.lineWidth = .7; cx.fill(); cx.stroke()
  }
  cx.strokeStyle = cx.fillStyle = '#fff'; cx.lineWidth = 1.6
  for (const [a, b] of A) {
    const p = P(a), q = P(b), L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L < 3) continue
    const ux = (q[0] - p[0]) / L, uy = (q[1] - p[1]) / L, h = Math.min(7, L * .5)
    cx.beginPath(); cx.moveTo(p[0], p[1]); cx.lineTo(q[0] - ux * h, q[1] - uy * h); cx.stroke()
    cx.beginPath(); cx.moveTo(q[0], q[1]); cx.lineTo(q[0] - ux * h - uy * h * .5, q[1] - uy * h + ux * h * .5); cx.lineTo(q[0] - ux * h + uy * h * .5, q[1] - uy * h - ux * h * .5); cx.fill()
  }
}
let was = 0, seen = true, frame = 0
function tick(now) {
  frame = 0; if (!playing || !seen) { was = 0; return }
  if (was) phase = (phase + Math.min(now - was, 50) / 1000 * .5) % 1
  was = now; draw(); frame = requestAnimationFrame(tick)
}
const go = () => { if (playing && seen && !frame) frame = requestAnimationFrame(tick) }
const label = () => $('play').textContent = playing ? 'Pause' : 'Play'
$('play').onclick = () => { playing = !playing; label(); go() }
let drag
cv.onpointerdown = e => { drag = [e.clientX, e.clientY, yaw, tilt]; cv.setPointerCapture(e.pointerId) }
cv.onpointermove = e => { if (!drag) return; yaw = drag[2] + (e.clientX - drag[0]) * .01; if (e.pointerType === 'mouse') tilt = Math.max(-1.3, Math.min(1.3, drag[3] + (e.clientY - drag[1]) * .01)); if (!playing) draw() }
cv.onpointerup = cv.onpointercancel = () => drag = null
const watch = new IntersectionObserver(e => { seen = e[0].isIntersecting; go() }); watch.observe(cv)
const size = new ResizeObserver(() => { if (run) { charts(); draw() } }); size.observe($('beat')); size.observe(cv)

const rows = cases.map(c => { const r = techet(...c.at); return `<tr><td>${c.at[1].toFixed(1)}</td><td>${c.at[2]}°</td><td>${c.what === 'eff' ? 'Efficiency' : 'Thrust'}</td><td>${c.paper}</td><td>${r[c.what].toFixed(2)}</td></tr>` })
$('bench').innerHTML = rows.join('')
$('b-hi').textContent = techet(1.5, .6, 30).CT.toFixed(2); $('b-lo').textContent = techet(1.5, .6, 30, .05).CT.toFixed(2)
label(); update(); draw(); go()
