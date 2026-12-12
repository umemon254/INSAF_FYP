'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase, fmtCnic, fileError, onlyDigits } from '@/lib/supabase'

// File input with a small x button to remove the chosen file.
function FileBox({ accept, file, onPick }: { accept: string, file: File | null, onPick: (f: File | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <span className="file-box">
      <input ref={ref} type="file" accept={accept} onChange={e => onPick(e.target.files?.[0] ?? null)} />
      {file && (
        <button type="button" className="file-x" title="Remove file"
          onClick={e => { e.preventDefault(); if (ref.current) ref.current.value = ''; onPick(null) }}>×</button>
      )}
    </span>
  )
}

// Users upload their CNIC front and back once, with their phone and city. The admin
// checks it, and after approval they can book appointments.
export default function VerifyCnic() {
  const [userId, setUserId] = useState('')
  const [row, setRow] = useState<any>(undefined)   // undefined = loading, null = not uploaded yet
  const [cnic, setCnic] = useState('')
  const [phone, setPhone] = useState('')
  const [city, setCity] = useState('')
  const [front, setFront] = useState<File | null>(null)
  const [back, setBack] = useState<File | null>(null)
  const [photo, setPhoto] = useState<File | null>(null)   // optional profile picture
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      setUserId(data.user.id)
      const r = await supabase.from('user_verifications').select('*').eq('user_id', data.user.id).maybeSingle()
      setRow(r.data)
      if (r.data) { setCnic(r.data.cnic); setPhone(r.data.phone ?? ''); setCity(r.data.city ?? '') }
    })
  }, [])

  async function submit() {
    if (!/^\d{5}-\d{7}-\d$/.test(cnic)) return setMsg('Enter your CNIC number like 12345-1234567-1.')
    if (!/^\d{11}$/.test(phone)) return setMsg('Phone number must be exactly 11 digits.')
    if (city.trim().length < 2) return setMsg('Enter your city.')
    if (!front || !back) return setMsg('Upload both sides of your CNIC.')
    const bad = fileError(front) || fileError(back) || (photo && fileError(photo, false))
    if (bad) return setMsg(bad)

    setBusy(true); setMsg('')
    const frontPath = `${userId}/${Date.now()}-cnic-front`
    const backPath = `${userId}/${Date.now()}-cnic-back`
    const up1 = await supabase.storage.from('cnic-images').upload(frontPath, front)
    const up2 = up1.error ? up1 : await supabase.storage.from('cnic-images').upload(backPath, back)
    if (up2.error) { setBusy(false); return setMsg(up2.error.message) }

    const data = { cnic, phone, city: city.trim(), front_path: frontPath, back_path: backPath, status: 'pending', rejection_reason: null }
    // first time: insert. After a rejection: update the same row.
    const r = row
      ? await supabase.from('user_verifications').update(data).eq('user_id', userId).select().single()
      : await supabase.from('user_verifications').insert({ user_id: userId, ...data }).select().single()
    setBusy(false)
    if (r.error?.code === '23505') return setMsg('This CNIC is already used by another account.')
    if (r.error) return setMsg(r.error.message)

    // the picture is optional: save it to the profile only if the user picked one
    if (photo) {
      const picPath = `${userId}/${Date.now()}-profile`
      const up = await supabase.storage.from('lawyer-pictures').upload(picPath, photo)
      const p = up.error ? up : await supabase.from('profiles').update({ picture_path: picPath }).eq('id', userId)
      if (p.error) alert('Your CNIC was sent, but the picture was not saved: ' + p.error.message + '. You can add it in Settings.')
    }
    setRow(r.data)
  }

  if (row === undefined) return <p>Loading...</p>

  return (
    <div>
      <h1>Verify your CNIC</h1>
      <p>To keep INSAF safe for lawyers, we check every user once before they can book an appointment.
        Only the admin can see your CNIC. Lawyers you book with see only your phone and city.</p>

      {row?.status === 'approved' && (
        <p className="ld-msg ok">Your CNIC is verified. You can now <Link href="/#lawyers">book an appointment</Link>.</p>
      )}
      {row?.status === 'pending' && (
        <p className="ld-msg ok">Thanks. Your CNIC is waiting for the admin to check it.</p>
      )}
      {row?.status === 'rejected' && (
        <p className="ld-msg">Your CNIC was not approved. Reason: {row.rejection_reason || 'no reason given'}</p>
      )}

      {(!row || row.status === 'rejected') && (
        <div className="ld-grid book-form">
          <label className="ld-full">CNIC number <span className="req">*</span>
            <input placeholder="12345-1234567-1" inputMode="numeric" value={cnic} onChange={e => setCnic(fmtCnic(e.target.value))} />
          </label>
          <label>Phone number <span className="req">*</span>
            <input placeholder="03001234567" inputMode="numeric" maxLength={11} value={phone}
              onChange={e => setPhone(onlyDigits(e.target.value, 11))} />
          </label>
          <label>City <span className="req">*</span>
            <input placeholder="For example Karachi" maxLength={50} value={city} onChange={e => setCity(e.target.value)} />
          </label>
          <label>CNIC front (picture or PDF) <span className="req">*</span>
            <FileBox accept="image/jpeg,image/png,image/webp,application/pdf" file={front} onPick={setFront} />
          </label>
          <label>CNIC back (picture or PDF) <span className="req">*</span>
            <FileBox accept="image/jpeg,image/png,image/webp,application/pdf" file={back} onPick={setBack} />
          </label>
          <label className="ld-full">Profile picture (optional)
            <FileBox accept="image/jpeg,image/png,image/webp" file={photo} onPick={setPhoto} />
          </label>
          {msg && <p className="ld-msg ld-full">{msg}</p>}
          <div className="ld-actions ld-full">
            <button onClick={submit} disabled={busy}>{busy ? 'Uploading...' : 'Submit for checking'}</button>
          </div>
        </div>
      )}
    </div>
  )
}