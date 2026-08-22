// 同じ帯（縦に積む横長コマ群）の左右端をそろえるため、幅を統一する。
// 統一後の幅にあわせて、各コマの高さを実画像の縦横比から再計算する。
import { readFileSync, writeFileSync } from 'fs'

const data = JSON.parse(readFileSync('komas.json', 'utf8'))
const aspects = JSON.parse(readFileSync('_aspects.json', 'utf8'))
const komas = data.komas

const SPECIAL_TERRAIN = new Set(['河川', '海'])
function clusterKeyOf(k) {
  const terrain = k.サブターム && k.サブターム.地形
  if (k.種別 === '未開拓地') return terrain ? `未開拓地-${terrain}` : '未開拓地-其他'
  if (terrain === '戦場') return '未開拓地-戦場'
  if (SPECIAL_TERRAIN.has(terrain)) return `${k.種別}-${terrain}-${k.id}`
  return k.種別
}

const clusters = new Map()
for (const k of komas) {
  const key = clusterKeyOf(k)
  if (!clusters.has(key)) clusters.set(key, [])
  clusters.get(key).push(k)
}

for (const [key, list] of clusters) {
  const wide = list.filter(k => k.w > k.h)
  if (wide.length < 2) continue
  // 最頻値（同数なら最大）を採用
  const counts = new Map()
  for (const k of wide) counts.set(k.w, (counts.get(k.w) || 0) + 1)
  let target = wide[0].w
  let bestCount = 0
  for (const [w, c] of counts) {
    if (c > bestCount || (c === bestCount && w > target)) { target = w; bestCount = c }
  }
  for (const k of wide) {
    if (k.w === target) continue
    const oldW = k.w, oldH = k.h
    k.w = target
    k.h = Math.round(target / aspects[k.id])
    console.log(`${key}: ${k.id} ${oldW}x${oldH} -> ${k.w}x${k.h}`)
  }
}

writeFileSync('komas.json', JSON.stringify(data, null, 2), 'utf8')
console.log('widths normalized')
