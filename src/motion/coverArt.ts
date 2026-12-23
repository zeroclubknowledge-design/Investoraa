/** Generative cover art for pitch decks: a p5.js flow field, unique to each cover slide. */
import { useEffect, useState } from 'react'
import type { DeckTheme } from '../lib/types'

const cache = new Map<string, Promise<string>>()
const INK: Record<DeckTheme, string[]> = {
  Electric: ['#FFFFFF', '#C8C9FD', '#8F8BFF'], Midnight: ['#483FFC', '#C8C9FD', '#0A13DE'], Light: ['#0806B5', '#483FFC', '#C8C9FD'],
}
const hash = (s: string) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261)

async function render(seed: number, theme: DeckTheme): Promise<string> {
  const { default: P5 } = await import('p5')
  const holder = document.createElement('div')
  return new Promise((resolve, reject) => {
    const done = (url: string) => { resolve(url); setTimeout(() => sketch.remove(), 0) }
    const sketch = new P5((p) => {
      p.setup = () => {
        try {
          p.pixelDensity(1)
          const c = p.createCanvas(1280, 720)
          p.randomSeed(seed); p.noiseSeed(seed); p.noFill()
          const swirl = p.random(1.2, 2.2); const lift = p.random(0.55, 0.95)
          for (let i = 0; i < 230; i++) {
            let x = p.random(420, 1380); let y = p.random(60, 860)
            const ink = p.color(p.random(INK[theme]))
            p.strokeWeight(p.random() < 0.12 ? 2.4 : 1)
            for (let s = 0; s < 90; s++) {
              // Lines wander, then agree on up and to the right, like the brand arrow.
              const a = -lift + (p.noise(x * 0.0022, y * 0.0022) - 0.5) * swirl * p.PI * (1 - s / 130)
              const nx = x + Math.cos(a) * 6; const ny = y + Math.sin(a) * 6
              // Fade towards the left, where the title sits.
              ink.setAlpha(150 * Math.sin((s / 90) * Math.PI) * p.constrain((x - 480) / 520, 0, 1))
              p.stroke(ink); p.line(x, y, nx, ny); x = nx; y = ny
            }
          }
          p.noLoop()
          done((c.elt as HTMLCanvasElement).toDataURL('image/png'))
        } catch (e) { reject(e) }
      }
    }, holder)
  })
}

export function useCoverArt(id: string | undefined, theme: DeckTheme): string | null {
  const [art, setArt] = useState<{ key: string; url: string } | null>(null)
  const key = id ? `${id}|${theme}` : ''
  useEffect(() => {
    if (!key) return
    let live = true
    if (!cache.has(key)) cache.set(key, render(hash(key.split('|')[0]), theme))
    cache.get(key)!.then((url) => { if (live) setArt({ key, url }) }, () => cache.delete(key))
    return () => { live = false }
  }, [key, theme])
  return art?.key === key ? art.url : null
}
