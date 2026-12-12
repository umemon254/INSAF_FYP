'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'

// shown when the admin has blocked the account
const BLOCKED_MSG = 'Your account has been blocked. Please contact insaf.team3@gmail.com'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')

  // Read the requested destination safely
  function requestedDestination() {
    const next = new URLSearchParams(
      window.location.search
    ).get('next')

    if (next === 'lawyer') {
      return '/lawyer/apply'
    }

    // Prevent external redirects
    if (next && next.startsWith('/') && !next.startsWith('//')) {
      return next
    }

    return null
  }

  async function go(id: string) {
    // Blocked account: log out again and show the message
    const profile = await supabase.from('profiles').select('blocked').eq('id', id).maybeSingle()
    if (profile.data?.blocked) {
      await supabase.auth.signOut()
      throw new Error(BLOCKED_MSG)
    }

    // Admin redirect
    const admin = await supabase
      .from('admins')
      .select('user_id')
      .eq('user_id', id)
      .maybeSingle()

    if (admin.error) throw admin.error

    if (admin.data) {
      window.location.replace('/admin')
      return
    }

    // Approved lawyer redirect
    const lawyer = await supabase
      .from('lawyer_directory')
      .select('user_id')
      .eq('user_id', id)
      .maybeSingle()

    if (lawyer.error) throw lawyer.error

    if (lawyer.data) {
      window.location.replace('/lawyer/dashboard')
      return
    }

    // Normal user / lawyer applicant
    window.location.replace(requestedDestination() || '/')
  }

  useEffect(() => {
    const saved = sessionStorage.getItem('insaf_email')

    if (saved) {
      setEmail(saved)
      sessionStorage.removeItem('insaf_email')
    }

    // the Navbar sends a blocked user here after logging them out
    if (sessionStorage.getItem('insaf_blocked')) {
      setMsg(BLOCKED_MSG)
      sessionStorage.removeItem('insaf_blocked')
    }

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        go(data.session.user.id).catch(e => {
          setMsg(e.message)
        })
      }
    })
  }, [])

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault()

    if (busy) return

    setBusy(true)
    setMsg('')

    try {
      const { data, error } =
        await supabase.auth.signInWithPassword({
          email: email.trim(),
          password
        })

      if (error) throw error

      await go(data.user.id)

    } catch (err) {
      setMsg(
        err instanceof Error
          ? err.message
          : 'Login failed. Please try again.'
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth auth-split">

      <Link href="/" className="auth-brand">
        <img src="/insaf-logo.svg" alt="" />
        INSAF
      </Link>

      <aside className="auth-side">
        <img src="/insaf-logo.svg" alt="" />
        <h2>Your legal help starts here</h2>
        <p>
          Understand your legal rights and find the right lawyer.
        </p>

        <ul>
          <li>Lawyers checked by our admin team</li>
          <li>Pakistani law in simple words</li>
          <li>Free to sign up</li>
        </ul>
      </aside>

      <div className="auth-form">
        <h1>Login</h1>

        <p className="auth-sub">
          Welcome back. Log in to your account.
        </p>

        <form onSubmit={handleLogin}>

          <input
            type="email"
            name="email"
            placeholder="Email *"
            autoComplete="username"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />

          <div className="pw">
            <input
              type={show ? 'text' : 'password'}
              name="password"
              placeholder="Password *"
              autoComplete="current-password"
              value={password}
              onChange={e => setPassword(e.target.value)}
            />

            <button
              type="button"
              className={show ? 'eye off' : 'eye'}
              onClick={() => setShow(!show)}
              aria-label="Show or hide password"
            />
          </div>

          <button type="submit" disabled={busy}>
            {busy ? 'Please wait...' : 'Login'}
          </button>

        </form>

        <p className="error">{msg}</p>

        <p className="auth-links">
          <Link href="/forgot-password">
            Forgot password?
          </Link>

          <Link href="/signup">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  )
}