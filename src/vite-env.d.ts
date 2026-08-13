/// <reference types="vite/client" />

declare module 'heic2any' {
  interface ConversionOptions {
    blob: Blob
    toType?: string
    quality?: number
    multiple?: boolean
  }
  export default function heic2any(options: ConversionOptions): Promise<Blob | Blob[]>
}

interface Window {
  FaceDetector?: new (options?: { fastMode?: boolean; maxDetectedFaces?: number }) => {
    detect(source: CanvasImageSource): Promise<Array<{ boundingBox: DOMRectReadOnly }>>
  }
}
