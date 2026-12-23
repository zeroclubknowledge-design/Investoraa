/** What your saved investors back, as weighted bubbles you can push around. Physics by Matter.js, rendered as real buttons. */
import { useEffect, useRef, useState } from 'react'
import Matter from 'matter-js'
import { firstTime, reducedMotion, watchVisible } from './util'

const H = 236

export default function SectorBubbles({ sectors }: { sectors: { name: string; investors: string[] }[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(sectors[0]?.name)
  const key = sectors.map((s) => `${s.name}:${s.investors.length}`).join('|')
  const current = sectors.find((s) => s.name === open) ?? sectors[0]

  useEffect(() => {
    const el = box.current; if (!el) return
    const items = [...el.querySelectorAll<HTMLElement>('.bubble')]
    const { Engine, Bodies, Body, Composite, Constraint } = Matter
    const engine = Engine.create({ enableSleeping: true })
    engine.gravity.y = 0.7
    let W = el.clientWidth
    const max = Math.max(1, ...key.split('|').map((x) => Number(x.split(':')[1])))
    const area = (n: number) => 0.42 + 0.58 * Math.sqrt(n / max)
    const weights = key.split('|').map((x) => area(Number(x.split(':')[1])))
    const fit = Math.sqrt((W * H * 0.5) / (Math.PI * weights.reduce((a, b) => a + b * b, 0)))
    const R = Math.min(62, fit)
    const bodies = items.map((it, i) => {
      const r = Math.max(27, R * weights[i])
      Object.assign(it.style, { width: `${r * 2}px`, height: `${r * 2}px`, fontSize: `${Math.max(10, Math.min(13, r / 4))}px` })
      return Bodies.circle(W * (0.2 + 0.6 * ((i * 0.618) % 1)), -r - i * 46, r, { restitution: 0.35, friction: 0.05, frictionAir: 0.012 })
    })
    const wall = (x: number, y: number, w: number, h: number) => Bodies.rectangle(x, y, w, h, { isStatic: true })
    let walls: Matter.Body[] = []
    const build = () => { Composite.remove(engine.world, walls); walls = [wall(W / 2, H + 40, W * 3, 80), wall(-40, 0, 80, H * 8), wall(W + 40, 0, 80, H * 8)]; Composite.add(engine.world, walls) }
    build(); Composite.add(engine.world, bodies)
    const paint = () => bodies.forEach((b, i) => { items[i].style.transform = `translate(${b.position.x - b.circleRadius!}px, ${b.position.y - b.circleRadius!}px)` })

    if (reducedMotion() || !firstTime('bubbles')) for (let i = 0; i < 420; i++) Engine.update(engine, 1000 / 60)
    paint(); el.dataset.ready = 'true'

    let raf = 0; let visible = false; let grab: Matter.Constraint | null = null; let last = 0
    const tick = (t: number) => {
      const steps = last ? Math.min(3, Math.max(1, Math.round((t - last) / 16.7))) : 1; last = t
      for (let i = 0; i < steps; i++) Engine.update(engine, 1000 / 60)
      paint()
      raf = visible && (grab || bodies.some((b) => !b.isSleeping)) ? requestAnimationFrame(tick) : 0
    }
    const run = () => { if (!raf && visible) { last = 0; raf = requestAnimationFrame(tick) } }
    const offVis = watchVisible(el, (v) => { visible = v; run() })

    const at = (e: PointerEvent) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const down = (e: PointerEvent) => {
      const i = items.indexOf((e.target as HTMLElement).closest('.bubble') as HTMLElement)
      if (i < 0 || e.pointerType === 'touch' || reducedMotion()) return // touch keeps scrolling the page
      const p = at(e); const b = bodies[i]
      grab = Constraint.create({ pointA: p, bodyB: b, pointB: { x: p.x - b.position.x, y: p.y - b.position.y }, stiffness: 0.12, damping: 0.1, length: 0 })
      Composite.add(engine.world, grab); bodies.forEach((x) => Matter.Sleeping.set(x, false)); run()
    }
    const move = (e: PointerEvent) => { if (grab) { const p = at(e); grab.pointA = { x: Math.max(0, Math.min(W, p.x)), y: Math.max(0, Math.min(H, p.y)) } } }
    const up = () => { if (grab) { Composite.remove(engine.world, grab); grab = null } }
    el.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    const ro = new ResizeObserver(() => {
      if (el.clientWidth === W || !el.clientWidth) return
      const k = el.clientWidth / W; W = el.clientWidth; build()
      bodies.forEach((b) => { Matter.Sleeping.set(b, false); Body.setPosition(b, { x: b.position.x * k, y: b.position.y }) })
      if (reducedMotion()) { for (let i = 0; i < 300; i++) Engine.update(engine, 1000 / 60); paint() } else run()
    })
    ro.observe(el)
    return () => {
      cancelAnimationFrame(raf); offVis(); ro.disconnect(); Composite.clear(engine.world, false); Engine.clear(engine)
      el.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
    }
  }, [key])

  return (
    <>
      <div className="bubbles" ref={box} style={{ height: H }}>
        {sectors.map((s) => (
          <button key={s.name} type="button" className="bubble" aria-pressed={s.name === current?.name} aria-label={`${s.name}, ${s.investors.length} saved investor${s.investors.length === 1 ? '' : 's'}`} onClick={() => setOpen(s.name)}>
            <strong className="num">{s.investors.length}</strong><span>{s.name}</span>
          </button>
        ))}
      </div>
      {current && <p className="bubbles__note" aria-live="polite"><strong>{current.name}</strong> {current.investors.slice(0, 3).join(', ')}{current.investors.length > 3 && ` and ${current.investors.length - 3} more`}</p>}
    </>
  )
}
