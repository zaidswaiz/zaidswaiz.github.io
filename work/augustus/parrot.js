// Augustus in 3D: a large parrot in the colors of a maroon-bellied conure, drawn on a plain canvas.
const GREEN = [70, 158, 62], DEEP = [44, 118, 50], OLIVE = [128, 140, 62], YELLOW = [196, 190, 96], BROWN = [92, 82, 52], MAROON = [128, 34, 38], BLUE = [44, 96, 176], INK = [34, 40, 58],
  EAR = [190, 180, 156], BEAK = [58, 56, 58], UNDER = [104, 122, 92], STALL = [255, 160, 30]
const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), soft = (a, b, v) => { const k = Math.max(0, Math.min(1, (v - a) / (b - a))); return k * k * (3 - 2 * k) }

// Body outline from rump to forehead: position, height of the middle, half width, half height. Metres, for a 1.2 m wingspan.
const LINE = [[-.235, .012, .012, .01], [-.2, .008, .03, .026], [-.14, .002, .05, .047], [-.06, -.006, .066, .066], [.02, -.01, .073, .075], [.09, -.004, .068, .072], [.15, .012, .055, .06], [.19, .026, .05, .054], [.225, .036, .052, .055], [.262, .04, .05, .053], [.292, .038, .039, .042], [.31, .034, .022, .026]]
function outline(x) {
  let i = 0; while (i < LINE.length - 2 && LINE[i + 1][0] < x) i++
  const a = LINE[i], b = LINE[i + 1], k = (x - a[0]) / (b[0] - a[0]); return a.map((v, j) => v + (b[j] - v) * (j ? k * k * (3 - 2 * k) * .5 + k * .5 : k))
}
function coat(x, t, i, j) {                   // t: angle around the body, 0 at the side, up is positive
  const up = Math.sin(t)
  if (x > .2) {
    if (x > .296 && up > -.1) return MAROON
    if (x < .252 && up > -.45 && up < .3) return EAR
    return up > -.5 ? GREEN : OLIVE
  }
  if (up > .15) return mix(GREEN, DEEP, soft(.1, -.2, x) * .5)
  if (x > .07) return mix(OLIVE, (i + j) % 2 ? YELLOW : BROWN, .42)
  if (x > -.1 && up < -.55) return MAROON
  return mix(OLIVE, GREEN, soft(-.5, .15, up) * .8 + .1)
}
const STATIC = (() => {
  const F = [], X = Array.from({ length: 23 }, (_, i) => -.235 + .545 * i / 22), N = 18
  const at = (x, t) => { const [, z, w, h] = outline(x); return [x, w * Math.cos(t), z + h * Math.sin(t)] }
  for (let i = 0; i < 22; i++) for (let j = 0; j < N; j++) {
    const a = j / N * 2 * Math.PI, b = (j + 1) / N * 2 * Math.PI; F.push({ v: [at(X[i], a), at(X[i + 1], a), at(X[i + 1], b), at(X[i], b)], c: coat((X[i] + X[i + 1]) / 2, (a + b) / 2, i, j), out: 1 })
  }
  // The hooked beak: rings that shrink as they curl down.
  const R = [[.296, .034, .023, .026], [.318, .033, .018, .023], [.335, .022, .013, .017], [.342, .005, .008, .011], [.338, -.01, .002, .003]], n = 8
  const ring = (k, a) => { const [x, z, w, h] = R[k], lean = k * .36; return [x + h * Math.sin(a) * Math.sin(lean), w * Math.cos(a), z + h * Math.sin(a) * Math.cos(lean)] }
  for (let k = 0; k < 4; k++) for (let j = 0; j < n; j++) { const a = j / n * 2 * Math.PI, b = (j + 1) / n * 2 * Math.PI; F.push({ v: [ring(k, a), ring(k + 1, a), ring(k + 1, b), ring(k, b)], c: mix(BEAK, [96, 92, 92], k === 0 ? .5 : 0), out: 1 }) }
  for (const s of [1, -1]) for (const [r, c, o] of [[.0135, [232, 230, 224], .0005], [.0095, [40, 24, 18], .0015]]) F.push({ v: Array.from({ length: 10 }, (_, j) => { const a = j / 5 * Math.PI, x = .268 + r * Math.cos(a), z = .052 + r * Math.sin(a), [, m, w, h] = outline(x); return [x, s * (w * Math.sqrt(Math.max(0, 1 - ((z - m) / h) ** 2)) + o + .001), z] }), c, flat: 1, near: .012 + o, side: s })
  return F
})()

