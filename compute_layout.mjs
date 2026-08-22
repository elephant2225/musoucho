// 夢想帖 座標計算スクリプト（タスクD）
// 種別→エリア、地形→ゾーン、related→クラスタ、をもとに大まかな置き場所を決めたうえで、
// その中を「マンガのコマ」らしい帯（横長は縦に積む／縦長・正方形は横に並べる、上辺を揃える）で詰める。
import { readFileSync, writeFileSync } from 'fs'

const CANVAS = { w: 1350, h: 1450 }
const GUTTER = 8 // コマとコマの間の隙間(px)

// ── 種別エリアの中心 ──
const AREA = {
  護獣: { cx: 675, cy: 330 },
  科学: { cx: 1090, cy: 1000 },
  共生: { cx: 260, cy: 1000 },
  黒珀の森: { cx: 675, cy: 750 },
  未開拓地: { cx: 675, cy: 1150 },
}

// ── 地形ゾーン（エリア中心からの相対オフセット。未開拓地のみ絶対座標） ──
const TERRAIN_ZONE = {
  護獣: { 荒野: [-60, -40], 渓谷: [85, -60], 市街: [15, 80] },
  科学: { 市街: [-40, -60] },
  共生: { 遺跡: [-60, -40], 市街: [65, 60] },
  黒珀の森: { 森林: [-35, -30], 遺跡: [65, 50] },
  未開拓地: {
    荒野: { abs: [950, 650] },
    森林: { abs: [400, 620] },
    戦場: { abs: [980, 850] },
  },
}

const RIVER = [
  [700, 880], [680, 970], [740, 1060], [820, 1160],
  [860, 1260], [840, 1360], [860, 1430],
]
const SEA_POINTS = {
  '012': [1180, 1280],
  '008': [980, 1330],
}

function nearestRiverPoint(target) {
  let best = RIVER[0], bestD = Infinity
  for (const p of RIVER) {
    const d = Math.hypot(p[0] - target[0], p[1] - target[1])
    if (d < bestD) { bestD = d; best = p }
  }
  return best
}

function homeTarget(k) {
  const area = AREA[k.種別]
  const terrain = k.サブターム && k.サブターム.地形
  let pos
  if (terrain && TERRAIN_ZONE[k.種別] && TERRAIN_ZONE[k.種別][terrain]) {
    const z = TERRAIN_ZONE[k.種別][terrain]
    pos = Array.isArray(z) ? [area.cx + z[0], area.cy + z[1]] : z.abs.slice()
  } else if (terrain === '河川') {
    pos = nearestRiverPoint([area.cx, area.cy])
  } else if (terrain === '海') {
    pos = SEA_POINTS[k.id] || [area.cx, area.cy]
  } else {
    pos = [area.cx, area.cy]
  }
  const cross = k.サブターム && k.サブターム.越境傾向
  if (cross && AREA[cross]) {
    const target = AREA[cross]
    pos = [pos[0] + (target.cx - pos[0]) * 0.3, pos[1] + (target.cy - pos[1]) * 0.3]
  }
  return pos
}

// ── データ読み込み ──
const data = JSON.parse(readFileSync('komas.json', 'utf8'))
const komas = data.komas
const byId = Object.fromEntries(komas.map(k => [k.id, k]))

// ── クラスタリング ──
// 護獣・科学・共生・黒珀の森は「種別ひとつの塊」としてまとめて詰める（テリトリー内は帯でつながっているため）。
// ただし河川・海・戦場（未開拓地側）に流れたコマは別地点なので単独クラスタ。
// 未開拓地はゾーンごと（荒野／森林／戦場／河川／海）に分けて詰める。
const SPECIAL_TERRAIN = new Set(['河川', '海'])
function clusterKeyOf(k) {
  const terrain = k.サブターム && k.サブターム.地形
  if (k.種別 === '未開拓地') {
    return terrain ? `未開拓地-${terrain}` : '未開拓地-其他'
  }
  if (terrain === '戦場') return '未開拓地-戦場' // 戦場は未開拓地側の置き場所へ
  if (SPECIAL_TERRAIN.has(terrain)) return `${k.種別}-${terrain}-${k.id}` // 川・海は個別配置
  return k.種別 // 護獣/科学/共生/黒珀の森のテリトリー全体で1クラスタ
}

