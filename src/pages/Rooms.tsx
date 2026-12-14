import { useRef, useState } from 'react'
import { Select } from '../components/Select'
import { Badge, Button, Confirm, Empty, Icon, Menu, MenuItem, Modal, Notice, toast } from '../components/ui'
import { deleteRoom, logActivity, saveRoom, uid, useStore } from '../lib/store'
import { deleteFile, getFile, putFile } from '../lib/files'
import { isCloud } from '../lib/store'
import { bytes, date, download, relative } from '../lib/format'
import { navigate } from '../lib/router'
import { ROOM_FOLDERS, type DataRoom, type RoomFile, type RoomFolder } from '../lib/types'

const MAX = 25 * 1024 * 1024
const BLOCKED = /\.(exe|bat|cmd|sh|msi|js|vbs|ps1|scr|jar|com|dll)$/i

export function RoomsPage() {
  const rooms = useStore((s) => s.dataRooms)
  const [creating, setCreating] = useState(false)
  return (
    <div className="page">
      <div className="page-head">
        <div><h1>Data rooms</h1><div className="page-head__sub">Organise diligence documents by folder for each fundraising round.</div></div>
        <div className="page-head__actions"><Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New data room</Button></div>
      </div>
      <Notice tone="warning" icon="Lock">{isCloud() ? <><strong>Files are private to your account.</strong> Only you can open them. External share links, per-file permissions, view tracking and watermarking aren’t offered yet.</> : <><strong>Files stay in this browser.</strong> External share links, per-file permissions, view tracking and watermarking need private cloud storage and a server, so they aren’t offered yet.</>}</Notice>
      <div style={{ marginTop: 14 }}>
        {rooms.length === 0 ? <div className="card"><Empty icon="DataRoom" title="No data rooms yet" action={<Button variant="primary" icon="Plus" onClick={() => setCreating(true)}>New data room</Button>}>Create one for your round and add company, financial and legal documents.</Empty></div> : (
          <div className="grid grid-3">
            {rooms.map((r) => (
              <a key={r.id} href={`#/data-rooms/${r.id}`} className="card" style={{ padding: 16, color: 'inherit', textDecoration: 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon name="DataRoom" /><strong style={{ fontSize: 15 }}>{r.name}</strong></div>
                <p className="muted">{r.description || 'No description'}</p>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Badge tone="blue">{r.files.length} files</Badge><Badge>{bytes(r.files.reduce((n, f) => n + f.size, 0))}</Badge><span className="muted" style={{ marginLeft: 'auto' }}>{relative(r.createdAt)}</span></div>
              </a>
            ))}
          </div>
        )}
      </div>
      {creating && <RoomModal onClose={() => setCreating(false)} />}
    </div>
  )
}

function RoomModal({ room, onClose }: { room?: DataRoom; onClose: () => void }) {
  const [name, setName] = useState(room?.name ?? 'Seed round data room')
  const [description, setDescription] = useState(room?.description ?? '')
  const go = () => {
    if (!name.trim()) return
    if (room) { saveRoom({ ...room, name: name.trim(), description }); toast('Data room updated') }
    else {
      const r: DataRoom = { id: uid('room'), name: name.trim(), description, createdAt: new Date().toISOString(), files: [] }
      saveRoom(r); logActivity('dataroom', `Created data room “${r.name}”`, `#/data-rooms/${r.id}`); navigate(`/data-rooms/${r.id}`)
    }
    onClose()
  }
  return (
    <Modal title={room ? 'Edit data room' : 'New data room'} onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!name.trim()} onClick={go}>{room ? 'Save' : 'Create'}</Button></>}>
      <label className="field"><span>Name</span><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label className="field"><span>Description</span><textarea className="textarea" value={description} onChange={(e) => setDescription(e.target.value)} /></label>
    </Modal>
  )
}

