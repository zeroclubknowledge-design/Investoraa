import { Component, lazy, Suspense, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { reducedMotion } from './util'

const CapitalScene = lazy(() => import('./CapitalScene'))

/** The panel is complete without WebGL, so a failed scene simply isn't there. */
class Optional extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() { return this.state.failed ? null : this.props.children }
}

const EXAMPLES = ['angel networks for healthtech', 'climate funds investing in Europe', 'seed fintech funds in Nigeria']

function TypedExamples() {
  const el = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!el.current) return
    if (reducedMotion()) { el.current.textContent = EXAMPLES[2]; return }
    let typed: { destroy: () => void } | undefined; let gone = false
    // Runs through the examples once and rests on the last one.
    void import('typed.js').then(({ default: Typed }) => {
      if (!gone && el.current) typed = new Typed(el.current, { strings: EXAMPLES, typeSpeed: 34, backSpeed: 16, backDelay: 1500, startDelay: 900, loop: false, smartBackspace: false, cursorChar: '' })
    })
    return () => { gone = true; typed?.destroy() }
  }, [])
  return <p className="typed-line"><span className="sr-only">For example, find {EXAMPLES[2]}.</span><span aria-hidden>Find <span ref={el} className="typed-line__q" /></span></p>
}

const wide = matchMedia('(min-width: 761px)')
const onWide = (cb: () => void) => { wide.addEventListener('change', cb); return () => wide.removeEventListener('change', cb) }

export function BrandPanel({ children, energy }: { children: string; energy?: number }) {
  const isWide = useSyncExternalStore(onWide, () => wide.matches)
  return (
    <div className="onboard__brand">
      {isWide && <Optional><Suspense fallback={null}><CapitalScene energy={energy} /></Suspense></Optional>}
      <img src="/brand/investoraa-logo-white.png" alt="investoraa" />
      <div className="onboard__pitch">
        <h1>Discover capital. Connect with investors. Raise smarter.</h1>
        <TypedExamples />
        <p>{children}</p>
        <p className="onboard__legal">Investoraa is a research and organisation tool. It isn’t a broker or adviser and doesn’t guarantee introductions or funding.</p>
      </div>
    </div>
  )
}
