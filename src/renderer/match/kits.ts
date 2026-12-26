const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const luminance = (hex: string): number => { const [r, g, b] = rgb(hex); return (0.299 * r + 0.587 * g + 0.114 * b) / 255 }
const distance = (a: string, b: string): number => { const [x, y] = [rgb(a), rgb(b)]; return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]) }

export interface Kit { fill: string; edge: string; text: string }

/** O visitante troca de uniforme quando as cores se confundem. */
export function kitColors(home: [string, string], away: [string, string]): readonly [Kit, Kit] {
  const swap = distance(home[0], away[0]) < 110 && distance(home[0], away[1]) > distance(home[0], away[0])
  const kit = ([fill, edge]: [string, string]): Kit => ({ fill, edge: distance(fill, edge) < 60 ? '#a3a3a3' : edge, text: luminance(fill) > 0.55 ? '#000' : '#fff' })
  return [kit(home), kit(swap ? [away[1], away[0]] : away)]
}