export function RoomDetail({ id }: { id: string }) {
  const room = useStore((s) => s.dataRooms.find((r) => r.id === id))
  const [folder, setFolder] = useState<RoomFolder | 'All'>('All')
  const [over, setOver] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editing, setEditing] = useState(false)
  const [rename, setRename] = useState<RoomFile | null>(null)
  const [confirm, setConfirm] = useState<RoomFile | 'room' | null>(null)
  const input = useRef<HTMLInputElement>(null)
  if (!room) return <div className="page"><Empty icon="DataRoom" title="Data room not found" action={<Button onClick={() => navigate('/data-rooms')}>Back</Button>}>It may have been deleted.</Empty></div>

  const target: RoomFolder = folder === 'All' ? 'Other' : folder
  const upload = async (list: FileList | null) => {
    if (!list?.length) return
    setBusy(true)
    const added: RoomFile[] = []; const rejected: string[] = []
    for (const f of [...list]) {
      if (BLOCKED.test(f.name)) { rejected.push(`${f.name} (file type not allowed)`); continue }
      if (f.size > MAX) { rejected.push(`${f.name} (over 25 MB)`); continue }
      const rec: RoomFile = { id: uid('file'), name: f.name, folder: target, size: f.size, mime: f.type || 'application/octet-stream', uploadedAt: new Date().toISOString() }
      try { await putFile(rec.id, f); added.push(rec) } catch { rejected.push(`${f.name} (${isCloud() ? 'upload failed' : 'browser storage full'})`) }
    }
    if (added.length) { saveRoom({ ...room, files: [...room.files, ...added] }); logActivity('dataroom', `Uploaded ${added.length} file${added.length > 1 ? 's' : ''} to “${room.name}”`, `#/data-rooms/${room.id}`) }
    setBusy(false)
    if (added.length) toast(`Uploaded ${added.length} to ${target}`)
    if (rejected.length) toast(`Not uploaded: ${rejected.join(', ')}`, 'error')
  }
  const patchFile = (fid: string, p: Partial<RoomFile>) => saveRoom({ ...room, files: room.files.map((f) => (f.id === fid ? { ...f, ...p } : f)) })
  const removeFile = async (f: RoomFile) => { await deleteFile(f.id).catch(() => undefined); saveRoom({ ...room, files: room.files.filter((x) => x.id !== f.id) }); toast('File deleted') }
  const get = async (f: RoomFile) => {
    const blob = await getFile(f.id).catch(() => undefined)
    if (!blob) { toast(isCloud() ? 'That file couldn’t be downloaded. Check your connection and try again' : 'File contents are missing from this browser', 'error'); return }
    download(f.name, blob)
  }
  const files = room.files.filter((f) => folder === 'All' || f.folder === folder)

  return (
    <div className="page page--wide">
      <div className="page-head">
        <button className="back" aria-label="Back to data rooms" onClick={() => navigate('/data-rooms')}><Icon name="ChevronLeft" /></button>
        <div><h1>{room.name}</h1><div className="page-head__sub">{room.files.length} files · {bytes(room.files.reduce((n, f) => n + f.size, 0))} · {isCloud() ? 'private to your account' : 'private to this browser'}</div></div>
        <div className="page-head__actions">
          <Button icon="Link" disabled title="Needs cloud storage and a server">Share link · not available</Button>
          <Button variant="primary" icon="Upload" loading={busy} onClick={() => input.current?.click()}>Upload to {target}</Button>
          <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} iconOnly icon="Dots" aria-label="Room actions" aria-expanded={open} onClick={toggle} />}>
            {(close) => <>
              <MenuItem icon="Pen" onClick={() => { close(); setEditing(true) }}>Edit details</MenuItem>
              <MenuItem icon="Trash" danger onClick={() => { close(); setConfirm('room') }}>Delete data room</MenuItem>
            </>}
          </Menu>
          <input ref={input} type="file" multiple hidden onChange={(e) => { upload(e.target.files); e.target.value = '' }} />
        </div>
      </div>
      <div className="room-layout">
        <nav className="folder-list" aria-label="Folders">
          {(['All', ...ROOM_FOLDERS] as const).map((f) => (
            <button key={f} className="folder-btn" aria-current={folder === f} onClick={() => setFolder(f)}>
              <Icon name={f === 'All' ? 'Documents' : 'Folder'} size={16} />{f}<span className="count num">{f === 'All' ? room.files.length : room.files.filter((x) => x.folder === f).length}</span>
            </button>
          ))}
        </nav>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minWidth: 0 }}>
          <div className="dropzone" data-over={over} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); upload(e.dataTransfer.files) }}>
            <Icon name="Upload" size={20} /> Drop files here to add them to <strong>{target}</strong> · up to 25 MB each · executables are blocked
          </div>
          <div className="table-wrap" style={{ maxHeight: 'none', minHeight: 0 }}>
            {files.length === 0 ? <Empty icon="Folder" title={`No files in ${folder}`}>Upload pitch decks, financials, cap table, incorporation documents and team bios.</Empty> : (
              <table className="table">
                <thead><tr><th>Name</th><th>Folder</th><th>Type</th><th>Size</th><th>Uploaded</th><th>Status</th><th className="col-actions"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>{files.map((f) => (
                  <tr key={f.id} onClick={() => get(f)} title="Download">
                    <td className="col-name"><span className="name-cell"><Icon name="Document" size={17} /><span>{f.name}</span></span></td>
                    <td onClick={(e) => e.stopPropagation()}><Select className="select" style={{ height: 28, width: 130 }} aria-label="Move to folder" value={f.folder} onChange={(e) => { patchFile(f.id, { folder: e.target.value as RoomFolder }); toast(`Moved to ${e.target.value}`) }}>{ROOM_FOLDERS.map((x) => <option key={x}>{x}</option>)}</Select></td>
                    <td>{f.name.split('.').pop()?.toUpperCase()}</td>
                    <td className="num">{bytes(f.size)}</td>
                    <td className="num">{date(f.uploadedAt)}</td>
                    <td><Badge tone="success" icon="Check">Stored locally</Badge></td>
                    <td className="col-actions" onClick={(e) => e.stopPropagation()}>
                      <Menu trigger={({ toggle, ref, open }) => <Button ref={ref} size="sm" variant="ghost" iconOnly icon="Dots" aria-label={`Actions for ${f.name}`} aria-expanded={open} onClick={toggle} />}>
                        {(close) => <>
                          <MenuItem icon="Download" onClick={() => { close(); get(f) }}>Download</MenuItem>
                          <MenuItem icon="Pen" onClick={() => { close(); setRename(f) }}>Rename</MenuItem>
                          <MenuItem icon="Trash" danger onClick={() => { close(); setConfirm(f) }}>Delete</MenuItem>
                        </>}
                      </Menu>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
        </div>
      </div>
      {editing && <RoomModal room={room} onClose={() => setEditing(false)} />}
      {rename && <RenameModal file={rename} onClose={() => setRename(null)} onSave={(name) => { patchFile(rename.id, { name }); toast('Renamed') }} />}
      {confirm === 'room' && <Confirm title={`Delete “${room.name}”?`} onClose={() => setConfirm(null)} onConfirm={async () => { await Promise.all(room.files.map((f) => deleteFile(f.id).catch(() => undefined))); deleteRoom(room.id); toast('Data room deleted'); navigate('/data-rooms') }}>All {room.files.length} files will be permanently deleted. This can’t be undone.</Confirm>}
      {confirm && confirm !== 'room' && <Confirm title={`Delete ${confirm.name}?`} onClose={() => setConfirm(null)} onConfirm={() => removeFile(confirm)}>The file will be permanently deleted.</Confirm>}
    </div>
  )
}

function RenameModal({ file, onClose, onSave }: { file: RoomFile; onClose: () => void; onSave: (n: string) => void }) {
  const [name, setName] = useState(file.name)
  return (
    <Modal title="Rename file" onClose={onClose} footer={<><Button onClick={onClose}>Cancel</Button><Button variant="primary" disabled={!name.trim()} onClick={() => { onSave(name.trim()); onClose() }}>Save</Button></>}>
      <label className="field"><span>File name</span><input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} /></label>
    </Modal>
  )
}
