import { useCoverArt } from '../motion/coverArt'
import type { DeckTheme, Slide } from '../lib/types'

/** Renders slide text, highlighting "[Add …]" prompts so gaps are never mistaken for content. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[Add [^\]]+\])/g)
  return <>{parts.map((p, i) => (p.startsWith('[Add ') ? <span className="placeholder" key={i}>{p}</span> : p))}</>
}

export function SlideView({ slide, theme, n, total, company }: { slide?: Slide; theme: DeckTheme; n?: number; total?: number; company?: string }) {
  const art = useCoverArt(slide?.type === 'Cover' ? slide.id : undefined, theme)
  if (!slide) return <div className={`slide-canvas theme-${theme}`} />
  return (
    <div className={`slide-canvas theme-${theme}`}>
      {art && <img className="slide-art" src={art} alt="" />}
      <div className="slide-kicker">{slide.type === 'Custom' ? '' : slide.type}</div>
      <h2><Rich text={slide.title} /></h2>
      <div className="slide-body"><Rich text={slide.body} /></div>
      <div className="slide-foot">
        {theme !== 'Light' ? <img src="/brand/investoraa-logo-white.png" alt="" /> : <span />}
        <span>{company}</span>
        {n != null && <span className="num">{n} / {total}</span>}
      </div>
    </div>
  )
}
