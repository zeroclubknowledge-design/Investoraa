/** AOS reveals for the two catalogue-style pages. AOS only watches window scrolling, and Investoraa scrolls
 *  inside its own panel, so an IntersectionObserver triggers AOS's animations instead of its scroll handler. */
import { useEffect, useRef, type ReactNode } from 'react'
import 'aos/dist/aos.css'
import { reducedMotion } from './util'

export function Reveal({ children, className, style }: { children: ReactNode; className?: string; style?: React.CSSProperties }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (reducedMotion() || !box.current) return
    const root = box.current.closest('.main__scroll')
    const below = ([...box.current.children] as HTMLElement[]).filter((x) => x.getBoundingClientRect().top > innerHeight * 0.9)
    // Only what starts off screen is animated; nothing already visible is ever hidden.
    below.forEach((x) => { x.dataset.aos = 'fade-up'; x.dataset.aosDuration = '500'; x.dataset.aosEasing = 'ease-out-quart'; x.classList.add('aos-init') })
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('aos-animate'); io.unobserve(e.target) } }), { root, rootMargin: '0px 0px 80px 0px' })
    below.forEach((x) => io.observe(x))
    return () => { io.disconnect(); below.forEach((x) => { delete x.dataset.aos; x.classList.remove('aos-init', 'aos-animate') }) }
  }, [])
  return <div ref={box} className={className} style={style}>{children}</div>
}
