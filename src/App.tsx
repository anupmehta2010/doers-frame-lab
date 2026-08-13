import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUpRight,
  BadgeCheck,
  Check,
  ClipboardCopy,
  Copy,
  Download,
  Image as ImageIcon,
  LockKeyhole,
  PackageOpen,
  Palette,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  SquareUserRound,
  UsersRound,
  WandSparkles,
  Zap,
} from 'lucide-react'
import PhotoUploader from './components/PhotoUploader'
import { cleanHandle, safeFilePart } from './lib/format'
import { processPhoto, warmFaceDetection } from './lib/photo'
import { renderFrame } from './lib/render'
import { buildCaption, canvasToBlob, canvasToDataUrl, downloadBlob, xIntent } from './lib/share'
import { generateSerial, generateTitle } from './lib/titles'
import type { BuilderProfile, Format, Theme, ThemeChoice } from './types'
import { formatLabels } from './types'

const starterPeople = [
  { id: 'builder-1' },
  { id: 'builder-2' },
  { id: 'builder-3' },
]

const createInitialProfiles = (): BuilderProfile[] => starterPeople.map((person) => ({
  ...person,
  name: '',
  handle: '',
  stack: '',
  title: '',
  location: '',
  proof: '',
  photo: null,
}))

const initialProfiles = createInitialProfiles()
const DRAFT_KEY = 'doers-hhgoa-frame-draft-v3'

const formatMeta: Array<{ id: Format; title: string; subtitle: string; icon: typeof SquareUserRound }> = [
  { id: 'id', title: 'Builder ID', subtitle: '1080 × 1350', icon: BadgeCheck },
  { id: 'pfp', title: 'PFP Frame', subtitle: '1080 × 1080', icon: SquareUserRound },
  { id: 'crew', title: 'Crew Poster', subtitle: '1600 × 900', icon: UsersRound },
]

const themeMeta: Array<{ id: ThemeChoice; title: string; colors: string[] }> = [
  { id: 'auto', title: 'Auto', colors: ['#075c35', '#fee101', '#f02b80'] },
  { id: 'field', title: 'Field', colors: ['#075c35', '#f4e8bc', '#fee101'] },
  { id: 'sunset', title: 'Sunset', colors: ['#de785f', '#ffbf19', '#f02b80'] },
  { id: 'night', title: 'Night', colors: ['#031d15', '#dfff20', '#ff3d92'] },
]

