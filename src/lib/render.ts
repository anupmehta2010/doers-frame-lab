import type { BuilderProfile, FocusPoint, RenderOptions } from '../types'
import { hashText } from './titles'

const THEMES = {
  field: {
    green: '#075c35', deep: '#062e21', yellow: '#fee101', cream: '#fff4cf',
    paper: '#f4e8bc', pink: '#f02b80', mint: '#74bd7b', white: '#fffdf5',
  },
  sunset: {
    green: '#07583a', deep: '#34251f', yellow: '#ffbf19', cream: '#fff0ce',
    paper: '#f6cfaa', pink: '#f02b80', mint: '#de785f', white: '#fff8e9',
  },
  night: {
    green: '#063f2b', deep: '#031d15', yellow: '#dfff20', cream: '#fff2c9',
    paper: '#dce8cf', pink: '#ff3d92', mint: '#438b68', white: '#f9f7df',
  },
}

const C = { ...THEMES.field }

const mono = '"Victor Mono", ui-monospace, monospace'
const display = '"Imbue", Georgia, serif'

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number) {
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, radius: number, fill: string, stroke?: string, lineWidth = 1) {
  ctx.save()
  roundedRect(ctx, x, y, w, h, radius)
  ctx.fillStyle = fill
  ctx.fill()
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = lineWidth
    ctx.stroke()
  }
  ctx.restore()
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, startSize: number, family: string, weight = 700, minSize = 18) {
  let size = startSize
  do {
    ctx.font = `${weight} ${size}px ${family}`
    if (ctx.measureText(text).width <= maxWidth) break
    size -= 2
  } while (size > minSize)
  return size
}

function text(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, options: {
  size?: number
  family?: string
  weight?: number
  color?: string
  align?: CanvasTextAlign
  baseline?: CanvasTextBaseline
  maxWidth?: number
  tracking?: number
} = {}) {
  const {
    size = 32,
    family = mono,
    weight = 600,
    color = C.deep,
    align = 'left',
    baseline = 'alphabetic',
    maxWidth,
    tracking = 0,
  } = options
  ctx.save()
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = baseline
  ctx.font = `${weight} ${size}px ${family}`
  const output = value || '—'
  if (tracking && output.length > 1) {
    const widths = [...output].map((character) => ctx.measureText(character).width)
    const totalWidth = widths.reduce((sum, width) => sum + width, 0) + tracking * (output.length - 1)
    let cursor = align === 'center' ? x - totalWidth / 2 : align === 'right' ? x - totalWidth : x
    for (let i = 0; i < output.length; i++) {
      ctx.fillText(output[i], cursor, y)
      cursor += widths[i] + tracking
    }
  } else if (maxWidth) {
    ctx.fillText(output, x, y, maxWidth)
  } else {
    ctx.fillText(output, x, y)
  }
  ctx.restore()
}

interface FramingPreset {
  targetY?: number
  desiredFaceRatio?: number
  maxZoom?: number
  filter?: string
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement,
  focus: FocusPoint,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 0,
  framing: FramingPreset = {},
) {
  const iw = image.naturalWidth
  const ih = image.naturalHeight
  const baseScale = Math.max(w / iw, h / ih)
  let zoom = 1

  if (focus.source === 'face' && focus.box) {
    const faceCount = focus.faceCount ?? 1
    const desiredFaceRatio = faceCount > 1
      ? Math.max(0.52, framing.desiredFaceRatio ?? 0.36)
      : framing.desiredFaceRatio ?? 0.36
    const renderedFaceHeight = focus.box.height * ih * baseScale
    const desiredFaceHeight = h * desiredFaceRatio
    const proposedZoom = desiredFaceHeight / Math.max(1, renderedFaceHeight)
    const maxZoom = faceCount > 1
      ? Math.min(1.2, framing.maxZoom ?? 1.5)
      : framing.maxZoom ?? 1.5

    // Never zoom so far that the detected face group can no longer fit in frame.
    const baseSourceWidth = w / baseScale
    const baseSourceHeight = h / baseScale
    const fitX = baseSourceWidth / Math.max(1, focus.box.width * iw * 1.18)
    const fitY = baseSourceHeight / Math.max(1, focus.box.height * ih * 1.35)
    zoom = Math.max(1, Math.min(proposedZoom, maxZoom, fitX, fitY))
  }

  const scale = baseScale * zoom
  const sw = w / scale
  const sh = h / scale
  const targetY = focus.faceCount && focus.faceCount > 1
    ? 0.44
    : framing.targetY ?? (focus.source === 'face' ? 0.37 : 0.44)
  const sx = Math.max(0, Math.min(iw - sw, focus.x * iw - sw * 0.5))
  const sy = Math.max(0, Math.min(ih - sh, focus.y * ih - sh * targetY))
  ctx.save()
  if (radius) {
    roundedRect(ctx, x, y, w, h, radius)
    ctx.clip()
  }
  ctx.filter = framing.filter ?? 'none'
  ctx.drawImage(image, sx, sy, sw, sh, x, y, w, h)
  ctx.restore()
}

