'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase, pic, CONSULTATION_TYPES, CASE_TYPES, DAYS, showTime, showDateTime, appointmentEmail } from '@/lib/supabase'
import ReviewList from '../../ReviewList'

function Detail() {
  const { id } = useParams<{ id: string }>()

  const [l, setL] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState('')

  const [booking, setBooking] = useState(false)
  const [date, setDate] = useState('')
  const [time, setTime] = useState('')
  const [type, setType] = useState(CONSULTATION_TYPES[0])
  const [reason, setReason] = useState('')
  const [caseTypes, setCaseTypes] = useState<string[]>([])   // 1 to 3 case types

  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const [hours, setHours] = useState<any[]>([])   // lawyer's working hours (empty = not set yet)

  const [cnicStatus, setCnicStatus] = useState('')
  const [openAppt, setOpenAppt] = useState<any>(null)   // the user's open appointment with this lawyer
  const [needCnic, setNeedCnic] = useState(false)

  // Load lawyer profile and current user's CNIC verification status.
  useEffect(() => {
    let active = true

    async function loadLawyer() {
      setLoading(true)
      setProfileError('')

      const { data, error } = await supabase
        .from('lawyer_directory')
        .select('*')
        .eq('user_id', id)
        .single()

      if (!active) return

      if (error) {
        setL(null)
        setProfileError(error.message)
      } else {
        setL(data)
      }

      setLoading(false)
    }

    loadLawyer()

    supabase.from('lawyer_hours').select('*').eq('lawyer_id', id).order('day')
      .then(r => { if (active) setHours(r.data ?? []) })

    async function loadVerification() {
      const { data } = await supabase.auth.getUser()

      if (!active || !data.user) return

      const v = await supabase
        .from('user_verifications')
        .select('status')
        .eq('user_id', data.user.id)
        .maybeSingle()

      // an open appointment = pending, or accepted and not passed yet (only one allowed per lawyer)
      const a = await supabase
        .from('appointments')
        .select('appointment_at, status')
        .eq('user_id', data.user.id)
        .eq('lawyer_id', id)
        .in('status', ['pending', 'accepted'])

      if (active) {
        setCnicStatus(v.data?.status ?? '')
        setOpenAppt((a.data ?? []).find(x => x.status === 'pending' || new Date(x.appointment_at) > new Date()) ?? null)
      }
    }

    loadVerification()

    return () => {
      active = false
    }
  }, [id])

  function openForm() {
    setMsg('')
    setNeedCnic(false)

    if (cnicStatus !== 'approved') {
      setNeedCnic(true)
      return
    }

    setBooking(true)
  }

  // Today's date up to 30 days ahead.
  const dayString = (daysAhead: number) => {
    const d = new Date()
    d.setDate(d.getDate() + daysAhead)
    return d.toLocaleDateString('en-CA')
  }

  // Earliest booking time: one hour from now.
  const soonest = new Date(Date.now() + 60 * 60 * 1000)
  const soonestDate = soonest.toLocaleDateString('en-CA')
  const soonestTime = soonest.toTimeString().slice(0, 5)

  const soonestLabel = soonest.toLocaleTimeString('en-PK', {
    hour: 'numeric',
    minute: '2-digit',
  })

  async function book() {
    if (!date || !time) {
      return setMsg('Pick a date and time.')
    }

    if (date < soonestDate || date > dayString(30)) {
      return setMsg('Pick a date from today up to 30 days ahead.')
    }

    const when = new Date(`${date}T${time}`)

    if (when < soonest) {
      return setMsg(
        `Pick a time at least 1 hour from now (${soonestLabel} or later).`
      )
    }

    // the lawyer's working hours for the picked day (the database checks this again)
    const dayHours = hours.find(h => h.day === when.getDay())
    if (hours.length && (!dayHours || time < dayHours.start_time.slice(0, 5) || time >= dayHours.end_time.slice(0, 5))) {
      return setMsg('Pick a time inside the lawyer\'s working hours shown above.')
    }

    if (!caseTypes.length) {
      return setMsg('Select at least one case type.')
    }

    if (reason.trim().length < 3) {
      return setMsg('Write a short reason for the appointment.')
    }

    if (busy) return

    setBusy(true)
    setMsg('')

    try {
      const { data } = await supabase.auth.getUser()

      if (!data.user) {
        setMsg('Please log in again.')
        return
      }

      if (data.user.id === id) {
        setMsg('You cannot book an appointment with yourself.')
        return
      }

      // Check whether the lawyer is already booked near this time.
      const free = await supabase.rpc('slot_is_free', {
        p_lawyer: id,
        p_time: when.toISOString(),
      })

      if (free.error) {
        setMsg(free.error.message)
        return
      }

      if (free.data === false) {
        setMsg(
          'The lawyer is already booked near this time. Please pick another time.'
        )
        return
      }

      // Insert appointment request.
      const r = await supabase.from('appointments').insert({
        user_id: data.user.id,
        lawyer_id: id,
        appointment_at: when.toISOString(),
        consultation_type: type,
        reason: reason.trim(),
        case_type: caseTypes.join(', '),   // saved like "Family, Tax"
      }).select('id').single()

      if (r.error?.code === '23505') {
        setMsg(
          'You already sent a request to this lawyer for this time. See "My appointments".'
        )
        return
      }

      if (r.error) {
        setMsg(r.error.message)
        return
      }

      appointmentEmail(r.data.id, 'booked')   // email the lawyer

      setBooking(false)
      setOpenAppt({ appointment_at: when.toISOString(), status: 'pending' })
      setDate('')
      setTime('')
      setReason('')
      setCaseTypes([])

      setMsg(
        'Request sent. The lawyer will accept or reject it. See "My appointments" in your menu.'
      )
    } catch (error: any) {
      setMsg(error.message || 'Something went wrong. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="ld">
      <div className="titlebar">
        <Link href="/" className="back" aria-label="Back to home">
          ←
        </Link>
        <h1>Lawyer Profile</h1>
      </div>

      {loading && <p>Loading lawyer profile...</p>}

      {!loading && !l && (
        <p className="ld-msg">
          {profileError || 'Lawyer profile not found.'}
        </p>
      )}

      {!loading && l && (
        <>
          {/* Lawyer information */}
          <section className="ld-banner">
            {l.picture_path ? (
              <img src={pic(l.picture_path)} alt="" />
            ) : (
              <span className="ld-avatar">
                {l.full_name?.[0] || 'L'}
              </span>
            )}

            <div>
              <h2>{l.full_name}</h2>

              <div className="ld-tags">
                <span className="ok">Verified lawyer</span>

                {l.license_level && (
                  <span>{l.license_level}</span>
                )}

                {l.experience_years != null && (
                  <span>{l.experience_years} years experience</span>
                )}
              </div>
            </div>
          </section>

          {/* Lawyer details and appointment booking */}
          <section className="ld-card profile-card">
            <div className="ld-grid">
              {/* phone and email are hidden here; the user sees them in My appointments after the lawyer accepts */}
              <p>
                <small>Contact</small>
                Shared after the lawyer accepts your appointment
              </p>

              <p>
                <small>City</small>
                {l.city || 'Not specified'}
              </p>

              <p>
                <small>Specializations</small>
                {Array.isArray(l.specializations)
                  ? l.specializations.join(', ')
                  : 'Not specified'}
              </p>

              {l.qualification && (
                <p>
                  <small>Qualification</small>
                  {l.qualification}
                </p>
              )}

              {/* one row per day, Monday first; days without hours are closed; today is highlighted */}
              <div className="ld-full">
                <small>Working hours</small>
                {hours.length ? (
                  <ul className="wh-list">
                    {[1, 2, 3, 4, 5, 6, 0].map(d => {
                      const h = hours.find(x => x.day === d)
                      return (
                        <li key={d} className={d === new Date().getDay() ? 'today' : ''}>
                          <span>{DAYS[d]}{d === new Date().getDay() && ' (today)'}</span>
                          {h ? <b>{showTime(h.start_time)} – {showTime(h.end_time)}</b> : <em>Closed</em>}
                        </li>
                      )
                    })}
                  </ul>
                ) : <p>Not set yet</p>}
              </div>

              {l.services && (
                <p className="ld-full">
                  <small>Services</small>
                  {l.services}
                </p>
              )}
            </div>

            {/* Appointment booking form */}
            {booking && (
              <div className="ld-grid book-form">
                <label>
                  Date <span className="req">*</span>
                  <input
                    type="date"
                    min={soonestDate}
                    max={dayString(30)}
                    value={date}
                    onChange={e => setDate(e.target.value)}
                  />
                </label>

                <label>
                  Time <span className="req">*</span>
                  {date === soonestDate && ` (from ${soonestLabel})`}
                  <input
                    type="time"
                    min={date === soonestDate ? soonestTime : undefined}
                    value={time}
                    onChange={e => setTime(e.target.value)}
                  />
                </label>

                <label>
                  Consultation type <span className="req">*</span>
                  <select
                    value={type}
                    onChange={e => setType(e.target.value)}
                  >
                    {CONSULTATION_TYPES.map(t => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>

                {/* dropdown with checkboxes: pick 1 to 3 case types */}
                <div className="case-field">
                  Case type (up to 3) <span className="req">*</span>
                  <details className="case-drop">
                    <summary>{caseTypes.length ? caseTypes.join(', ') : 'Select case type'}</summary>
                    <div className="case-list">
                      {CASE_TYPES.map(t => (
                        <label key={t}>
                          <input
                            type="checkbox"
                            checked={caseTypes.includes(t)}
                            disabled={!caseTypes.includes(t) && caseTypes.length >= 3}
                            onChange={e => setCaseTypes(e.target.checked ? [...caseTypes, t] : caseTypes.filter(x => x !== t))}
                          />
                          {t}
                        </label>
                      ))}
                    </div>
                  </details>
                </div>

                <label className="ld-full">
                  Reason <span className="req">*</span>
                  <input
                    placeholder="For example: advice on a property dispute"
                    maxLength={300}
                    value={reason}
                    onChange={e => setReason(e.target.value)}
                  />
                </label>

                <ul className="ld-full book-rules">
                  <li>
                    Your appointment is confirmed only after the lawyer accepts it.
                  </li>
                  <li>
                    If the lawyer doesn't accept before the time passes, the request expires on its own.
                  </li>
                </ul>
              </div>
            )}

            {/* CNIC verification message */}
            {needCnic && (
              <p className="ld-msg">
                {cnicStatus === 'pending'
                  ? 'Your CNIC is still waiting for the admin to check it. You can book once it is approved.'
                  : (
                    <>
                      Please verify your CNIC first.{' '}
                      <Link href="/dashboard/verify">
                        Verify CNIC
                      </Link>
                    </>
                  )}
              </p>
            )}

            {/* Booking status and error messages */}
            {msg && (
              <p
                className={
                  msg.startsWith('Request sent')
                    ? 'ld-msg ok'
                    : 'ld-msg'
                }
              >
                {msg}
              </p>
            )}

            <div className="ld-actions">
              {booking ? (
                <>
                  <button onClick={book} disabled={busy}>
                    {busy ? 'Sending...' : 'Send request'}
                  </button>

                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() => {
                      setBooking(false)
                      setMsg('')
                    }}
                  >
                    Cancel
                  </button>
                </>
              ) : openAppt ? (
                <p className="ld-msg ok">
                  Appointment booked: {showDateTime(openAppt.appointment_at)} ({openAppt.status}).{' '}
                  <Link href="/dashboard/appointments">See My appointments</Link>
                </p>
              ) : l.accepting_bookings === false ? (
                <p className="ld-msg">This lawyer is not taking new appointments right now.</p>
              ) : (
                <button onClick={openForm}>
                  Book appointment
                </button>
              )}
            </div>
          </section>

          {/* Public lawyer reviews */}
          <section className="ld-card profile-card">
            <h2>Client Reviews</h2>

            <ReviewList lawyerId={id} />
          </section>
        </>
      )}
    </div>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading...</p>}>
      <Detail />
    </Suspense>
  )
}