import { describe, expect, it } from 'vitest'
import { addBusiness, createSmartlist, deleteActiveBusiness, getBook, getState, saveProfile, switchBusiness } from './store'
import type { CompanyProfile } from './types'

const profile = (companyName: string): CompanyProfile => ({
  workspaceName: `${companyName} ws`, ownerName: 'Ada', companyName, website: '', country: '', sector: '', stage: '',
  businessModel: '', traction: '', fundingTarget: null, description: '',
})

describe('multiple businesses', () => {
  it('keeps each business’s data separate and switches between them', () => {
    saveProfile(profile('Kora Labs'))
    const first = getBook().activeId
    createSmartlist('Kora prospects')

    const second = addBusiness(profile('Lumo Farms'))
    expect(getBook().activeId).toBe(second)
    expect(getState().profile?.companyName).toBe('Lumo Farms')
    expect(getState().smartlists).toHaveLength(0)
    createSmartlist('Lumo prospects')

    switchBusiness(first)
    expect(getState().profile?.companyName).toBe('Kora Labs')
    expect(getState().smartlists.map((l) => l.name)).toEqual(['Kora prospects'])
    expect(getBook().order).toEqual([first, second])
  })

  it('deleting one business leaves the others and switches to one of them', () => {
    const before = getBook().order.length
    const deleted = getBook().activeId
    deleteActiveBusiness()
    expect(getBook().order).toHaveLength(before - 1)
    expect(getBook().workspaces[deleted]).toBeUndefined()
    expect(getState().profile?.companyName).toBe('Lumo Farms')
    expect(getState().smartlists.map((l) => l.name)).toEqual(['Lumo prospects'])
  })

  it('deleting the last business returns to setup', () => {
    deleteActiveBusiness()
    expect(getBook().order).toHaveLength(1)
    expect(getState().profile).toBeNull()
  })
})
