export function cleanHandle(value: string) {
  const trimmed = value.trim().replace(/^@+/, '')
  return trimmed ? `@${trimmed.replace(/\s+/g, '')}` : ''
}

export function safeFilePart(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'builder'
}
