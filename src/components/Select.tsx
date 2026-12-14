/**
 * Investoraa dropdown — replaces the device's own option picker with the brand's
 * animated glass card (rich black flowing into cobalt and electric blue), in the
 * same spirit as the GORPAT dropdown.
 *
 * Drop-in for <select>: pass <option> children, `value` and `onChange`. onChange gets
 * an object shaped like a native change event ({ target: { value } }), so existing
 * handlers keep working. Keyboard: ↑/↓, Home/End, Enter/Space to choose, Esc/Tab to
 * close, type letters to jump. Opens under the field, or above it when there's no room.
 */
import { Children, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

type Opt = { value: string; label: string; disabled: boolean }
type Props = {
  value: string | number
  onChange: (e: { target: { value: string } }) => void
  children: ReactNode
  className?: string
  style?: CSSProperties
  disabled?: boolean
  id?: string
  'aria-label'?: string
  'aria-invalid'?: boolean
}

const text = (n: ReactNode): string =>
  n == null || typeof n === 'boolean' ? '' : typeof n === 'string' || typeof n === 'number' ? String(n)
    : Array.isArray(n) ? n.map(text).join('') : isValidElement<{ children?: ReactNode }>(n) ? text(n.props.children) : ''

function readOptions(children: ReactNode): Opt[] {
  const out: Opt[] = []
  Children.forEach(children, (c) => {
    if (!isValidElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>(c)) return
    if (c.type === 'option') {
      const label = text(c.props.children)
      out.push({ value: c.props.value != null ? String(c.props.value) : label, label, disabled: !!c.props.disabled })
    } else out.push(...readOptions(c.props.children))
  })
  return out
}

const CALM = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-reduced-motion: reduce)') : null

