import type { Detection, FaceDetector as MediaPipeFaceDetector } from '@mediapipe/tasks-vision'
import type { FocusPoint, PhotoAsset, SubjectBox } from '../types'

const HEIC_EXTENSIONS = /\.(heic|heif)$/i
const MAX_WORKING_EDGE = 2600
const DETECTION_EDGE = 720

let mediaPipeDetectorPromise: Promise<MediaPipeFaceDetector> | null = null

interface DetectedFace {
  box: SubjectBox
  score: number
  keypoints: Array<{ x: number; y: number; label?: string }>
}

interface OrientationCandidate {
  degrees: 0 | 90 | 180 | 270
  canvas: HTMLCanvasElement
  faces: DetectedFace[]
  score: number
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.decoding = 'async'
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('This image could not be decoded. Try a JPG or PNG.'))
    image.src = src
  })
}

function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/jpeg', quality = 0.95): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not prepare this photo.')), type, quality)
  })
}

async function normalizeFile(file: File): Promise<Blob> {
  const isHeic = /image\/(heic|heif)/i.test(file.type) || HEIC_EXTENSIONS.test(file.name)
  if (!isHeic) return file

  const { default: heic2any } = await import('heic2any')
  const result = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.95 })
  return Array.isArray(result) ? result[0] : result
}

function sourceCanvas(image: HTMLImageElement) {
  const scale = Math.min(1, MAX_WORKING_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#f4e8bc'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  return canvas
}

function rightAngleCanvas(source: HTMLCanvasElement, degrees: 0 | 90 | 180 | 270) {
  if (degrees === 0) return source
  const swapsSides = degrees === 90 || degrees === 270
  const canvas = document.createElement('canvas')
  canvas.width = swapsSides ? source.height : source.width
  canvas.height = swapsSides ? source.width : source.height
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#f4e8bc'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(degrees * Math.PI / 180)
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  return canvas
}

function detectionCanvas(source: HTMLCanvasElement) {
  const scale = Math.min(1, DETECTION_EDGE / Math.max(source.width, source.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(source.width * scale))
  canvas.height = Math.max(1, Math.round(source.height * scale))
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function getMediaPipeDetector() {
  if (!mediaPipeDetectorPromise) {
    mediaPipeDetectorPromise = (async () => {
      const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision')
      const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm')
      return FaceDetector.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: '/mediapipe/models/blaze_face_short_range.tflite',
          delegate: 'CPU',
        },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.44,
        minSuppressionThreshold: 0.3,
      })
    })().catch((error) => {
      mediaPipeDetectorPromise = null
      throw error
    })
  }
  return mediaPipeDetectorPromise
}

export function warmFaceDetection() {
  void getMediaPipeDetector().catch(() => {
    // Face detection remains an enhancement. Native/saliency fallbacks stay available.
  })
}

function normalizeDetections(detections: Detection[], width: number, height: number): DetectedFace[] {
  return detections.flatMap((detection) => {
    if (!detection.boundingBox) return []
    const box = detection.boundingBox
    const score = detection.categories[0]?.score ?? 0
    if (score < 0.35 || box.width < 8 || box.height < 8) return []
    return [{
      box: {
        x: Math.max(0, box.originX / width),
        y: Math.max(0, box.originY / height),
        width: Math.min(1, box.width / width),
        height: Math.min(1, box.height / height),
      },
      score,
      keypoints: detection.keypoints.map((point) => ({ x: point.x, y: point.y, label: point.label })),
    }]
  })
}

function rawEyeAngle(face: DetectedFace) {
  const labelledEyes = face.keypoints.filter((point) => point.label?.toLowerCase().includes('eye'))
  const eyes = labelledEyes.length >= 2 ? labelledEyes : face.keypoints.slice(0, 2)
  if (eyes.length < 2) return 0
  let angle = Math.atan2(eyes[1].y - eyes[0].y, eyes[1].x - eyes[0].x)
  while (angle > Math.PI / 2) angle -= Math.PI
  while (angle < -Math.PI / 2) angle += Math.PI
  return angle * 180 / Math.PI
}

