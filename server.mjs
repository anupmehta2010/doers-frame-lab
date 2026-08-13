import express from 'express'
import { randomBytes } from 'node:crypto'
import { mkdir, readFile, readdir, stat, unlink, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const port = Number(process.env.PORT || 4173)
const isProduction = process.env.NODE_ENV === 'production'
const shareEnabled = process.env.ENABLE_SHARE_LINKS !== '0'
const shareDir = path.join(__dirname, 'data', 'shares')
const ttlMs = Number(process.env.SHARE_TTL_HOURS || 168) * 60 * 60 * 1000

await mkdir(shareDir, { recursive: true })
app.set('trust proxy', 1)
app.disable('x-powered-by')
app.use(express.json({ limit: '16mb' }))

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function requestOrigin(req) {
  return (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/$/, '')
}

function validId(value) {
  return typeof value === 'string' && /^[a-zA-Z0-9_-]{8,24}$/.test(value)
}

async function removeExpiredShares() {
  try {
    const names = await readdir(shareDir)
    const now = Date.now()
    await Promise.all(names.map(async (name) => {
      if (!/\.(png|json)$/.test(name)) return
      const full = path.join(shareDir, name)
      const fileStat = await stat(full)
      if (now - fileStat.mtimeMs > ttlMs) await unlink(full).catch(() => {})
    }))
  } catch (error) {
    console.warn('Share cleanup skipped:', error.message)
  }
}

await removeExpiredShares()
setInterval(removeExpiredShares, 60 * 60 * 1000).unref()

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'doers-frame-lab', shareLinks: shareEnabled })
})

app.post('/api/share', async (req, res) => {
  if (!shareEnabled) return res.status(503).json({ error: 'Share links are disabled.' })

  const { imageDataUrl, title, description, caption, format } = req.body || {}
  const match = typeof imageDataUrl === 'string'
    ? imageDataUrl.match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/)
    : null

  if (!match) return res.status(400).json({ error: 'A PNG image is required.' })

  const image = Buffer.from(match[1], 'base64')
  if (image.length < 100 || image.length > 12 * 1024 * 1024) {
    return res.status(413).json({ error: 'Image must be between 100 bytes and 12 MB.' })
  }

  const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  if (!image.subarray(0, 8).equals(pngSignature)) {
    return res.status(400).json({ error: 'Invalid PNG data.' })
  }

  const id = randomBytes(7).toString('base64url')
  const safeMeta = {
    title: String(title || 'HH Goa 2026 Builder Frame').slice(0, 100),
    description: String(description || 'Made with the DOERS HH Goa Frame Lab.').slice(0, 240),
    caption: String(caption || '').slice(0, 500),
    format: ['id', 'pfp', 'crew'].includes(format) ? format : 'id',
    createdAt: new Date().toISOString(),
  }

  await Promise.all([
    writeFile(path.join(shareDir, `${id}.png`), image),
    writeFile(path.join(shareDir, `${id}.json`), JSON.stringify(safeMeta)),
  ])

  const origin = requestOrigin(req)
  res.status(201).json({
    id,
    shareUrl: `${origin}/s/${id}`,
    imageUrl: `${origin}/api/share/${id}.png`,
    expiresInHours: ttlMs / 3_600_000,
  })
})

app.get('/api/share/:id.png', async (req, res) => {
  const id = req.params.id
  if (!validId(id)) return res.status(404).end()
  const imagePath = path.join(shareDir, `${id}.png`)
  if (!existsSync(imagePath)) return res.status(404).end()
  res.set({
    'Content-Type': 'image/png',
    'Cache-Control': 'public, max-age=604800, immutable',
    'X-Content-Type-Options': 'nosniff',
  })
  res.sendFile(imagePath)
})

app.get('/s/:id', async (req, res) => {
  const id = req.params.id
  if (!validId(id)) return res.status(404).send('Frame not found')

  try {
    const meta = JSON.parse(await readFile(path.join(shareDir, `${id}.json`), 'utf8'))
    if (!existsSync(path.join(shareDir, `${id}.png`))) throw new Error('missing image')

    const origin = requestOrigin(req)
    const pageUrl = `${origin}/s/${id}`
    const imageUrl = `${origin}/api/share/${id}.png`
    const title = escapeHtml(meta.title)
    const description = escapeHtml(meta.description)
    const caption = escapeHtml(meta.caption)
    const appUrl = `${origin}/`

    res.set('Cache-Control', 'public, max-age=300')
    res.type('html').send(`<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta property="og:type" content="website"><meta property="og:url" content="${pageUrl}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${description}">
<meta property="og:image" content="${imageUrl}"><meta property="og:image:secure_url" content="${imageUrl}">
<meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1600"><meta property="og:image:height" content="900">
<meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}"><meta name="twitter:image" content="${imageUrl}">
<meta name="theme-color" content="#075c35">
<style>@font-face{font-family:Victor;src:url('/brand/victor-mono-latin.woff2')}*{box-sizing:border-box}body{margin:0;background:#075c35;color:#082e1f;font-family:Victor,monospace;min-height:100vh;display:grid;place-items:center;padding:24px}.card{width:min(720px,100%);background:#fff6d5;border:2px solid #082e1f;box-shadow:10px 10px 0 #fee101;padding:18px}.kicker{font-size:12px;letter-spacing:.12em;text-transform:uppercase}.image{display:block;width:100%;max-height:70vh;object-fit:contain;background:#073e28;border:2px solid #082e1f;margin:14px 0}.actions{display:flex;gap:10px;flex-wrap:wrap}.button{display:inline-flex;min-height:46px;align-items:center;justify-content:center;padding:0 18px;border:2px solid #082e1f;background:#fee101;color:#082e1f;text-decoration:none;font-weight:700;box-shadow:4px 4px 0 #082e1f}.button.alt{background:#fff6d5}p{font-size:13px;line-height:1.6}</style>
</head><body><main class="card"><div class="kicker">DOERS / HH GOA FRAME LAB</div><img class="image" src="${imageUrl}" alt="${title}"><div class="actions"><a class="button" href="https://twitter.com/intent/tweet?text=${encodeURIComponent((meta.caption || '') + '\n\n@anupmehta2010 @lakshmi_m_16 @shlok467')}&url=${encodeURIComponent(pageUrl)}">Post on X</a><a class="button alt" href="${appUrl}">Make yours</a></div><p>${caption}</p></main></body></html>`)
  } catch {
    res.status(404).type('html').send('<!doctype html><title>Frame expired</title><p>This temporary frame has expired. <a href="/">Make a new one.</a></p>')
  }
})

if (isProduction) {
  const dist = path.join(__dirname, 'dist')
  app.use(express.static(dist, { maxAge: '1d', index: false }))
  app.get('*splat', (_req, res) => res.sendFile(path.join(dist, 'index.html')))
} else {
  const { createServer: createViteServer } = await import('vite')
  const vite = await createViteServer({
    server: { middlewareMode: true, host: '0.0.0.0', allowedHosts: true },
    appType: 'spa',
  })
  app.use(vite.middlewares)
}

app.use((error, _req, res, _next) => {
  console.error(error)
  res.status(500).json({ error: 'Something went wrong.' })
})

app.listen(port, '0.0.0.0', () => {
  console.log(`DOERS Frame Lab listening on http://0.0.0.0:${port} (${isProduction ? 'production' : 'development'})`)
})
