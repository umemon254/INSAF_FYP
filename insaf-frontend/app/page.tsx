'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase, pic, SPECIALIZATIONS } from '@/lib/supabase'
import Navbar, { LAWYER_TYPES } from './Navbar'


const TYPE_ICONS: Record<string, string> = {
  'Estate Planning Lawyer': 'M6 3h9l4 4v14H6z M15 3v4h4 M9 12h6 M9 16h6',
  'Personal Injury Lawyer': 'M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z',
  'Family Lawyer': 'M8 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M16 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M2 20c0-3 3-6 6-6s6 3 6 6 M14.5 14.5c.5-.3 1-.5 1.5-.5 3 0 6 3 6 6',
  'Immigration Lawyer': 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
  'Employment Lawyer': 'M3 8h18v12H3z M9 8V5h6v3 M3 13h18',
  'Civil Rights Lawyer': 'M3 10v4h4l6 4V6l-6 4z M16 9a4 4 0 0 1 0 6 M19 6a8 8 0 0 1 0 12',
  'Criminal Defense Lawyer': 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  'Harassment Lawyer': 'M7 12V7a1.5 1.5 0 0 1 3 0v4 M10 11V5a1.5 1.5 0 0 1 3 0v6 M13 11V6a1.5 1.5 0 0 1 3 0v6 M16 12V9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-7 7c-2.5 0-4-1-5.5-3L4 14a1.6 1.6 0 0 1 2.6-1.8L7 13',
  'Tax Lawyer': 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6 M9 16h3',
  'Real Estate Lawyer': 'M3 11l9-7 9 7 M5 10v10h14V10 M10 20v-6h4v6',
  'Intellectual Property (IP) Lawyer': 'M9 18h6 M10 21h4 M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z',
  'Corporate Lawyer': 'M4 21V5l8-2v18 M12 9h8v12 M2 21h20 M7 8h2 M7 12h2 M7 16h2 M15 13h2 M15 17h2',
}


type Lawyer = {
  user_id: string; full_name: string; specializations: string[]; services: string | null; city: string | null
  picture_path: string | null; experience_years: number | null; license_level: string | null
}

const searchWords = (text: string) =>
  text.toLowerCase().split(/[^a-z]+/).filter(w => w.length > 2 && w !== 'lawyer')

// these cities are always in the city list, even before any lawyer picks them
const MAIN_CITIES = ['Islamabad', 'Karachi', 'Lahore']

// shows a suggestion with the typed letters in yellow, like Oladoc
function Highlight({ text, typed }: { text: string, typed: string }) {
  const i = text.toLowerCase().indexOf(typed)
  if (i < 0 || !typed) return <>{text}</>
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + typed.length)}</mark>{text.slice(i + typed.length)}</>
}

// star text for a rating, for example 4.4 -> ★★★★☆
const stars = (rating: number) => '★'.repeat(Math.round(rating)) + '☆'.repeat(5 - Math.round(rating))

// name of a rating choice, for example 5 -> "5 stars", 3 -> "3+ stars"
const starLabel = (n: number) => n === 5 ? '5 stars' : `${n}+ stars`

const STEPS = [
  { title: 'Create a free account', text: 'Sign up with your email in under a minute.' },
  { title: 'Find the right lawyer', text: 'Look for a verified lawyer who handles your kind of case.' },
  { title: 'Book an appointment', text: "Book on the lawyer's profile. Their phone and email are shared once they accept." },
]

