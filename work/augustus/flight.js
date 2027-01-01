// Watch Augustus fly a course, with a brain from any point in the training.
import { Course, DT, EVERY, FIRST, SPACING, THICK } from './course.js'
import { pilot } from './brain.js'
import { autopilot } from './autopilot.js'
import { parrot, paint, camera } from './parrot.js'
import { brains, tuned, curve, results, pilotGates } from './brains.js'
import { plot, ink, red } from './plot.js'
const $ = id => document.getElementById(id), cv = $('sky'), g = cv.getContext('2d')

$('who').innerHTML = brains.map((b, i) => `<label><input type="radio" name="who" value="${i}"${i === brains.length - 1 ? ' checked' : ''}><span>${b.name}</span></label>`).join('') + '<label><input type="radio" name="who" value="auto"><span>Autopilot</span></label>'
const minds = brains.map(b => pilot(Float64Array.from(b.weights))), auto = autopilot(tuned)
let seed = 4, course, mind, rest = 0, tally, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, seen = false, frame = 0, was = 0, debt = 0, count = 0, wait = 0, look = 0
const picked = () => document.querySelector('[name=who]:checked').value
function start() {
  const v = picked(); mind = v === 'auto' ? auto : minds[+v]
  course = new Course({ gap: 1.1, step: 3, gust: +$('wind').value }); course.reset(seed); count = 0; wait = 0; debt = 0; look = 0
  $('say2').textContent = v === 'auto' ? 'The autopilot follows rules tuned for this course. It never learns.' : brains[+v].say
  $('wind-o').textContent = +$('wind').value ? (+$('wind').value).toFixed(1) + ' m/s' : 'Calm'
  words(); if (!playing) draw()
}
function words() {
  const b = course.bird
  $('o-gaps').textContent = `${course.passed} of ${course.level.gates}`
  $('o-v').textContent = Math.max(b.vx, 0).toFixed(1) + ' m/s'
  $('o-w').textContent = (b.t > .5 ? b.energy / b.t : 0).toFixed(1) + ' W'
}
function step() {
  if (course.over) return
  // The course decides and flies in one go, 12 physics steps at a time. Here each one is drawn 1/25 s apart.
  course.act(mind(course)); if (++count % 5 === 0 || course.over) words()
  if (course.over) { $('say2').textContent = course.over === 'finished' ? 'Made it through the whole course.' : `Augustus ${course.over} after ${course.passed} ${course.passed === 1 ? 'gap' : 'gaps'}.`; wait = 1.8 }
}
let old = null                                // the last two states, blended so the picture is smooth at any frame rate
const snap = () => { const b = course.bird; return { x: b.x, z: b.z, pitch: b.pitch, beat: b.beat, flap: b.flap, twist: b.twist, tail: b.tail } }

