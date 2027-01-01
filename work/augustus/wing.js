// Flapping-wing aerodynamics by strips. Plain JavaScript, no dependencies.
//
// Axes: x forward, y out along the wing, z up. Angles in radians, SI units.
// Each strip sees the airspeed plus its own flapping and twisting motion.
//   - shed wake:     Wagner lag (R. T. Jones' two-exponential fit), per strip
//   - trailing wake: flat lifting line over both wings, mirrored at the body
//   - attached flow: thin-airfoil normal force, leading-edge suction, added mass
//   - stalled flow:  flat-plate normal force, no suction
//   - friction:      laminar plate, both sides, plus a fixed allowance for shape
// Left out: wing bending, the body, wing-tail effects, and the wake's vertical shape.

export const defaults = {
  rho: 1.225, nu: 1.48e-5,
  halfSpan: 0.6, offset: 0, chordRoot: 0.22, chordTip: 0.12,
  speed: 7, freq: 3, flap: 0.5, twist: 0.3, angle: 0.1, twistPhase: Math.PI / 2,
  twistShape: 'linear', // 'linear': none at the body, full at the tip. 'rigid': same everywhere
  axis: 0.25,           // twist axis, as a fraction of the chord
  strips: 16, steps: 160, beats: 4,
  stall: 13 * Math.PI / 180, stallWidth: 3 * Math.PI / 180, stallLag: 3, // lag in chords of travel
  plate: 1.98, form: 1.5,
  twoD: false, friction: true, separation: true,
}

// Inverse of a small dense matrix.
function invert(a) {
  const n = a.length, m = a.map((r, i) => [...r, ...r.map((_, j) => +(i === j))])
  for (let i = 0; i < n; i++) {
    let p = i
    for (let r = i + 1; r < n; r++) if (Math.abs(m[r][i]) > Math.abs(m[p][i])) p = r
    ;[m[i], m[p]] = [m[p], m[i]]
    const d = m[i][i]
    for (let j = 0; j < 2 * n; j++) m[i][j] /= d
    for (let r = 0; r < n; r++) if (r !== i && m[r][i]) {
      const k = m[r][i]
      for (let j = i; j < 2 * n; j++) m[r][j] -= k * m[i][j]
    }
  }
  return m.map(r => r.slice(n))
}

export function geometry(p) {
  const y = [], dy = [], chord = [], edge = []
  // Cosine spacing packs strips near the tip, where the load falls away fastest.
  for (let i = 0; i <= p.strips; i++) edge.push(p.halfSpan * Math.sin(i / p.strips * Math.PI / 2))
  for (let i = 0; i < p.strips; i++) {
    const s = p.halfSpan * Math.sin((i + .5) / p.strips * Math.PI / 2)
    y.push(p.offset + s); dy.push(edge[i + 1] - edge[i])
    chord.push(p.chordRoot + (p.chordTip - p.chordRoot) * s / p.halfSpan)
  }
  const area = chord.reduce((s, c, i) => s + c * dy[i], 0)
  return { y, dy, chord, edge: edge.map(e => e + p.offset), area }
}

// Solves circulation = pi * chord * (normal flow - downwash from every trailing vortex).
function trailingWake(g, p) {
  const n = g.y.length, mirror = p.mirror !== false
  return invert(g.y.map((y, i) => g.y.map((_, j) => {
    if (p.twoD) return +(i === j)
    const a = g.edge[j], b = g.edge[j + 1]
    // A strip sheds a pair of opposite vortices at its edges: downwash inside, upwash outside.
    let d = (1 / (y - a) + 1 / (b - y)) / (4 * Math.PI)
    if (mirror) d += (1 / (y + b) - 1 / (y + a)) / (4 * Math.PI)
    return +(i === j) + Math.PI * g.chord[i] * d
  })))
}

// Position and motion of one strip at a time.
export function motion(p, r, t) {
  const w = 2 * Math.PI * p.freq, s = p.twistShape === 'rigid' ? 1 : (r - p.offset) / p.halfSpan
  const a = w * t, b = a + p.twistPhase
  // Flap starts at the top. Twist is nose-down on the way down, nose-up on the way up.
  return {
    flap: p.flap * Math.cos(a), flapV: -p.flap * w * Math.sin(a), flapA: -p.flap * w * w * Math.cos(a),
    pitch: p.angle + p.twist * s * Math.cos(b), pitchV: -p.twist * s * w * Math.sin(b), pitchA: -p.twist * s * w * w * Math.cos(b),
  }
}