type Toast = { type: 'success' | 'error' | 'info'; message: string } | null

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [format, setFormat] = useState<Format>('id')
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>('auto')
  const [teamName, setTeamName] = useState('')
  const [teamSize, setTeamSize] = useState<1 | 2 | 3>(1)
  const [activeIndex, setActiveIndex] = useState(0)
  const [profiles, setProfiles] = useState<BuilderProfile[]>(initialProfiles)
  const [busyPhotos, setBusyPhotos] = useState<Record<number, boolean>>({})
  const [sharing, setSharing] = useState(false)
  const [exportingKit, setExportingKit] = useState(false)
  const [copyDone, setCopyDone] = useState(false)
  const [toast, setToast] = useState<Toast>(null)
  const [rendered, setRendered] = useState(false)
  const [draftReady, setDraftReady] = useState(false)
  const displayTeamName = teamName.trim() || 'YOUR CREW'
  const serial = useMemo(() => generateSerial(displayTeamName), [displayTeamName])

  const visibleProfiles = profiles.slice(0, teamSize)
  const activeProfile = visibleProfiles[Math.min(activeIndex, visibleProfiles.length - 1)]
  const presentationProfiles = useMemo<BuilderProfile[]>(() => visibleProfiles.map((profile, index) => ({
    ...profile,
    name: profile.name.trim() || `BUILDER ${index + 1}`,
    handle: profile.handle.trim() || '@YOURHANDLE',
    stack: profile.stack.trim() || 'YOUR STACK / ROLE',
    title: profile.title.trim() || generateTitle(`${profile.name}:${profile.handle}:${profile.stack || 'builder'}`),
  })), [profiles, teamSize])
  const presentationActive = presentationProfiles[Math.min(activeIndex, presentationProfiles.length - 1)]
  const resolvedTheme = useMemo<Theme>(() => {
    if (themeChoice !== 'auto') return themeChoice
    const suggestions = (format === 'crew' ? visibleProfiles : [activeProfile])
      .map((profile) => profile.photo?.suggestedTheme)
      .filter((theme): theme is Theme => Boolean(theme))
    if (!suggestions.length) return 'field'
    const counts = suggestions.reduce<Record<Theme, number>>((result, theme) => {
      result[theme] += 1
      return result
    }, { field: 0, sunset: 0, night: 0 })
    return (Object.entries(counts) as Array<[Theme, number]>).reduce((winner, entry) => entry[1] > winner[1] ? entry : winner)[0]
  }, [themeChoice, format, profiles, activeIndex, teamSize])
  const origin = typeof window === 'undefined' ? '' : window.location.origin
  const caption = buildCaption(format, presentationActive.name, presentationActive.title, origin, displayTeamName, presentationProfiles)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY)
      if (saved) {
        const draft = JSON.parse(saved) as {
          format?: Format
          themeChoice?: ThemeChoice
          teamName?: string
          teamSize?: 1 | 2 | 3
          activeIndex?: number
          profiles?: Array<Partial<Omit<BuilderProfile, 'photo'>>>
        }
        if (draft.format && ['id', 'pfp', 'crew'].includes(draft.format)) setFormat(draft.format)
        if (draft.themeChoice && ['auto', 'field', 'sunset', 'night'].includes(draft.themeChoice)) setThemeChoice(draft.themeChoice)
        if (typeof draft.teamName === 'string') setTeamName(draft.teamName.slice(0, 24))
        if ([1, 2, 3].includes(draft.teamSize ?? 0)) setTeamSize(draft.teamSize!)
        if (typeof draft.activeIndex === 'number') setActiveIndex(Math.max(0, Math.min(2, draft.activeIndex)))
        if (Array.isArray(draft.profiles)) {
          setProfiles(createInitialProfiles().map((base, index) => {
            const savedProfile = draft.profiles?.[index]
            const text = (value: unknown, fallback: string, limit: number) => typeof value === 'string' ? value.slice(0, limit) : fallback
            return {
              ...base,
              name: text(savedProfile?.name, base.name, 32),
              handle: text(savedProfile?.handle, base.handle, 24),
              stack: text(savedProfile?.stack, base.stack, 42),
              title: text(savedProfile?.title, base.title, 36),
              location: text(savedProfile?.location, '', 28),
              proof: text(savedProfile?.proof, '', 80),
              photo: null,
            }
          }))
        }
      }
    } catch {
      localStorage.removeItem(DRAFT_KEY)
    } finally {
      setDraftReady(true)
    }
  }, [])

  useEffect(() => {
    if (!draftReady) return
    const timer = window.setTimeout(() => {
      const textProfiles = profiles.map(({ photo: _photo, ...profile }) => profile)
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ format, themeChoice, teamName, teamSize, activeIndex, profiles: textProfiles }))
    }, 250)
    return () => window.clearTimeout(timer)
  }, [draftReady, format, themeChoice, teamName, teamSize, activeIndex, profiles])

  useEffect(() => {
    setActiveIndex((index) => Math.min(index, teamSize - 1))
  }, [teamSize])

  useEffect(() => {
    const warmup = window.setTimeout(warmFaceDetection, 900)
    return () => window.clearTimeout(warmup)
  }, [])

  useEffect(() => {
    let cancelled = false
    const paint = async () => {
      await document.fonts.ready
      if (cancelled || !canvasRef.current) return
      renderFrame(canvasRef.current, { format, theme: resolvedTheme, teamName: displayTeamName, activeIndex: Math.min(activeIndex, presentationProfiles.length - 1), profiles: presentationProfiles, serial })
      setRendered(true)
    }
    setRendered(false)
    const frame = requestAnimationFrame(paint)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
    }
  }, [format, resolvedTheme, teamName, teamSize, activeIndex, profiles, serial])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const updateProfile = <K extends keyof BuilderProfile>(index: number, key: K, value: BuilderProfile[K]) => {
    setProfiles((current) => current.map((profile, profileIndex) => profileIndex === index ? { ...profile, [key]: value } : profile))
  }

  const handlePhoto = async (index: number, file: File) => {
    setBusyPhotos((state) => ({ ...state, [index]: true }))
    try {
      const photo = await processPhoto(file)
      setProfiles((current) => current.map((profile, profileIndex) => {
        if (profileIndex !== index) return profile
        if (profile.photo?.src) URL.revokeObjectURL(profile.photo.src)
        return { ...profile, photo }
      }))
      const faceCount = photo.focus.faceCount ?? 0
      setToast({
        type: 'success',
        message: faceCount
          ? `${faceCount} face${faceCount === 1 ? '' : 's'} found — rotation, eye line, crop, and zoom set automatically.`
          : 'Photo ready — composition-aware focal crop applied automatically.',
      })
    } catch (error) {
      setToast({ type: 'error', message: error instanceof Error ? error.message : 'Could not read that image.' })
    } finally {
      setBusyPhotos((state) => ({ ...state, [index]: false }))
    }
  }

  const removePhoto = (index: number) => {
    setProfiles((current) => current.map((profile, profileIndex) => {
      if (profileIndex !== index) return profile
      if (profile.photo?.src) URL.revokeObjectURL(profile.photo.src)
      return { ...profile, photo: null }
    }))
  }

  const fileName = () => {
    const owner = format === 'crew' ? displayTeamName : presentationActive.name
    return `hhgoa-2026-${safeFilePart(owner)}-${format}.png`
  }

  const download = async () => {
    if (!canvasRef.current) return
    try {
      const blob = await canvasToBlob(canvasRef.current)
      downloadBlob(blob, fileName())
      setToast({ type: 'success', message: 'Full-resolution PNG downloaded.' })
    } catch (error) {
      setToast({ type: 'error', message: error instanceof Error ? error.message : 'Download failed.' })
    }
  }

  const copyImage = async () => {
    if (!canvasRef.current) return
    try {
      const blob = await canvasToBlob(canvasRef.current)
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('Image clipboard is not supported here.')
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })])
      setToast({ type: 'success', message: 'Image copied — paste it directly into an X post.' })
    } catch {
      try {
        const blob = await canvasToBlob(canvasRef.current)
        downloadBlob(blob, fileName())
        setToast({ type: 'info', message: 'Image clipboard is unavailable, so the PNG was downloaded instead.' })
      } catch {
        setToast({ type: 'error', message: 'Could not copy or download the image.' })
      }
    }
  }

  const downloadTeamKit = async () => {
    if (exportingKit) return
    setExportingKit(true)
    try {
      const { default: JSZip } = await import('jszip')
      const zip = new JSZip()
      for (let index = 0; index < presentationProfiles.length; index++) {
        const memberCanvas = document.createElement('canvas')
        renderFrame(memberCanvas, { format: 'id', theme: resolvedTheme, teamName: displayTeamName, activeIndex: index, profiles: presentationProfiles, serial })
        zip.file(`${String(index + 1).padStart(2, '0')}-${safeFilePart(presentationProfiles[index].name)}-builder-id.png`, await canvasToBlob(memberCanvas))
      }
      const crewCanvas = document.createElement('canvas')
      renderFrame(crewCanvas, { format: 'crew', theme: resolvedTheme, teamName: displayTeamName, activeIndex: 0, profiles: presentationProfiles, serial })
      zip.file(`${safeFilePart(displayTeamName)}-crew-poster.png`, await canvasToBlob(crewCanvas))
      zip.file('POST-COPY.txt', `${buildCaption('crew', displayTeamName, 'CREW', origin, displayTeamName, presentationProfiles)}\n`)
      zip.file('README.txt', `HH Goa 2026 Team Kit\nTeam: ${displayTeamName}\nTheme: ${resolvedTheme}\nIncludes ${presentationProfiles.length} individual Builder ID${presentationProfiles.length === 1 ? '' : 's'} + 1 combined Crew Poster.\nGenerated with the DOERS Frame Lab.\n`)
      const bundle = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } })
      downloadBlob(bundle, `hhgoa-2026-${safeFilePart(displayTeamName)}-team-kit.zip`)
      setToast({ type: 'success', message: `Team Kit downloaded: ${presentationProfiles.length} Builder ID${presentationProfiles.length === 1 ? '' : 's'}, Crew Poster, and post copy.` })
    } catch (error) {
      setToast({ type: 'error', message: error instanceof Error ? error.message : 'Could not build the Team Kit.' })
    } finally {
      setExportingKit(false)
    }
  }

  const share = async () => {
    if (!canvasRef.current || sharing) return
    setSharing(true)
    let popup: Window | null = null
    try {
      const blob = await canvasToBlob(canvasRef.current)
      const file = new File([blob], fileName(), { type: 'image/png' })
      const shareData: ShareData = { title: 'HH Goa 2026 Builder Frame', text: caption, files: [file] }

      if (navigator.share && navigator.canShare?.(shareData)) {
        await navigator.share(shareData)
        setToast({ type: 'success', message: 'Image handed to your share sheet — pick X to post it.' })
        return
      }

      popup = window.open('about:blank', '_blank')
      const response = await fetch('/api/share', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageDataUrl: canvasToDataUrl(canvasRef.current),
          title: `${format === 'crew' ? displayTeamName : presentationActive.name} — HH Goa 2026`,
          description: `${formatLabels[format]} generated by Team DOERS with #FrameInGoa.`,
          caption,
          format,
        }),
      })
      if (!response.ok) throw new Error('Share-link service is unavailable.')
      const result = await response.json() as { shareUrl: string }
      const target = xIntent(caption.replace(origin, 'the DOERS Frame Lab'), result.shareUrl)
      if (popup) popup.location.href = target
      else window.open(target, '_blank', 'noopener,noreferrer')
      setToast({ type: 'success', message: 'Opening X with a live image-preview link.' })
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      if (popup && !popup.closed) popup.location.href = xIntent(caption)
      try {
        const blob = await canvasToBlob(canvasRef.current)
        downloadBlob(blob, fileName())
      } catch {
        // The text-only X intent still opens below.
      }
      setToast({ type: 'info', message: 'PNG downloaded. Attach it in the X composer that just opened.' })
    } finally {
      setSharing(false)
    }
  }

  const copyCaption = async () => {
    try {
      await navigator.clipboard.writeText(caption)
      setCopyDone(true)
      setTimeout(() => setCopyDone(false), 1800)
      setToast({ type: 'success', message: 'Post copy copied.' })
    } catch {
      setToast({ type: 'error', message: 'Could not access the clipboard.' })
    }
  }

  const syncTitleToStack = (index: number) => {
    const profile = profiles[index]
    updateProfile(index, 'title', generateTitle(`${profile.name}:${profile.handle}:${profile.stack}`))
  }

  const randomizeTitle = (index: number) => {
    const profile = profiles[index]
    updateProfile(index, 'title', generateTitle(`${profile.name}:${profile.handle}:${profile.stack}`, Date.now()))
  }

  const surpriseStyle = () => {
    const choices: Theme[] = ['field', 'sunset', 'night']
    const current = themeChoice === 'auto' ? resolvedTheme : themeChoice
    const alternatives = choices.filter((choice) => choice !== current)
    const next = alternatives[Math.floor(Math.random() * alternatives.length)]
    setThemeChoice(next)
    randomizeTitle(Math.min(activeIndex, teamSize - 1))
    setToast({ type: 'success', message: `${next.toUpperCase()} signal selected with a fresh builder class.` })
  }

  const resetWebsite = () => {
    if (!window.confirm('Start a fresh identity? Your current text and photos will be cleared.')) return
    profiles.forEach((profile) => profile.photo?.src && URL.revokeObjectURL(profile.photo.src))
    localStorage.removeItem(DRAFT_KEY)
    setProfiles(createInitialProfiles())
    setTeamName('')
    setTeamSize(1)
    setActiveIndex(0)
    setFormat('id')
    setThemeChoice('auto')
    setToast({ type: 'info', message: 'Fresh identity ready.' })
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="wordmark" href="#top" aria-label="DOERS Frame Lab home">
          <span className="wordmark-badge">D</span>
          <span><strong>DOERS</strong><small>HH GOA / FRAME LAB</small></span>
        </a>
        <div className="topbar-note"><LockKeyhole size={14} /> Photos stay on your device</div>
        <div className="topbar-actions">
          <button type="button" className="new-button" onClick={resetWebsite}><RotateCcw size={14} /> New</button>
          <a className="event-link" href="https://hhgoa.com/" target="_blank" rel="noreferrer">
            HHGOA.COM <ArrowUpRight size={15} />
          </a>
        </div>
      </header>

      <main id="top" className="page">
        <section className="hero">
          <div>
            <div className="eyebrow"><span /> TASK 01 · OPEN TRIALS</div>
            <h1>Your ticket to<br /><em>build by the beach.</em></h1>
          </div>
          <div className="hero-copy">
            <p>Drop a photo. Pick a format. Get a sharp HH Goa 2026 graphic in seconds — no signup, no crop tool, no waiting.</p>
            <div className="hero-marks"><span>FOR EVERY BUILDER</span><span>28—31 OCT</span><span>GOA, INDIA</span></div>
          </div>
        </section>

        <div className="signal-ticker" aria-label="Generated builder classes">
          <div>
            <span>MODEL WRANGLER · PROTOCOL SURFER · PIXEL PILOT · STACK CARTOGRAPHER · PRODUCT SHIPPER · SYSTEMS SMITH · EDGE NAVIGATOR · ZERO-TO-ONE OPERATOR ·</span>
            <span aria-hidden="true">MODEL WRANGLER · PROTOCOL SURFER · PIXEL PILOT · STACK CARTOGRAPHER · PRODUCT SHIPPER · SYSTEMS SMITH · EDGE NAVIGATOR · ZERO-TO-ONE OPERATOR ·</span>
          </div>
        </div>

        <section className="workspace" aria-label="Frame generator">
          <div className="control-panel">
            <div className="panel-heading">
              <div><span className="step-number">01</span><h2>Choose your field note</h2></div>
              <span className="auto-save">LIVE PREVIEW</span>
            </div>

            <div className="format-tabs" role="tablist" aria-label="Output format">
              {formatMeta.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    aria-selected={format === item.id}
                    className={format === item.id ? 'is-active' : ''}
                    onClick={() => setFormat(item.id)}
                  >
                    <Icon size={19} />
                    <span><strong>{item.title}</strong><small>{item.subtitle}</small></span>
                  </button>
                )
              })}
            </div>

            <div className="theme-picker">
              <div className="theme-picker-label"><Palette size={14} /><span>Visual signal</span>{themeChoice === 'auto' && <small>AUTO PICKED: {resolvedTheme}</small>}<button type="button" className="surprise-button" onClick={surpriseStyle}><WandSparkles size={12} /> Surprise me</button></div>
              <div className="theme-options" role="radiogroup" aria-label="Visual theme">
                {themeMeta.map((item) => (
                  <button key={item.id} type="button" role="radio" aria-checked={themeChoice === item.id} className={themeChoice === item.id ? 'is-active' : ''} onClick={() => setThemeChoice(item.id)}>
                    <span className="theme-swatches">{item.colors.map((color) => <i key={color} style={{ background: color }} />)}</span>
                    <strong>{item.title}</strong>
                  </button>
                ))}
              </div>
            </div>

            <div className="team-settings">
              <div className="field-group team-field">
                <label htmlFor="team-name">Team / identity name</label>
                <div className="input-with-prefix"><span>TEAM /</span><input id="team-name" value={teamName} maxLength={24} onChange={(event) => setTeamName(event.target.value)} placeholder="YOUR CREW" /></div>
              </div>
              <div className="field-group size-field">
                <label>Builders</label>
                <div className="size-options" role="radiogroup" aria-label="Number of builders">
                  {([1, 2, 3] as const).map((size) => (
                    <button key={size} type="button" role="radio" aria-checked={teamSize === size} className={teamSize === size ? 'is-active' : ''} onClick={() => { setTeamSize(size); setActiveIndex((index) => Math.min(index, size - 1)) }}>{size}</button>
                  ))}
                </div>
              </div>
            </div>

            {format !== 'crew' ? (
              <>
                <div className="section-label"><span className="step-number">02</span><span>Choose builder</span></div>
                <div className="member-tabs" style={{ gridTemplateColumns: `repeat(${teamSize}, 1fr)` }} role="tablist" aria-label="Team member">
                  {visibleProfiles.map((profile, index) => (
                    <button key={profile.id} type="button" role="tab" aria-selected={activeIndex === index} className={activeIndex === index ? 'is-active' : ''} onClick={() => setActiveIndex(index)}>
                      <span className="member-index">0{index + 1}</span>
                      <span>{profile.name || `Builder ${index + 1}`}</span>
                      {profile.photo && <Check size={14} />}
                    </button>
                  ))}
                </div>

                <PhotoUploader
                  photo={activeProfile.photo}
                  label={activeProfile.name || 'Builder'}
                  busy={busyPhotos[activeIndex]}
                  onFile={(file) => handlePhoto(activeIndex, file)}
                  onRemove={() => removePhoto(activeIndex)}
                />

                <div className="section-label section-label--fields"><span className="step-number">03</span><span>Make it yours</span></div>
                <div className="fields-grid">
                  <div className="field-group">
                    <label htmlFor="builder-name">Name</label>
                    <input id="builder-name" value={activeProfile.name} maxLength={32} onChange={(event) => updateProfile(activeIndex, 'name', event.target.value)} placeholder="YOUR FULL NAME" />
                  </div>
                  <div className="field-group">
                    <label htmlFor="builder-handle">X handle</label>
                    <input id="builder-handle" value={activeProfile.handle} maxLength={24} onChange={(event) => updateProfile(activeIndex, 'handle', event.target.value)} onBlur={() => updateProfile(activeIndex, 'handle', cleanHandle(activeProfile.handle))} placeholder="@YOURHANDLE" />
                  </div>
                  <div className="field-group field-group--wide">
                    <label htmlFor="builder-stack">Stack / role</label>
                    <input id="builder-stack" list="stack-presets" value={activeProfile.stack} maxLength={42} onChange={(event) => updateProfile(activeIndex, 'stack', event.target.value)} onBlur={() => syncTitleToStack(activeIndex)} placeholder="AI / FULL-STACK / WEB3" />
                  </div>
                  <div className="field-group field-group--wide">
                    <label htmlFor="builder-title">Generated builder class</label>
                    <div className="input-action">
                      <input id="builder-title" value={activeProfile.title} maxLength={36} onChange={(event) => updateProfile(activeIndex, 'title', event.target.value)} placeholder="AUTO-GENERATED FROM YOUR STACK" />
                      <button type="button" onClick={() => randomizeTitle(activeIndex)} aria-label="Generate another builder class" title="Generate another"><WandSparkles size={17} /></button>
                    </div>
                  </div>
                  <details className="identity-more field-group--wide">
                    <summary>More identity details <span>optional</span></summary>
                    <div className="identity-more-grid">
                      <div className="field-group">
                        <label htmlFor="builder-location">City / base</label>
                        <input id="builder-location" value={activeProfile.location} maxLength={28} onChange={(event) => updateProfile(activeIndex, 'location', event.target.value)} placeholder="Mumbai, India" />
                      </div>
                      <div className="field-group">
                        <label htmlFor="builder-proof">GitHub / proof link</label>
                        <input id="builder-proof" inputMode="url" value={activeProfile.proof} maxLength={80} onChange={(event) => updateProfile(activeIndex, 'proof', event.target.value)} placeholder="github.com/you" />
                      </div>
                    </div>
                  </details>
                </div>
              </>
            ) : (
              <>
                <div className="section-label"><span className="step-number">02</span><span>Build the lineup</span></div>
                <div className="crew-editors">
                  {visibleProfiles.map((profile, index) => (
                    <article className="crew-editor" key={profile.id}>
                      <div className="crew-editor-head"><span>0{index + 1}</span><strong>{profile.name || `Builder ${index + 1}`}</strong></div>
                      <PhotoUploader
                        compact
                        photo={profile.photo}
                        label={profile.name || `Builder ${index + 1}`}
                        busy={busyPhotos[index]}
                        onFile={(file) => handlePhoto(index, file)}
                        onRemove={() => removePhoto(index)}
                      />
                      <div className="crew-fields">
                        <input aria-label={`Builder ${index + 1} name`} value={profile.name} maxLength={32} onChange={(event) => updateProfile(index, 'name', event.target.value)} placeholder="Name" />
                        <input aria-label={`Builder ${index + 1} X handle`} value={profile.handle} maxLength={24} onChange={(event) => updateProfile(index, 'handle', event.target.value)} onBlur={() => updateProfile(index, 'handle', cleanHandle(profile.handle))} placeholder="@YOURHANDLE" />
                        <input className="wide" list="stack-presets" aria-label={`Builder ${index + 1} stack`} value={profile.stack} maxLength={42} onChange={(event) => updateProfile(index, 'stack', event.target.value)} onBlur={() => syncTitleToStack(index)} placeholder="Stack / role" />
                        <input aria-label={`Builder ${index + 1} city`} value={profile.location} maxLength={28} onChange={(event) => updateProfile(index, 'location', event.target.value)} placeholder="City / base (optional)" />
                        <input inputMode="url" aria-label={`Builder ${index + 1} proof link`} value={profile.proof} maxLength={80} onChange={(event) => updateProfile(index, 'proof', event.target.value)} placeholder="GitHub / proof (optional)" />
                      </div>
                    </article>
                  ))}
                </div>
              </>
            )}

            <datalist id="stack-presets">
              <option value="AI / ML ENGINEER" />
              <option value="FULL-STACK / PRODUCT" />
              <option value="WEB3 / SMART CONTRACTS" />
              <option value="FRONTEND / CREATIVE CODE" />
              <option value="BACKEND / SYSTEMS" />
              <option value="DEVOPS / INFRA" />
              <option value="MOBILE / CROSS-PLATFORM" />
              <option value="DESIGN / PRODUCT" />
            </datalist>

            <div className="privacy-note"><ShieldCheck size={17} /><span><strong>Private until you share.</strong> Text is auto-saved only on this device. Photos and export stay in your browser unless you explicitly create a temporary X preview link.</span></div>
          </div>

          <aside className="preview-panel">
            <div className="preview-toolbar">
              <div><span className="live-dot" /> OUTPUT / {formatLabels[format].toUpperCase()} / {resolvedTheme.toUpperCase()}</div>
              <span>{formatMeta.find((item) => item.id === format)?.subtitle} PNG</span>
            </div>

            <div className={`canvas-stage canvas-stage--${format} ${rendered ? 'is-rendered' : ''}`}>
              {!rendered && <div className="canvas-loader"><RefreshCw className="spin" size={24} /> Rendering</div>}
              <canvas ref={canvasRef} aria-label={`Preview of ${formatLabels[format]}`} />
              <div className="preview-sticker"><Sparkles size={14} /> AUTO-FRAMED</div>
            </div>

            <div className={`export-actions ${format === 'crew' ? 'export-actions--four' : 'export-actions--three'}`}>
              <button type="button" className="button button--secondary" onClick={download}><Download size={19} /> {format === 'crew' ? 'Crew PNG' : 'Download PNG'}</button>
              {format === 'crew' && (
                <button type="button" className="button button--kit" onClick={downloadTeamKit} disabled={exportingKit}>
                  {exportingKit ? <RefreshCw className="spin" size={19} /> : <PackageOpen size={19} />}
                  {exportingKit ? 'Packing…' : 'Team Kit .ZIP'}
                </button>
              )}
              <button type="button" className="button button--copy" onClick={copyImage}><ClipboardCopy size={19} /> Copy image</button>
              <button type="button" className="button button--primary" onClick={share} disabled={sharing}>
                {sharing ? <RefreshCw className="spin" size={19} /> : <Share2 size={19} />}
                {sharing ? 'Preparing…' : 'Share to X'}
              </button>
            </div>

            <div className="caption-card">
              <div className="caption-card-head"><span>PRE-FILLED POST COPY</span><button type="button" onClick={copyCaption}>{copyDone ? <Check size={15} /> : <Copy size={15} />} {copyDone ? 'Copied' : 'Copy'}</button></div>
              <p>{caption}</p>
            </div>

            <div className="output-facts">
              <span><Zap size={15} /> Near-instant</span>
              <span><ImageIcon size={15} /> Full-res PNG</span>
              <span><Sparkles size={15} /> Face-aware</span>
            </div>
          </aside>
        </section>

        <section className="how-it-works">
          <div className="how-heading"><span>FIELD GUIDE</span><h2>Three moves. Zero friction.</h2></div>
          <div className="how-grid">
            <article><span>01</span><div><Sparkles size={21} /><h3>Drop anything</h3><p>Portrait, landscape, sideways selfie, even iPhone HEIC. Faces, orientation, eye line, crop, and zoom are handled automatically.</p></div></article>
            <article><span>02</span><div><WandSparkles size={21} /><h3>Make it yours</h3><p>Name, stack, handle, builder class — rendered live in HH Goa’s field-note language.</p></div></article>
            <article><span>03</span><div><Share2 size={21} /><h3>Ship the signal</h3><p>Download the real image or open X with your image-preview link and #FrameInGoa ready.</p></div></article>
          </div>
        </section>
      </main>

      <footer>
        <div><strong>DOERS</strong><span><a href="https://x.com/anupmehta2010" target="_blank" rel="noreferrer">@anupmehta2010</a> · <a href="https://x.com/lakshmi_m_16" target="_blank" rel="noreferrer">@lakshmi_m_16</a> · <a href="https://x.com/shlok467" target="_blank" rel="noreferrer">@shlok467</a></span></div>
        <p>Built for HH Goa 2026 Open Trials · Task 01</p>
        <a href="https://hacker-house-goa-2026.devfolio.co/overview" target="_blank" rel="noreferrer">EVENT PAGE <ArrowUpRight size={14} /></a>
      </footer>

      {toast && <div role="status" className={`toast toast--${toast.type}`}>{toast.type === 'success' ? <Check size={18} /> : toast.type === 'error' ? <ShieldCheck size={18} /> : <Sparkles size={18} />}<span>{toast.message}</span></div>}
    </div>
  )
}
