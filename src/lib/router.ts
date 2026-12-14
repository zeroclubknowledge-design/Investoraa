import { useSyncExternalStore } from 'react'

export type Route = { path: string[]; query: URLSearchParams; raw: string }

function parse(): Route {
  const raw = window.location.hash.replace(/^#/, '') || '/overview'
  const [p, q = ''] = raw.split('?')
  return { path: p.split('/').filter(Boolean), query: new URLSearchParams(q), raw }
}

let current = parse()
const subs = new Set<() => void>()
window.addEventListener('hashchange', () => { current = parse(); subs.forEach((s) => s()) })

export function useRoute(): Route {
  return useSyncExternalStore((cb) => { subs.add(cb); return () => subs.delete(cb) }, () => current)
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  const hash = to.startsWith('#') ? to : `#${to}`
  if (opts.replace) {
    history.replaceState(null, '', hash)
    current = parse(); subs.forEach((s) => s())
  } else window.location.hash = hash
}
