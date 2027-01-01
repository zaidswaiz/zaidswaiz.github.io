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

// One wing that remembers its wake, moved one small step at a time by whoever owns it.
// The motion is given in the body's own axes, so the same code serves a fixed stand and a flying bird.
export class Wing {
  constructor(params) {
    const p = this.p = { ...defaults, ...params }, n = this.n = p.strips
    this.g = geometry(p); this.inv = trailingWake(this.g, p).flatMap((r, i) => r.map((v, j) => v * Math.PI * this.g.chord[j]))
    for (const k of ['x1', 'x2', 'lagA', 'lag', 'u', 'pitch', 'pitchV', 'pitchA', 'wd', 'h', 'V0', 'fx', 'fz', 'on', 'angle']) this[k] = new Float64Array(n)
    this.shape = this.g.y.map(r => p.twistShape === 'rigid' ? 1 : (r - p.offset) / p.halfSpan)
    this.fresh = true
  }
  // m: forward (airspeed along the body), up (body's rise through the air), turn (pitch rate),
  //    flap, flapV, flapA, twist, twistV, twistA (at the tip), angle (fixed wing angle), x (pivot ahead of the turning point)
  step(dt, m) {
    const { p, g, n, inv, x1, x2, lagA, lag } = this, cf = Math.cos(m.flap), sf = Math.sin(m.flap)
    for (let i = 0; i < n; i++) {
      const r = g.y[i], c = g.chord[i], s = this.shape[i]
      const a = m.angle + m.twist * s, av = m.twistV * s + m.turn, aa = m.twistA * s, cs = Math.cos(a), sn = Math.sin(a)
      const h = r * m.flapV + (m.up + m.turn * m.x) * cf
      const u = m.forward * cs + h * sn                               // along the chord, front to back
      const w0 = m.forward * sn - h * cs                              // up through the wing, at the twist axis
      const q = w0 + av * c * (.75 - p.axis)                          // at three-quarter chord
      const V = Math.hypot(u, w0) || 1e-9
      this.V0[i] = V
      if (this.fresh) x1[i] = x2[i] = q
      const k = 2 * V / c * dt
      x1[i] = q + (x1[i] - q) * Math.exp(-.0455 * k); x2[i] = q + (x2[i] - q) * Math.exp(-.3 * k)
      lag[i] = .5 * q + .165 * x1[i] + .335 * x2[i]
      this.wd[i] = av * u - r * m.flapA * cs + aa * c * (.5 - p.axis)  // mid-chord, for added mass
      this.u[i] = u; this.h[i] = r * m.flapV; this.pitch[i] = a; this.pitchV[i] = av; this.pitchA[i] = aa
    }
    let L = 0, X = 0, P = 0, T = 0
    for (let i = 0; i < n; i++) {
      const c = g.chord[i], u = this.u[i], a = this.pitch[i], av = this.pitchV[i], cs = Math.cos(a), sn = Math.sin(a), dy = g.dy[i]
      let gam = 0
      for (let j = 0, o = i * n; j < n; j++) gam += inv[o + j] * lag[j]
      const w = gam / (Math.PI * c), ang = Math.atan2(w, Math.abs(u)), V = Math.hypot(u, w)
      if (this.fresh) lagA[i] = ang
      lagA[i] = ang + (lagA[i] - ang) * Math.exp(-this.V0[i] * dt / (p.stallLag * c))
      const on = p.separation ? 1 / (1 + Math.exp((Math.abs(lagA[i]) - p.stall) / (p.stallWidth / 2))) : 1
      const ws = w - av * c / 4
      const circ = on * p.rho * u * gam + (1 - on) * .5 * p.rho * c * p.plate * V * w
      const mass = Math.PI / 4 * p.rho * c * c * this.wd[i]
      const suck = on * Math.PI * p.rho * c * ws * ws
      const re = Math.max(this.V0[i] * c / p.nu, 1e3)
      const rub = p.friction ? .5 * p.rho * c * (2 * 1.328 / Math.sqrt(re)) * p.form * u * Math.abs(u) : 0
      const N = circ + mass, A = suck - rub                            // across the chord, and along it forwards
      const fz = N * cs + A * sn, fx = A * cs - N * sn
      // Nose-up moment about the twist axis. Stalled load acts at mid-chord.
      const arm = on * (p.axis - .25) + (1 - on) * (p.axis - .5)
      const M = circ * c * arm + mass * c * (p.axis - .5) - Math.PI / 4 * p.rho * c * c * (on * u * av * c / 4 + this.pitchA[i] * c * c / 32)
      L += fz * cf * dy; X += fx * dy
      P -= (fz * this.h[i] + M * m.twistV * this.shape[i]) * dy
      T += (fz * cf * m.x - fx * g.y[i] * sf + M) * dy                 // nose-up moment on the body
      this.fz[i] = fz; this.fx[i] = fx; this.on[i] = on; this.angle[i] = ang
    }
    this.fresh = false
    this.lift = L; this.thrust = X; this.power = P; this.moment = T
  }
}

// A wing on a stand, run until the wake settles, then one full beat. Forces are for ONE wing.
export function simulate(params) {
  const wing = new Wing(params), { p, g } = wing, dt = 1 / (p.freq || 1) / p.steps, W = 2 * Math.PI * p.freq
  const out = { t: [], lift: [], thrust: [], power: [], flap: [], strips: [], area: g.area, geometry: g, params: p }
  for (let k = 0; k < p.steps * p.beats; k++) {
    // Flap starts at the top. Twist is nose-down on the way down, nose-up on the way up.
    const a = W * k * dt, b = a + p.twistPhase
    const m = {
      forward: p.speed, up: 0, turn: 0, x: 0, angle: p.angle,
      flap: p.flap * Math.cos(a), flapV: -p.flap * W * Math.sin(a), flapA: -p.flap * W * W * Math.cos(a),
      twist: p.twist * Math.cos(b), twistV: -p.twist * W * Math.sin(b), twistA: -p.twist * W * W * Math.cos(b),
    }
    wing.step(dt, m)
    if (k < p.steps * (p.beats - 1)) continue
    out.t.push((k % p.steps) / p.steps); out.lift.push(wing.lift); out.thrust.push(wing.thrust); out.power.push(wing.power); out.flap.push(m.flap)
    out.strips.push(Array.from({ length: wing.n }, (_, i) => ({ fz: wing.fz[i], fx: wing.fx[i], on: wing.on[i], angle: wing.angle[i] })))
  }
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length
  out.mean = { lift: mean(out.lift), thrust: mean(out.thrust), power: mean(out.power) }
  out.mean.efficiency = out.mean.thrust > 0 && out.mean.power > 0 ? out.mean.thrust * p.speed / out.mean.power : 0
  return out
}
