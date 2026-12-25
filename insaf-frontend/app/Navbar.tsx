'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { supabase, logoutAndRedirect, pic, SPECIALIZATIONS } from '@/lib/supabase'
import NotificationBell from './Notifications'

// "Family" -> "Family Lawyer" for the Lawyers menu and Areas of law
export const LAWYER_TYPES = SPECIALIZATIONS.map(s => `${s} Lawyer`)

const SERVICES = [
  ['/dashboard/assistant', 'Ask the AI legal assistant'],
  ['/#areas', 'Find a verified lawyer'],
  ['/#join', 'Join as a lawyer'],
]

// Lodge Complaint dropdown. Not built yet, so every option shows "Soon".
const COMPLAINT_OPTIONS = ['Lodge a new complaint', 'Track previous complaint', 'How complaints work', 'Ask the AI for help']

// The top bar shown on every user page. The home page passes onPickType so a
// lawyer type from the dropdown fills its search box.
export default function Navbar({ onPickType }: { onPickType?: (type: string) => void }) {
  const [loggedIn, setLoggedIn] = useState(false)
  const [name, setName] = useState('')
  const [picture, setPicture] = useState('')
  const [isLawyer, setIsLawyer] = useState(false)
  const [menu, setMenu] = useState('')          // which dropdown is open
  const navRef = useRef<HTMLElement>(null)

  useEffect(() => {
    // load the user's name and picture (also again after they save in Settings)
    function loadUser() {
      // getSession reads the login saved in the browser, so the menu shows at once (no flash of "Login")
      supabase.auth.getSession().then(async ({ data }) => {
        const user = data.session?.user
        setLoggedIn(!!user)
        if (!user) return
        // getUser asks Supabase if the account still exists (it was maybe deleted)
        const [u, p, l] = await Promise.all([
          supabase.auth.getUser(),
          supabase.from('profiles').select('full_name, picture_path, blocked').eq('id', user.id).maybeSingle(),
          supabase.from('lawyer_directory').select('user_id').eq('user_id', user.id).maybeSingle(),
        ])
        // account deleted in Supabase: the old login saved in this browser is not valid any more
        if (u.error?.status === 403) {
          await supabase.auth.signOut()
          window.location.replace('/login')
          return
        }
        // blocked by the admin while logged in: log out and show the message on the login page
        if (p.data?.blocked) {
          await supabase.auth.signOut()
          sessionStorage.setItem('insaf_blocked', '1')
          window.location.replace('/login')
          return
        }
        setName(p.data?.full_name || user.email || '')
        setPicture(p.data?.picture_path || '')
        setIsLawyer(!!l.data)
      })
    }
    loadUser()
    window.addEventListener('profile-updated', loadUser)   // sent by the Settings page after saving

    // close the open dropdown when the user clicks anywhere outside the bar
    const close = (e: MouseEvent) => {
      if (!navRef.current?.contains(e.target as Node)) setMenu('')
    }
    document.addEventListener('click', close)
    return () => {
      document.removeEventListener('click', close)
      window.removeEventListener('profile-updated', loadUser)
    }
  }, [])

  const toggle = (name: string) => setMenu(menu === name ? '' : name)
  const joinHref = loggedIn ? '/lawyer/apply' : '/login?next=lawyer'
  const aiHref = loggedIn ? '/dashboard/assistant' : '/login'   // AI assistant is for logged-in accounts

  return (
    <header className="lp-nav" ref={navRef}>
      <div className="lp-wrap">
        <Link href="/" className="lp-logo"><img src="/insaf-logo.svg" alt="" />INSAF</Link>

        {/* lawyers have their own dashboard, so they don't get the user menu */}
        {!isLawyer && (
          <nav className="lp-menu">
            <div className="lp-drop">
              <button type="button" onClick={() => toggle('lawyers')}>Lawyers ▾</button>
              {menu === 'lawyers' && (
                <div className="lp-drop-list">
                  <b>Find lawyer by type</b>
                  {LAWYER_TYPES.map(t => (
                    <a key={t} href="/#areas" onClick={() => { onPickType?.(t); setMenu('') }}>{t}</a>
                  ))}
                </div>
              )}
            </div>
            <div className="lp-drop">
              <button type="button" onClick={() => toggle('services')}>Services ▾</button>
              {menu === 'services' && (
                <div className="lp-drop-list">
                  {SERVICES.map(([href, label]) => <a key={href} href={href === '/dashboard/assistant' ? aiHref : href} onClick={() => setMenu('')}>{label}</a>)}
                </div>
              )}
            </div>
            <a href="/#areas">Areas of law</a>
            <Link href={aiHref}>AI legal assistant</Link>
            <div className="lp-drop">
              <button type="button" onClick={() => toggle('complaint')}>Lodge Complaint ▾</button>
              {menu === 'complaint' && (
                <div className="lp-drop-list">
                  {COMPLAINT_OPTIONS.map(o => <span key={o} className="lp-drop-soon">{o} <span className="lp-soon">Soon</span></span>)}
                </div>
              )}
            </div>
            <a href="/#how" className="lp-hide-medium">How it works</a>
          </nav>
        )}

        <div className="lp-links">
          {loggedIn && <NotificationBell />}
          {loggedIn ? (
            <div className="lp-drop">
              <button type="button" className="lp-user" onClick={() => toggle('user')}>
                {picture
                  ? <img src={pic(picture)} alt="" className="avatar" />
                  : <span className="avatar">{name[0]?.toUpperCase()}</span>}
                {name} ▾
              </button>
              {menu === 'user' && (
                <div className="lp-drop-list lp-drop-right">
                  {isLawyer
                    ? <Link href="/lawyer/dashboard">My dashboard</Link>
                    : <>
                        <a href="/#lawyers" onClick={() => setMenu('')}>Find a verified lawyer</a>
                        <Link href="/dashboard/appointments">My appointments</Link>
                        <Link href="/dashboard/verify">Verify CNIC</Link>
                        <Link href="/lawyer/apply">Join as a lawyer</Link>
                      </>}
                  <Link href="/dashboard/settings">Settings</Link>
                  <Link href="/dashboard/about">About</Link>
                  <Link href="/dashboard/help">Help</Link>
                  <a onClick={logoutAndRedirect}>Logout</a>
                </div>
              )}
            </div>
          ) : (
            <>
              <Link href={joinHref} className="lp-outline lp-hide-phone">Join as Lawyer</Link>
              <Link href="/login">Login</Link>
              <Link href="/signup" className="lp-btn">Sign up</Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}