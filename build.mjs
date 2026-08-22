// index.html をデータ分離版に書き換えるスクリプト
import { readFileSync, writeFileSync } from 'fs'

const lines = readFileSync('index.html', 'utf8').split('\n')

// 画像の拡張子マッピング（extract.mjs で確認済み）
const imgExts = {
  '001':'png','002':'jpg','003':'png','004':'png','005':'png',
  '006':'png','007':'png','008':'png','009':'jpg'
}

const imgPathFn = `
function imgPath(id) {
  const exts = ${JSON.stringify(imgExts)};
  return 'images/' + id + '.' + (exts[id] || 'png');
}`

let out = []
let skip = false
let inScript = false
let renderingStarted = false
let wrapperOpened = false

for (let i = 0; i < lines.length; i++) {
  const line = lines[i]

  // スキップ区間の制御
  if (line.startsWith('const imageSrcs = {')) { skip = true; continue }
  if (line.startsWith('const komas = ['))     { skip = true; continue }
  if (skip && (line === '};' || line === '];')) { skip = false; continue }
  if (skip) continue

  // 単行で削除するデータ宣言
  if (line.startsWith('const balloonOffsets =') ||
      line.startsWith('const balloonTexts =')   ||
      line.startsWith('const connections ='))    { continue }

  // <script> タグ検出
  if (line.trim() === '<script>') {
    inScript = true
    out.push('<script>')
    // fetch ラッパーとヘルパー関数を挿入
    out.push(imgPathFn)
    out.push(`fetch('komas.json')`)
    out.push(`  .then(r => r.json())`)
    out.push(`  .then(({komas, balloonOffsets, balloonTexts, connections}) => {`)
    wrapperOpened = true
    continue
  }

  // </script> の前に fetch クロージャを閉じる
  if (inScript && line.trim() === '</script>') {
    if (wrapperOpened) { out.push('  })') }
    out.push('</script>')
    continue
  }

  // imageSrcs 参照を置換
  let l = line
  if (inScript) {
    // imageSrcs['balloon'] → 'images/balloon.png'
    l = l.replace(/imageSrcs\['balloon'\]/g, "'images/balloon.png'")
    // imageSrcs[k.id] の存在チェック → 常にtrueとして扱う
    l = l.replace(/if \(imageSrcs\[k\.id\]\) \{/g,
      `if (true) {  // 常に画像あり`)
    l = l.replace(/if\(imageSrcs\[k\.id\]\)/g, 'if(true)')
    // imageSrcs[k.id] → imgPath(k.id)
    l = l.replace(/imageSrcs\[k\.id\]/g, 'imgPath(k.id)')
  }

  out.push(l)
}

const result = out.join('\n')
writeFileSync('index.html', result, 'utf8')
console.log(`Done. Lines: ${lines.length} → ${out.length}`)
console.log(`File size: ${(Buffer.byteLength(result) / 1024).toFixed(0)} KB`)