function drawPhotoOrPlaceholder(ctx: CanvasRenderingContext2D, profile: BuilderProfile, x: number, y: number, w: number, h: number, radius = 0, framing: FramingPreset = {}) {
  if (profile.photo) {
    const enhancement = profile.photo.enhancement
    const autoFilter = `brightness(${enhancement.brightness}) contrast(${enhancement.contrast}) saturate(${enhancement.saturation})`
    drawCover(ctx, profile.photo.image, profile.photo.focus, x, y, w, h, radius, { ...framing, filter: autoFilter })
    return
  }

  ctx.save()
  if (radius) {
    roundedRect(ctx, x, y, w, h, radius)
    ctx.clip()
  }
  const gradient = ctx.createLinearGradient(x, y, x + w, y + h)
  gradient.addColorStop(0, C.mint)
  gradient.addColorStop(1, C.green)
  ctx.fillStyle = gradient
  ctx.fillRect(x, y, w, h)
  ctx.globalAlpha = 0.24
  ctx.strokeStyle = C.cream
  ctx.lineWidth = Math.max(4, w * 0.012)
  for (let i = -h; i < w + h; i += Math.max(55, w * 0.14)) {
    ctx.beginPath()
    ctx.moveTo(x + i, y + h)
    ctx.lineTo(x + i + h, y)
    ctx.stroke()
  }
  ctx.globalAlpha = 1
  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || 'D'
  const size = Math.min(w, h) * 0.29
  ctx.font = `800 ${size}px ${display}`
  ctx.fillStyle = C.yellow
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(initials, x + w / 2, y + h / 2)
  ctx.restore()
}

function drawPaperTexture(ctx: CanvasRenderingContext2D, width: number, height: number, seed = 27) {
  ctx.save()
  let state = seed
  const random = () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let i = 0; i < width * height / 1700; i++) {
    const alpha = 0.018 + random() * 0.03
    ctx.fillStyle = random() > 0.5 ? `rgba(6,46,33,${alpha})` : `rgba(255,255,255,${alpha})`
    const size = 1 + random() * 2.2
    ctx.fillRect(random() * width, random() * height, size, size)
  }
  ctx.globalAlpha = 0.07
  ctx.strokeStyle = C.deep
  ctx.lineWidth = 1
  for (let y = 14; y < height; y += 23) {
    ctx.beginPath()
    ctx.moveTo(0, y + Math.sin(y) * 1.3)
    ctx.lineTo(width, y)
    ctx.stroke()
  }
  ctx.restore()
}

