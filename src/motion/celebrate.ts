/** A PixiJS burst for the one moment that deserves it: an investor commits. */
import { moveOpportunity, getState } from '../lib/store'
import type { PipelineStage } from '../lib/types'
import { reducedMotion } from './util'

export async function celebrate() {
  if (reducedMotion()) return
  const { Application, Graphics, Particle, ParticleContainer } = await import('pixi.js')
  const app = new Application()
  await app.init({ resizeTo: window, backgroundAlpha: 0, antialias: true, preference: 'webgl', resolution: Math.min(devicePixelRatio, 2), autoDensity: true })
  Object.assign(app.canvas.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '88' })
  app.canvas.setAttribute('aria-hidden', 'true')
  document.body.append(app.canvas)
  // The brand arrow's direction: everything climbs up and to the right.
  const g = new Graphics().roundRect(0, 0, 26, 7, 3.5).fill(0xffffff)
  const texture = app.renderer.generateTexture({ target: g, resolution: 2 })
  const box = new ParticleContainer({ dynamicProperties: { position: true, rotation: true, color: true, vertex: true } })
  app.stage.addChild(box)
  const colors = [0x0806b5, 0x0a13de, 0x483ffc, 0xc8c9fd, 0x16a36a]
  const { width, height } = app.screen
  const bits = Array.from({ length: 150 }, (_, i) => {
    const p = new Particle({ texture, x: width * (0.1 + Math.random() * 0.35), y: height + 20 + Math.random() * 60, anchorX: 0.5, anchorY: 0.5, tint: colors[i % colors.length] })
    const s = 0.4 + Math.random() * 0.8; p.scaleX = s; p.scaleY = s
    box.addParticle(p)
    const a = -Math.PI / 4 + (Math.random() - 0.5) * 0.75; const v = height * (0.018 + Math.random() * 0.016)
    return { p, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 1.25, wait: Math.random() * 16 }
  })
  let t = 0
  app.ticker.add(({ deltaTime: dt }) => {
    t += dt
    for (const b of bits) {
      if (t < b.wait) continue
      b.vx *= 0.985 ** dt; b.vy = b.vy * 0.985 ** dt + 0.16 * dt
      b.p.x += b.vx * dt; b.p.y += b.vy * dt; b.p.rotation = Math.atan2(b.vy, b.vx)
      b.p.alpha = Math.max(0, Math.min(1, (125 - t) / 40))
    }
    if (t > 125) { app.ticker.stop(); setTimeout(() => app.destroy({ removeView: true }, { children: true, texture: true }), 0) }
  })
}

/** Moves an opportunity, and marks a commitment when it reaches one. Returns false if nothing changed. */
export function moveStage(id: string, stage: PipelineStage): boolean {
  const from = getState().opportunities.find((o) => o.id === id)?.stage
  if (!from || from === stage) return false
  moveOpportunity(id, stage)
  if (stage === 'Committed / closed') void celebrate().catch(() => undefined)
  return true
}