// pose: flap and twist angles (radians), twist as a function of span share, tail angle, wing size, stall per strip
export function parrot({ flap, twist, angle, tail = 0, half = .6, root = .225, tip = .135, edges = null, on = null }) {
  const k = half / .6, F = STATIC.map(f => ({ ...f, v: f.v.map(p => p.map(c => c * k)), near: (f.near || 0) * k })), N = 18
  const chord = s => root + (tip - root) * s
  const spot = (s, e, side) => {             // s: share of the span, e: 0 front edge to 1 back edge
    const c = chord(s), taper = s > .7 ? 1 - .62 * ((s - .7) / .3) ** 2.2 : 1, th = angle + twist * s
    const x = (.25 - e * taper) * c - .04 * k * Math.max(0, s - .55) ** 1.5 * 3 * .6, r = s * half, X = x * Math.cos(th), Z = x * Math.sin(th)
    return [X, side * (r * Math.cos(flap) - Z * Math.sin(flap)), r * Math.sin(flap) + Z * Math.cos(flap) + .035 * k]
  }
  const stalled = s => { if (!on) return 0; let i = 0; while (i < on.length - 1 && edges[i + 1] < s * half) i++; return 1 - on[i] }
  for (const side of [1, -1]) for (let i = 0; i < N; i++) {
    const a = i / N, b = (i + 1) / N, m = (a + b) / 2, hot = stalled(m) * .85, far = soft(.42, .6, m)
    const add = (e0, e1, top, low, point) => {
      const v = point ? [spot(a, e0, side), spot(b, e0, side), spot(Math.min(1, b + .004), e1 - .07, side), spot(Math.min(1, m + .012), e1 + .05, side), spot(a + .004, e1 - .04, side)] : [spot(a, e0, side), spot(b, e0, side), spot(b, e1, side), spot(a, e1, side)]
      F.push({ v, c: mix(top, STALL, hot), c2: mix(low, STALL, hot), wing: side })
    }
    add(0, .24, i % 2 ? GREEN : mix(GREEN, DEEP, .25), OLIVE)
    add(.24, .5, mix(i % 2 ? DEEP : mix(GREEN, DEEP, .6), BLUE, far * .75), UNDER)
    add(.5, 1, mix(mix(i % 2 ? GREEN : DEEP, BLUE, far), INK, soft(.86, 1, m) * .7), mix(UNDER, INK, .25 + (i % 2) * .15), true)
  }
  // Long, stepped tail. Olive above with red-brown tips, maroon below.
  const ct = Math.cos(tail), st = Math.sin(tail), hinge = p => { const x = p[0] + .2; return [(-.2 + x * ct - p[2] * st) * k, p[1] * k, (.012 + x * st + p[2] * ct) * k] }
  for (const j of [-4, 4, -3, 3, -2, 2, -1, 1, 0]) {
    const a = j * .062, L = .43 - Math.abs(j) * .048, w = .017, z = (4 - Math.abs(j)) * .0012, d = [-Math.cos(a), Math.sin(a)], q = (l, o) => hinge([-.17 + d[0] * l * L - d[1] * o * w, d[1] * l * L + d[0] * o * w, z])
    F.push({ v: [q(0, -.6), q(0, .6), q(.72, 1), q(.72, -1)], c: mix(OLIVE, GREEN, j % 2 ? .5 : .8), c2: MAROON }, { v: [q(.72, -1), q(.72, 1), q(.93, .55), q(1, 0), q(.93, -.55)], c: mix(MAROON, OLIVE, .15), c2: mix(MAROON, INK, .2) })
  }
  return F
}

// Camera: yaw 0 looks straight at the beak. Returns a function from metres to pixels.
export function camera({ W, H, yaw, tilt, scale, cx = .5, cy = .5, depth = .3 }) {
  const c = Math.cos(yaw), s = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt)
  const f = ([x, y, z]) => { const a = y * c - x * s, f = -x * c - y * s, d = f * ct - z * st, k = scale / (1 + d * depth); return [W * cx + a * k, H * cy - (z * ct + f * st) * k, d] }
  f.eye = [c * ct, s * ct, st]; return f
}
export function paint(g, P, faces) {
  const E = P.eye, list = []
  for (const f of faces) {
    const [a, b, c] = f.v, u = b.map((v, i) => v - a[i]), w = c.map((v, i) => v - a[i])
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map(v => v / l)
    if (f.side && f.side * E[1] < .05) continue
    let col = f.c
    if (f.c2) { if (n[2] < 0) n = n.map(v => -v); if (n[0] * E[0] + n[1] * E[1] + n[2] * E[2] < 0) { col = f.c2; n = n.map(v => -v) } }
    else if (f.out) { const m = f.v.reduce((s, p) => s.map((v, i) => v + p[i] / f.v.length), [0, 0, 0]), o = outline(Math.min(.3, m[0])); if (n[1] * m[1] + n[2] * (m[2] - o[1]) < 0) n = n.map(v => -v) }
    const light = f.flat ? 1 : .62 + .42 * Math.max(0, n[0] * .3 + n[1] * .25 + n[2] * .92) + .12 * Math.max(0, n[0] * E[0] + n[1] * E[1] + n[2] * E[2]), q = f.v.map(P)
    list.push({ q, z: q.reduce((s, p) => s + p[2], 0) / q.length - (f.near || 0), c: `rgb(${col.map(v => Math.min(255, v * light) | 0)})` })
  }
  list.sort((a, b) => b.z - a.z); g.lineWidth = .8; g.lineJoin = 'round'
  for (const f of list) { g.beginPath(); f.q.forEach((p, i) => i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1])); g.closePath(); g.fillStyle = g.strokeStyle = f.c; g.fill(); g.stroke() }
}