function faceIoU(a: SubjectBox, b: SubjectBox) {
  const left = Math.max(a.x, b.x)
  const top = Math.max(a.y, b.y)
  const right = Math.min(a.x + a.width, b.x + b.width)
  const bottom = Math.min(a.y + a.height, b.y + b.height)
  const intersection = Math.max(0, right - left) * Math.max(0, bottom - top)
  const union = a.width * a.height + b.width * b.height - intersection
  return union > 0 ? intersection / union : 0
}

function dedupeFaces(faces: DetectedFace[]) {
  const sorted = [...faces].sort((a, b) => b.score - a.score)
  const kept: DetectedFace[] = []
  for (const face of sorted) {
    if (!kept.some((candidate) => faceIoU(face.box, candidate.box) > 0.34)) kept.push(face)
  }
  return kept.slice(0, 12)
}

function detectFacesMultiScale(detector: MediaPipeFaceDetector, source: HTMLCanvasElement) {
  const fullProbe = detectionCanvas(source)
  const fullResult = detector.detect(fullProbe)
  const faces = normalizeDetections(fullResult.detections, fullProbe.width, fullProbe.height)
  const ratio = source.width / source.height

  if (ratio > 1.08) {
    const size = source.height
    const starts = [0, (source.width - size) / 2, source.width - size]
    for (const startX of starts) {
      const tile = document.createElement('canvas')
      tile.width = Math.min(DETECTION_EDGE, size)
      tile.height = tile.width
      tile.getContext('2d')!.drawImage(source, startX, 0, size, size, 0, 0, tile.width, tile.height)
      const result = detector.detect(tile)
      const found = normalizeDetections(result.detections, tile.width, tile.height)
      for (const face of found) {
        faces.push({
          ...face,
          box: {
            x: (startX + face.box.x * size) / source.width,
            y: face.box.y,
            width: face.box.width * size / source.width,
            height: face.box.height,
          },
          keypoints: face.keypoints.map((point) => ({
            ...point,
            x: (startX + point.x * size) / source.width,
          })),
        })
      }
    }
  } else if (ratio < 0.92) {
    const size = source.width
    const starts = [0, (source.height - size) / 2, source.height - size]
    for (const startY of starts) {
      const tile = document.createElement('canvas')
      tile.width = Math.min(DETECTION_EDGE, size)
      tile.height = tile.width
      tile.getContext('2d')!.drawImage(source, 0, startY, size, size, 0, 0, tile.width, tile.height)
      const result = detector.detect(tile)
      const found = normalizeDetections(result.detections, tile.width, tile.height)
      for (const face of found) {
        faces.push({
          ...face,
          box: {
            x: face.box.x,
            y: (startY + face.box.y * size) / source.height,
            width: face.box.width,
            height: face.box.height * size / source.height,
          },
          keypoints: face.keypoints.map((point) => ({
            ...point,
            y: (startY + point.y * size) / source.height,
          })),
        })
      }
    }
  }

  return dedupeFaces(faces)
}

function orientationScore(faces: DetectedFace[]) {
  const visualSignal = faces.reduce((total, face) => {
    const area = Math.max(0.001, face.box.width * face.box.height)
    return total + face.score * (0.45 + Math.sqrt(area))
  }, 0) + Math.min(faces.length, 4) * 0.035
  const anchor = faces.reduce<DetectedFace | null>((winner, face) => {
    if (!winner) return face
    return face.score * face.box.width * face.box.height > winner.score * winner.box.width * winner.box.height ? face : winner
  }, null)
  const eyePenalty = anchor ? Math.min(0.82, Math.abs(rawEyeAngle(anchor)) / 90 * 0.9) : 0
  return visualSignal * (1 - eyePenalty)
}