function drawWaves(ctx: CanvasRenderingContext2D, x: number, y: number, width: number, color: string, lineWidth = 6, rows = 2) {
  ctx.save()
  ctx.strokeStyle = color
  ctx.lineWidth = lineWidth
  ctx.lineCap = 'round'
  for (let row = 0; row < rows; row++) {
    ctx.beginPath()
    const rowY = y + row * lineWidth * 2.6
    ctx.moveTo(x, rowY)
    for (let step = 0; step < 8; step++) {
      const sx = x + (width / 8) * step
      const ex = sx + width / 8
      ctx.quadraticCurveTo(sx + width / 16, rowY + (step % 2 === 0 ? -10 : 10), ex, rowY)
    }
    ctx.stroke()
  }
  ctx.restore()
}

function drawSun(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, fill = C.yellow, stroke = C.deep) {
  ctx.save()
  ctx.fillStyle = fill
  ctx.strokeStyle = stroke
  ctx.lineWidth = Math.max(3, radius * 0.045)
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  for (let i = 0; i < 12; i++) {
    const angle = (Math.PI * 2 * i) / 12
    ctx.beginPath()
    ctx.moveTo(cx + Math.cos(angle) * radius * 1.2, cy + Math.sin(angle) * radius * 1.2)
    ctx.lineTo(cx + Math.cos(angle) * radius * 1.53, cy + Math.sin(angle) * radius * 1.53)
    ctx.stroke()
  }
  ctx.restore()
}