// the INSAF scales in the banner (same drawing as insaf-logo.svg). As the page scrolls down the beam
// tips (up to 14 degrees): the right pan goes down, the left pan goes up, and both keep hanging straight.
function ScaleArt() {
  const [tilt, setTilt] = useState(0)
  useEffect(() => {
    const onScroll = () => setTilt(Math.min(window.scrollY / 25, 14))
    onScroll()
    window.addEventListener('scroll', onScroll)
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // the beam turns around its middle (60, 42); each end moves by (dx, dy), so each pan moves the same
  const a = tilt * Math.PI / 180
  const dx = 30 - 30 * Math.cos(a)
  const dy = 30 * Math.sin(a)
  return (
    <svg className="lp-art" viewBox="0 0 120 120" role="img" aria-label="INSAF logo">
      <defs>
        <linearGradient id="lp-art-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#1f4a8a" />
          <stop offset="1" stopColor="#3b6cb7" />
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="58" fill="url(#lp-art-bg)" />
      <circle cx="60" cy="60" r="52" fill="none" stroke="#fff" strokeOpacity=".25" strokeWidth="1.5" />
      <g fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="60" cy="28" r="3.5" />
        <path d="M60 31.5V88M44 89h32" />
        <path d="M30 42h60" transform={`rotate(${tilt} 60 42)`} />
        <path d="M30 42 20 64h20zM20 64a10 6 0 0 0 20 0" transform={`translate(${dx} ${-dy})`} />
        <path d="M90 42 80 64h20zM80 64a10 6 0 0 0 20 0" transform={`translate(${-dx} ${dy})`} />
      </g>
    </svg>
  )
}

export default function LandingPage() {
  const [loggedIn, setLoggedIn] = useState(false)
  const [search, setSearch] = useState('')
  const [lawyers, setLawyers] = useState<Lawyer[]>([])
  const [ratings, setRatings] = useState<Record<string, number[]>>({})   // lawyer id -> all their star ratings
  const [city, setCity] = useState('')            // city in small letters ('' means all cities)
  const [minRating, setMinRating] = useState(0)
  const [showList, setShowList] = useState(false)   // suggestion list under the search box

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      const user = data.session?.user
      setLoggedIn(!!user)
      // the lawyer list is only readable when logged in (Supabase rule)
      if (!user) return
      // admins have a row in admins. They stay on the admin panel until they log out.
      const admin = await supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
      if (admin.data) return window.location.replace('/admin')
      const l = await supabase.from('lawyer_directory')
        .select('user_id, full_name, specializations, services, picture_path, experience_years, license_level, city')
      // approved lawyers have a row in lawyer_directory. They get their own dashboard, not this user page.
      if ((l.data ?? []).some(x => x.user_id === user.id)) return window.location.replace('/lawyer/dashboard')
      setLawyers(l.data ?? [])

      // every review's rating, grouped by lawyer, to show the average stars on each card
      const rv = await supabase.from('reviews').select('lawyer_id, rating')
      const byLawyer: Record<string, number[]> = {}
      rv.data?.forEach(r => {
        if (!byLawyer[r.lawyer_id]) byLawyer[r.lawyer_id] = []
        byLawyer[r.lawyer_id].push(r.rating)
      })
      setRatings(byLawyer)
    })
  }, [])

  // average stars of a lawyer (0 when no reviews yet)
  const average = (id: string) => {
    const list = ratings[id] ?? []
    return list.reduce((sum, r) => sum + r, 0) / (list.length || 1)
  }

  // the main cities plus every city the lawyers entered, once each (compared in small letters)
  const cities: string[] = [...MAIN_CITIES]
  lawyers.forEach(l => {
    const c = (l.city ?? '').trim()
    if (c && !cities.some(x => x.toLowerCase() === c.toLowerCase())) cities.push(c)
  })
  cities.sort()

  // a lawyer matches if any search word is in their name, specializations or services,
  // and they pass the city and rating filters
  const words = searchWords(search)
  const foundTypes = LAWYER_TYPES.filter(t => t.toLowerCase().includes(search.trim().toLowerCase()))
  const foundLawyers = lawyers.filter(l => {
    const text = (l.full_name + ' ' + l.specializations.join(' ') + ' ' + (l.services ?? '')).toLowerCase()
    if (words.length && !words.some(w => text.includes(w))) return false
    if (city && (l.city ?? '').trim().toLowerCase() !== city) return false
    if (minRating && average(l.user_id) < minRating) return false
    return true
  })

  // suggestions under the search box: specializations, lawyers (in the picked city) and services.
  // Order: starts with the typed letters first, then a word starting with them, then the rest.
  const typed = search.trim().toLowerCase()
  const options: { label: string, kind: string, href?: string }[] = []
  SPECIALIZATIONS.forEach(s => options.push({ label: s, kind: 'Specialization' }))
  lawyers.forEach(l => {
    if (!city || (l.city ?? '').trim().toLowerCase() === city)
      options.push({ label: l.full_name, kind: 'Lawyer', href: `/lawyer/${l.user_id}` })
  })
  lawyers.forEach(l => (l.services ?? '').split(',').forEach(x => {
    const service = x.trim()
    if (service && !options.some(o => o.label.toLowerCase() === service.toLowerCase())) options.push({ label: service, kind: 'Service' })
  }))
  const rank = (label: string) => {
    const t = label.toLowerCase()
    return t.startsWith(typed) ? 0 : t.split(/\s+/).some(w => w.startsWith(typed)) ? 1 : 2
  }
  const suggestions = !typed ? [] : options
    .filter(o => o.label.toLowerCase().includes(typed))
    .sort((a, b) => rank(a.label) - rank(b.label) || a.label.localeCompare(b.label))
    .slice(0, 8)

  // picking a lawyer opens their profile; anything else fills the box and shows the list
  function pickSuggestion(o: { label: string, href?: string }) {
    setShowList(false)
    if (o.href) { window.location.href = o.href; return }
    setSearch(o.label)
    window.location.href = findHref
  }

  function pickType(type: string) {
    setSearch(type)
  }

  const joinHref = loggedIn ? '/lawyer/apply' : '/login?next=lawyer'
  const findHref = loggedIn ? '#lawyers' : '/login'
  return (
    <div className="landing">
      <Navbar onPickType={pickType} />

      <main>
        <div className="lp-wrap">
          <section className="lp-hero">
            <div>
              <h1>Understand your legal rights. <span>Find the right lawyer.</span></h1>
              <p>INSAF explains Pakistani law in simple words and connects you with verified lawyers.</p>
              {/* search bar like Oladoc: city + rating + lawyer name, specialization or service */}
              <form className="lp-hero-search" onSubmit={e => { e.preventDefault(); window.location.href = findHref }}>
                <select value={city} onChange={e => setCity(e.target.value)}>
                  <option value="">All cities</option>
                  {cities.map(c => <option key={c} value={c.toLowerCase()}>{c}</option>)}
                </select>
                {/* picking a rating jumps down to the lawyer list (login page when logged out) */}
                <select value={minRating} onChange={e => {
                  setMinRating(Number(e.target.value))
                  if (loggedIn) document.getElementById('lawyers')?.scrollIntoView()
                  else window.location.href = '/login'
                }}>
                  <option value={0}>Any rating</option>
                  {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{starLabel(n)}</option>)}
                </select>
                <div className="lp-suggest-box">
                  <input placeholder="Name, specialization or service" value={search}
                    onChange={e => { setSearch(e.target.value); setShowList(true) }}
                    onFocus={() => setShowList(true)} onBlur={() => setShowList(false)} />
                  {showList && suggestions.length > 0 && (
                    <div className="lp-suggest">
                      {suggestions.map(o => (
                        // onMouseDown runs before the box loses focus, so the click is not lost
                        <div key={o.kind + o.label} onMouseDown={e => { e.preventDefault(); pickSuggestion(o) }}>
                          <span><Highlight text={o.label} typed={typed} /></span>
                          <small>{o.kind}</small>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <button type="submit">Search</button>
              </form>
              <div className="lp-trust">
                <span>Lawyers verified by admin</span>
                <span>Book appointments online</span>
                <span>Law explained in simple words</span>
              </div>
            </div>
            <ScaleArt />
          </section>
        </div>

        <section className="lp-section" id="services">
          <div className="lp-wrap">
            <h2>What you can do on INSAF</h2>
            <div className="lp-cards">
              <div className="lp-card" id="ai">
                <span className="lp-icon">💬</span>
                <h3>Ask the AI legal assistant</h3>
                <p>Ask about your problem in simple words and get an easy explanation of the law that applies.</p>
                <Link href={loggedIn ? '/dashboard/assistant' : '/login'}>Ask a question &rarr;</Link>
              </div>
              <div className="lp-card" id="find">
                <span className="lp-icon">🔍</span>
                <h3>Find a verified lawyer</h3>
                <p>Browse lawyers checked by our admin team and see what kind of cases they handle.</p>
                <Link href={findHref}>Browse lawyers &rarr;</Link>
              </div>
              <div className="lp-card" id="join">
                <span className="lp-icon">⚖️</span>
                <h3>Join as a lawyer</h3>
                <p>Are you a lawyer? Send your Bar Council details and get listed after approval.</p>
                <Link href={joinHref}>Apply now &rarr;</Link>
              </div>
            </div>
          </div>
        </section>

        <section className="lp-section lp-grey" id="areas">
          <div className="lp-wrap">
            <h2>Areas of law we cover</h2>
            <div className="lp-areas">
              {foundTypes.map(t => (
                <button key={t} type="button" className={t === search ? 'on' : ''} onClick={() => pickType(t === search ? '' : t)}>
                  <span className="lp-area-icon">
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={TYPE_ICONS[t]} /></svg>
                  </span>
                  {t.replace(' Lawyer', '')}
                </button>
              ))}
            </div>

            {!loggedIn && (
              <p className="lp-result-note"><Link href="/login">Log in</Link> to see our verified lawyers.</p>
            )}
            {loggedIn && (
              <div id="lawyers">
                <h3 className="lp-results-title">Verified lawyers ({foundLawyers.length})</h3>
                {foundLawyers.length === 0 && <p className="lp-result-note">
                  {minRating ? `No lawyer is available with ${starLabel(minRating)}.` : 'No verified lawyer found for this search yet.'}
                </p>}
                <div className="lp-lawyers">
                  {foundLawyers.map(l => {
                    const list = ratings[l.user_id] ?? []
                    const avg = average(l.user_id)
                    return (
                    <Link key={l.user_id} href={`/lawyer/${l.user_id}`} className="lp-lawyer">
                      {l.picture_path
                        ? <img src={pic(l.picture_path)} alt="" />
                        : <span className="avatar">{l.full_name[0]}</span>}
                      <b>{l.full_name}</b>
                      {l.license_level && <small>{l.license_level}</small>}
                      {l.city && <small>{l.city}</small>}
                      {l.experience_years != null && <small>{l.experience_years} years experience</small>}
                      {list.length
                        ? <small><span className="rv-stars">{stars(avg)}</span> {avg.toFixed(1)} ({list.length})</small>
                        : <small>No reviews yet</small>}
                      <div className="lp-tags">{l.specializations.map(s => <span key={s}>{s}</span>)}</div>
                      {l.services && <p>Services: {l.services.split(',').map(s => s.trim()).filter(Boolean).join(', ')}</p>}
                      <span className="lp-view">View profile &rarr;</span>
                    </Link>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="lp-section" id="how">
          <div className="lp-wrap">
            <h2>How it works</h2>
            <ol className="lp-steps">
              {STEPS.map((s, i) => (
                <li key={s.title}>
                  <span className="lp-num">{i + 1}</span>
                  <div><h3>{s.title}</h3><p>{s.text}</p></div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-wrap">
          <p className="lp-footer-logo"><img src="/insaf-logo.svg" alt="" />INSAF</p>
          <p>INSAF gives general legal information, not legal advice. For your own case, please talk to a qualified lawyer.</p>
          <p>&copy; 2026 INSAF</p>
        </div>
      </footer>
    </div>
  )
}