async function detectBestOrientation(base: HTMLCanvasElement): Promise<OrientationCandidate | null> {
  const detector = await getMediaPipeDetector()
  const test = (degrees: 0 | 90 | 180 | 270): OrientationCandidate => {
    const oriented = rightAngleCanvas(base, degrees)
    const faces = detectFacesMultiScale(detector, oriented)
    return { degrees, canvas: oriented, faces, score: orientationScore(faces) }
  }

  const upright = test(0)
  const strongestUpright = Math.max(0, ...upright.faces.map((face) => face.score))
  const uprightAnchor = upright.faces.reduce<DetectedFace | null>((winner, face) => {
    if (!winner) return face
    return face.score * face.box.width * face.box.height > winner.score * winner.box.width * winner.box.height ? face : winner
  }, null)
  const uprightEyeAngle = uprightAnchor ? Math.abs(rawEyeAngle(uprightAnchor)) : 90
  if (upright.faces.length && strongestUpright >= 0.78 && uprightEyeAngle <= 18) return upright

  const candidates = [upright, test(90), test(270), test(180)]
  let best = candidates.reduce((winner, candidate) => candidate.score > winner.score ? candidate : winner)
  if (!best.faces.length) return upright

  const candidateEyeAngle = (candidate: OrientationCandidate) => {
    const anchor = candidate.faces.reduce<DetectedFace | null>((winner, face) => {
      if (!winner) return face
      return face.score * face.box.width * face.box.height > winner.score * winner.box.width * winner.box.height ? face : winner
    }, null)
    return anchor ? Math.abs(rawEyeAngle(anchor)) : 90
  }
  const straightest = candidates
    .filter((candidate) => candidate.faces.length)
    .reduce((winner, candidate) => candidateEyeAngle(candidate) < candidateEyeAngle(winner) ? candidate : winner)

  // Detection confidence can be inflated by a sideways false-positive. If one
  // viable candidate has a clearly straighter eye line, prefer that orientation.
  if (
    candidateEyeAngle(straightest) <= 12
    && candidateEyeAngle(best) - candidateEyeAngle(straightest) >= 4
    && straightest.score >= best.score * 0.62
  ) {
    best = straightest
  }

  // Preserve the original orientation unless a rotated candidate is meaningfully stronger.
  if (upright.faces.length && uprightEyeAngle <= 28 && upright.score >= best.score * 0.84) return upright
  return best
}

function normalizedEyeAngle(face: DetectedFace) {
  const degrees = rawEyeAngle(face)
  return Math.abs(degrees) >= 1.25 && Math.abs(degrees) <= 28 ? degrees : 0
}

function levelCanvas(source: HTMLCanvasElement, correctionDegrees: number) {
  if (Math.abs(correctionDegrees) < 0.1) return source
  const canvas = document.createElement('canvas')
  canvas.width = source.width
  canvas.height = source.height
  const ctx = canvas.getContext('2d')!

  // A soft edge-aware bed prevents blank triangles without aggressively zooming the subject.
  ctx.save()
  ctx.filter = `blur(${Math.max(18, Math.round(Math.min(source.width, source.height) * 0.025))}px) brightness(0.82) saturate(0.88)`
  ctx.drawImage(source, -36, -36, canvas.width + 72, canvas.height + 72)
  ctx.restore()

  const radians = correctionDegrees * Math.PI / 180
  const sin = Math.abs(Math.sin(radians))
  const cos = Math.abs(Math.cos(radians))
  const coverScale = Math.max(
    cos + (canvas.height / canvas.width) * sin,
    cos + (canvas.width / canvas.height) * sin,
  )
  const crispScale = Math.min(1.14, Math.max(1, coverScale))

  ctx.save()
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.rotate(radians)
  ctx.scale(crispScale, crispScale)
  ctx.drawImage(source, -source.width / 2, -source.height / 2)
  ctx.restore()
  return canvas
}

function focusFromFaces(faces: DetectedFace[]): FocusPoint | null {
  const reliable = faces.filter((face) => face.score >= 0.4)
  if (!reliable.length) return null

  const left = Math.max(0, Math.min(...reliable.map((face) => face.box.x)))
  const top = Math.max(0, Math.min(...reliable.map((face) => face.box.y)))
  const right = Math.min(1, Math.max(...reliable.map((face) => face.box.x + face.box.width)))
  const bottom = Math.min(1, Math.max(...reliable.map((face) => face.box.y + face.box.height)))
  const box = { x: left, y: top, width: right - left, height: bottom - top }
  const faceCount = reliable.length
  const confidence = reliable.reduce((total, face) => total + face.score, 0) / faceCount

  return {
    x: Math.min(0.9, Math.max(0.1, box.x + box.width / 2)),
    // Use the eye/upper-face line instead of the box centre to preserve natural headroom.
    y: Math.min(0.82, Math.max(0.1, box.y + box.height * (faceCount > 1 ? 0.44 : 0.36))),
    source: 'face',
    box,
    faceCount,
    confidence,
  }
}

