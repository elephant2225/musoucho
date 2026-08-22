// musoucho.html から画像・データを分離するスクリプト
import { readFileSync, writeFileSync, mkdirSync } from 'fs'
import { join } from 'path'

const html = readFileSync('index.html', 'utf8')

// imageSrcs オブジェクトを抽出
const imgMatch = html.match(/const imageSrcs = \{([\s\S]*?)\};\s*\n/)
if (!imgMatch) { console.error('imageSrcs not found'); process.exit(1) }

// komas 配列を抽出
const komasMatch = html.match(/const komas = (\[[\s\S]*?\]);\s*\n/)
if (!komasMatch) { console.error('komas not found'); process.exit(1) }

// balloon/connections などを抽出
const balloonOffsetsMatch = html.match(/const balloonOffsets = (\{[^\n]+\})/)
const balloonTextsMatch   = html.match(/const balloonTexts = (\{[^\n]+\})/)
const connectionsMatch    = html.match(/const connections = (\[[\s\S]*?\]);\s*\n/)

// eval で JS オブジェクトをパース
const imageSrcs      = eval('(' + '{' + imgMatch[1] + '}' + ')')
const komas          = JSON.parse(komasMatch[1])
const balloonOffsets = JSON.parse(balloonOffsetsMatch[1])
const balloonTexts   = JSON.parse(balloonTextsMatch[1])
const connections    = JSON.parse(connectionsMatch[1])

// images/ ディレクトリ作成
mkdirSync('images', { recursive: true })

// 画像を保存
let saved = []
for (const [key, dataUrl] of Object.entries(imageSrcs)) {
  const m = dataUrl.match(/^data:image\/(\w+);base64,(.+)$/)
  if (!m) { console.warn(`skip: ${key}`); continue }
  const ext = m[1] === 'jpeg' ? 'jpg' : m[1]
  const fname = `${key}.${ext}`
  writeFileSync(join('images', fname), Buffer.from(m[2], 'base64'))
  saved.push({ key, fname })
  console.log(`saved: images/${fname}`)
}

// komas.json を生成
const data = { komas, balloonOffsets, balloonTexts, connections }
writeFileSync('komas.json', JSON.stringify(data, null, 2), 'utf8')
console.log('saved: komas.json')

// 各画像ファイル名のマッピングを表示（index.html 書き換え用）
console.log('\n--- image mapping ---')
for (const { key, fname } of saved) {
  console.log(`imageSrcs['${key}'] → images/${fname}`)
}
