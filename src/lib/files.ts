/**
 * Data-room file contents. Signed in: the private `data-room` Supabase Storage
 * bucket under <user id>/<file id>. Local mode: this browser's IndexedDB.
 */
import { supabase } from './supabase'

const DB = 'investoraa-files'
const STORE = 'files'
const BUCKET = 'data-room'
let owner: string | null = null

/** Set by auth when a user signs in or out. */
export function setFileOwner(uid: string | null) { owner = uid }
const cloud = () => (supabase && owner ? supabase : null)
const path = (id: string) => `${owner}/${id}`

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

const local = {
  put: (id: string, blob: Blob) => tx('readwrite', (s) => s.put(blob, id)),
  get: (id: string) => tx<Blob | undefined>('readonly', (s) => s.get(id)),
  del: (id: string) => tx('readwrite', (s) => s.delete(id)),
}

export async function putFile(id: string, blob: Blob): Promise<void> {
  const sb = cloud()
  if (!sb) { await local.put(id, blob); return }
  const { error } = await sb.storage.from(BUCKET).upload(path(id), blob, { upsert: true, contentType: blob.type || 'application/octet-stream' })
  if (error) throw error
}

export async function getFile(id: string): Promise<Blob | undefined> {
  const sb = cloud()
  if (!sb) return local.get(id)
  const { data, error } = await sb.storage.from(BUCKET).download(path(id))
  if (error) throw error
  return data ?? undefined
}

export async function deleteFile(id: string): Promise<void> {
  const sb = cloud()
  if (!sb) { await local.del(id); return }
  const { error } = await sb.storage.from(BUCKET).remove([path(id)])
  if (error) throw error
}

/** After local businesses move into an account, copy their files from this browser to cloud storage. */
export async function uploadLocalFiles(ids: string[]): Promise<number> {
  let failed = 0
  for (const id of ids) {
    try {
      const blob = await local.get(id)
      if (blob) { await putFile(id, blob); await local.del(id) }
    } catch { failed++ }
  }
  return failed
}
