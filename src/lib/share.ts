import type { BuilderProfile, Format } from '../types'

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Could not export this image.')), 'image/png', 1)
  })
}

export function canvasToDataUrl(canvas: HTMLCanvasElement) {
  return canvas.toDataURL('image/png', 1)
}

export function downloadBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export function buildCaption(
  format: Format,
  name: string,
  title: string,
  origin: string,
  teamName = '',
  profiles: BuilderProfile[] = [],
) {
  const cleanTeam = teamName.trim()
  if (format === 'crew') {
    const handles = profiles.map((profile) => profile.handle.trim()).filter(Boolean)
    const handleList = handles.length ? new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(handles) : ''
    const identity = [cleanTeam ? `We’re ${cleanTeam}` : 'We’re building for Goa', handleList ? `— ${handleList}` : ''].filter(Boolean).join(' ')
    return `${identity}.\n\n${profiles.length} builder${profiles.length === 1 ? '' : 's'}. 1 rhythm. Goa next. 🌴\n\nMade our HH Goa 2026 crew frame in seconds. Make yours: ${origin}\n\n#FrameInGoa`
  }
  const teamLine = cleanTeam ? ` from ${cleanTeam}` : ''
  return `Passport stamped. I’m ${name}${teamLine} — ${title}.\n\nBuilt my HH Goa 2026 frame in seconds. Make yours: ${origin}\n\n#FrameInGoa`
}

export function xIntent(caption: string, shareUrl?: string) {
  const handles = '\n\n@anupmehta2010 @lakshmi_m_16 @shlok467'
  const fullCaption = caption + handles
  const params = new URLSearchParams({ text: fullCaption })
  if (shareUrl) params.set('url', shareUrl)
  return `https://twitter.com/intent/tweet?${params.toString()}`
}
