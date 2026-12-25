'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import AppointmentPopup from '../../AppointmentPopup'
import ReviewList from '../../ReviewList'
import NotificationBell from '../../Notifications'
import { supabase, pic, onlyDigits, logoutAndRedirect, QUALIFICATIONS, LICENSE_LEVELS, splitChoice, showDateTime, fileError, SPECIALIZATIONS, DAYS, appointmentEmail } from '@/lib/supabase'

// sidebar items that are not built yet, they show a "Soon" tag
const SOON_ITEMS = ['Messages', 'Video Consultations', 'Documents']

// days in the order a week is shown: Monday first (numbers are DAYS indexes)
const WEEK = [1, 2, 3, 4, 5, 6, 0]

export default function LawyerDashboard() {
  const router = useRouter()
  const [me, setMe] = useState<any>(null)
  const [phone, setPhone] = useState('')
  const [specs, setSpecs] = useState<string[]>([])
  const [qual, setQual] = useState('')
  const [qualOther, setQualOther] = useState('')
  const [license, setLicense] = useState('')
  const [licenseOther, setLicenseOther] = useState('')
  const [experience, setExperience] = useState('')
  const [services, setServices] = useState('')
  const [city, setCity] = useState('')
  const [photo, setPhoto] = useState<File | null>(null)
  const [msg, setMsg] = useState('')
  const [tab, setTab] = useState('dashboard')   // 'dashboard', 'appointments', 'clients', 'cases', 'availability', 'reviews' or 'profile'
  const [menu, setMenu] = useState(false)       // sidebar open on phones
  const [appts, setAppts] = useState<any[]>([])
  const [clients, setClients] = useState<Record<string, any>>({})   // user id -> { full_name, email }
  const [apptMsg, setApptMsg] = useState('')
  const [open, setOpen] = useState<any>(null)   // appointment shown in the popup
  const [newTime, setNewTime] = useState('')     // new time the lawyer proposes in the popup
  const [closing, setClosing] = useState('')   // 'rejected' or 'cancelled' while the reason box is shown
  const [closeReason, setCloseReason] = useState('')
  // working hours: day number -> { on, start, end }
  const [hours, setHours] = useState<Record<number, { on: boolean, start: string, end: string }>>({})
  const [hasHours, setHasHours] = useState(false)   // true once the lawyer has saved hours
  const [accepting, setAccepting] = useState(true)
  const [hoursMsg, setHoursMsg] = useState('')

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data }) => {
      if (!data.user) return router.push('/login')
      const r = await supabase.from('lawyer_directory').select('*').eq('user_id', data.user.id).maybeSingle()
      if (!r.data) return router.push('/')
      setMe(r.data); setPhone(r.data.phone); setSpecs(r.data.specializations)
      const [q, qo] = splitChoice(r.data.qualification, QUALIFICATIONS)
      setQual(q); setQualOther(qo)
      const [l, lo] = splitChoice(r.data.license_level, LICENSE_LEVELS)
      setLicense(l); setLicenseOther(lo)
      setExperience(r.data.experience_years?.toString() ?? '')
      setServices(r.data.services ?? '')
      setCity(r.data.city ?? '')
      setAccepting(r.data.accepting_bookings ?? true)
      loadAppointments(data.user.id)
      loadHours(data.user.id)
    })
  }, [router])

  async function loadAppointments(lawyerId: string) {
    const r = await supabase.from('appointments').select('*')
      .eq('lawyer_id', lawyerId).order('appointment_at')
    if (r.error) return setApptMsg(r.error.message)
    setAppts(r.data)

    // name and email of the users who booked (allowed by the "lawyer sees own clients" rule)
    const ids = [...new Set(r.data.map(a => a.user_id))]
    if (!ids.length) return
    const p = await supabase.from('profiles').select('id, full_name, email, picture_path').in('id', ids)
    const found: Record<string, any> = {}
    p.data?.forEach(c => { found[c.id] = c })
    setClients(found)
  }

  // saved hours fill their days; other days start as "off, 9:00 to 17:00"
  async function loadHours(lawyerId: string) {
    const r = await supabase.from('lawyer_hours').select('*').eq('lawyer_id', lawyerId)
    const list: Record<number, { on: boolean, start: string, end: string }> = {}
    DAYS.forEach((_, d) => { list[d] = { on: false, start: '09:00', end: '17:00' } })
    r.data?.forEach(h => { list[h.day] = { on: true, start: h.start_time.slice(0, 5), end: h.end_time.slice(0, 5) } })
    setHours(list)
    setHasHours(!!r.data?.length)
  }

  // save = remove the old hours, add the ticked days again, and save the on/off switch
  async function saveHours() {
    setHoursMsg('')
    const rows = WEEK.filter(d => hours[d].on)
      .map(d => ({ lawyer_id: me.user_id, day: d, start_time: hours[d].start, end_time: hours[d].end }))
    if (!rows.length) return setHoursMsg('Tick at least one working day.')
    if (rows.some(h => !h.start_time || !h.end_time || h.start_time >= h.end_time))
      return setHoursMsg('Each working day needs a start time before its end time.')
    const del = await supabase.from('lawyer_hours').delete().eq('lawyer_id', me.user_id)
    if (del.error) return setHoursMsg(del.error.message)
    const ins = await supabase.from('lawyer_hours').insert(rows)
    if (ins.error) return setHoursMsg(ins.error.message)
    const sw = await supabase.from('lawyer_directory').update({ accepting_bookings: accepting }).eq('user_id', me.user_id)
    if (sw.error) return setHoursMsg(sw.error.message)
    setHasHours(true)
    setHoursMsg('Saved.')
  }

  const setDay = (d: number, change: object) => setHours({ ...hours, [d]: { ...hours[d], ...change } })

  async function setStatus(id: number, status: string) {
    setApptMsg('')
    // rejecting needs a reason; cancelling can have one. The client sees it.
    const reason = closeReason.trim()
    if (status === 'rejected' && !reason) return setApptMsg('Please write a reason for rejecting.')
    const change = status === 'rejected' ? { status, reject_reason: reason }
      : status === 'cancelled' ? { status, cancel_reason: reason || null } : { status }
    const r = await supabase.from('appointments').update(change).eq('id', id).select()
    // 23505 = same exact time, 42501 = blocked by the 10 minute rule in the database
    if (r.error?.code === '23505' || r.error?.code === '42501') return setApptMsg('You already have an accepted appointment within 10 minutes of this time.')
    if (r.error) return setApptMsg(r.error.message)
    if (!r.data?.length) return setApptMsg('Not updated. Refresh the page and try again.')
    if (status !== 'completed') appointmentEmail(id, status)   // email the client
    setAppts(appts.map(a => a.id === id ? { ...a, ...change } : a))
    if (open?.id === id) setOpen({ ...open, ...change })
    setClosing('')
    setCloseReason('')
  }

  // Reject and Cancel open the popup with a box for the reason
  function startClosing(a: any, status: string) {
    setApptMsg('')
    setOpen(a)
    setClosing(status)
  }

  function closePopup() {
    setOpen(null)
    setClosing('')
    setCloseReason('')
    setApptMsg('')
  }

  // propose a new time; the client accepts or declines it on My appointments
  async function propose() {
    setApptMsg('')
    if (!newTime) return setApptMsg('Pick the new date and time.')
    if (new Date(newTime) <= new Date()) return setApptMsg('Pick a time in the future.')
    const proposed_at = new Date(newTime).toISOString()
    const r = await supabase.rpc('propose_time', { p_id: open.id, p_time: proposed_at })
    if (r.error) return setApptMsg(r.error.message)
    appointmentEmail(open.id, 'proposed')   // email the client
    setAppts(appts.map(a => a.id === open.id ? { ...a, proposed_at } : a))
    setOpen({ ...open, proposed_at })
    setNewTime('')
  }

  async function save() {
    if (!/^\d{11}$/.test(phone)) return setMsg('Phone number must be exactly 11 digits.')
    if (!specs.length) return setMsg('Pick at least one specialization.')
    const qualification = qual === 'Other' ? qualOther.trim() : qual
    const license_level = license === 'Other' ? licenseOther.trim() : license
    if (!qual) return setMsg('Select your educational qualification.')
    if (qualification.length < 2) return setMsg('Please specify your educational qualification.')
    if (!license) return setMsg('Select your professional licensing status.')
    if (license_level.length < 2) return setMsg('Please specify your professional licensing status.')
    if (experience === '' || Number(experience) > 60) return setMsg('Experience must be between 0 and 60 years.')
    if (services.trim().length < 3) return setMsg('Enter the services you offer.')
    if (city.trim().length < 2) return setMsg('Enter the city where you practise.')
    const row: any = {
      phone, specializations: specs,
      qualification, license_level, experience_years: Number(experience), services: services.trim(),
      city: city.trim(),
    }
    if (photo && fileError(photo, false)) return setMsg(fileError(photo, false))
    if (photo) {
      const p = `${me.user_id}/${Date.now()}-pic`
      const up = await supabase.storage.from('lawyer-pictures').upload(p, photo)
      if (up.error) return setMsg(up.error.message)
      row.picture_path = p
    }
    const r = await supabase.from('lawyer_directory').update(row).eq('user_id', me.user_id).select()
    if (r.error) return setMsg(r.error.message)
    if (!r.data?.length) return setMsg('Not saved: permission missing. Run the SQL rules first.')
    setMe({ ...me, ...row }); setPhoto(null); setMsg('Saved.')
  }

  if (!me) return <p>Loading...</p>

  const now = new Date()
  const isToday = (iso: string) => new Date(iso).toDateString() === now.toDateString()
  const isPast = (iso: string) => new Date(iso) < now
  const pending = appts.filter(a => a.status === 'pending' && !isPast(a.appointment_at))
  const upcoming = appts.filter(a => a.status === 'accepted' && !isPast(a.appointment_at))
  const today = appts.filter(a => a.status === 'accepted' && isToday(a.appointment_at))
  // upcoming after today, nearest first (appts are already sorted by date)
  const later = upcoming.filter(a => !isToday(a.appointment_at))
  // a case = an accepted or completed appointment; newest first
  const cases = appts.filter(a => a.status === 'accepted' || a.status === 'completed').reverse()
  // a client = someone with at least one completed appointment; newest first
  const done = cases.filter(a => a.status === 'completed')
  const clientIds = [...new Set(done.map(a => a.user_id))]
  const casesOf = (id: string) => done.filter(a => a.user_id === id)

  // one client in the My Clients list
  const clientRow = (id: string) => {
    const c = clients[id]
    const list = casesOf(id)
    return (
      <div key={id} className="appt-row" onClick={() => setOpen(list[0])}>
        <div className="appt-client">
          {c?.picture_path
            ? <img src={pic(c.picture_path)} alt="" className="avatar" />
            : <span className="avatar">{(c?.full_name || 'C')[0].toUpperCase()}</span>}
          <div>
            <b>{c?.full_name || c?.email || 'Client'}</b>
            <small>{c?.email}{list[0].phone ? ` · ${list[0].phone}` : ''}{list[0].city ? ` · ${list[0].city}` : ''}</small>
            <small>{list.length} completed {list.length === 1 ? 'appointment' : 'appointments'} · Last: {showDateTime(list[0].appointment_at)}</small>
            <p>{[...new Set(list.map(a => a.case_type))].join(', ')}</p>
          </div>
        </div>
      </div>
    )
  }
  // now in local time as "2026-12-12T14:53", so the new-time picker can't pick a past date or time
  const nowLocal = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16)

  // the buttons that fit an appointment's status
  const apptActions = (a: any) => (
    <div className="ap-actions" onClick={e => e.stopPropagation()}>
      {/* a pending request whose time has passed can only be rejected */}
      {a.status === 'pending' && !isPast(a.appointment_at) && <button onClick={() => setStatus(a.id, 'accepted')}>Accept</button>}
      {a.status === 'pending' && <button className="ghost" onClick={() => startClosing(a, 'rejected')}>Reject</button>}
      {a.status === 'accepted' && isPast(a.appointment_at) && <button onClick={() => setStatus(a.id, 'completed')}>Mark as completed</button>}
      {a.status === 'accepted' && <button className="ghost" onClick={() => startClosing(a, 'cancelled')}>Cancel</button>}
    </div>
  )

  // one appointment in a list. Clicking it opens the popup with full details.
  const apptRow = (a: any) => {
    const client = clients[a.user_id]
    return (
      <div key={a.id} className="appt-row" onClick={() => setOpen(a)}>
        <div className="appt-client">
          {client?.picture_path
            ? <img src={pic(client.picture_path)} alt="" className="avatar" />
            : <span className="avatar">{(client?.full_name || 'C')[0].toUpperCase()}</span>}
          <div>
          <b>{client?.full_name || client?.email || 'Client'}</b>
          <small>{showDateTime(a.appointment_at)}{a.time_changed && <span className="new-time">New time</span>} · {a.consultation_type}{client ? ` · ${client.email}` : ''}</small>
          <small>Case type: {a.case_type}</small>
          {a.proposed_at && (a.status === 'pending' || a.status === 'accepted') && (
            <small>New time proposed: {showDateTime(a.proposed_at)} (waiting for the client)</small>
          )}
          <p>{a.reason}</p>
          </div>
        </div>
        <div className="appt-side">
          <span className={`appt-status ${a.status}`}>{a.status}</span>
          {apptActions(a)}
        </div>
      </div>
    )
  }

  return (
    <div className="shell">
      <nav className={menu ? 'side lawyer-side open' : 'side lawyer-side'}>
        <div className="side-top">
          <h3><img src="/insaf-logo.svg" alt="" />INSAF<small>Lawyer Portal</small></h3>
          <button type="button" className="menu-btn" aria-label="Menu" onClick={() => setMenu(!menu)} />
        </div>
        <div className="side-links">
          <button className={tab === 'dashboard' ? 'on' : ''} onClick={() => { setTab('dashboard'); setMenu(false) }}>Dashboard</button>
          <button className={tab === 'appointments' ? 'on' : ''} onClick={() => { setTab('appointments'); setMenu(false) }}>Appointments</button>
          <button className={tab === 'clients' ? 'on' : ''} onClick={() => { setTab('clients'); setMenu(false) }}>My Clients</button>
          <button className={tab === 'cases' ? 'on' : ''} onClick={() => { setTab('cases'); setMenu(false) }}>My Cases</button>
          <button className={tab === 'availability' ? 'on' : ''} onClick={() => { setTab('availability'); setMenu(false) }}>Availability</button>
          <button className={tab === 'reviews' ? 'on' : ''} onClick={() => { setTab('reviews'); setMenu(false) }}>Reviews</button>
          <Link href="/dashboard/assistant">AI Legal Assistant</Link>
          {SOON_ITEMS.map(item => (
            <button key={item} disabled className="side-soon">{item} <span className="lp-soon">Soon</span></button>
          ))}
          <button className={tab === 'profile' ? 'on' : ''} onClick={() => { setTab('profile'); setMenu(false) }}>My Profile</button>
          <Link href="/dashboard/settings">Settings</Link>
          <span className="spacer" />
          <button onClick={logoutAndRedirect}>Logout</button>
        </div>
      </nav>

      <div className="main">
        {tab === 'dashboard' && (
          <>
            <div className="ldb-head">
              <div>
                <h1>Welcome back, Adv. {me.full_name}</h1>
                <p>Here is your practice overview for today.</p>
              </div>
              <div className="ldb-head-right">
                <NotificationBell />
                {/* clicking your picture opens My Profile */}
                <span title="My Profile" style={{ cursor: 'pointer' }} onClick={() => setTab('profile')}>
                  {me.picture_path
                    ? <img src={pic(me.picture_path)} alt="" className="ldb-avatar" />
                    : <span className="avatar ldb-avatar">{me.full_name[0]}</span>}
                </span>
              </div>
            </div>

            {!hasHours && (
              <p className="ld-msg">Set your working hours so clients book you only when you are free.{' '}
                <a href="#" onClick={e => { e.preventDefault(); setTab('availability') }}>Set working hours</a></p>
            )}
            {!accepting && <p className="ld-msg">You are not taking new appointments. Turn it on in Availability.</p>}

            <div className="ldb-stats">
              {/* real numbers from your lawyer_directory row */}
              <div className="stat"><small>Profile status</small><b>Verified</b>Approved by admin</div>
              <div className="stat"><small>Experience</small><b>{me.experience_years ?? 0}</b>Years</div>
              <div className="stat"><small>Specializations</small><b>{me.specializations.length}</b>Areas of law</div>
              <div className="stat"><small>Licence</small><b className="ldb-small">{me.license_level || '-'}</b></div>
              <div className="stat"><small>Total appointments</small><b>{appts.length}</b>All requests</div>
              <div className="stat"><small>Upcoming appointments</small><b>{upcoming.length}</b>Accepted</div>
              <div className="stat"><small>Active cases</small><b>{cases.filter(a => a.status === 'accepted').length}</b>Accepted</div>
              <div className="stat"><small>Total clients</small><b>{clientIds.length}</b>Completed appointment</div>
            </div>

            <div className="ldb-grid">
              <div>
                <section className="ld-card ldb-panel">
                  <h3>Today&apos;s Appointments</h3>
                  {today.length ? today.map(apptRow) : <p className="ldb-empty">No appointments today.</p>}
                </section>
                <section className="ld-card ldb-panel">
                  <h3>Upcoming Appointments</h3>
                  {later.length ? later.slice(0, 5).map(apptRow) : <p className="ldb-empty">No upcoming appointments.</p>}
                </section>
                <section className="ld-card ldb-panel">
                  <h3>Pending Appointment Requests</h3>
                  {apptMsg && <p className="ld-msg">{apptMsg}</p>}
                  {pending.length ? pending.map(apptRow) : <p className="ldb-empty">No pending requests.</p>}
                </section>
              </div>
              <div>
                <section className="ld-card ldb-panel">
                  <h3>My Profile</h3>
                  <p><b>{me.full_name}</b><br />{me.email}<br />{me.phone}</p>
                  <div className="ld-tags ldb-tags">
                    {me.specializations.map((s: string) => <span key={s}>{s}</span>)}
                  </div>
                  <button className="ldb-btn" onClick={() => setTab('profile')}>Edit profile</button>
                </section>
                <section className="ld-card ldb-panel">
                  <h3>Recent Clients</h3>
                  {clientIds.length ? clientIds.slice(0, 3).map(clientRow) : <p className="ldb-empty">No clients yet.</p>}
                  {clientIds.length > 3 && <button className="ldb-btn" onClick={() => setTab('clients')}>See all clients</button>}
                </section>
              </div>
            </div>
          </>
        )}

        {tab === 'appointments' && (
          <>
            <h1>Appointments</h1>
            <section className="ld-card">
              <p>All requests from users, oldest date first. Accept or reject new ones, and mark accepted ones as completed after the meeting.</p>
              {apptMsg && <p className="ld-msg">{apptMsg}</p>}
              {appts.length ? appts.map(apptRow) : <p className="ldb-empty">No appointment requests yet.</p>}
            </section>
          </>
        )}

        {tab === 'clients' && (
          <>
            <h1>My Clients</h1>
            <section className="ld-card">
              <p>Everyone who has a completed appointment with you, newest first. Click a client to open their latest one.</p>
              {clientIds.length ? clientIds.map(clientRow) : <p className="ldb-empty">No clients yet.</p>}
            </section>
          </>
        )}

        {tab === 'cases' && (
          <>
            <h1>My Cases</h1>
            <section className="ld-card">
              <p>Every accepted appointment is an active case; a completed one is closed. Newest first.</p>
              {apptMsg && <p className="ld-msg">{apptMsg}</p>}
              {cases.length ? cases.map(apptRow) : <p className="ldb-empty">No cases yet.</p>}
            </section>
          </>
        )}

        {tab === 'availability' && (
          <>
            <h1>Availability</h1>
            <section className="ld-card">
              <button type="button" className="st-row av-switch" onClick={() => setAccepting(!accepting)}>
                <span><b>Accepting bookings</b><small>Turn off to pause new requests</small></span>
                <span className={accepting ? 'st-switch on' : 'st-switch'} />
              </button>

              <p className="ld-label av-title">Working days and hours <span className="req">*</span></p>
              {WEEK.map(d => (
                <div key={d} className="av-row">
                  <label>
                    <input type="checkbox" checked={hours[d]?.on ?? false} onChange={e => setDay(d, { on: e.target.checked })} />
                    {DAYS[d]}
                  </label>
                  {hours[d]?.on ? (
                    <>
                      <input type="time" value={hours[d].start} onChange={e => setDay(d, { start: e.target.value })} />
                      <span>to</span>
                      <input type="time" value={hours[d].end} onChange={e => setDay(d, { end: e.target.value })} />
                    </>
                  ) : <span className="av-off">Off</span>}
                </div>
              ))}

              {hoursMsg && <p className={hoursMsg === 'Saved.' ? 'ld-msg ok' : 'ld-msg'}>{hoursMsg}</p>}
              <div className="ld-actions">
                <button onClick={saveHours}>Save availability</button>
              </div>
            </section>
          </>
        )}

        {tab === 'reviews' && (
          <>
            <h1>Reviews</h1>
            <section className="ld-card">
              <p>Ratings from your clients. A client can rate you after you mark their appointment as completed.</p>
              <ReviewList lawyerId={me.user_id} />
            </section>
          </>
        )}

        {tab === 'profile' && (
          <>
            <h1>My Profile</h1>
            <p className="ld-note">Name, email and Bar Council ID cannot be changed here. Email the admin for a correction.</p>
          <section className="ld-card">
            <h2>Update your profile</h2>
            <div className="ld-grid">
              <label>Phone number <span className="req">*</span>
                <input placeholder="03001234567" inputMode="numeric" maxLength={11} value={phone}
                  onChange={e => setPhone(onlyDigits(e.target.value, 11))} />
              </label>
              <label>Years of experience <span className="req">*</span>
                <input placeholder="Years of experience" inputMode="numeric" maxLength={2} value={experience}
                  onChange={e => setExperience(onlyDigits(e.target.value, 2))} />
              </label>
              <label>Educational qualification <span className="req">*</span>
                <select value={qual} onChange={e => setQual(e.target.value)}>
                  <option value="">Educational qualification</option>
                  {QUALIFICATIONS.map(q => <option key={q} value={q}>{q}</option>)}
                </select>
                {qual === 'Other' && (
                  <input placeholder="Please specify your educational qualification" maxLength={100} value={qualOther}
                    onChange={e => setQualOther(e.target.value)} />
                )}
              </label>
              <label>Professional licensing status <span className="req">*</span>
                <select value={license} onChange={e => setLicense(e.target.value)}>
                  <option value="">Professional licensing status</option>
                  {LICENSE_LEVELS.map(l => <option key={l} value={l}>{l}</option>)}
                </select>
                {license === 'Other' && (
                  <input placeholder="Please specify your professional licensing status" maxLength={100} value={licenseOther}
                    onChange={e => setLicenseOther(e.target.value)} />
                )}
              </label>
              <label className="ld-full">Services <span className="req">*</span>
                <input placeholder="For example bail cases, divorce, property transfer" maxLength={300} value={services}
                  onChange={e => setServices(e.target.value)} />
              </label>
              <label className="ld-full">City where you practise <span className="req">*</span>
                <input placeholder="For example Karachi" maxLength={50} value={city}
                  onChange={e => setCity(e.target.value)} />
              </label>
              <label className="ld-full">New profile picture (optional)
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={e => setPhoto(e.target.files?.[0] ?? null)} />
              </label>
            </div>

            <p className="ld-label">Specializations <span className="req">*</span></p>
            <div className="ld-chips">
              {SPECIALIZATIONS.map(s => (
                <label key={s}>
                  <input type="checkbox" checked={specs.includes(s)}
                    onChange={e => setSpecs(e.target.checked ? [...specs, s] : specs.filter(x => x !== s))} />{s}
                </label>
              ))}
            </div>

            {msg && <p className={msg === 'Saved.' ? 'ld-msg ok' : 'ld-msg'}>{msg}</p>}
            <div className="ld-actions">
              <button onClick={save}>Save changes</button>
            </div>
          </section>
          </>
        )}
      </div>

      {open && (
        <AppointmentPopup appt={open} onClose={closePopup}
          title={clients[open.user_id]?.full_name || 'Client'} email={clients[open.user_id]?.email}>
          {(closing === 'rejected' && open.status === 'pending') || (closing === 'cancelled' && open.status === 'accepted') ? (
            <div className="book-form">
              {closing === 'rejected'
                ? <label className="ld-label">Reason for rejecting <span className="req">*</span>
                    <input maxLength={300} placeholder="The client will see this reason" value={closeReason}
                      onChange={e => setCloseReason(e.target.value)} />
                  </label>
                : <label className="ld-label">Reason for cancelling (optional)
                    <input maxLength={300} placeholder="The client will see this reason" value={closeReason}
                      onChange={e => setCloseReason(e.target.value)} />
                  </label>}
              <button onClick={() => setStatus(open.id, closing)}>{closing === 'rejected' ? 'Reject request' : 'Cancel appointment'}</button>
              <button className="ghost" onClick={() => { setClosing(''); setApptMsg('') }}>Back</button>
              {apptMsg && <p className="ld-msg">{apptMsg}</p>}
            </div>
          ) : <>
          {apptActions(open)}
          {/* one new-time request at a time: wait until the client accepts or declines it */}
          {(open.status === 'pending' || open.status === 'accepted') && open.proposed_at && (
            <p className="ld-note">You proposed a new time. Waiting for the client to accept or decline it.</p>
          )}
          {(open.status === 'pending' || open.status === 'accepted') && !open.proposed_at && (
            <div className="book-form">
              <label className="ld-label">Propose a new time <span className="req">*</span>
                <input type="datetime-local" min={nowLocal} value={newTime} onChange={e => setNewTime(e.target.value)} />
              </label>
              <button onClick={propose}>Send new time</button>
              {apptMsg && <p className="ld-msg">{apptMsg}</p>}
            </div>
          )}
          </>}
        </AppointmentPopup>
      )}
    </div>
  )
}