function analyzeTone(source: HTMLCanvasElement): Pick<PhotoAsset, 'enhancement' | 'suggestedTheme'> {
  const size = 96
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(source, 0, 0, size, size)
  const pixels = ctx.getImageData(0, 0, size, size).data
  let luminanceTotal = 0
  let luminanceSquared = 0
  let saturationTotal = 0
  let warmthTotal = 0
  let count = 0

  for (let i = 0; i < pixels.length; i += 16) {
    const r = pixels[i]
    const g = pixels[i + 1]
    const b = pixels[i + 2]
    const luminance = r * 0.2126 + g * 0.7152 + b * 0.0722
    luminanceTotal += luminance
    luminanceSquared += luminance * luminance
    saturationTotal += Math.max(r, g, b) - Math.min(r, g, b)
    warmthTotal += r - b
    count++
  }

  const average = luminanceTotal / Math.max(1, count)
  const deviation = Math.sqrt(Math.max(0, luminanceSquared / Math.max(1, count) - average * average))
  const saturation = saturationTotal / Math.max(1, count)
  const warmth = warmthTotal / Math.max(1, count)
  const lighting: PhotoAsset['enhancement']['lighting'] = average < 92 ? 'low light' : average > 188 ? 'bright' : 'balanced'

  return {
    enhancement: {
      brightness: average < 72 ? 1.17 : average < 108 ? 1.09 : average > 205 ? 0.94 : 1.01,
      contrast: deviation < 36 ? 1.14 : deviation > 82 ? 0.98 : 1.04,
      saturation: saturation < 34 ? 1.11 : saturation > 105 ? 0.97 : 1.03,
      lighting,
    },
    suggestedTheme: average < 92 || warmth > 24 ? 'sunset' : average > 188 ? 'night' : 'field',
  }
}

function saliencyFocus(image: HTMLImageElement): FocusPoint {
  const width = 144
  const height = 144
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d', { willReadFrequently: true })
  if (!ctx) return { x: 0.5, y: 0.43, source: 'center' }

  ctx.drawImage(image, 0, 0, width, height)
  const pixels = ctx.getImageData(0, 0, width, height).data
  let weightedX = 0
  let weightedY = 0
  let total = 0

  const luminanceAt = (x: number, y: number) => {
    const i = (y * width + x) * 4
    return pixels[i] * 0.2126 + pixels[i + 1] * 0.7152 + pixels[i + 2] * 0.0722
  }

  for (let y = 2; y < height - 2; y += 2) {
    for (let x = 2; x < width - 2; x += 2) {
      const i = (y * width + x) * 4
      const r = pixels[i]
      const g = pixels[i + 1]
      const b = pixels[i + 2]
      const edge = Math.abs(luminanceAt(x + 2, y) - luminanceAt(x - 2, y))
        + Math.abs(luminanceAt(x, y + 2) - luminanceAt(x, y - 2))
      const saturation = Math.max(r, g, b) - Math.min(r, g, b)
      const skinLike = r > 70 && g > 35 && b > 20 && r > g && r > b && r - g < 95 ? 38 : 0
      const dx = x / width - 0.5
      const dy = y / height - 0.43
      const centerPrior = Math.max(0.3, 1 - Math.sqrt(dx * dx + dy * dy) * 0.75)
      const score = (edge * 1.65 + saturation * 0.42 + skinLike) * centerPrior

      if (score > 28) {
        weightedX += (x / width) * score
        weightedY += (y / height) * score
        total += score
      }
    }
  }

  if (total < 1) return { x: 0.5, y: 0.43, source: 'center' }
  return {
    x: Math.min(0.8, Math.max(0.2, weightedX / total)),
    y: Math.min(0.74, Math.max(0.2, weightedY / total)),
    source: 'saliency',
  }
}

