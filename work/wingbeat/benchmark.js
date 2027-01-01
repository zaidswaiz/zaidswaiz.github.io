// Techet (2008), J. Exp. Biol. 211, 274-279: one rigid NACA 0012 foil, rolling and pitching in water.
// Known: span 24.6 cm, mean chord 5.5 cm, motion, angles. Assumed: taper of 1.2 to 0.8 times the mean
// chord, quarter-chord twist axis, and a root offset of 25.64 cm read from an earlier MIT thesis.
import { simulate } from './wing.js'
const deg = Math.PI / 180
export const ROOT = .2564
export function techet(heave, St, maxAngle, offset = ROOT, extra = {}) {
  const S = .246, c = .055, U = .6, r7 = offset + .7 * S
  const r = simulate({
    rho: 1000, nu: 1e-6, halfSpan: S, offset, chordRoot: c * 1.2, chordTip: c * .8, mirror: false, twistShape: 'rigid', speed: U, angle: 0,
    freq: St * U / (2 * heave * c), flap: heave * c / r7, twist: Math.atan(Math.PI * St) - maxAngle * deg, ...extra,
  })
  return { CT: r.mean.thrust / (.5 * 1000 * U * U * r.area), eff: r.mean.efficiency }
}
// at: heave in chords at 70% span, Strouhal number, largest angle of attack in degrees.
export const cases = [
  { at: [2, .3, 20], what: 'eff', paper: 'about 0.7' },
  { at: [1.5, .5, 15], what: 'eff', paper: 'above 0.6' },
  { at: [1.5, .5, 20], what: 'eff', paper: 'above 0.6' },
  { at: [1, .5, 30], what: 'CT', paper: '1.6' },
  { at: [1.5, .6, 30], what: 'CT', paper: '2.09' },
]
