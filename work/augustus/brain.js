// The brain: a small neural network from what Augustus senses to what Augustus does.
export const SIZES = [14, 48, 48, 4]
export const count = (sizes = SIZES) => sizes.slice(1).reduce((s, n, i) => s + n * (sizes[i] + 1), 0)

// Returns the output. Keeps every layer in `keep` so that training can trace errors back.
export function think(w, x, sizes = SIZES, keep = []) {
  let a = x, o = 0; keep.length = 0; keep.push(a)
  for (let l = 1; l < sizes.length; l++) {
    const n = sizes[l], m = sizes[l - 1], b = new Float64Array(n), last = l === sizes.length - 1
    for (let i = 0; i < n; i++) { let s = w[o + m]; for (let j = 0; j < m; j++) s += w[o + j] * a[j]; o += m + 1; b[i] = last ? s : Math.tanh(s) }
    keep.push(a = b)
  }
  return a
}
export const pilot = w => course => think(w, course.see())