function drawPalm(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1, color = C.deep) {
  ctx.save()
  ctx.translate(x, y)
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = 7 * scale
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(0, 80 * scale)
  ctx.quadraticCurveTo(-10 * scale, 24 * scale, 4 * scale, 0)
  ctx.stroke()
  for (let i = 0; i < 7; i++) {
    const angle = -Math.PI * 0.92 + i * Math.PI * 0.30
    ctx.save()
    ctx.rotate(angle)
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.quadraticCurveTo(26 * scale, -12 * scale, 58 * scale, 0)
    ctx.quadraticCurveTo(27 * scale, 8 * scale, 0, 0)
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, color: string) {
  ctx.save()
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const r = i % 2 ? radius * 0.28 : radius
    const angle = -Math.PI / 2 + (i * Math.PI) / 4
    const x = cx + Math.cos(angle) * r
    const y = cy + Math.sin(angle) * r
    if (i === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

function drawBarcode(ctx: CanvasRenderingContext2D, value: string, x: number, y: number, width: number, height: number, color = C.deep) {
  const hash = hashText(value)
  ctx.save()
  ctx.fillStyle = color
  let cursor = x
  let state = hash
  while (cursor < x + width) {
    state = (state * 1103515245 + 12345) >>> 0
    const bar = 2 + (state % 5)
    if (state & 1) ctx.fillRect(cursor, y, bar, height)
    cursor += bar + 2 + ((state >> 4) % 3)
  }
  ctx.restore()
}

function drawFieldLabel(ctx: CanvasRenderingContext2D, label: string, value: string, x: number, y: number, width: number, accent = C.green) {
  text(ctx, label.toUpperCase(), x, y, { size: 15, color: accent, tracking: 2.2, weight: 700 })
  const size = fitText(ctx, value.toUpperCase(), width, 29, mono, 700, 17)
  text(ctx, value.toUpperCase(), x, y + 38, { size, color: C.deep, weight: 700, maxWidth: width })
  ctx.save()
  ctx.strokeStyle = C.deep
  ctx.globalAlpha = 0.28
  ctx.setLineDash([6, 6])
  ctx.beginPath()
  ctx.moveTo(x, y + 53)
  ctx.lineTo(x + width, y + 53)
  ctx.stroke()
  ctx.restore()
}

function renderId(canvas: HTMLCanvasElement, options: RenderOptions) {
  canvas.width = 1080
  canvas.height = 1350
  const ctx = canvas.getContext('2d')!
  const profile = options.profiles[options.activeIndex]

  ctx.fillStyle = C.paper
  ctx.fillRect(0, 0, 1080, 1350)
  drawPaperTexture(ctx, 1080, 1350, hashText(profile.name))

  ctx.fillStyle = C.green
  ctx.fillRect(0, 0, 1080, 176)
  ctx.fillStyle = C.yellow
  ctx.fillRect(0, 176, 1080, 15)

  text(ctx, 'HACKER HOUSE', 52, 112, { size: 85, family: display, weight: 800, color: C.cream, tracking: -1 })
  text(ctx, 'GOA / 2026', 1020, 55, { size: 18, color: C.yellow, align: 'right', tracking: 2.4, weight: 700 })
  text(ctx, 'BUILDER FIELD PASS', 1020, 100, { size: 19, color: C.cream, align: 'right', tracking: 1.8 })
  drawStar(ctx, 1013, 142, 13, C.pink)

  fillRound(ctx, 48, 226, 612, 690, 26, C.yellow, C.deep, 5)
  drawPhotoOrPlaceholder(ctx, profile, 66, 244, 576, 654, 14, { targetY: 0.37, desiredFaceRatio: 0.36, maxZoom: 1.55 })

  ctx.save()
  ctx.translate(610, 864)
  ctx.rotate(-0.055)
  fillRound(ctx, -160, -51, 320, 92, 7, C.pink, C.deep, 4)
  text(ctx, 'PHOTO: LOCKED IN', 0, 2, { size: 20, color: C.cream, align: 'center', baseline: 'middle', tracking: 1.4, weight: 700 })
  ctx.restore()

  text(ctx, 'FIELD / 01', 707, 243, { size: 16, color: C.green, tracking: 2 })
  text(ctx, 'BUILD', 707, 315, { size: 69, family: display, weight: 800, color: C.deep })
  text(ctx, 'SHIP', 707, 372, { size: 69, family: display, weight: 800, color: C.deep })
  text(ctx, 'REPEAT.', 707, 429, { size: 69, family: display, weight: 800, color: C.deep })
  drawWaves(ctx, 708, 462, 285, C.pink, 5, 1)

  drawFieldLabel(ctx, 'Team', options.teamName, 707, 525, 300)
  drawFieldLabel(ctx, 'Builder class', profile.title, 707, 616, 300, C.pink)
  drawFieldLabel(ctx, 'Based in', profile.location || 'GOA BOUND', 707, 707, 300)

  fillRound(ctx, 707, 810, 300, 102, 12, C.green, C.deep, 3)
  text(ctx, 'STATUS', 729, 843, { size: 13, color: C.yellow, tracking: 2 })
  text(ctx, 'READY TO SHIP', 729, 884, { size: 24, color: C.cream, weight: 700 })

  text(ctx, 'BUILDER', 52, 995, { size: 16, color: C.green, tracking: 3 })
  const nameSize = fitText(ctx, profile.name.toUpperCase(), 970, 92, display, 800, 52)
  text(ctx, profile.name.toUpperCase(), 52, 1084, { size: nameSize, family: display, weight: 800, color: C.deep, maxWidth: 970 })

  ctx.fillStyle = C.deep
  ctx.fillRect(52, 1110, 976, 4)
  drawFieldLabel(ctx, 'Handle', profile.handle, 52, 1154, 290, C.pink)
  drawFieldLabel(ctx, 'Stack / role', profile.stack, 385, 1154, 355)

  const proofLabel = profile.proof.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').slice(0, 30) || options.serial
  text(ctx, 'PROOF / PASS ID', 790, 1154, { size: 12, color: C.green, tracking: 1.4 })
  text(ctx, proofLabel, 1028, 1183, { size: 14, color: C.deep, align: 'right', weight: 700, maxWidth: 238 })
  drawBarcode(ctx, `${options.serial}:${profile.proof}`, 790, 1201, 238, 30)

  ctx.fillStyle = C.green
  ctx.fillRect(0, 1272, 1080, 78)
  text(ctx, 'GOA, INDIA  ·  28—31 OCT 2026', 52, 1321, { size: 18, color: C.cream, tracking: 1.3 })
  text(ctx, '2:47 PM STUDIO', 1028, 1321, { size: 16, color: C.yellow, align: 'right', tracking: 1.5 })

  drawPalm(ctx, 1002, 260, 0.65, C.green)
}

function renderPfp(canvas: HTMLCanvasElement, options: RenderOptions) {
  canvas.width = 1080
  canvas.height = 1080
  const ctx = canvas.getContext('2d')!
  const profile = options.profiles[options.activeIndex]

  ctx.fillStyle = C.mint
  ctx.fillRect(0, 0, 1080, 1080)
  drawPhotoOrPlaceholder(ctx, profile, 0, 0, 1080, 1080, 0, { targetY: 0.33, desiredFaceRatio: 0.31, maxZoom: 1.42 })

  const shade = ctx.createLinearGradient(0, 410, 0, 1080)
  shade.addColorStop(0, 'rgba(6,46,33,0)')
  shade.addColorStop(0.54, 'rgba(6,46,33,0.12)')
  shade.addColorStop(0.76, 'rgba(6,46,33,0.93)')
  shade.addColorStop(1, C.deep)
  ctx.fillStyle = shade
  ctx.fillRect(0, 0, 1080, 1080)

  ctx.strokeStyle = C.cream
  ctx.lineWidth = 34
  ctx.strokeRect(17, 17, 1046, 1046)
  ctx.strokeStyle = C.green
  ctx.lineWidth = 24
  ctx.strokeRect(48, 48, 984, 984)
  ctx.strokeStyle = C.yellow
  ctx.lineWidth = 8
  ctx.strokeRect(72, 72, 936, 936)

  fillRound(ctx, 83, 76, 385, 62, 4, C.yellow, C.deep, 3)
  text(ctx, 'HH GOA 2026 / BUILDER', 276, 108, { size: 17, align: 'center', baseline: 'middle', color: C.deep, tracking: 1.5, weight: 700 })

  drawSun(ctx, 910, 150, 58, C.yellow, C.deep)
  drawPalm(ctx, 121, 166, 0.82, C.yellow)
  drawStar(ctx, 781, 148, 18, C.pink)

  text(ctx, 'FRAME', 83, 768, { size: 23, color: C.yellow, tracking: 4, weight: 700 })
  text(ctx, 'IN GOA', 83, 839, { size: 71, family: display, weight: 800, color: C.cream, tracking: 1 })

  const nameSize = fitText(ctx, profile.name.toUpperCase(), 740, 58, mono, 700, 32)
  text(ctx, profile.name.toUpperCase(), 83, 915, { size: nameSize, color: C.cream, weight: 700, maxWidth: 740 })
  text(ctx, `${profile.handle}  /  ${options.teamName.toUpperCase()}`, 83, 960, { size: 20, color: C.yellow, weight: 700, tracking: 0.7, maxWidth: 740 })

  ctx.save()
  ctx.translate(918, 873)
  ctx.rotate(-0.11)
  fillRound(ctx, -90, -55, 180, 110, 55, C.pink, C.cream, 5)
  text(ctx, 'SHIP', 0, -10, { size: 28, color: C.cream, align: 'center', baseline: 'middle', weight: 700 })
  text(ctx, 'MODE', 0, 24, { size: 19, color: C.yellow, align: 'center', baseline: 'middle', tracking: 2 })
  ctx.restore()

  drawWaves(ctx, 83, 1017, 584, C.pink, 5, 1)
  text(ctx, '#FRAMEINGOA', 997, 1017, { size: 15, align: 'right', color: C.cream, tracking: 1.5 })
}

function renderCrew(canvas: HTMLCanvasElement, options: RenderOptions) {
  canvas.width = 1600
  canvas.height = 900
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = C.green
  ctx.fillRect(0, 0, 1600, 900)
  drawPaperTexture(ctx, 1600, 900, hashText(options.teamName))

  drawSun(ctx, 1450, 105, 78, C.yellow, C.deep)
  drawStar(ctx, 1317, 92, 18, C.pink)
  const crew = options.profiles.slice(0, 3)
  const builderCount = crew.length
  text(ctx, 'HH GOA / 2026 / FIELD UNIT', 58, 68, { size: 17, color: C.yellow, tracking: 2.4, weight: 700 })
  text(ctx, `${builderCount} BUILDER${builderCount === 1 ? '' : 'S'}.`, 58, 144, { size: 73, family: display, weight: 800, color: C.cream })
  text(ctx, 'ONE RHYTHM.', builderCount === 3 ? 470 : builderCount === 2 ? 440 : 400, 144, { size: 73, family: display, weight: 800, color: C.yellow })
  drawWaves(ctx, 1020, 128, 260, C.pink, 5, 1)

  const accents = [C.yellow, C.pink, C.cream]
  const cardW = builderCount === 1 ? 560 : builderCount === 2 ? 520 : 460
  const cardGap = 52
  const totalCardsWidth = builderCount * cardW + Math.max(0, builderCount - 1) * cardGap
  const startX = (1600 - totalCardsWidth) / 2
  crew.forEach((profile, index) => {
    const x = startX + index * (cardW + cardGap)
    const accent = accents[index]
    ctx.save()
    ctx.shadowColor = 'rgba(6,46,33,0.32)'
    ctx.shadowBlur = 0
    ctx.shadowOffsetX = 11
    ctx.shadowOffsetY = 11
    fillRound(ctx, x, 205, cardW, 505, 18, C.paper, C.deep, 5)
    ctx.restore()

    ctx.fillStyle = accent
    ctx.fillRect(x + 15, 220, cardW - 30, 18)
    drawPhotoOrPlaceholder(ctx, profile, x + 28, 258, cardW - 56, 282, 10, { targetY: 0.38, desiredFaceRatio: 0.4, maxZoom: 1.6 })

    const nameSize = fitText(ctx, profile.name.toUpperCase(), cardW - 56, 43, display, 800, 28)
    text(ctx, profile.name.toUpperCase(), x + 28, 590, { size: nameSize, family: display, weight: 800, color: C.deep, maxWidth: cardW - 56 })
    text(ctx, profile.handle, x + 29, 624, { size: 16, color: index === 1 ? C.pink : C.green, tracking: 0.5, weight: 700 })
    text(ctx, profile.stack.toUpperCase(), x + 29, 660, { size: 15, color: C.deep, maxWidth: cardW - 58, weight: 700 })
    text(ctx, (profile.location || 'GOA BOUND').toUpperCase(), x + 29, 689, { size: 12, color: C.green, maxWidth: cardW - 58, tracking: 0.8, weight: 700 })

    fillRound(ctx, x + cardW - 104, 558, 74, 74, 37, accent, C.deep, 3)
    text(ctx, `0${index + 1}`, x + cardW - 67, 596, { size: 20, align: 'center', baseline: 'middle', color: C.deep, weight: 700 })
  })

  text(ctx, 'TEAM', 58, 782, { size: 16, color: C.yellow, tracking: 3 })
  const teamSize = fitText(ctx, options.teamName.toUpperCase(), 730, 89, display, 800, 54)
  text(ctx, options.teamName.toUpperCase(), 58, 861, { size: teamSize, family: display, color: C.cream, weight: 800, maxWidth: 730 })

  fillRound(ctx, 948, 752, 594, 95, 8, C.yellow, C.deep, 4)
  text(ctx, 'BUILD TOGETHER / SHIP FOR REAL', 1245, 799, { size: 21, align: 'center', baseline: 'middle', color: C.deep, tracking: 1.2, weight: 700 })
  text(ctx, 'GOA, INDIA  ·  28—31 OCT 2026', 1542, 877, { size: 15, align: 'right', color: C.cream, tracking: 1.3 })

  drawPalm(ctx, 894, 774, 0.8, C.pink)
}

export function renderFrame(canvas: HTMLCanvasElement, options: RenderOptions) {
  Object.assign(C, THEMES[options.theme] ?? THEMES.field)
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not supported in this browser.')
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'

  if (options.format === 'id') renderId(canvas, options)
  else if (options.format === 'pfp') renderPfp(canvas, options)
  else renderCrew(canvas, options)
}
