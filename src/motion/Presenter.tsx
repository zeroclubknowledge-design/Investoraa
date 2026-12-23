/** Full-screen deck presenter: Swiper moves between slides, GSAP builds each one. */
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Swiper, SwiperSlide } from 'swiper/react'
import type { Swiper as SwiperType } from 'swiper'
import { EffectCreative } from 'swiper/modules'
import 'swiper/css'
import 'swiper/css/effect-creative'
import gsap from 'gsap'
import { Button } from '../components/ui'
import { SlideView } from '../components/SlideView'
import type { Deck } from '../lib/types'
import { reducedMotion } from './util'

export default function Presenter({ deck, company, start, onClose }: { deck: Deck; company: string; start: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const swiper = useRef<SwiperType | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const still = reducedMotion()

  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null
    root.current?.focus()
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === 'PageDown') swiper.current?.slideNext()
      if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); swiper.current?.slideNext() }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') swiper.current?.slidePrev()
    }
    window.addEventListener('keydown', h)
    return () => { window.removeEventListener('keydown', h); prev?.focus?.() }
  }, [onClose])

  // Build the slide that just became current: label, headline, then the supporting copy.
  useEffect(() => {
    if (still) return
    const el = root.current?.querySelectorAll('.swiper-slide')[i]; if (!el) return
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: 'power4.out' } })
        .from(el.querySelector('.slide-kicker'), { opacity: 0, duration: 0.4 }, 0.12)
        .from(el.querySelector('h2'), { clipPath: 'inset(0% 0% 100% 0%)', y: 28, duration: 0.7, clearProps: 'all' }, 0.16)
        .from(el.querySelector('.slide-body'), { clipPath: 'inset(0% 0% 100% 0%)', opacity: 0, duration: 0.8, clearProps: 'all' }, 0.34)
    })
    return () => ctx.revert()
  }, [i, still])

  const last = deck.slides.length - 1
  return createPortal(
    <div ref={root} tabIndex={-1} className="presenter" role="dialog" aria-modal="true" aria-label="Deck preview">
      <div className="presenter__stage">
        <Swiper modules={[EffectCreative]} initialSlide={start} speed={still ? 0 : 520} effect="creative" grabCursor
          creativeEffect={{ prev: { translate: ['-22%', 0, -1], opacity: 0 }, next: { translate: ['100%', 0, 0] } }}
          onSwiper={(s) => { swiper.current = s }} onSlideChange={(s) => setI(s.activeIndex)}>
          {deck.slides.map((s, n) => <SwiperSlide key={s.id} inert={n !== i}><SlideView slide={s} theme={deck.theme} n={n + 1} total={deck.slides.length} company={company} /></SwiperSlide>)}
        </Swiper>
      </div>
      <div className="presenter__bar">
        <Button icon="ChevronLeft" disabled={i === 0} onClick={() => swiper.current?.slidePrev()}>Previous</Button>
        <span className="num" aria-live="polite">Slide {i + 1} of {deck.slides.length}</span>
        <Button icon="ChevronRight" disabled={i === last} onClick={() => swiper.current?.slideNext()}>Next</Button>
        <Button icon="Close" onClick={onClose}>Close</Button>
      </div>
      <p className="presenter__notes">{deck.slides[i].notes}</p>
      <div className="presenter__progress" aria-hidden><i style={{ transform: `scaleX(${(i + 1) / deck.slides.length})` }} /></div>
    </div>,
    document.body,
  )
}
