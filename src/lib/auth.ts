/** Account state: whether someone is signed in, and loading their businesses when they are. */
import { useSyncExternalStore } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from './supabase'
import { flushNow, startCloud, stopCloud } from './store'
import { setFileOwner, uploadLocalFiles } from './files'
import { toast } from '../components/ui'

export type AuthState =
  | { status: 'local' }
  | { status: 'checking' }
  | { status: 'signed-out'; notice?: string }
  | { status: 'loading'; user: User }
  | { status: 'error'; user: User; message: string }
  | { status: 'recovery'; user: User }
  | { status: 'ready'; user: User }

let auth: AuthState = supabase ? { status: 'checking' } : { status: 'local' }
const subs = new Set<() => void>()
function set(a: AuthState) { auth = a; subs.forEach((f) => f()) }
export const useAuth = () => useSyncExternalStore((cb) => { subs.add(cb); return () => { subs.delete(cb) } }, () => auth)
export const getAuth = () => auth

/** Error from an email link (expired or already-used confirmation / reset link). */
function readLinkError(): string | undefined {
  const h = location.hash
  if (!/(^#|&)error=/.test(h)) return undefined
  const p = new URLSearchParams(h.slice(1))
  history.replaceState(null, '', `${location.pathname}#/overview`)
  const code = p.get('error_code')
  if (code === 'otp_expired') return 'That email link has expired or was already used. Sign in, or request a new link.'
  return p.get('error_description')?.replace(/\+/g, ' ') ?? 'That email link didn’t work. Please try again.'
}

/** Remove Supabase's token fragment so the hash router sees a normal page. */
function cleanTokenHash() {
  if (/access_token=|type=(signup|recovery|magiclink|invite)/.test(location.hash)) history.replaceState(null, '', `${location.pathname}#/overview`)
}

let loadedFor: string | null = null

async function load(user: User) {
  loadedFor = user.id
  set({ status: 'loading', user })
  setFileOwner(user.id)
  try {
    const { imported, fileIds } = await startCloud(user.id)
    cleanTokenHash()
    set({ status: 'ready', user })
    if (imported) {
      toast(`${imported === 1 ? 'Your business was' : `${imported} businesses were`} copied from this browser into your account`)
      if (fileIds.length) uploadLocalFiles(fileIds).then((failed) => { if (failed) toast(`${failed} data-room file${failed === 1 ? '' : 's'} couldn’t be uploaded`, 'error') })
    }
  } catch (e) {
    loadedFor = null
    const msg = (e as { message?: string })?.message ?? 'Could not load your workspace'
    set({ status: 'error', user, message: /workspaces/.test(msg) && /schema cache|does not exist/.test(msg) ? 'The Investoraa database tables haven’t been created yet. Run supabase/migrations/0001_workspaces.sql in the Supabase SQL Editor, then retry.' : msg })
  }
}

export function retryLoad() { if (auth.status === 'error') { const u = auth.user; void load(u) } }

if (supabase) {
  const linkError = readLinkError()
  supabase.auth.onAuthStateChange((event, session) => {
    // Supabase advises not awaiting other calls inside this callback.
    setTimeout(() => {
      if (event === 'PASSWORD_RECOVERY' && session) { cleanTokenHash(); loadedFor = session.user.id; setFileOwner(session.user.id); set({ status: 'recovery', user: session.user }); return }
      if (event === 'SIGNED_OUT' || !session) { loadedFor = null; setFileOwner(null); stopCloud(); set({ status: 'signed-out', notice: linkError }); return }
      if (event === 'USER_UPDATED' && auth.status === 'recovery') { void load(session.user); return }
      if (auth.status === 'recovery') return
      if (loadedFor !== session.user.id) void load(session.user)
      else if (auth.status === 'ready' || auth.status === 'loading') set({ ...auth, user: session.user })
    }, 0)
  })
}

export async function signOut() {
  await flushNow()
  await supabase?.auth.signOut()
}

export const accountName = (u?: User | null) => (u?.user_metadata?.full_name as string | undefined) ?? ''