export function Select({ value, onChange, children, className, style, disabled, id, ...aria }: Props) {
  const opts = readOptions(children)
  const current = opts.findIndex((o) => o.value === String(value))
  const [phase, setPhase] = useState<'closed' | 'open' | 'in' | 'out'>('closed')
  const [active, setActive] = useState(0)
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxHeight: number; up: boolean }>({ left: 0, width: 220, maxHeight: 320, up: false })
  const trig = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const listId = useId()
  const typed = useRef({ s: '', t: 0 })
  const isOpen = phase === 'open' || phase === 'in'

  const place = useCallback(() => {
    const r = trig.current?.getBoundingClientRect(); if (!r) return
    const width = Math.max(r.width, 200)
    const left = Math.min(Math.max(8, r.left), innerWidth - width - 8)
    const below = innerHeight - r.bottom - 12; const above = r.top - 12
    const want = Math.min(340, (list.current?.scrollHeight ?? 320) + 2)
    const down = below >= Math.min(want, 200) || below >= above
    setPos(down
      ? { left, width, top: r.bottom + 6, maxHeight: Math.min(want, below), up: false }
      : { left, width, bottom: innerHeight - r.top + 6, maxHeight: Math.min(want, above), up: true })
  }, [])

  const show = () => { if (disabled) return; setActive(Math.max(0, current)); place(); setPhase('open') }
  const close = useCallback((refocus = true) => {
    setPhase((p) => (p === 'closed' ? p : CALM?.matches ? 'closed' : 'out'))
    if (refocus) trig.current?.focus({ preventScroll: true })
  }, [])

  // open → in on the next frame so the CSS transition runs; out → closed after it ends.
  useEffect(() => {
    if (phase === 'open') { const r = requestAnimationFrame(() => setPhase('in')); return () => cancelAnimationFrame(r) }
    if (phase === 'out') { const t = setTimeout(() => setPhase('closed'), 180); return () => clearTimeout(t) }
  }, [phase])

  // Follow the field while open (scrolling containers, resizes); close on navigation.
  useEffect(() => {
    if (!isOpen) return
    let raf = 0
    const tick = () => { place(); raf = requestAnimationFrame(tick) }
    raf = requestAnimationFrame(tick)
    const onHash = () => close(false)
    addEventListener('hashchange', onHash)
    return () => { cancelAnimationFrame(raf); removeEventListener('hashchange', onHash) }
  }, [isOpen, place, close])

  useLayoutEffect(() => {
    if (phase !== 'open') return
    list.current?.focus({ preventScroll: true })
    const li = list.current?.children[Math.max(0, current)] as HTMLElement | undefined
    if (li && list.current) list.current.scrollTop = li.offsetTop - list.current.clientHeight / 2 + li.offsetHeight / 2
  }, [phase, current])

  const focusItem = (i: number) => {
    const n = opts.length; if (!n) return
    i = (i + n) % n; setActive(i)
    const l = list.current; const li = l?.children[i] as HTMLElement | undefined
    if (l && li) {
      if (li.offsetTop < l.scrollTop) l.scrollTop = li.offsetTop - 4
      else if (li.offsetTop + li.offsetHeight > l.scrollTop + l.clientHeight) l.scrollTop = li.offsetTop + li.offsetHeight - l.clientHeight + 4
    }
  }
  const step = (d: number) => {
    let i = active
    for (let k = 0; k < opts.length; k++) { i = (i + d + opts.length) % opts.length; if (!opts[i].disabled) break }
    focusItem(i)
  }
  const choose = (i: number) => {
    const o = opts[i]; if (!o || o.disabled) return
    close()
    if (o.value !== String(value)) onChange({ target: { value: o.value } })
  }
  const onListKey = (e: React.KeyboardEvent) => {
    const k = e.key
    if (k === 'ArrowDown') { e.preventDefault(); step(1) }
    else if (k === 'ArrowUp') { e.preventDefault(); step(-1) }
    else if (k === 'Home') { e.preventDefault(); focusItem(0) }
    else if (k === 'End') { e.preventDefault(); focusItem(opts.length - 1) }
    else if (k === 'Enter' || k === ' ') { e.preventDefault(); choose(active) }
    else if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
    else if (k === 'Tab') { e.preventDefault(); close() }
    else if (k.length === 1 && /\S/.test(k)) {
      const t = typed.current; clearTimeout(t.t); t.s += k.toLowerCase(); t.t = window.setTimeout(() => { t.s = '' }, 600)
      const i = opts.findIndex((o) => o.label.toLowerCase().startsWith(t.s)); if (i >= 0) focusItem(i)
    }
  }

  const label = current >= 0 ? opts[current].label : ''
  const placeholder = current < 0 || (opts[current].value === '' && /^(select|choose|—|-)/i.test(label))

  return (
    <>
      <button
        ref={trig} id={id} type="button" disabled={disabled}
        className={['is-trigger', className ?? 'select', placeholder && 'is-placeholder'].filter(Boolean).join(' ')} style={style}
        aria-haspopup="listbox" aria-expanded={isOpen} aria-controls={isOpen ? listId : undefined}
        aria-label={aria['aria-label'] ? `${aria['aria-label']}: ${label}` : undefined} aria-invalid={aria['aria-invalid']}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); if (isOpen) close(); else show() }}
        onKeyDown={(e) => {
          // If focus landed back on the field while the card is open (e.g. via its <label>), keys still drive the card.
          if (isOpen) { onListKey(e); list.current?.focus({ preventScroll: true }); return }
          if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show() }
        }}
      >
        <span className="is-value">{label}</span>
        <svg className="is-chev" viewBox="0 0 12 8" aria-hidden="true"><path d="M1 1.5 6 6.5l5-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
      </button>
      {phase !== 'closed' && createPortal(
        <>
          <div className={phase === 'out' ? 'is-scrim out' : 'is-scrim'} onMouseDown={(e) => { e.preventDefault(); close() }} onClick={(e) => e.stopPropagation()} />
          <div className={['is-pop', pos.up && 'up', phase === 'in' && 'in', phase === 'out' && 'out'].filter(Boolean).join(' ')}
            style={{ left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom, maxHeight: pos.maxHeight }}
            onClick={(e) => e.stopPropagation()}>
            <span className="is-glow a" aria-hidden /><span className="is-glow b" aria-hidden /><span className="is-shine" aria-hidden />
            <ul ref={list} className="is-list" role="listbox" id={listId} tabIndex={-1} aria-label={aria['aria-label']}
              aria-activedescendant={`${listId}-${active}`} onKeyDown={onListKey}>
              {opts.map((o, i) => (
                <li key={o.value + i} id={`${listId}-${i}`} role="option" aria-selected={i === current} aria-disabled={o.disabled || undefined}
                  className={['is-opt', i === active && 'active', o.disabled && 'disabled'].filter(Boolean).join(' ')}
                  style={{ '--i': Math.min(i, 10) } as CSSProperties}
                  onMouseMove={() => { if (i !== active) setActive(i) }} onClick={() => choose(i)}>
                  <span>{o.label}</span>
                  <svg className="is-check" viewBox="0 0 20 20" aria-hidden="true"><path d="M5 10.5 8.5 14 15 6.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                </li>
              ))}
            </ul>
          </div>
        </>,
        document.body,
      )}
    </>
  )
}
