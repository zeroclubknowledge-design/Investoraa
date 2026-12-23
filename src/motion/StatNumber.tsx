import { useEffect, useRef } from 'react'
import { animate } from 'animejs'
import { reducedMotion } from './util'

const seen = new Map<string, number>()

/** Counts from the figure you last saw to the current one, so a change is noticeable and a repeat visit is still. */
export function StatNumber({ id, value }: { id: string; value: number }) {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const from = seen.get(id) ?? 0
    seen.set(id, value)
    if (from === value || reducedMotion() || !el.current) return
    const o = { v: from }
    const show = () => { if (el.current) el.current.textContent = String(Math.round(o.v)) }
    const a = animate(o, { v: value, duration: 700, ease: 'out(4)', onUpdate: show, onComplete: show })
    return () => { a.cancel(); if (el.current) el.current.textContent = String(value) }
  }, [id, value])
  return <><span className="sr-only">{value}</span><span aria-hidden ref={el}>{value}</span></>
}
