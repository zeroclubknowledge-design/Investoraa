/** Browser side of live investor search: calls our server route, never Exa directly. */
import { supabase } from './supabase'
import type { Filters, Investor } from './types'

export type LiveResult = { results: Investor[]; query: string; retrievedAt: string }

let status: Promise<boolean> | null = null
/** Whether the server has an Exa key. Cached for the session. */
export function liveAvailable(): Promise<boolean> {
  if (!supabase) return Promise.resolve(false)
  status ??= fetch('/api/investors/search').then((r) => (r.ok ? r.json() : { configured: false })).then((b: { configured?: boolean }) => !!b.configured).catch(() => false)
  return status
}

export async function searchLive(query: string, filters: Filters): Promise<LiveResult> {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token
  const res = await fetch('/api/investors/search', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ query, filters }),
  }).catch(() => null)
  if (!res) throw new Error('Couldn’t reach the server. Check your connection and try again.')
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error ?? `Live search failed (${res.status}).`)
  return body as LiveResult
}
