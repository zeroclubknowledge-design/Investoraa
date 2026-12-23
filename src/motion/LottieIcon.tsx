/** Two small Lottie animations drawn for Investoraa: an envelope being sealed, and a finished tick. */
import { useEffect, useRef } from 'react'
import { reducedMotion } from './util'

type V = number | number[]
const still = (k: V) => ({ a: 0, k })
const ease = { i: { x: [0.2], y: [1] }, o: { x: [0.4], y: [0] } }
const move = (...keys: [t: number, v: number[]][]) => ({ a: 1, k: keys.map(([t, s], i) => (i === keys.length - 1 ? { t, s } : { t, s, ...ease })) })
const shape = (pts: number[][], closed = false) => ({ ty: 'sh', ks: still({ c: closed, v: pts, i: pts.map(() => [0, 0]), o: pts.map(() => [0, 0]) } as never) })
const stroke = (w: number, c = [0.039, 0.075, 0.871, 1]) => ({ ty: 'st', c: still(c), o: still(100), w: still(w), lc: 2, lj: 2 })
const trim = (from: number, to: number) => ({ ty: 'tm', s: still(0), e: move([from, [0]], [to, [100]]), o: still(0), m: 1 })
const tr = (s: unknown = still([100, 100])) => ({ ty: 'tr', p: still([0, 0]), a: still([0, 0]), s, r: still(0), o: still(100) })
const layer = (ind: number, groups: unknown[][], pos = [60, 60]) => ({
  ddd: 0, ind, ty: 4, nm: `l${ind}`, sr: 1, ip: 0, op: 90, st: 0, bm: 0, ao: 0,
  ks: { o: still(100), r: still(0), p: still([...pos, 0]), a: still([0, 0, 0]), s: still([100, 100, 100]) },
  shapes: groups.map((it) => ({ ty: 'gr', it })),
})
const doc = (layers: unknown[]) => ({ v: '5.7.0', fr: 60, ip: 0, op: 90, w: 120, h: 120, ddd: 0, assets: [], layers })
const white = [1, 1, 1, 1]; const green = [0.086, 0.639, 0.416, 1]
const badge = (at: number, r: number, k: number) => [
  [shape([[-9 * k, 0], [-3 * k, 6 * k], [9 * k, -6 * k]]), trim(at + 12, at + 30), stroke(3.6 * k, white), tr()],
  [{ ty: 'el', p: still([0, 0]), s: still([r * 2, r * 2]) }, { ty: 'fl', c: still(green), o: still(100), r: 1 }, tr(move([at, [0, 0]], [at + 18, [100, 100]]))],
]
const DATA = {
  mail: doc([
    layer(1, badge(44, 17, 1), [92, 84]),
    layer(2, [
      [shape([[-38, -24], [0, 6], [38, -24]]), trim(20, 46), stroke(4), tr()],
      [{ ty: 'rc', p: still([0, 0]), s: still([80, 56]), r: still(9) }, trim(0, 34), stroke(4), tr()],
    ], [54, 58]),
  ]),
  done: doc([layer(1, badge(0, 34, 2))]),
}

export default function LottieIcon({ name, size = 88 }: { name: keyof typeof DATA; size?: number }) {
  const el = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let anim: { destroy: () => void } | undefined; let gone = false
    void import('lottie-web/build/player/lottie_light').then(({ default: lottie }) => {
      if (gone || !el.current) return
      const a = lottie.loadAnimation({ container: el.current, renderer: 'svg', loop: false, autoplay: !reducedMotion(), animationData: structuredClone(DATA[name]) })
      if (reducedMotion()) a.goToAndStop(89, true)
      anim = a
    })
    return () => { gone = true; anim?.destroy() }
  }, [name])
  return <div ref={el} style={{ width: size, height: size }} aria-hidden />
}
