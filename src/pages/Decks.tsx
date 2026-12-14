import { useEffect, useRef, useState } from 'react'
import { Select } from '../components/Select'
import { createPortal } from 'react-dom'
import { Badge, Button, Confirm, Empty, Icon, Menu, MenuItem, Modal, Notice, toast } from '../components/ui'
import { deleteDeck, logActivity, saveDeck, uid, useStore } from '../lib/store'
import { money, relative } from '../lib/format'
import { navigate } from '../lib/router'
import { SLIDE_TYPES, type CompanyProfile, type Deck, type DeckTheme, type Slide, type SlideType } from '../lib/types'

const ph = (what: string) => `[Add ${what}]`

/** Default outline (PRD §13.3), filled only from the company profile; gaps become visible prompts. */
export function outline(p: CompanyProfile | null): Slide[] {
  const c = p?.companyName || ph('company name')
  const body: Record<(typeof SLIDE_TYPES)[number], string> = {
    Cover: `${p?.description || ph('one-line description')}\n\n${p?.website || ph('website')}${p?.ownerName ? `\nPresented by ${p.ownerName}` : ''}`,
    Problem: `${ph('the specific customer problem')}\n${ph('evidence: research, quotes or data')}`,
    Solution: `${ph('your product or service')}\n${ph('how it solves the problem')}`,
    Product: `${ph('how it works — steps, screenshots or a demo')}`,
    Market: `Target customer: ${ph('who buys')}\nMarket size: ${ph('sizing with assumptions and sources')}`,
    'Business model': `${p?.businessModel || ph('revenue model and pricing')}\n${ph('unit economics, if available')}`,
    Traction: p?.traction || `${ph('verified usage, revenue, pilots or partnerships')}`,
    'Go-to-market': `${ph('acquisition channels and sales motion')}`,
    Competition: `${ph('alternatives customers use today')}\n${ph('how you’re different — avoid unsupported claims')}`,
    Team: `${p?.ownerName ? `${p.ownerName} — ${ph('role and relevant experience')}` : ph('founders and relevant experience')}`,
    Financials: `${ph('historical performance')}\n${ph('forecast and key assumptions')}`,
    'The ask': `Raising ${p?.fundingTarget ? money(p.fundingTarget) : ph('amount')}${p?.stage ? ` · ${p.stage}` : ''}\nUse of funds: ${ph('allocation')}\nMilestones: ${ph('what this round achieves')}`,
  }
  return SLIDE_TYPES.map((t) => ({ id: uid('sl'), type: t, title: t === 'Cover' ? c : t, body: body[t], notes: '' }))
}

