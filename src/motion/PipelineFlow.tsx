/** Pipeline as a river: the band narrows as investors drop away between stages. Drawn with Paper.js. */
import { useEffect, useRef, useState } from 'react'
import paper from 'paper/dist/paper-core'
import { firstTime, reducedMotion, watchVisible } from './util'

const H = 132

export default function PipelineFlow({ stages }: { stages: { label: string; now: number; reached: number }[] }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [hover, setHover] = useState<number | null>(null)
  const key = stages.map((s) => s.reached).join()

  useEffect(() => {
    const c = canvas.current; if (!c) return
    const reached = key.split(',').map(Number)
    const max = Math.max(1, ...reached)
    const still = reducedMotion()
    const scope = new paper.PaperScope()
    scope.setup(c)
    const { view } = scope
    const band = new scope.Path({ closed: true })
    const dots = still ? [] : Array.from({ length: 12 }, () => new scope.Path.Circle({ center: [-20, H / 2], radius: 2.2, fillColor: 'white' }))
    const half = reached.map((n) => (n ? 5 + (n / max) * (H * 0.4) : 1.2))
    let grow = still || !firstTime('flow') ? 1 : 0

    const at = (x: number, w: number) => {
      const col = w / half.length; const f = x / col - 0.5
      const i = Math.max(0, Math.min(half.length - 1, Math.floor(f))); const j = Math.min(half.length - 1, i + 1)
      const u = Math.max(0, Math.min(1, f - i)); const e = u * u * (3 - 2 * u)
      return (half[i] + (half[j] - half[i]) * e) * grow
    }
    const draw = () => {
      const w = view.size.width; const n = 64
      const top = Array.from({ length: n + 1 }, (_, i) => new scope.Point((i / n) * w, H / 2 - at((i / n) * w, w)))
      const bottom = Array.from({ length: n + 1 }, (_, i) => new scope.Point(w - (i / n) * w, H / 2 + at(w - (i / n) * w, w)))
      band.segments = [...top, ...bottom].map((p) => new scope.Segment(p))
      band.fillColor = new scope.Color({ gradient: { stops: [['#0806B5', 0], ['#0A13DE', 0.55], ['#483FFC', 1]] as unknown as paper.GradientStop[] }, origin: [0, 0], destination: [w, 0] } as unknown as paper.Color)
    }
    draw()
    view.onResize = draw
    if (still) { view.update(); return () => { view.remove(); scope.project.remove() } }
    view.onFrame = (e: { delta: number; time: number }) => {
      if (grow < 1) { grow = Math.min(1, grow + (1 - grow) * Math.min(1, e.delta * 6) + 0.002); draw() }
      const w = view.size.width
      dots.forEach((d, i) => {
        // Each light follows one lane and stops where that lane has run out of investors.
        const x = ((e.time * 0.055 + i / dots.length) % 1) * w
        const a = at(x, w); const lane = (((i * 7) % 11) / 10 - 0.5) * 1.5
        d.position = new scope.Point(x, H / 2 + lane * a * 0.9)
        d.opacity = a < 6 ? 0 : 0.75 * Math.min(1, x / 40, (w - x) / 40)
      })
    }
    const off = watchVisible(c, (v) => (v ? view.play() : view.pause()))
    return () => { off(); view.onFrame = null; view.pause(); view.remove(); scope.project.remove() }
  }, [key])

  return (
    <div className="flow" onMouseLeave={() => setHover(null)}>
      <canvas ref={canvas} className="flow__canvas" data-paper-resize="true" aria-hidden />
      <ol className="flow__stages" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((s, i) => (
          <li key={s.label} data-on={hover === i} onMouseEnter={() => setHover(i)}>
            <strong className="num">{s.now}</strong><span>{s.label}</span>
            <em className="num">{s.reached} here or further</em>
          </li>
        ))}
      </ol>
    </div>
  )
}
