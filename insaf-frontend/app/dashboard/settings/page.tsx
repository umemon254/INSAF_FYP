'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase, logoutAndRedirect, pic, cleanName, nameOk, fileError } from '@/lib/supabase'

// small line icons for the settings rows (24x24 SVG paths)
const ICONS = {
  invite: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M19 8v6 M22 11h-6',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.7 21a2 2 0 0 1-3.4 0',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3 M12 17h.01',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 16v-4 M12 8h.01',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4 M16 17l5-5-5-5 M21 12H9',
}

const Icon = ({ d }: { d: string }) => (
  <span className="st-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg></span>
)

export default function Settings() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [dark, setDark] = useState(false)
  const [msg, setMsg] = useState('')
  const [picture, setPicture] = useState('')           // saved picture path
  const [photo, setPhoto] = useState<File | null>(null) // new picture picked by the user
  const [isLawyer, setIsLawyer] = useState(false)       // lawyers edit their profile on the lawyer dashboard
  const [saveMsg, setSaveMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setDark(document.documentElement.dataset.theme === 'dark')
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return
      setEmail(data.user.email ?? '')
      const [r, l] = await Promise.all([
        supabase.from('profiles').select('full_name, picture_path').eq('id', data.user.id).single(),
        supabase.from('lawyer_applications').select('user_id').eq('user_id', data.user.id).maybeSingle(),
      ])
      setName(r.data?.full_name ?? '')
      setPicture(r.data?.picture_path ?? '')
      setIsLawyer(!!l.data)
    })
  }, [])

  // save the name and, if one was picked, the new picture (the picture is optional)
  async function saveProfile() {
    setSaveMsg('')
    if (!nameOk(name)) return setSaveMsg('Name can have letters and spaces only (at least 2 letters).')
    if (photo && fileError(photo, false)) return setSaveMsg(fileError(photo, false))
    const { data } = await supabase.auth.getUser()
    if (!data.user) return
    setBusy(true)
    const row: any = { full_name: name.trim() }
    if (photo) {
      const path = `${data.user.id}/${Date.now()}-profile`
      const up = await supabase.storage.from('lawyer-pictures').upload(path, photo)
      if (up.error) { setBusy(false); return setSaveMsg(up.error.message) }
      row.picture_path = path
    }
    const r = await supabase.from('profiles').update(row).eq('id', data.user.id).select()
    if (r.error) { setBusy(false); return setSaveMsg(r.error.message) }
    if (!r.data?.length) { setBusy(false); return setSaveMsg('Not saved. Run the profile SQL in Supabase first.') }
    // also update the "Display name" shown in Supabase > Authentication > Users
    await supabase.auth.updateUser({ data: { full_name: row.full_name } })
    setBusy(false)
    if (row.picture_path) setPicture(row.picture_path)
    setPhoto(null)
    setSaveMsg('Saved.')
    window.dispatchEvent(new Event('profile-updated'))   // tells the Navbar to show the new name and picture
  }

  // theme is saved in this browser only (localStorage), ThemeLoader puts it back on every page
  function toggleTheme() {
    const next = !dark
    setDark(next)
    if (next) document.documentElement.dataset.theme = 'dark'
    else delete document.documentElement.dataset.theme
    try { localStorage.setItem('insaf-theme', next ? 'dark' : 'light') } catch {}
  }

  // phones open the share menu (WhatsApp etc.), computers copy the link
  async function invite() {
    const link = window.location.origin
    const text = 'Understand your legal rights and find a verified lawyer on INSAF.'
    try {
      if (navigator.share) await navigator.share({ title: 'INSAF', text, url: link })
      else { await navigator.clipboard.writeText(link); setMsg('Link copied. Send it to your friend.') }
    } catch { /* user closed the share menu */ }
  }

  return (
    <div>
      <h1>Settings</h1>

      <div className="st-profile">
        {picture
          ? <img src={pic(picture)} alt="" className="avatar" />
          : <span className="avatar">{name[0]?.toUpperCase() || '?'}</span>}
        <div>
          <b>{name}</b>
          <p>{email}</p>
        </div>
      </div>

      {isLawyer ? (
        <p className="st-note">Your name must match your Bar Council record, so only the admin can change it.
          Email <a href="mailto:insaf.team3@gmail.com">insaf.team3@gmail.com</a>. Edit your other details on your lawyer dashboard.</p>
      ) : (
        <>
          <div className="ld-grid">
            <label>Full name <span className="req">*</span>
              <input value={name} onChange={e => setName(cleanName(e.target.value))} />
            </label>
            <label>Profile picture (optional)
              <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setPhoto(e.target.files?.[0] ?? null)} />
            </label>
          </div>
          {saveMsg && <p className={saveMsg === 'Saved.' ? 'ld-msg ok' : 'ld-msg'}>{saveMsg}</p>}
          <div className="ld-actions">
            <button onClick={saveProfile} disabled={busy}>{busy ? 'Saving...' : 'Save profile'}</button>
          </div>
        </>
      )}

      <div className="st-list">
        <button type="button" className="st-row" onClick={invite}>
          <Icon d={ICONS.invite} />
          <span><b>Invite a friend</b><small>Share the INSAF link</small></span>
        </button>
        {msg && <p className="ld-msg ok">{msg}</p>}

        <button type="button" className="st-row" onClick={toggleTheme}>
          <Icon d={ICONS.moon} />
          <span><b>Theme</b><small>{dark ? 'Dark' : 'Light'}</small></span>
          <span className={dark ? 'st-switch on' : 'st-switch'} />
        </button>

        <Link href="/dashboard/notifications" className="st-row">
          <Icon d={ICONS.bell} />
          <span><b>Notifications</b><small>Appointment updates and reminders</small></span>
        </Link>

        <div className="st-row st-off">
          <Icon d={ICONS.globe} />
          <span><b>Language</b><small>English (Urdu coming later)</small></span>
          <span className="lp-soon">Soon</span>
        </div>

        <Link href="/forgot-password" className="st-row">
          <Icon d={ICONS.lock} />
          <span><b>Change password</b><small>We send a reset code to your email</small></span>
        </Link>

        <Link href="/dashboard/help" className="st-row">
          <Icon d={ICONS.help} />
          <span><b>Help</b><small>FAQs and contact us</small></span>
        </Link>

        <Link href="/dashboard/about" className="st-row">
          <Icon d={ICONS.info} />
          <span><b>About INSAF</b><small>What INSAF is and how it works</small></span>
        </Link>

        <button type="button" className="st-row st-danger" onClick={logoutAndRedirect}>
          <Icon d={ICONS.logout} />
          <span><b>Logout</b></span>
        </button>
      </div>
    </div>
  )
}