// ================= Deck list =================
export function DecksPage() {
  const decks = useStore((s) => s.decks)
  const profile = useStore((s) => s.profile)
  const [creating, setCreating] = useState(false)
  const [confirm, setConfirm] = useState<Deck | null>(null)
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Pitch decks</h1><div className="page-head__sub">Build an investor deck from your company profile. Every slide is editable and exports to PDF.</div></div>
        <div className="page-head__actions"><Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New deck</Button></div>
      </div>
      <Notice icon="Sparkles"><strong>AI generation is off</strong> until an AI provider is configured. New decks start from the standard 12-slide outline, filled from your company profile; anything missing shows as a highlighted prompt for you to complete.</Notice>
      <div style={{ marginTop: 14 }}>
        {decks.length === 0 ? <div className="card"><Empty icon="Deck" title="No decks yet" action={<Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New deck</Button>}>Start with the standard outline: cover, problem, solution, market, traction, team and the ask.</Empty></div> : (
          <div className="grid grid-3">
            {decks.map((d) => (
              <div key={d.id} className="card" style={{ overflow: 'hidden' }}>
                <a href={`#/decks/${d.id}`} style={{ display: 'block', padding: 10, background: 'var(--surface-secondary)' }} aria-label={`Open ${d.title}`}>
                  <SlideView slide={d.slides[0]} theme={d.theme} />
                </a>
                <div style={{ padding: '10px 14px 14px', display: 'flex', alignItems: 'center', gap: 8 }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <a href={`#/decks/${d.id}`} style={{ color: 'var(--text)', fontWeight: 600 }}>{d.title}</a>
                    <div className="muted">{d.slides.length} slides · edited {relative(d.updatedAt)}</div>
                  </div>
                  <Badge tone={d.status === 'Ready' ? 'success' : undefined} icon={d.status === 'Ready' ? 'Check' : 'Pen'}>{d.status}</Badge>
                  <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} size="sm" variant="ghost" iconOnly icon="Dots" aria-label={`Actions for ${d.title}`} aria-expanded={open} onClick={toggle} />}>
                    {(close) => <>
                      <MenuItem icon="Pen" onClick={() => { close(); navigate(`/decks/${d.id}`) }}>Edit</MenuItem>
                      <MenuItem icon="Copy" onClick={() => { close(); saveDeck({ ...structuredClone(d), id: uid('deck'), title: `${d.title} (copy)`, status: 'Draft', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() }); toast('Deck duplicated') }}>Duplicate</MenuItem>
                      <MenuItem icon="Trash" danger onClick={() => { close(); setConfirm(d) }}>Delete</MenuItem>
                    </>}
                  </Menu>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {creating && <NewDeckModal profile={profile} onClose={() => setCreating(false)} />}
      {confirm && <Confirm title={`Delete “${confirm.title}”?`} onClose={() => setConfirm(null)} onConfirm={() => { deleteDeck(confirm.id); toast('Deck deleted') }}>All {confirm.slides.length} slides will be deleted.</Confirm>}
    </div>
  )
}

function NewDeckModal({ profile, onClose }: { profile: CompanyProfile | null; onClose: () => void }) {
  const [title, setTitle] = useState(`${profile?.companyName || 'Company'} — Investor deck`)
  const [audience, setAudience] = useState('Seed investors')
  const [start, setStart] = useState<'outline' | 'blank'>('outline')
  const [theme, setTheme] = useState<DeckTheme>('Electric')
  const create = () => {
    const now = new Date().toISOString()
    const slides = start === 'outline' ? outline(profile) : [{ id: uid('sl'), type: 'Cover' as SlideType, title: profile?.companyName || 'Untitled', body: '', notes: '' }]
    const d: Deck = { id: uid('deck'), title: title.trim() || 'Untitled deck', audience, status: 'Draft', theme, slides, createdAt: now, updatedAt: now }
    saveDeck(d); logActivity('deck', `Created pitch deck “${d.title}”`, `#/decks/${d.id}`)
    onClose(); navigate(`/decks/${d.id}`)
  }
  return (
    <Modal title="New pitch deck" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" onClick={create}>Create deck</Button></>}>
      <label className="field"><span>Title</span><input className="input" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} /></label>
      <label className="field"><span>Audience</span><Select className="select" value={audience} onChange={(e) => setAudience(e.target.value)}>{['Pre-seed investors', 'Seed investors', 'Series A investors', 'Angels', 'Accelerator application', 'Grant committee'].map((a) => <option key={a}>{a}</option>)}</Select></label>
      <div className="field"><span>Start from</span>
        <div className="seg" role="group"><button aria-pressed={start === 'outline'} onClick={() => setStart('outline')}>Standard 12-slide outline</button><button aria-pressed={start === 'blank'} onClick={() => setStart('blank')}>Blank deck</button></div>
      </div>
      <div className="field"><span>Theme</span>
        <div className="seg" role="group">{(['Electric', 'Light', 'Midnight'] as DeckTheme[]).map((t) => <button key={t} aria-pressed={theme === t} onClick={() => setTheme(t)}>{t}</button>)}</div>
      </div>
      <Button variant="ai" icon="Sparkles" disabled title="Needs an AI provider">Generate with AI · not configured</Button>
    </Modal>
  )
}

/** Renders slide text, highlighting "[Add …]" prompts so gaps are never mistaken for content. */
function Rich({ text }: { text: string }) {
  const parts = text.split(/(\[Add [^\]]+\])/g)
  return <>{parts.map((p, i) => (p.startsWith('[Add ') ? <span className="placeholder" key={i}>{p}</span> : p))}</>
}

export function SlideView({ slide, theme, n, total, company }: { slide?: Slide; theme: DeckTheme; n?: number; total?: number; company?: string }) {
  if (!slide) return <div className={`slide-canvas theme-${theme}`} />
  return (
    <div className={`slide-canvas theme-${theme}`}>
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

// ================= Deck editor =================
export function DeckEditor({ id }: { id: string }) {
  const stored = useStore((s) => s.decks.find((d) => d.id === id))
  const company = useStore((s) => s.profile?.companyName ?? '')
  const [deck, setDeck] = useState<Deck | null>(stored ?? null)
  const [cur, setCur] = useState(0)
  const [saved, setSaved] = useState<'saved' | 'saving'>('saved')
  const [preview, setPreview] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [confirmSlide, setConfirmSlide] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => { if (stored && !deck) setDeck(stored) }, [stored, deck])
  // Autosave 600ms after the last edit.
  useEffect(() => {
    if (!deck || deck === stored) return
    setSaved('saving')
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => { timer.current = undefined; saveDeck({ ...deck, updatedAt: new Date().toISOString() }); setSaved('saved') }, 600)
    return () => window.clearTimeout(timer.current)
  }, [deck]) // eslint-disable-line react-hooks/exhaustive-deps

  // Flush a pending autosave when leaving the editor.
  const latest = useRef(deck); latest.current = deck
  useEffect(() => () => {
    if (timer.current !== undefined && latest.current) { window.clearTimeout(timer.current); saveDeck({ ...latest.current, updatedAt: new Date().toISOString() }) }
  }, [])

  useEffect(() => {
    if (!printing) return
    document.body.classList.add('printing')
    const done = () => { document.body.classList.remove('printing'); setPrinting(false) }
    window.addEventListener('afterprint', done, { once: true })
    const t = setTimeout(() => window.print(), 100)
    return () => { clearTimeout(t); window.removeEventListener('afterprint', done) }
  }, [printing])

  if (!deck) return <div className="page"><Empty icon="Deck" title="Deck not found" action={<Button onClick={() => navigate('/decks')}>Back to decks</Button>}>It may have been deleted.</Empty></div>
  const slides = deck.slides
  const s = slides[Math.min(cur, slides.length - 1)]
  const edit = (patch: Partial<Deck>) => setDeck((d) => (d ? { ...d, ...patch } : d))
  const editSlide = (patch: Partial<Slide>) => edit({ slides: slides.map((x) => (x.id === s.id ? { ...x, ...patch } : x)) })
  const move = (dir: -1 | 1) => {
    const i = slides.indexOf(s); const j = i + dir; if (j < 0 || j >= slides.length) return
    const next = [...slides]; [next[i], next[j]] = [next[j], next[i]]; edit({ slides: next }); setCur(j)
  }
  const add = (type: SlideType) => {
    const n: Slide = { id: uid('sl'), type, title: type === 'Custom' ? 'New slide' : type, body: '', notes: '' }
    const i = slides.indexOf(s) + 1; const next = [...slides]; next.splice(i, 0, n); edit({ slides: next }); setCur(i)
  }
  const dup = () => { const i = slides.indexOf(s) + 1; const next = [...slides]; next.splice(i, 0, { ...s, id: uid('sl') }); edit({ slides: next }); setCur(i) }
  const remove = () => { if (slides.length <= 1) return; const i = slides.indexOf(s); edit({ slides: slides.filter((x) => x.id !== s.id) }); setCur(Math.max(0, i - 1)) }
  const gaps = slides.reduce((n, x) => n + ((x.title + x.body).match(/\[Add [^\]]+\]/g)?.length ?? 0), 0)

  return (
    <div className="page page--wide">
      <div className="page-head">
        <button className="back" aria-label="Back to decks" onClick={() => navigate('/decks')}><Icon name="ChevronLeft" /></button>
        <div style={{ minWidth: 0 }}>
          <input className="input" style={{ fontSize: 18, fontWeight: 600, border: '1px solid transparent', height: 36, padding: '0 6px', marginLeft: -6, width: 'min(520px, 60vw)' }} value={deck.title} onChange={(e) => edit({ title: e.target.value })} aria-label="Deck title" />
          <div className="page-head__sub" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="save-state" aria-live="polite">{saved === 'saving' ? <><Icon name="Refresh" size={13} className="spin" />Saving…</> : <><Icon name="Check" size={13} />Saved</>}</span>
            <span>· {deck.audience}</span>
            {gaps > 0 && <Badge tone="warning" icon="Danger">{gaps} prompts to fill</Badge>}
          </div>
        </div>
        <div className="page-head__actions">
          <div className="seg" role="group" aria-label="Theme">{(['Electric', 'Light', 'Midnight'] as DeckTheme[]).map((t) => <button key={t} aria-pressed={deck.theme === t} onClick={() => edit({ theme: t })}>{t}</button>)}</div>
          <Button icon="Play" onClick={() => setPreview(true)}>Preview</Button>
          <Button icon={deck.status === 'Ready' ? 'Pen' : 'Check'} onClick={() => { edit({ status: deck.status === 'Ready' ? 'Draft' : 'Ready' }); if (deck.status === 'Draft') logActivity('deck', `Marked “${deck.title}” ready`, `#/decks/${deck.id}`) }}>{deck.status === 'Ready' ? 'Back to draft' : 'Mark ready'}</Button>
          <Button variant="primary" icon="Printer" onClick={() => { setPrinting(true); toast('Choose “Save as PDF” in the print dialog', 'info') }}>Export PDF</Button>
        </div>
      </div>

      <div className="deck-layout">
        <aside>
          <div className="slide-list" role="listbox" aria-label="Slides">
            {slides.map((x, i) => (
              <button key={x.id} className="slide-thumb" role="option" aria-selected={x.id === s.id} aria-current={x.id === s.id} onClick={() => setCur(i)}>
                <span className="slide-thumb__n">{i + 1}</span>
                <span style={{ minWidth: 0 }}><span className="slide-thumb__t" style={{ display: 'block' }}>{x.title || 'Untitled'}</span><span className="slide-thumb__k">{x.type}</span></span>
              </button>
            ))}
          </div>
          <Menu align="left" trigger={({ toggle, ref, open }) => <Button ref={ref} icon="Plus" style={{ width: '100%', marginTop: 8 }} onClick={toggle} aria-expanded={open}>Add slide</Button>} width={200}>
            {(close) => <>{[...SLIDE_TYPES, 'Custom' as const].map((t) => <MenuItem key={t} onClick={() => { add(t); close() }}>{t}</MenuItem>)}</>}
          </Menu>
        </aside>

        <section>
          <SlideView slide={s} theme={deck.theme} n={slides.indexOf(s) + 1} total={slides.length} company={company} />
          <div style={{ display: 'flex', gap: 6, marginTop: 10, flexWrap: 'wrap' }}>
            <Button size="sm" icon="ChevronUp" disabled={slides.indexOf(s) === 0} onClick={() => move(-1)}>Move up</Button>
            <Button size="sm" icon="ChevronDown" disabled={slides.indexOf(s) === slides.length - 1} onClick={() => move(1)}>Move down</Button>
            <Button size="sm" icon="Copy" onClick={dup}>Duplicate</Button>
            <Button size="sm" variant="danger" icon="Trash" disabled={slides.length <= 1} onClick={() => setConfirmSlide(true)}>Delete slide</Button>
          </div>
        </section>

        <aside className="card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label className="field"><span>Slide type</span><Select className="select" value={s.type} onChange={(e) => editSlide({ type: e.target.value as SlideType })}>{[...SLIDE_TYPES, 'Custom'].map((t) => <option key={t}>{t}</option>)}</Select></label>
          <label className="field"><span>Title</span><input className="input" value={s.title} onChange={(e) => editSlide({ title: e.target.value })} /></label>
          <label className="field"><span>Content</span><textarea className="textarea" style={{ minHeight: 180 }} value={s.body} onChange={(e) => editSlide({ body: e.target.value })} /><small>Replace any <span className="placeholder" style={{ background: 'rgba(245,158,11,.15)', padding: '0 3px', borderRadius: 3 }}>[Add …]</span> prompt with your own facts.</small></label>
          <label className="field"><span>Speaker notes</span><textarea className="textarea" value={s.notes} onChange={(e) => editSlide({ notes: e.target.value })} /></label>
        </aside>
      </div>

      {preview && <Presenter deck={deck} company={company} start={slides.indexOf(s)} onClose={() => setPreview(false)} />}
      {confirmSlide && <Confirm title="Delete this slide?" onClose={() => setConfirmSlide(false)} onConfirm={remove}>“{s.title}” will be removed from the deck.</Confirm>}
      {printing && createPortal(
        <div className="print-root">{slides.map((x, i) => <SlideView key={x.id} slide={x} theme={deck.theme} n={i + 1} total={slides.length} company={company} />)}</div>,
        document.body,
      )}
    </div>
  )
}

