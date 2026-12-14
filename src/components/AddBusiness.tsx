import { useState } from 'react'
import { Button, Icon, Modal, toast } from './ui'
import { Select } from './Select'
import { addBusiness, getState } from '../lib/store'
import { navigate } from '../lib/router'
import { SECTORS, STAGES, type Sector, type Stage } from '../lib/types'

/** Adds another business the user runs. It gets its own empty workspace and becomes active. */
export function AddBusinessModal({ onClose }: { onClose: () => void }) {
  const [companyName, setName] = useState('')
  const [website, setWebsite] = useState('')
  const [country, setCountry] = useState('')
  const [sector, setSector] = useState<Sector | ''>('')
  const [stage, setStage] = useState<Stage | ''>('')
  const [fundingTarget, setTarget] = useState('')
  const [description, setDescription] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  const submit = () => {
    const errs: Record<string, string> = {}
    if (!companyName.trim()) errs.companyName = 'Business name is required'
    if (website && !/^https?:\/\/\S+\.\S+/.test(website)) errs.website = 'Use a full address, e.g. https://example.com'
    if (fundingTarget && Number(fundingTarget) < 0) errs.fundingTarget = 'Must be a positive amount'
    setErrors(errs)
    if (Object.keys(errs).length) return
    const owner = getState().profile?.ownerName ?? ''
    addBusiness({
      workspaceName: `${companyName.trim()} fundraising`, ownerName: owner, companyName: companyName.trim(), website, country, sector, stage,
      businessModel: '', traction: '', fundingTarget: fundingTarget ? Number(fundingTarget) : null, description,
    })
    onClose()
    navigate('/overview')
    toast(`${companyName.trim()} added — you’re now working in it`)
  }
  const err = (k: string) => errors[k] && <span className="err"><Icon name="Danger" size={13} />{errors[k]}</span>

  return (
    <Modal title="Add another business" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" icon="Plus" onClick={submit}>Add business</Button></>}>
      <p className="muted">Each business has its own profile, smartlists, saved searches, pipeline, tasks, pitch decks and data rooms. Switch between them from the menu at the top of the sidebar.</p>
      <label className="field"><span>Business name</span>
        <input className="input" autoFocus value={companyName} aria-invalid={!!errors.companyName} onChange={(e) => { setName(e.target.value); setErrors({}) }} onKeyDown={(e) => e.key === 'Enter' && submit()} />{err('companyName')}
      </label>
      <div className="form-row">
        <label className="field"><span>Website</span><input className="input" value={website} placeholder="https://" aria-invalid={!!errors.website} onChange={(e) => { setWebsite(e.target.value); setErrors({}) }} />{err('website')}</label>
        <label className="field"><span>Country</span><input className="input" value={country} onChange={(e) => setCountry(e.target.value)} /></label>
      </div>
      <div className="form-row">
        <label className="field"><span>Sector</span><Select value={sector} onChange={(e) => setSector(e.target.value as Sector)}><option value="">Select…</option>{SECTORS.map((s) => <option key={s}>{s}</option>)}</Select></label>
        <label className="field"><span>Stage</span><Select value={stage} onChange={(e) => setStage(e.target.value as Stage)}><option value="">Select…</option>{STAGES.map((s) => <option key={s}>{s}</option>)}</Select></label>
      </div>
      <label className="field"><span>Funding target (USD)</span><input className="input num" type="number" min={0} value={fundingTarget} aria-invalid={!!errors.fundingTarget} onChange={(e) => { setTarget(e.target.value); setErrors({}) }} />{err('fundingTarget')}</label>
      <label className="field"><span>One-line description</span><input className="input" value={description} placeholder="What it does, for whom" onChange={(e) => setDescription(e.target.value)} /></label>
    </Modal>
  )
}
