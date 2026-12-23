import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type RefObject } from 'react'
import { animate } from 'motion/react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

const query = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)')
export const reducedMotion = () => !!query?.matches
export const useReducedMotionPref = () => useSyncExternalStore(
  (cb) => { query?.addEventListener('change', cb); return () => query?.removeEventListener('change', cb) }, reducedMotion, () => false)

/** Entrances that should play once per visit, not every time a page is opened. */
const played = new Set<string>()
export function firstTime(key: string) { if (played.has(key)) return false; played.add(key); return true }

/** True while the element is on screen and the tab is visible, so loops can stop when nobody sees them. */
export function watchVisible(el: Element, cb: (visible: boolean) => void) {
  let on = false; let last: boolean | null = null
  const emit = () => { const v = on && !document.hidden; if (v !== last) { last = v; cb(v) } }
  const io = new IntersectionObserver(([e]) => { on = e.isIntersecting; emit() })
  io.observe(el); document.addEventListener('visibilitychange', emit)
  return () => { io.disconnect(); document.removeEventListener('visibilitychange', emit) }
}

/**
 * Plays an exit after React removes an overlay. A lifeless copy fades out while the
 * real element (and its focus handling) is already gone, so closing never waits.
 */
export function useExit(ref: RefObject<HTMLElement | null>, kind: 'overlay' | 'modal' | 'drawer') {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    return () => {
      if (reducedMotion()) return
      const ghost = el.cloneNode(true) as HTMLElement
      const values = [...el.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')].map((x) => x.value)
      const scroll = el.querySelector('.drawer__body, .modal__body')?.scrollTop ?? 0
      queueMicrotask(() => {
        if (el.isConnected) return // StrictMode re-run, not a real close
        ghost.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea').forEach((x, i) => { if (x.type !== 'file') x.value = values[i] })
        ghost.inert = true; ghost.setAttribute('aria-hidden', 'true'); ghost.removeAttribute('role')
        Object.assign(ghost.style, { animation: 'none', pointerEvents: 'none' })
        document.body.append(ghost)
        const body = ghost.querySelector('.drawer__body, .modal__body'); if (body) body.scrollTop = scroll
        const to = kind === 'drawer' ? { opacity: 0, x: 28 } : { opacity: 0 }
        const done = () => ghost.remove()
        animate(ghost, to, { duration: 0.16, ease: [0.4, 0, 1, 1] }).then(done, done)
        setTimeout(done, 400)
      })
    }
  }, [ref, kind])
}

/** Eased wheel scrolling for the page area. Touch, keyboard and nested scroll areas stay native. */
export function useSmoothScroll(wrapper: RefObject<HTMLElement | null>, content: RefObject<HTMLElement | null>, resetKey: string) {
  const reduced = useReducedMotionPref()
  const lenis = useRef<Lenis | null>(null)
  useEffect(() => {
    if (reduced || !wrapper.current || !content.current) return
    const l = new Lenis({ wrapper: wrapper.current, content: content.current, lerp: 0.16, allowNestedScroll: true, autoRaf: true })
    lenis.current = l
    return () => { l.destroy(); lenis.current = null }
  }, [reduced, wrapper, content])
  useEffect(() => {
    if (lenis.current) lenis.current.scrollTo(0, { immediate: true, force: true })
    else wrapper.current?.scrollTo(0, 0)
  }, [resetKey, wrapper])
}
