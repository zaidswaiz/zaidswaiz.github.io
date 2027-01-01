import { test } from 'node:test'
import assert from 'node:assert/strict'
import { simulate } from './wing.js'
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol * Math.abs(b), `${m ?? ''} got ${a}, want ${b}`)
const ideal = { friction: false, separation: false, rho: 1, steps: 800 }
const d = Math.PI / 180

test('fixed elliptic-like wing matches lifting-line theory', () => {
  // Rectangular wing, aspect ratio 6, 2*pi section slope: textbook (Glauert) lift slope factor tau = 0.17 approx.
  const a = 3 * d, U = 10, r = simulate({ ...ideal, steps: 20, strips: 40, flap: 0, twist: 0, freq: .1, beats: 2, angle: a, speed: U, halfSpan: 3, chordRoot: 1, chordTip: 1 })
  const CL = r.mean.lift / (.5 * U * U * r.area), CD = -r.mean.thrust / (.5 * U * U * r.area)
  near(CL / a, 2 * Math.PI / (1 + 2 / 6 * 1.17), .02, 'lift slope')
  near(CD, CL * CL / (Math.PI * 6) * 1.05, .03, 'induced drag')
})

// Theodorsen's function from Bessel integrals.
function C(k) {
  const J = (n, x) => { let s = 0; for (let i = 0; i < 2000; i++) { const t = (i + .5) * Math.PI / 2000; s += Math.cos(n * t - x * Math.sin(t)) } return s / 2000 }
  const Y = (n, x) => { let s = 0; for (let i = 0; i < 2000; i++) { const t = (i + .5) * Math.PI / 2000; s += Math.sin(x * Math.sin(t) - n * t) } s /= 2000
    let q = 0; const h = 12 / 40000; for (let i = 0; i < 40000; i++) { const t = (i + .5) * h; q += (Math.exp(n * t) + (n % 2 ? -1 : 1) * Math.exp(-n * t)) * Math.exp(-x * Math.sinh(t)) } return s - q * h / Math.PI }
  const [j0, j1, y0, y1] = [J(0, k), J(1, k), Y(0, k), Y(1, k)], D = (j1 + y0) ** 2 + (y1 - j0) ** 2
  return { F: (j1 * (j1 + y0) + y1 * (y1 - j0)) / D, G: -(y1 * y0 + j1 * j0) / D }
}
test('2D plunging foil matches Garrick thrust and efficiency', () => {
  near(C(.5).F, .598, .005, 'table value of F(0.5)')
  for (const k of [.1, .3, .6]) {
    // A far-out, narrow strip flapping through a tiny angle moves almost straight up and down.
    const U = 10, c = 1, f = k * 2 * U / c / 2 / Math.PI, h = .02, R = 1000
    const r = simulate({ ...ideal, twoD: true, strips: 2, halfSpan: 1, offset: R, chordRoot: c, chordTip: c, twist: 0, angle: 0, freq: f, flap: h / R, speed: U, beats: 12 })
    const { F, G } = C(k), w = 2 * Math.PI * f
    near(r.mean.thrust, Math.PI * c * (h * w) ** 2 / 2 * (F * F + G * G), .05, `thrust k=${k}`)
    near(r.mean.efficiency, (F * F + G * G) / F, .05, `efficiency k=${k}`)
  }
})
test('ideal wing never makes more useful work than is put in', () => {
  for (const twist of [0, .2, .4]) for (const freq of [1, 3, 5]) {
    const r = simulate({ ...ideal, steps: 300, angle: 0, twist, freq })
    assert.ok(r.mean.power - r.mean.thrust * r.params.speed > -1e-3 * Math.abs(r.mean.power), `twist ${twist} freq ${freq}`)
  }
})
test('symmetric motion at zero angle gives no net lift', () => {
  const r = simulate({ angle: 0 }); assert.ok(Math.abs(r.mean.lift) < .02 * Math.max(...r.lift), r.mean.lift)
})
test('answer does not depend on step or strip count', () => {
  const a = simulate({}), b = simulate({ steps: 640, strips: 40 })
  for (const k of ['lift', 'thrust', 'power']) near(a.mean[k], b.mean[k], .03, k)
})
