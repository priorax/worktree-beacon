// shortcut: hue comes from a hash (session id or repo path), so two windows can land on
// similar hues; if that bites, map paths to hand-picked colours instead.
export function colorsFor(path: string): { tint: string; band: string } {
  let h = 2166136261
  for (let i = 0; i < path.length; i++) h = Math.imul(h ^ path.charCodeAt(i), 16777619)
  const hue = (h >>> 0) % 360

  return { tint: hsl(hue, 40, 11), band: hsl(hue, 60, 32) }
}

function hsl(h: number, s: number, l: number): string {
  const a = (s / 100) * Math.min(l / 100, 1 - l / 100)
  const f = (n: number) => {
    const k = (n + h / 30) % 12
    const v = l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }

  return `#${f(0)}${f(8)}${f(4)}`
}

export function ago(ms: number): string {
  const m = Math.floor(ms / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`

  return `${Math.floor(m / 60)}h ${m % 60}m ago`
}
