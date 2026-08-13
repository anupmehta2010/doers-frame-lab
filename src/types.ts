export type Format = 'id' | 'pfp' | 'crew'
export type Theme = 'field' | 'sunset' | 'night'
export type ThemeChoice = 'auto' | Theme

export interface SubjectBox {
  x: number
  y: number
  width: number
  height: number
}

export interface FocusPoint {
  x: number
  y: number
  source: 'face' | 'saliency' | 'center'
  box?: SubjectBox
  faceCount?: number
  confidence?: number
}

export interface PhotoEnhancement {
  brightness: number
  contrast: number
  saturation: number
  lighting: 'low light' | 'balanced' | 'bright'
}

export interface PhotoAsset {
  src: string
  image: HTMLImageElement
  focus: FocusPoint
  fileName: string
  orientationCorrection: number
  levelCorrection: number
  detector: 'mediapipe' | 'browser' | 'saliency'
  enhancement: PhotoEnhancement
  suggestedTheme: Theme
}

export interface BuilderProfile {
  id: string
  name: string
  handle: string
  stack: string
  title: string
  location: string
  proof: string
  photo: PhotoAsset | null
}

export interface RenderOptions {
  format: Format
  theme: Theme
  teamName: string
  activeIndex: number
  profiles: BuilderProfile[]
  serial: string
}

export const formatLabels: Record<Format, string> = {
  id: 'Builder ID',
  pfp: 'PFP Frame',
  crew: 'Crew Poster',
}
