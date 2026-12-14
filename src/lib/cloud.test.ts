import { describe, expect, it, vi } from 'vitest'

// An in-memory stand-in for the Supabase `workspaces` table.
const table = new Map<string, { id: string; position: number; data: unknown }>()
vi.mock('./supabase', () => {
  const from = () => ({
    select: () => ({ order: async () => ({ data: [...table.values()].sort((a, b) => a.position - b.position), error: null }) }),
    upsert: async (rows: { id: string; position: number; data: unknown }[]) => { rows.forEach((r) => table.set(r.id, structuredClone(r))); return { error: null } },
    delete: () => ({ in: async (_c: string, ids: string[]) => { ids.forEach((id) => table.delete(id)); return { error: null } } }),
  })
  return { supabase: { from }, cloudEnabled: true }
})

const { addBusiness, createSmartlist, deleteActiveBusiness, flushNow, getBook, getState, saveProfile, startCloud, stopCloud, switchBusiness } = await import('./store')

const profile = (companyName: string) => ({
  workspaceName: '', ownerName: 'Ada', companyName, website: '', country: '', sector: '' as const, stage: '' as const,
  businessModel: '', traction: '', fundingTarget: null, description: '',
})

describe('cloud sync', () => {

  it('saves each business as its own row and loads them back after signing in again', async () => {
    await startCloud('user-1')
    expect(getState().profile).toBeNull()
    saveProfile(profile('Kora Labs'))
    createSmartlist('Seed prospects')
    const lumo = addBusiness(profile('Lumo Farms'))
    await flushNow()
    expect(table.size).toBe(2)
    expect((table.get(lumo)!.data as { profile: { companyName: string } }).profile.companyName).toBe('Lumo Farms')

    stopCloud()
    expect(getState().profile).toBeNull()

    await startCloud('user-1')
    expect(getBook().order).toHaveLength(2)
    switchBusiness(getBook().order[0])
    expect(getState().profile?.companyName).toBe('Kora Labs')
    expect(getState().smartlists.map((l) => l.name)).toEqual(['Seed prospects'])
  })

  it('deleting a business removes its row', async () => {
    const before = table.size
    deleteActiveBusiness()
    await flushNow()
    expect(table.size).toBe(before - 1)
  })
})
