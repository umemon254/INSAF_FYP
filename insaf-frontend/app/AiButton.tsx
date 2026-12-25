'use client'
import { usePathname, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

// pages where the round AI button is not shown
const HIDE = ['/dashboard/assistant', '/login', '/signup', '/forgot-password', '/admin']

// round "AI" button fixed in the bottom-right corner of every page; opens the AI legal assistant
// (logged out -> login page)
export default function AiButton() {
  const path = usePathname()
  const router = useRouter()
  if (HIDE.some(p => path.startsWith(p))) return null

  async function open() {
    const { data: { session } } = await supabase.auth.getSession()
    router.push(session ? '/dashboard/assistant' : '/login')
  }

  return (
    <button type="button" className="ai-fab" onClick={open} aria-label="Ask the AI legal assistant">
      <svg viewBox="0 0 24 24"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1.1-4.6A8 8 0 1 1 21 12z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></svg>
      <b>AI</b>
      <span className="ai-fab-label">Ask the AI legal assistant</span>
    </button>
  )
}