// 夢想帖 地図SVG生成スクリプト（タスクC）
// 大陸輪郭・種別エリアをプロシージャルに生成する。
// seedやパラメータを変えて再生成できるようにしてある（都度変更に対応するため）。
import { writeFileSync } from 'fs'

const CANVAS = { w: 1350, h: 1450 }
const GOLD = '#C8A86E'
const ZATSU_COLOR = '#6E6A5E'   // 未開拓地＝大陸のベース
const SEA_COLOR = '#16232B'    // 海＝大陸の外側全体

// ── 決定論的な擬似乱数（seed固定で再現可能） ──
function mulberry32(seed) {
  let s = seed
  return function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ── ノイズで輪郭を歪ませたオーガニックなブロブを生成 ──
function blobPoints(cx, cy, baseR, opts = {}) {
  const {
    pointsN = 28,
    harmonics = [[2, 0.18], [3, 0.12], [5, 0.08], [7, 0.05]],
    jitter = 0.03,
    rx = 1, ry = 1,
    seed = 1,
    rotate = 0,
  } = opts
  const rng = mulberry32(seed)
  const phases = harmonics.map(() => rng() * Math.PI * 2)
  const pts = []
  for (let i = 0; i < pointsN; i++) {
    const theta = (i / pointsN) * Math.PI * 2
    let r = baseR
    harmonics.forEach(([freq, amp], hi) => {
      r += baseR * amp * Math.sin(freq * theta + phases[hi])
    })
    r += baseR * jitter * (rng() - 0.5)
    const rt = theta + rotate
    const x = cx + Math.cos(rt) * r * rx
    const y = cy + Math.sin(rt) * r * ry
    pts.push([x, y])
  }
  return pts
}

// ── Catmull-Rom → 3次ベジェの閉曲線パス ──
function smoothPath(pts) {
  const n = pts.length
  const p = (i) => pts[((i % n) + n) % n]
  const f = (v) => v.toFixed(2)
  let d = `M ${f(p(0)[0])} ${f(p(0)[1])}`
  for (let i = 0; i < n; i++) {
    const p0 = p(i - 1), p1 = p(i), p2 = p(i + 1), p3 = p(i + 2)
    const c1x = p1[0] + (p2[0] - p0[0]) / 6
    const c1y = p1[1] + (p2[1] - p0[1]) / 6
    const c2x = p2[0] - (p3[0] - p1[0]) / 6
    const c2y = p2[1] - (p3[1] - p1[1]) / 6
    d += ` C ${f(c1x)} ${f(c1y)}, ${f(c2x)} ${f(c2y)}, ${f(p2[0])} ${f(p2[1])}`
  }
  return d + ' Z'
}

function blobPath(cx, cy, baseR, opts) {
  return smoothPath(blobPoints(cx, cy, baseR, opts))
}

// ── 川：中心線に幅を持たせたリボン（丸い「河川」にしない） ──
function riverPath(centerline, widthStart, widthEnd) {
  const n = centerline.length
  const left = [], right = []
  for (let i = 0; i < n; i++) {
    const p = centerline[i]
    const prev = centerline[Math.max(0, i - 1)]
    const next = centerline[Math.min(n - 1, i + 1)]
    const dx = next[0] - prev[0], dy = next[1] - prev[1]
    const len = Math.hypot(dx, dy) || 1
    const nx = -dy / len, ny = dx / len
    const w = widthStart + (widthEnd - widthStart) * (i / (n - 1))
    left.push([p[0] + (nx * w) / 2, p[1] + (ny * w) / 2])
    right.push([p[0] - (nx * w) / 2, p[1] - (ny * w) / 2])
  }
  const ring = left.concat(right.reverse())
  return smoothPath(ring)
}

// ══════════════════════════════════════════════
// 大陸輪郭（1から生成。seedを変えれば別の大陸になる）
// 大陸の内側＝未開拓地のベース塗り。外側＝海。
// ══════════════════════════════════════════════
const continent = {
  cx: 675, cy: 740, baseR: 560,
  opts: { harmonics: [[2, 0.16], [3, 0.1], [4, 0.07], [6, 0.04], [9, 0.03]], jitter: 0.04, rx: 1.1, ry: 1.15, seed: 42 }
}

// ══════════════════════════════════════════════
// 種別＝国の領土（護獣・科学・共生）。重ならないよう配置。
// 領土が大陸輪郭からはみ出す分は「領海」として扱ってよい、と合意済み。
// ══════════════════════════════════════════════
const territories = [
  { id: 'goju',   label: '護獣', color: '#D98A3D', cx: 675,  cy: 330,  r: 260, seed: 101, core: 0.72 },
  { id: 'kagaku', label: '科学', color: '#5C3A6E', cx: 1090, cy: 1000, r: 260, seed: 102, core: 0.72 },
  { id: 'kyosei', label: '共生', color: '#4F7A4A', cx: 260,  cy: 1000, r: 260, seed: 103, core: 0.72 },
]

const kokuhaku = { id: 'kokuhaku', label: '黒珀の森', color: '#6B4A24', cx: 675, cy: 750, r: 150, seed: 201 }

// 河川：黒珀の森の南（水源）から南の海へ流れ込む一本の川。科学領土の西端もかすめる。
const river = {
  centerline: [
    [700, 880], [680, 970], [740, 1060], [820, 1160],
    [860, 1260], [840, 1360], [860, 1430],
  ],
  widthStart: 6, widthEnd: 26,
  color: '#5C86A0',
}

// 地形サブターム・ゾーン（タスクBの実績に基づく。実績のない地形は置かない）
// 河川＝川そのもの（円にしない）、海＝大陸の外側全体、として個別ゾーンからは外してある。
// 戦場は「基本は未開拓地」という方針で、科学領土の中ではなく未開拓地側に配置。
const terrainZones = {
  goju: [
    { label: '荒野', dx: -60, dy: -40, r: 75 },
    { label: '渓谷', dx: 85, dy: -60, r: 55 },
    { label: '市街', dx: 15, dy: 80, r: 55 },
  ],
  kagaku: [
    { label: '市街', dx: -40, dy: -60, r: 90 },
  ],
  kyosei: [
    { label: '遺跡', dx: -60, dy: -40, r: 55 },
    { label: '市街', dx: 65, dy: 60, r: 55 },
  ],
  kokuhaku: [
    { label: '森林', dx: -35, dy: -30, r: 90 },
    { label: '遺跡', dx: 65, dy: 50, r: 55 },
  ],
  zatsu: [
    { label: '荒野', cx: 950, cy: 650, r: 100 },
    { label: '森林', cx: 400, cy: 620, r: 70 },
    { label: '戦場', cx: 980, cy: 850, r: 65 },
  ],
}

// ── SVGビルド ──
let defs = ''
let body = ''

defs += `
    <filter id="blur-soft" x="-150%" y="-150%" width="400%" height="400%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="13"/>
    </filter>
    <filter id="blur-tight" x="-150%" y="-150%" width="400%" height="400%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="5"/>
    </filter>
    <filter id="blur-coast" x="-150%" y="-150%" width="400%" height="400%" color-interpolation-filters="sRGB">
      <feGaussianBlur stdDeviation="9"/>
    </filter>
`

// 海（大陸の外側全体）
body += `
  <g id="sea">
    <rect x="0" y="0" width="${CANVAS.w}" height="${CANVAS.h}" fill="${SEA_COLOR}" fill-opacity="0.55"/>
  </g>
`

// 大陸＝未開拓地のベース塗り（海とのなじみはハローでぼかす／輪郭線はくっきり残す）
const continentD = blobPath(continent.cx, continent.cy, continent.baseR, continent.opts)
const continentHaloD = blobPath(continent.cx, continent.cy, continent.baseR * 1.08, continent.opts)
body += `
  <g id="area-zatsu-base" data-label="未開拓地（大陸のベース）">
    <path d="${continentHaloD}" fill="${ZATSU_COLOR}" fill-opacity="0.34" filter="url(#blur-coast)"/>
    <path d="${continentD}" fill="${ZATSU_COLOR}" fill-opacity="0.4"/>
    <path d="${continentD}" fill="none" stroke="${GOLD}" stroke-opacity="0.5" stroke-width="2"/>
  </g>
`

// 種別＝国の領土（ハロー＋コアの2層でにじませる）
body += `  <g id="species-territories">\n`
for (const t of territories) {
  const haloD = blobPath(t.cx, t.cy, t.r, { seed: t.seed, harmonics: [[2, 0.1], [3, 0.06], [5, 0.04]], jitter: 0.03, rx: 1, ry: 1 })
  const coreD = blobPath(t.cx, t.cy, t.r * t.core, { seed: t.seed + 1, harmonics: [[2, 0.08], [4, 0.05]], jitter: 0.025, rx: 1, ry: 1 })
  body += `    <g id="area-${t.id}" data-label="${t.label}">
      <path d="${haloD}" fill="${t.color}" fill-opacity="0.3" filter="url(#blur-soft)"/>
      <path d="${coreD}" fill="${t.color}" fill-opacity="0.5" filter="url(#blur-tight)"/>
    </g>\n`
}
body += `  </g>\n`

// 黒珀の森（未開の地・大陸中央のハブ）
{
  const haloD = blobPath(kokuhaku.cx, kokuhaku.cy, kokuhaku.r, { seed: kokuhaku.seed, harmonics: [[2, 0.12], [3, 0.09], [5, 0.06]], jitter: 0.04 })
  const coreD = blobPath(kokuhaku.cx, kokuhaku.cy, kokuhaku.r * 0.68, { seed: kokuhaku.seed + 1, harmonics: [[3, 0.08], [6, 0.05]], jitter: 0.03 })
  body += `  <g id="area-kokuhaku" data-label="黒珀の森">
      <path d="${haloD}" fill="${kokuhaku.color}" fill-opacity="0.32" filter="url(#blur-soft)"/>
      <path d="${coreD}" fill="${kokuhaku.color}" fill-opacity="0.55" filter="url(#blur-tight)"/>
    </g>\n`
}

// 河川（黒珀の森の水源から南の海へ）
{
  const d = riverPath(river.centerline, river.widthStart, river.widthEnd)
  body += `  <g id="river-main" data-label="河川">
      <path d="${d}" fill="${river.color}" fill-opacity="0.6" stroke="${GOLD}" stroke-opacity="0.3" stroke-width="1"/>
    </g>\n`
}

// ラベル
body += `  <g id="species-labels" font-family="'Shippori Mincho', serif" fill="#F0EAD8" text-anchor="middle">\n`
for (const t of territories) {
  body += `    <text x="${t.cx}" y="${t.cy}" font-size="32" fill-opacity="0.9">${t.label}</text>\n`
}
body += `    <text x="${kokuhaku.cx}" y="${kokuhaku.cy}" font-size="30" fill-opacity="0.9">黒珀の森</text>\n`
body += `    <text x="500" y="1330" font-size="26" fill-opacity="0.55">未開拓地</text>\n`
body += `    <text x="${river.centerline[0][0] - 40}" y="${river.centerline[0][1]}" font-size="14" fill-opacity="0.6">河川</text>\n`
body += `    <text x="1050" y="1420" font-size="16" fill-opacity="0.55">海</text>\n`
body += `  </g>\n`

// 地形サブタームゾーン
body += `  <g id="terrain-zones" font-family="'Shippori Mincho', serif" fill="#F0EAD8" text-anchor="middle" stroke="${GOLD}" stroke-opacity="0.45" stroke-dasharray="3 4">\n`
const centers = { goju: territories[0], kagaku: territories[1], kyosei: territories[2], kokuhaku }
for (const [key, zones] of Object.entries(terrainZones)) {
  const c = centers[key] // undefined for 'zatsu' → 絶対座標を使う
  const label = c ? c.label : '未開拓地'
  const color = c ? c.color : ZATSU_COLOR
  body += `    <g id="terrain-${key}" data-label="${label}の地形">\n`
  for (const z of zones) {
    const cx = c ? c.cx + z.dx : z.cx
    const cy = c ? c.cy + z.dy : z.cy
    body += `      <circle cx="${cx}" cy="${cy}" r="${z.r}" fill="${color}" fill-opacity="0.16" stroke-width="1"/>
      <text x="${cx}" y="${cy + 5}" font-size="15" fill-opacity="0.85" stroke="none">${z.label}</text>\n`
  }
  body += `    </g>\n`
}
body += `  </g>\n`

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${CANVAS.w}" height="${CANVAS.h}" viewBox="0 0 ${CANVAS.w} ${CANVAS.h}" xmlns="http://www.w3.org/2000/svg">
  <!-- 夢想帖 種別エリアマップ（タスクC / generate_map.mjsで生成） -->
  <!-- 座標系は index.html の #map-stage (1350x1450) と1:1対応 -->
  <!-- 大陸輪郭・エリア形状はseed値を変えれば再生成できます -->
  <defs>${defs}
  </defs>
${body}</svg>
`

writeFileSync('map_areas.svg', svg, 'utf8')
console.log('map_areas.svg generated')