const clusters = new Map()
for (const k of komas) {
  const key = clusterKeyOf(k)
  if (!clusters.has(key)) clusters.set(key, [])
  clusters.get(key).push(k)
}

// クラスタの目標地点＝所属コマのhomeTargetの平均
function clusterAnchor(list) {
  let sx = 0, sy = 0
  for (const k of list) { const [x, y] = homeTarget(k); sx += x; sy += y }
  return [sx / list.length, sy / list.length]
}

// ── マンガのコマ風パッキング ──
// 横長(w>h)は縦に積んで帯にする。縦長・正方形(w<=h)は横に並べ、上辺を揃える。
function packCluster(list) {
  const wide = list.filter(k => k.w > k.h)
  const others = list.filter(k => k.w <= k.h)
  const placed = {}

  // 横長を縦に積む（帯）。左端0、上端0から。
  const colWidth = wide.length ? Math.max(...wide.map(k => k.w)) : 0
  let y = 0
  for (const k of wide) {
    placed[k.id] = { x: k.w / 2, y: y + k.h / 2 }
    y += k.h + GUTTER
  }

  // 縦長・正方形は帯の右側に、上辺(y=0)を揃えて並べる。幅が一定を超えたら折り返す。
  const startX = colWidth ? colWidth + GUTTER : 0
  const maxRowWidth = 260
  let curX = startX, curY = 0, rowMaxH = 0
  for (const k of others) {
    if (curX > startX && (curX - startX + k.w) > maxRowWidth) {
      curX = startX
      curY += rowMaxH + GUTTER
      rowMaxH = 0
    }
    placed[k.id] = { x: curX + k.w / 2, y: curY + k.h / 2 }
    curX += k.w + GUTTER
    rowMaxH = Math.max(rowMaxH, k.h)
  }

  let maxX = 0, maxY = 0
  for (const k of list) {
    const p = placed[k.id]
    maxX = Math.max(maxX, p.x + k.w / 2)
    maxY = Math.max(maxY, p.y + k.h / 2)
  }
  return { placed, w: maxX, h: maxY }
}

// ── 各クラスタを組んで、アンカー位置を中心に配置 ──
const pos = {}
for (const [key, list] of clusters) {
  if (list.length === 1) {
    const k = list[0]
    const [tx, ty] = homeTarget(k)
    pos[k.id] = { x: tx, y: ty }
    continue
  }
  const { placed, w, h } = packCluster(list)
  const [ax, ay] = clusterAnchor(list)
  const offX = ax - w / 2, offY = ay - h / 2
  for (const k of list) {
    pos[k.id] = { x: offX + placed[k.id].x, y: offY + placed[k.id].y }
  }
}

// ── クラスタ同士が重なっていたら、クラスタ単位でまとめて押し出す ──
function clusterBBox(list) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const k of list) {
    const p = pos[k.id]
    minX = Math.min(minX, p.x - k.w / 2); maxX = Math.max(maxX, p.x + k.w / 2)
    minY = Math.min(minY, p.y - k.h / 2); maxY = Math.max(maxY, p.y + k.h / 2)
  }
  return { minX, minY, maxX, maxY }
}
const clusterList = [...clusters.values()]
for (let pass = 0; pass < 300; pass++) {
  let moved = false
  for (let i = 0; i < clusterList.length; i++) {
    for (let j = i + 1; j < clusterList.length; j++) {
      const A = clusterList[i], B = clusterList[j]
      const ba = clusterBBox(A), bb = clusterBBox(B)
      const overlapX = Math.min(ba.maxX, bb.maxX) - Math.max(ba.minX, bb.minX)
      const overlapY = Math.min(ba.maxY, bb.maxY) - Math.max(ba.minY, bb.minY)
      if (overlapX > 0 && overlapY > 0) {
        const push = 6
        if (overlapX < overlapY) {
          const dir = (ba.minX + ba.maxX) < (bb.minX + bb.maxX) ? -1 : 1
          for (const k of A) pos[k.id].x += dir * push
          for (const k of B) pos[k.id].x -= dir * push
        } else {
          const dir = (ba.minY + ba.maxY) < (bb.minY + bb.maxY) ? -1 : 1
          for (const k of A) pos[k.id].y += dir * push
          for (const k of B) pos[k.id].y -= dir * push
        }
        moved = true
      }
    }
  }
  if (!moved) break
}

