import { useRef, useState } from 'react'
import { Camera, ImagePlus, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import type { PhotoAsset } from '../types'

interface PhotoUploaderProps {
  photo: PhotoAsset | null
  label: string
  compact?: boolean
  busy?: boolean
  onFile: (file: File) => void
  onRemove: () => void
}

export default function PhotoUploader({ photo, label, compact = false, busy = false, onFile, onRemove }: PhotoUploaderProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const cameraRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)

  const smartStatus = photo ? (() => {
    const tone = `${photo.enhancement.lighting} · enhanced`
    if (photo.focus.source !== 'face') return `Auto focus: ${photo.focus.source} · ${tone}`
    const faces = photo.focus.faceCount ?? 1
    const adjustments = [
      photo.orientationCorrection ? `rotated ${photo.orientationCorrection}°` : '',
      Math.abs(photo.levelCorrection) >= 1 ? `levelled ${Math.abs(photo.levelCorrection).toFixed(0)}°` : '',
    ].filter(Boolean)
    return `${faces} face${faces === 1 ? '' : 's'}${adjustments.length ? ` · ${adjustments.join(' · ')}` : ' · aligned'} · ${tone}`
  })() : ''

  const readFirst = (files: FileList | null) => {
    const file = files?.[0]
    if (file) onFile(file)
  }

  return (
    <div
      className={`upload-zone ${compact ? 'upload-zone--compact' : ''} ${dragging ? 'is-dragging' : ''} ${photo ? 'has-photo' : ''}`}
      onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault()
        setDragging(false)
        readFirst(event.dataTransfer.files)
      }}
    >
      <input
        ref={fileRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif"
        onChange={(event) => readFirst(event.target.files)}
      />
      <input
        ref={cameraRef}
        className="sr-only"
        type="file"
        accept="image/*"
        capture="user"
        onChange={(event) => readFirst(event.target.files)}
      />

      {photo ? (
        <>
          <img className="upload-thumb" src={photo.src} alt={`${label} upload`} />
          <div className="upload-copy">
            <strong>{label}</strong>
            <span><Sparkles size={13} /> {smartStatus}</span>
          </div>
          <div className="upload-actions">
            <button type="button" className="icon-button" onClick={() => fileRef.current?.click()} aria-label={`Replace ${label} photo`} title="Replace photo">
              <RefreshCw size={17} />
            </button>
            <button type="button" className="icon-button icon-button--danger" onClick={onRemove} aria-label={`Remove ${label} photo`} title="Remove photo">
              <Trash2 size={17} />
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="upload-icon">{busy ? <RefreshCw className="spin" size={24} /> : <ImagePlus size={26} />}</div>
          <div className="upload-copy">
            <strong>{busy ? 'Auto-framing photo…' : compact ? `Add ${label}` : 'Drop your best photo'}</strong>
            <span>{busy ? 'Detecting faces · rotation · eye line' : compact ? 'JPG · PNG · HEIC' : 'JPG, PNG, WebP or iPhone HEIC · up to 25 MB'}</span>
          </div>
          <div className="upload-actions">
            <button type="button" className="mini-button" onClick={() => fileRef.current?.click()} disabled={busy}>
              Choose
            </button>
            {!compact && (
              <button type="button" className="icon-button" onClick={() => cameraRef.current?.click()} disabled={busy} aria-label="Take a photo" title="Take photo">
                <Camera size={17} />
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
