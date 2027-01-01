import { simulate } from './wing.js'
import { cases, techet } from './benchmark.js'
import { plot, num, ink, red } from './plot.js'
import { parrot, paint, camera } from './parrot.js'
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
function draw() {
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2)
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d) }
  cx.setTransform(d, 0, 0, d, 0, 0); cx.clearRect(0, 0, W, H)
  const p = run.params, g = run.geometry, b = p.halfSpan, row = run.strips[Math.floor(phase * p.steps) % p.steps], a = 2 * Math.PI * phase, fl = p.flap * Math.cos(a)
  const P = camera({ W, H, yaw, tilt, scale: Math.min(W / 1.95, H / 1.45) / b, cy: .6, depth: .18 / b })
  paint(cx, P, parrot({ flap: fl, twist: -p.twist * Math.sin(a), angle: p.angle, half: b, root: p.chordRoot, tip: p.chordTip, edges: g.edge, on: row.map(s => s.on) }))
  cx.strokeStyle = cx.fillStyle = '#fff'; cx.lineWidth = 1.6
  for (const side of [1, -1]) for (let i = 1; i < p.strips; i += 2) {
    const r = g.y[i], s = row[i], len = b * .72 / peak, o = [0, side * r * Math.cos(fl), r * Math.sin(fl) + .035 * b / .6]
    const A = P(o), B = P([s.fx * len, o[1] - s.fz * Math.sin(fl) * len * side, o[2] + s.fz * Math.cos(fl) * len]), L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 3) continue
    const ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, h = Math.min(7, L * .5)
    cx.beginPath(); cx.moveTo(A[0], A[1]); cx.lineTo(B[0] - ux * h, B[1] - uy * h); cx.stroke()
    cx.beginPath(); cx.moveTo(B[0], B[1]); cx.lineTo(B[0] - ux * h - uy * h * .5, B[1] - uy * h + ux * h * .5); cx.lineTo(B[0] - ux * h + uy * h * .5, B[1] - uy * h - ux * h * .5); cx.fill()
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