// Runs the wing until the wake settles, then returns one full beat. Forces are for ONE wing.
export function simulate(params) {
  const p = { ...defaults, ...params }, g = geometry(p), inv = trailingWake(g, p)
  const n = p.strips, T = 1 / (p.freq || 1), dt = T / p.steps
  const x1 = Array(n), x2 = Array(n), lagA = Array(n)
  const out = { t: [], lift: [], thrust: [], power: [], flap: [], strips: [], area: g.area, geometry: g, params: p }
  let fresh = true
  for (let k = 0; k < p.steps * p.beats; k++) {
    const t = k * dt, last = k >= p.steps * (p.beats - 1)
    const s = g.y.map((r, i) => {
      const c = g.chord[i], m = motion(p, r, t), cs = Math.cos(m.pitch), sn = Math.sin(m.pitch), h = r * m.flapV
      const u = p.speed * cs + h * sn                                  // along the chord, front to back
      const w0 = p.speed * sn - h * cs                                 // up through the wing, at the twist axis
      const q = w0 + m.pitchV * c * (.75 - p.axis)                     // at three-quarter chord
      const du = m.pitchV * u                                          // rate of change of w0 from turning
      const wd = du - r * m.flapA * cs + m.pitchA * c * (.5 - p.axis)  // mid-chord, for added mass
      const V = Math.hypot(u, w0) || 1e-9
      if (fresh) { x1[i] = x2[i] = q }
      const e1 = Math.exp(-.0455 * 2 * V / c * dt), e2 = Math.exp(-.3 * 2 * V / c * dt)
      x1[i] = q + (x1[i] - q) * e1; x2[i] = q + (x2[i] - q) * e2
      return { c, r, m, cs, sn, h, u, V, wd, q, lag: .5 * q + .165 * x1[i] + .335 * x2[i] }
    })
    let L = 0, X = 0, P = 0
    const row = []
    for (let i = 0; i < n; i++) {
      const o = s[i]
      let gam = 0
      for (let j = 0; j < n; j++) gam += inv[i][j] * Math.PI * s[j].c * s[j].lag
      const w = gam / (Math.PI * o.c), ang = Math.atan2(w, Math.abs(o.u)), V = Math.hypot(o.u, w)
      if (fresh) lagA[i] = ang
      lagA[i] = ang + (lagA[i] - ang) * Math.exp(-o.V * dt / (p.stallLag * o.c))
      const on = p.separation ? 1 / (1 + Math.exp((Math.abs(lagA[i]) - p.stall) / (p.stallWidth / 2))) : 1
      const ws = w - o.m.pitchV * o.c / 4
      const circ = on * p.rho * o.u * gam + (1 - on) * .5 * p.rho * o.c * p.plate * V * w
      const mass = Math.PI / 4 * p.rho * o.c ** 2 * o.wd
      const suck = on * Math.PI * p.rho * o.c * ws * ws
      const re = Math.max(o.V * o.c / p.nu, 1e3)
      const rub = p.friction ? .5 * p.rho * o.c * (2 * 1.328 / Math.sqrt(re)) * p.form * o.u * Math.abs(o.u) : 0
      const N = circ + mass, A = suck - rub                            // across the chord, and along it forwards
      const fz = N * o.cs + A * o.sn, fx = A * o.cs - N * o.sn
      // Nose-up moment about the twist axis. Stalled load acts at mid-chord.
      const arm = on * (p.axis - .25) + (1 - on) * (p.axis - .5)
      const M = circ * o.c * arm + mass * o.c * (p.axis - .5)
        - Math.PI / 4 * p.rho * o.c ** 2 * (on * o.u * o.m.pitchV * o.c / 4 + o.m.pitchA * o.c ** 2 / 32)
      L += fz * Math.cos(o.m.flap) * g.dy[i]
      X += fx * g.dy[i]
      P -= (fz * o.h + M * o.m.pitchV) * g.dy[i]
      if (last) row.push({ fz, fx, on, angle: ang })
    }
    fresh = false
    if (last) {
      out.t.push((k % p.steps) / p.steps); out.lift.push(L); out.thrust.push(X); out.power.push(P)
      out.flap.push(s[0].m.flap); out.strips.push(row)
    }
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length
  out.mean = { lift: mean(out.lift), thrust: mean(out.thrust), power: mean(out.power) }
  out.mean.efficiency = out.mean.thrust > 0 && out.mean.power > 0 ? out.mean.thrust * p.speed / out.mean.power : 0
  return out
}