// ── グリッド自体にマージンを組み込む（08.png参照：列＋細いガター列の一体グリッド） ──
// 単位セル50px＋マージン8px＝ピッチ58px。「クラスタの塊」単位でこのグリッドに揃える。
// コマ1つ1つを個別にスナップすると、パッキングで作った厳密な8px隙間が崩れてしまうため、
// 塊ごと平行移動することで内部の隙間（8px、コマの見かけサイズも）は完全にそのまま保つ。
const UNIT = 50, MARGIN = 8, PITCH = UNIT + MARGIN
function snapEdge(v) { return Math.round(v / PITCH) * PITCH }

for (const list of clusterList) {
  const bb = clusterBBox(list)
  const dx = snapEdge(bb.minX) - bb.minX
  const dy = snapEdge(bb.minY) - bb.minY
  for (const k of list) { pos[k.id].x += dx; pos[k.id].y += dy }
}

// グリッド整列で塊同士がわずかに重なったら、塊単位で再度押し出す（内部の隙間は崩さない）
for (let pass = 0; pass < 300; pass++) {
  let moved = false
  for (let i = 0; i < clusterList.length; i++) {
    for (let j = i + 1; j < clusterList.length; j++) {
      const A = clusterList[i], B = clusterList[j]
      const ba = clusterBBox(A), bb2 = clusterBBox(B)
      const overlapX = Math.min(ba.maxX, bb2.maxX) - Math.max(ba.minX, bb2.minX)
      const overlapY = Math.min(ba.maxY, bb2.maxY) - Math.max(ba.minY, bb2.minY)
      if (overlapX > 0 && overlapY > 0) {
        if (overlapX < overlapY) {
          const dir = (ba.minX + ba.maxX) < (bb2.minX + bb2.maxX) ? -1 : 1
          for (const k of A) pos[k.id].x += dir * PITCH
          for (const k of B) pos[k.id].x -= dir * PITCH
        } else {
          const dir = (ba.minY + ba.maxY) < (bb2.minY + bb2.maxY) ? -1 : 1
          for (const k of A) pos[k.id].y += dir * PITCH
          for (const k of B) pos[k.id].y -= dir * PITCH
        }
        moved = true
      }
    }
  }
  if (!moved) break
}

// ── キャンバス内に収める ──
for (const k of komas) {
  const p = pos[k.id]
  const hw = k.w / 2, hh = k.h / 2
  p.x = Math.min(CANVAS.w - MARGIN - hw, Math.max(MARGIN + hw, p.x))
  p.y = Math.min(CANVAS.h - MARGIN - hh, Math.max(MARGIN + hh, p.y))
}

// ── 出力（プレビューのみ。komas.jsonはまだ書き換えない） ──
const result = komas.map(k => ({
  id: k.id, title: k.title, 種別: k.種別,
  地形: (k.サブターム && k.サブターム.地形) || null,
  越境傾向: (k.サブターム && k.サブターム.越境傾向) || null,
  w: k.w, h: k.h,
  old_x: k.x, old_y: k.y,
  x: Math.round(pos[k.id].x), y: Math.round(pos[k.id].y),
}))
writeFileSync('layout_preview.json', JSON.stringify(result, null, 2), 'utf8')
console.log('layout_preview.json written (komas.json not modified yet)')
for (const r of result) {
  console.log(r.id, r.title, r.種別, r.地形 || '-', '→', r.x, r.y)
}
