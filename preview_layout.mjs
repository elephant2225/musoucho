// タスクD結果を可視化するプレビュー（komas.jsonはまだ変更しない）
import { readFileSync, writeFileSync } from 'fs'

const CANVAS = { w: 1350, h: 1450 }
const COLOR = {
  護獣: '#D98A3D', 科学: '#5C3A6E', 共生: '#4F7A4A',
  黒珀の森: '#6B4A24', 雑: '#A9A69A',
}

const layout = JSON.parse(readFileSync('layout_preview.json', 'utf8'))
const data = JSON.parse(readFileSync('komas.json', 'utf8'))
const komas = data.komas
const byId = Object.fromEntries(layout.map(k => [k.id, k]))

let lines = ''
for (const k of komas) {
  const a = byId[k.id]
  for (const r of k.related || []) {
    const b = byId[r]
    if (!b) continue
    if (k.id < r) {
      lines += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#F0EAD8" stroke-opacity="0.25" stroke-width="1.5"/>\n`
    }
  }
}

let boxes = ''
for (const r of layout) {
  const c = COLOR[r.種別] || '#888'
  boxes += `
    <g>
      <rect x="${r.x - r.w / 2}" y="${r.y - r.h / 2}" width="${r.w}" height="${r.h}" fill="${c}" fill-opacity="0.55" stroke="#C8A86E" stroke-opacity="0.8" stroke-width="1.5"/>
      <text x="${r.x}" y="${r.y - r.h / 2 - 6}" font-size="14" fill="#F0EAD8" text-anchor="middle" font-family="sans-serif">${r.id}</text>
      <text x="${r.x}" y="${r.y + 4}" font-size="11" fill="#0a0a0a" text-anchor="middle" font-family="sans-serif">${r.title || ''}</text>
    </g>`
}

const legend = Object.entries(COLOR).map(([k, c], i) =>
  `<rect x="20" y="${20 + i * 26}" width="18" height="18" fill="${c}"/><text x="44" y="${34 + i * 26}" font-size="16" fill="#F0EAD8" font-family="sans-serif">${k}</text>`
).join('\n')

const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg width="${CANVAS.w}" height="${CANVAS.h}" viewBox="0 0 ${CANVAS.w} ${CANVAS.h}" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="0" width="${CANVAS.w}" height="${CANVAS.h}" fill="#0a0a0a"/>
  <g id="grid">
    ${Array.from({length: Math.ceil(CANVAS.w/50)+1}, (_,i)=>`<line x1="${i*50}" y1="0" x2="${i*50}" y2="${CANVAS.h}" stroke="#F0EAD8" stroke-opacity="0.04"/>`).join('')}
    ${Array.from({length: Math.ceil(CANVAS.h/50)+1}, (_,i)=>`<line x1="0" y1="${i*50}" x2="${CANVAS.w}" y2="${i*50}" stroke="#F0EAD8" stroke-opacity="0.04"/>`).join('')}
  </g>
  <g id="connections">${lines}</g>
  <g id="komas">${boxes}</g>
  <g id="legend">${legend}</g>
</svg>
`
writeFileSync('layout_preview.svg', svg, 'utf8')
console.log('layout_preview.svg written')
