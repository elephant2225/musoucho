import sharp from 'sharp'
import { statSync, unlinkSync, renameSync, existsSync } from 'fs'

const ids = ['010','011','012','013','014','015','016','017','018','019','020','021']
const MAX_DIM = 1600

for (const id of ids) {
  const src = `images/${id}.png`
  const tmp = `images/${id}.tmp.png`
  if (existsSync(tmp)) unlinkSync(tmp)
  const before = statSync(src).size
  const meta = await sharp(src).metadata()
  const scale = Math.min(1, MAX_DIM / Math.max(meta.width, meta.height))
  const w = Math.round(meta.width * scale)
  const h = Math.round(meta.height * scale)

  await sharp(src)
    .resize(w, h)
    .png({ quality: 80, compressionLevel: 9, palette: true })
    .toFile(tmp)
  const after = statSync(tmp).size
  console.log(`${id}: ${meta.width}x${meta.height} ${(before/1024).toFixed(0)}KB -> ${w}x${h} ${(after/1024).toFixed(0)}KB`)
  unlinkSync(src)
  renameSync(tmp, src)
}
