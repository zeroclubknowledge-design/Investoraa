import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion } from 'motion/react'
import { useExit } from '../motion/util'
import { ICONS, type IconName } from './icons.generated'
import { initials, monoTone } from '../lib/format'

// ---------- Icon (Spyda Solar line-duotone set) ----------
export function Icon({ name, size = 18, className, label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <svg
      className={['icon', className].filter(Boolean).join(' ')}
      width={size} height={size} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg"
      role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} focusable="false"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }}
    />
  )
}

// ---------- Button ----------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'default' | 'primary' | 'ghost' | 'danger' | 'danger-solid' | 'ai'
  size?: 'md' | 'sm'
  icon?: IconName
  iconOnly?: boolean
  loading?: boolean
  ref?: React.Ref<HTMLButtonElement>
}
export function Button({ variant = 'default', size = 'md', icon, iconOnly, loading, children, className, disabled, type = 'button', ...rest }: BtnProps) {
  const cls = ['btn', variant !== 'default' && `btn--${variant}`, size === 'sm' && 'btn--sm', iconOnly && 'btn--icon', className].filter(Boolean).join(' ')
  return (
    <button type={type} className={cls} disabled={disabled || loading} aria-busy={loading || undefined} {...rest}>
      {loading ? <Icon name="Refresh" size={size === 'sm' ? 14 : 16} className="spin" /> : icon && <Icon name={icon} size={size === 'sm' ? 15 : 17} />}
      {children}
    </button>
  )
}

export function Badge({ tone, children, icon }: { tone?: 'blue' | 'success' | 'warning' | 'error' | 'demo'; children: ReactNode; icon?: IconName }) {
  return <span className={['badge', tone && `badge--${tone}`].filter(Boolean).join(' ')}>{icon && <Icon name={icon} size={13} />}{children}</span>
}

export function DemoBadge() {
  return <Badge tone="demo" icon="Danger">Demo data · unverified</Badge>
}

export function Mono({ id, name, large }: { id: string; name: string; large?: boolean }) {
  return <span className={['mono', large && 'mono--lg'].filter(Boolean).join(' ')} data-tone={monoTone(id)} aria-hidden>{initials(name)}</span>
}

export function Empty({ icon = 'Search', title, children, action }: { icon?: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty" role="status">
      <div className="empty__icon"><Icon name={icon} size={22} /></div>
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  )
}

export function Notice({ tone, icon = 'Info', children }: { tone?: 'warning'; icon?: IconName; children: ReactNode }) {
  return <div className={['notice', tone && `notice--${tone}`].filter(Boolean).join(' ')}><Icon name={icon} size={17} /><div>{children}</div></div>
}

// ---------- Overlay primitives ----------
function useEscape(onClose: () => void, active = true) {
  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); onClose() } }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose, active])
}

function useFocusTrap(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = ref.current; if (!el) return
    const prev = document.activeElement as HTMLElement | null
    const first = el.querySelector<HTMLElement>('[autofocus], input, select, textarea, button:not([disabled])')
    ;(first ?? el).focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')].filter((x) => x.offsetParent !== null)
      if (!items.length) return
      const a = items[0]; const z = items[items.length - 1]
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
    }
    el.addEventListener('keydown', onKey)
    return () => { el.removeEventListener('keydown', onKey); prev?.focus?.() }
  }, [ref])
}

export function Modal({ title, onClose, children, footer, wide }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  useEscape(onClose)
  useFocusTrap(ref)
  useExit(back, 'overlay')
  useExit(ref, 'modal')
  return createPortal(
    <>
      <div className="overlay" ref={back} onClick={onClose} />
      <div className={['modal', wide && 'modal--wide'].filter(Boolean).join(' ')} role="dialog" aria-modal="true" aria-label={title} ref={ref} tabIndex={-1}>
        <div className="modal__head"><h2>{title}</h2><Button variant="ghost" size="sm" iconOnly icon="Close" aria-label="Close" onClick={onClose} style={{ marginLeft: 'auto' }} /></div>
        <div className="modal__body">{children}</div>
        {footer && <div className="modal__foot">{footer}</div>}
      </div>
    </>,
    document.body,
  )
}

export function Drawer({ label, onClose, head, children, footer }: { label: string; onClose: () => void; head: ReactNode; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLDivElement>(null)
  useEscape(onClose)
  useFocusTrap(ref)
  useExit(back, 'overlay')
  useExit(ref, 'drawer')
  return createPortal(
    <>
      <div className="overlay" ref={back} onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={label} ref={ref} tabIndex={-1}>
        <div className="drawer__head">{head}<Button variant="ghost" size="sm" iconOnly icon="Close" aria-label="Close" onClick={onClose} style={{ marginLeft: 'auto' }} /></div>
        <div className="drawer__body">{children}</div>
        {footer && <div className="drawer__foot">{footer}</div>}
      </aside>
    </>,
    document.body,
  )
}

export function Confirm({ title, children, confirmLabel = 'Delete', onConfirm, onClose }: { title: string; children: ReactNode; confirmLabel?: string; onConfirm: () => void; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="danger-solid" onClick={() => { onConfirm(); onClose() }}>{confirmLabel}</Button></>}>
      <p style={{ color: 'var(--text-2)' }}>{children}</p>
    </Modal>
  )
}

