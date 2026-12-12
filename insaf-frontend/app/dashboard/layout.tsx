'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase, logoutAndRedirect } from '@/lib/supabase'
import Navbar from '../Navbar'

// Settings, About and Help pages: the top bar, then the page in a white card
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false)
  const router = useRouter()

  useEffect(() => {
    // getUser() asks Supabase, so a deleted or expired account is sent back to login
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) { logoutAndRedirect(); return }
      setReady(true)
    })
  }, [])

  if (!ready) return <div><p>Loading...</p></div>

  return (
    <>
      <Navbar />
      <div className="ld info-page">
        <section className="ld-card">
          {/* back arrow beside the page title: one page back each click; if there is no page before, go to home */}
          <a href="/" className="back" aria-label="Back" style={{ float: 'left', margin: '2px 12px 0 0' }}
            onClick={e => { if (window.history.length > 1) { e.preventDefault(); router.back() } }}>←</a>
          {children}
        </section>
      </div>
    </>
  )
}