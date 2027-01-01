// Small line charts in SVG, with a readout under the pointer.
export const ink = '#121214', red = '#c3161c'
const short = (v, s) => v.toFixed(s < 1 ? Math.ceil(-Math.log10(s) - 1e-9) : 0).replace('-', '−')
function ticks(lo, hi) {
  const raw = (hi - lo) / 4, m = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].find(k => k * m >= raw) * m, t = []
  for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) t.push([+v.toFixed(6), short(+v.toFixed(6), s)]); return t
}
export const num = v => (Math.abs(v) < .005 ? 0 : v).toFixed(Math.abs(v) >= 10 ? 0 : Math.abs(v) >= 1 ? 1 : 2).replace('-', '−')
export function plot(svg, x, series, { marks, mark, read, right = 62 }) {
  const W = svg.clientWidth || 500, H = 280, l = 46, r = right, t = 14, b = 34
  const all = series.flatMap(s => s.y).concat(0); let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * .06 || 1; if (lo < 0) lo -= pad; hi += pad
  const X = v => l + (v - x[0]) / (x.at(-1) - x[0]) * (W - l - r), Y = v => t + (hi - v) / (hi - lo) * (H - t - b)
  const ends = series.map(s => ({ s, y: Y(s.y.at(-1)) })).sort((a, b) => a.y - b.y)
  if (ends[1] && ends[1].y - ends[0].y < 20) { const m = (ends[0].y + ends[1].y) / 2; ends[0].y = m - 10; ends[1].y = m + 10 }
  svg.innerHTML = ticks(lo, hi).map(([v, s]) => `<line x1="${l}" x2="${W - r}" y1="${Y(v)}" y2="${Y(v)}" stroke="${ink}" stroke-opacity="${v ? .15 : .7}"/><text x="${l - 8}" y="${Y(v) + 5}" text-anchor="end" fill="${ink}">${s}</text>`).join('')
    + marks.map(([v, s]) => `<text x="${X(v)}" y="${H - 8}" text-anchor="middle" fill="${ink}">${s}</text>`).join('')
    + series.map(s => `<path d="M${x.map((v, i) => X(v).toFixed(1) + ' ' + Y(s.y[i]).toFixed(1)).join('L')}" fill="none" stroke="${s.c}" stroke-width="2.5" stroke-linejoin="round"/>`).join('')
    + ends.map(e => `<text x="${W - r + 8}" y="${e.y + 5}" font-weight="700" fill="${ink}">${e.s.n}</text>`).join('')
    + (mark ? `<circle cx="${X(mark[0])}" cy="${Y(mark[1])}" r="6" fill="${red}" stroke="#d6dade" stroke-width="2"/>` : '') + '<g class="hover"></g>'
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