/** Dropdown menu with outside-click, Escape and arrow-key support. */
export function Menu({ trigger, children, align = 'right', width }: { trigger: (p: { open: boolean; toggle: () => void; ref: React.Ref<HTMLButtonElement> }) => ReactNode; children: (close: () => void) => ReactNode; align?: 'left' | 'right'; width?: number }) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const btn = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const close = () => { setOpen(false); btn.current?.focus() }
  // The panel opens in the browser's top layer, so tables can't clip it, and is kept inside the screen on every side.
  useLayoutEffect(() => {
    const el = panel.current; const anchor = wrap.current
    if (!open || !el || !anchor) return
    el.showPopover?.()
    const place = () => {
      const gap = 10; const a = anchor.getBoundingClientRect()
      const vw = document.documentElement.clientWidth; const vh = window.innerHeight
      el.style.maxWidth = `${vw - gap * 2}px`
      if (width == null) el.style.minWidth = `${Math.min(vw - gap * 2, Math.max(200, a.width))}px`
      const w = el.offsetWidth; const h = el.scrollHeight + 2
      const below = vh - a.bottom - gap - 4; const above = a.top - gap - 4
      const up = h > below && above > below
      el.style.maxHeight = `${Math.max(120, up ? above : below)}px`
      const shown = Math.min(h, Math.max(120, up ? above : below))
      el.style.left = `${Math.max(gap, Math.min(align === 'left' ? a.left : a.right - w, vw - w - gap))}px`
      el.style.top = `${up ? a.top - 4 - shown : a.bottom + 4}px`
    }
    place()
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true)
    return () => { window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true) }
  }, [open, align, width])
  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('mousedown', onDown)
    wrap.current?.querySelector<HTMLElement>('.menu__item')?.focus({ preventScroll: true })
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])
  const onKey = (e: React.KeyboardEvent) => {
    if (!open) return
    if (e.key === 'Escape') { e.stopPropagation(); close() }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const items = [...(wrap.current?.querySelectorAll<HTMLElement>('.menu__item') ?? [])]
      const i = items.indexOf(document.activeElement as HTMLElement)
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus()
    }
  }
  return (
    <div ref={wrap} style={{ position: 'relative', display: 'inline-flex' }} onKeyDown={onKey} onClick={(e) => e.stopPropagation()}>
      {trigger({ open, toggle: () => setOpen((o) => !o), ref: btn })}
      {open && <div ref={panel} popover="manual" className="menu" role="menu" style={{ width }}>{children(close)}</div>}
    </div>
  )
}

export function MenuItem({ icon, children, onClick, danger, disabled }: { icon?: IconName; children: ReactNode; onClick: () => void; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" role="menuitem" className={['menu__item', danger && 'menu__item--danger'].filter(Boolean).join(' ')} onClick={onClick} disabled={disabled} style={disabled ? { opacity: 0.5, cursor: 'not-allowed' } : undefined}>
      {icon && <Icon name={icon} size={16} />}{children}
    </button>
  )
}

// ---------- Toasts ----------
type Toast = { id: number; text: string; tone: 'success' | 'warning' | 'error' | 'info'; action?: { label: string; run: () => void } }
let toasts: Toast[] = []
const toastSubs = new Set<() => void>()
let seq = 0
export function toast(text: string, tone: Toast['tone'] = 'success', action?: Toast['action']) {
  const t = { id: ++seq, text, tone, action }
  toasts = [...toasts.slice(-2), t]
  toastSubs.forEach((s) => s())
  setTimeout(() => { toasts = toasts.filter((x) => x.id !== t.id); toastSubs.forEach((s) => s()) }, action ? 7000 : 4000)
}
export function Toasts() {
  const list = useSyncExternalStore((cb) => { toastSubs.add(cb); return () => toastSubs.delete(cb) }, () => toasts)
  return (
    <div className="toasts" role="status" aria-live="polite">
      <AnimatePresence mode="popLayout">
      {list.map((t) => (
        <motion.div key={t.id} layout className={`toast toast--${t.tone}`}
          initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6, transition: { duration: 0.14 } }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}>
          <Icon name={t.tone === 'success' ? 'Check' : t.tone === 'error' ? 'Close' : t.tone === 'warning' ? 'Danger' : 'Info'} size={17} />
          <span>{t.text}</span>
          {t.action && <button onClick={() => { t.action!.run(); toasts = toasts.filter((x) => x.id !== t.id); toastSubs.forEach((s) => s()) }}>{t.action.label}</button>}
        </motion.div>
      ))}
      </AnimatePresence>
    </div>
  )
}

export function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t) }, [value, ms])
  return v
}