async function browserFaceFocus(image: HTMLImageElement): Promise<FocusPoint | null> {
  if (!window.FaceDetector) return null
  try {
    const detector = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 8 })
    const faces = await detector.detect(image)
    if (!faces.length) return null
    const detected: DetectedFace[] = faces.map((face) => ({
      box: {
        x: face.boundingBox.x / image.naturalWidth,
        y: face.boundingBox.y / image.naturalHeight,
        width: face.boundingBox.width / image.naturalWidth,
        height: face.boundingBox.height / image.naturalHeight,
      },
      score: 0.8,
      keypoints: [],
    }))
    return focusFromFaces(detected)
  } catch {
    return null
  }
}

export async function processPhoto(file: File): Promise<PhotoAsset> {
  if (!file.type.startsWith('image/') && !HEIC_EXTENSIONS.test(file.name)) {
    throw new Error('Choose a JPG, PNG, WebP, HEIC, or HEIF photo.')
  }
  if (file.size > 25 * 1024 * 1024) {
    throw new Error('That photo is over 25 MB. Choose a smaller image.')
  }

  const normalized = await normalizeFile(file)
  const inputUrl = URL.createObjectURL(normalized)
  let inputImage: HTMLImageElement
  try {
    inputImage = await loadImage(inputUrl)
  } catch (error) {
    URL.revokeObjectURL(inputUrl)
    throw error
  }

  const base = sourceCanvas(inputImage)
  URL.revokeObjectURL(inputUrl)

  let orientationCorrection = 0
  let levelCorrection = 0
  let detector: PhotoAsset['detector'] = 'saliency'
  let workingCanvas = base
  let detectedFocus: FocusPoint | null = null

  try {
    const candidate = await detectBestOrientation(base)
    if (candidate) {
      orientationCorrection = candidate.degrees
      workingCanvas = candidate.canvas
      const anchorFace = candidate.faces.reduce<DetectedFace | null>((winner, face) => {
        if (!winner) return face
        const faceSignal = face.score * face.box.width * face.box.height
        const winnerSignal = winner.score * winner.box.width * winner.box.height
        return faceSignal > winnerSignal ? face : winner
      }, null)
      const faceAngles = candidate.faces
        .map((face) => rawEyeAngle(face))
        .filter((angle) => Math.abs(angle) <= 24)
        .sort((a, b) => a - b)
      const middle = Math.floor(faceAngles.length / 2)
      const groupEyeAngle = faceAngles.length % 2
        ? faceAngles[middle]
        : faceAngles.length ? (faceAngles[middle - 1] + faceAngles[middle]) / 2 : 0
      const eyeAngle = candidate.faces.length > 1
        ? (Math.abs(groupEyeAngle) >= 2.5 ? groupEyeAngle : 0)
        : anchorFace ? normalizedEyeAngle(anchorFace) : 0
      levelCorrection = eyeAngle ? -eyeAngle : 0
      workingCanvas = levelCanvas(workingCanvas, levelCorrection)

      const detectorInstance = await getMediaPipeDetector()
      const finalFaces = detectFacesMultiScale(detectorInstance, workingCanvas)
      detectedFocus = focusFromFaces(finalFaces)
      if (detectedFocus) detector = 'mediapipe'
    }
  } catch {
    // Continue through the browser-native detector and saliency fallback.
  }

  const tone = analyzeTone(workingCanvas)
  const outputBlob = await canvasToBlob(workingCanvas)
  const src = URL.createObjectURL(outputBlob)
  try {
    const image = await loadImage(src)
    if (!detectedFocus) {
      detectedFocus = await browserFaceFocus(image)
      if (detectedFocus) detector = 'browser'
    }
    const focus = detectedFocus ?? saliencyFocus(image)
    return {
      src,
      image,
      focus,
      fileName: file.name,
      orientationCorrection,
      levelCorrection,
      detector,
      enhancement: tone.enhancement,
      suggestedTheme: tone.suggestedTheme,
    }
  } catch (error) {
    URL.revokeObjectURL(src)
    throw error
  }
}