function Presenter({ deck, company, start, onClose }: { deck: Deck; company: string; start: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' || e.key === ' ') setI((x) => Math.min(deck.slides.length - 1, x + 1))
      if (e.key === 'ArrowLeft') setI((x) => Math.max(0, x - 1))
    }
    window.addEventListener('keydown', h); return () => window.removeEventListener('keydown', h)
  }, [deck.slides.length, onClose])
  return createPortal(
    <div role="dialog" aria-modal="true" aria-label="Deck preview" style={{ position: 'fixed', inset: 0, background: '#08090D', zIndex: 95, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 14, padding: 20 }}>
      <div style={{ width: 'min(1100px, 100%, calc((100vh - 120px) * 16 / 9))' }}><SlideView slide={deck.slides[i]} theme={deck.theme} n={i + 1} total={deck.slides.length} company={company} /></div>
      <div style={{ display: 'flex', gap: 8 }}>
        <Button icon="ChevronLeft" disabled={i === 0} onClick={() => setI(i - 1)}>Previous</Button>
        <Button icon="ChevronRight" disabled={i === deck.slides.length - 1} onClick={() => setI(i + 1)}>Next</Button>
        <Button icon="Close" onClick={onClose}>Close</Button>
      </div>
      {deck.slides[i].notes && <p style={{ color: '#A6A9BA', maxWidth: 700, textAlign: 'center' }}>{deck.slides[i].notes}</p>}
    </div>,
    document.body,
  )
}