const puffs = Array.from({ length: 46 }, () => [Math.random() * 30 - 6, Math.random() * 14 - 7, Math.random() * 9 - 4.5])
function draw(k = 1) {
  const W = cv.clientWidth, H = cv.clientHeight, d = Math.min(devicePixelRatio || 1, 2)
  if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d) }
  g.setTransform(d, 0, 0, d, 0, 0)
  const now = snap(), b = { ...now }; if (old && !course.over) { for (const q in now) b[q] = old[q] + (now[q] - old[q]) * k; if (now.beat < old.beat) b.beat = old.beat + (now.beat + 2 * Math.PI - old.beat) * k }
  look += (b.z - look) * .06
  const small = W < 600, D = 7.5, scale = small ? W / 3.4 : W / 6.4, P0 = camera({ W, H, yaw: small ? -2.95 : -2.72, tilt: .12, scale, cx: small ? .4 : .36, cy: .56, depth: 1 / D })
  const P = ([x, y, z]) => P0([x - b.x, y, z - look]), deep = p => 1 + p[2] / D
  // Sky and ground.
  const far = P([b.x + 400, 220, -9])[1], sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#9fc3de'); sky.addColorStop(1, '#e6eef2'); g.fillStyle = sky; g.fillRect(0, 0, W, H)
  if (far < H) { const gr = g.createLinearGradient(0, far, 0, H); gr.addColorStop(0, '#c9cfc4'); gr.addColorStop(1, '#a3ad98'); g.fillStyle = gr; g.fillRect(0, far, W, H - far) }
  g.strokeStyle = '#ffffff8c'; g.lineWidth = 1.5
  for (let i = Math.floor(b.x / 4) - 1; i < b.x / 4 + 22; i++) { const A = P([i * 4, -40, -9]), B = P([i * 4, 40, -9]); if (deep(A) > .15 && deep(B) > .15) { g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke() } }
  const slab = (x, lo, hi, a) => {             // one block of a wall: top or bottom, side, and the face you fly at
    const Y = 1.9, v = (i, y, z) => P([x + (i ? THICK : 0), y, z]), F = [[[0, -Y, lo], [0, Y, lo], [0, Y, hi], [0, -Y, hi], '#b3141a'], [[0, -Y, lo], [1, -Y, lo], [1, -Y, hi], [0, -Y, hi], '#8d0f14'], [[0, -Y, hi], [0, Y, hi], [1, Y, hi], [1, -Y, hi], '#dd3a3f'], [[0, -Y, lo], [0, Y, lo], [1, Y, lo], [1, -Y, lo], '#6e0c10']]
    g.globalAlpha = a
    for (const f of [F[3], F[2], F[0], F[1]]) {
      const q = f.slice(0, 4).map(c => v(...c)); if (q.some(p => deep(p) < .12)) continue
      if (f === F[2] && hi > look + 2.3 || f === F[3] && lo < look - 2.3) continue
      g.beginPath(); q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = f[4]; g.fill()
    }
    g.globalAlpha = 1
  }
  const wall = (w, a) => { slab(w.x, -9, w.z - w.half, a); slab(w.x, w.z + w.half, 12, a) }
  const list = course.gates.slice(0, course.level.gates).filter(w => w.x > b.x - 3 && w.x < b.x + 75)
  for (const w of [...list].reverse()) if (w.x > b.x - 1) wall(w, Math.min(1, (w.x - b.x + 1) / .8) * Math.min(1, (b.x + 75 - w.x) / 15))
  // Shadow, so that height is easy to read.
  const s = P([b.x, 0, -9]); if (s[1] < H + 20) { g.fillStyle = '#12121433'; g.beginPath(); g.ellipse(s[0], s[1], scale * .28, scale * .07, 0, 0, 7); g.fill() }
  const c = Math.cos(b.beat), n = Math.sin(b.beat), cp = Math.cos(b.pitch), sp = Math.sin(b.pitch)
  const F = parrot({ flap: b.flap * c, twist: -b.twist * n, angle: .087, tail: b.tail * .8, half: .6, root: .225, tip: .135 })
  for (const f of F) f.v = f.v.map(([x, y, z]) => [x * cp - z * sp, y, x * sp + z * cp + b.z - look])
  paint(g, P0, F)
  // Wind, drawn as streaks that move with the gusts.
  const gust = course.level.gust; if (gust) {
    g.strokeStyle = '#ffffff'; g.lineWidth = 1.6; g.globalAlpha = Math.min(.75, .25 + gust * .2)
    for (const q of puffs) { const A = P0([q[0], q[1], q[2]]), B = P0([q[0] + .5 - course.gx * .25, q[1], q[2] - course.gz * .25]); if (deep(A) < .2 || deep(B) < .2) continue; g.beginPath(); g.moveTo(A[0], A[1]); g.lineTo(B[0], B[1]); g.stroke() }
    g.globalAlpha = 1
  }
}
const [me, rules] = results.slice(-2), pct = v => Math.round(v * 100) + '%'
$('grades').innerHTML = [['Finished the course', r => pct(r.finished)], ['Finished in stronger wind', r => pct(r.windy)], ['Average speed', r => r.speed.toFixed(1) + ' m/s'], ['Energy per meter', r => (r.power / r.speed).toFixed(2) + ' J']]
  .map(([n, f]) => `<tr><td>${n}</td><td>${f(me)}</td><td>${f(rules)}</td></tr>`).join('')
const GAP = EVERY * DT
function tick(t) {
  frame = 0; if (!playing || !seen) { was = 0; return }
  const dt = was ? Math.min((t - was) / 1000, .1) : 0; was = t
  if (course.over) { wait -= dt; if (wait < 0) { seed++; old = null; start() } }
  else {
    debt += dt; while (debt >= GAP && !course.over) { old = snap(); step(); debt -= GAP }
    for (const q of puffs) { q[0] -= (course.bird.vx - course.gx) * dt; q[2] += course.gz * dt; if (q[0] < -6) { q[0] += 30; q[1] = Math.random() * 14 - 7; q[2] = Math.random() * 9 - 4.5 } }
  }
  draw(Math.min(debt / GAP, 1)); frame = requestAnimationFrame(tick)
}
const go = () => { if (playing && seen && !frame) frame = requestAnimationFrame(tick) }, label = () => $('fly').textContent = playing ? 'Pause' : 'Play'
$('fly').onclick = () => { playing = !playing; label(); go() }
$('new').onclick = () => { seed += 1; old = null; start() }
$('pilot').addEventListener('input', () => { old = null; start() }); $('pilot').addEventListener('submit', e => e.preventDefault())
const watch = new IntersectionObserver(e => { seen = e.at(-1).isIntersecting; go() }); watch.observe(cv)
const chart = () => plot($('learn'), curve.map(c => c[0]), [{ n: 'Augustus', c: red, y: curve.map(c => c[1]) }, { n: 'Autopilot', c: ink, y: curve.map(() => pilotGates) }], { right: 84, marks: curve.filter((_, i) => i % 5 === 0).map(c => [c[0], c[0] ? Math.round(c[0]) + ' h' : 'Start']), read: i => `${curve[i][0]} hours: ${curve[i][1].toFixed(1)} of 12 gaps` })
const size = new ResizeObserver(() => { chart(); draw() }); size.observe(cv); size.observe($('learn'))
label(); start(); draw()
