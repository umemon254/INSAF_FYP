'use client'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { supabase, showDateTime } from '@/lib/supabase'

type Source = { short_name: string; section: string; title: string; amended_up_to: string | null; source_url: string | null }
type Lawyer = { user_id: string; full_name: string; city: string | null }
type Item = { question: string; answer: string; note: string; sources: Source[]; lawyers: Lawyer[]; created_at: string }

// example questions on the welcome screen: [title, question]
const IDEAS = [
  ['💻 Online harassment', 'Koi mujhe online tang kar raha hai, kya karun?'],
  ['👨‍👩‍👧 Child custody', 'Talaq ke baad bachon ki custody kis ko milti hai?'],
  ['🚓 Register an FIR', 'How do I register an FIR?'],
  ['🏢 Harassment at work', 'My boss harasses me at work. Where can I complain?'],
]

// **bold** words in a line of the answer
function bold(text: string) {
  return text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))
}

// the AI writes simple markdown: lines starting with "- " / "* " become bullets, "1. " numbered points,
// other lines paragraphs, and ** marks bold words (so no stars or # are shown on the page)
function Answer({ text }: { text: string }) {
  const blocks: ReactNode[] = []
  let items: ReactNode[] = []
  let numbered = false
  let start = 1
  const endList = () => {
    if (!items.length) return
    blocks.push(numbered ? <ol key={blocks.length} start={start}>{items}</ol> : <ul key={blocks.length}>{items}</ul>)
    items = []
  }
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    const bullet = line.match(/^[-*•]\s+(.*)/)
    const num = line.match(/^(\d+)[.)]\s+(.*)/)
    if (bullet || num) {
      if (items.length && numbered !== !!num) endList()
      if (!items.length) { numbered = !!num; start = num ? Number(num[1]) : 1 }
      items.push(<li key={items.length}>{bold(bullet ? bullet[1] : num![2])}</li>)
    } else {
      endList()
      if (line) blocks.push(<p key={blocks.length}>{bold(line.replace(/^#+\s*/, ''))}</p>)
    }
  }
  endList()
  return <div className="ai-answer">{blocks}</div>
}

// AI legal assistant (FYP-II): the question goes to insaf-backend POST /ask, which answers from
// Pakistani law and saves the question + answer in assistant_questions (the history shown here)
export default function Assistant() {
  const [items, setItems] = useState<Item[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [pending, setPending] = useState('')   // the question being answered (shown at once)
  const [error, setError] = useState('')
  const chatRef = useRef<HTMLDivElement>(null)
  const lastRef = useRef<HTMLDivElement>(null)   // the newest question + answer

  useEffect(() => {
    // the latest 50 questions of this account, oldest first (like a chat)
    supabase.from('assistant_questions').select('question, answer, note, sources, lawyers, created_at')
      .order('created_at', { ascending: false }).limit(50)
      .then(({ data }) => setItems((data || []).reverse()))
  }, [])

  // while waiting: scroll to the bottom (your question + typing dots).
  // when the answer comes: scroll to the start of the newest question, so the answer is read from its first line
  useEffect(() => {
    const box = chatRef.current
    if (!box) return
    box.scrollTop = busy || !lastRef.current ? box.scrollHeight : lastRef.current.offsetTop - 12
  }, [items, busy])

  async function ask(text = question) {
    const q = text.trim()
    if (q.length < 3) { setError('Please write your question (at least 3 characters).'); return }
    setBusy(true)
    setError('')
    setQuestion('')
    setPending(q)
    const host = window.location.hostname
    const api = host.endsWith('devtunnels.ms') ? `https://${host.replace('-3000.', '-8000.')}` : 'http://localhost:8000'
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`${api}/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
        body: JSON.stringify({ question: q }),
      })
      const data = await res.json()
      if (res.ok) setItems([...items, { ...data, question: q, created_at: new Date().toISOString() }])
      else { setError(data.detail || 'The AI assistant could not answer right now. Please try again.'); setQuestion(q) }
    } catch {
      setError('Could not reach the INSAF server. Please try again later.')
      setQuestion(q)   // give the question back so it is not lost
    }
    setPending('')
    setBusy(false)
  }

  async function clearHistory() {
    if (!confirm('Delete all your questions and answers?')) return
    const { error } = await supabase.from('assistant_questions').delete().not('id', 'is', null)
    if (error) setError('Could not delete the history. Please try again.')
    else setItems([])
  }

  return (
    <div>
      <div className="ai-head">
        <img src="/insaf-logo.svg" alt="" />
        <div>
          <h1>AI Legal Assistant</h1>
          <p><span className="ai-online" />Answers from Pakistani law · English or Roman Urdu</p>
        </div>
        {items.length > 0 && <button type="button" className="ai-clear" disabled={busy} onClick={clearHistory}>Clear history</button>}
      </div>

      <div className="ai-chat" ref={chatRef}>
        {items.length === 0 && !busy && (
          <div className="ai-welcome">
            <img src="/insaf-logo.svg" alt="" />
            <h2>How can I help you today?</h2>
            <p>Describe your legal problem in simple words. Try one of these:</p>
            <div className="ai-ideas">
              {IDEAS.map(([title, q]) => (
                <button key={title} type="button" className="ai-idea" onClick={() => ask(q)}>
                  <b>{title}</b>{q}
                </button>
              ))}
            </div>
          </div>
        )}

        {items.map((it, i) => (
          <div key={i} ref={i === items.length - 1 ? lastRef : null}>
            <div className="ai-msg me">
              <div className="ai-bubble">
                {it.question}
                <span className="ai-time">{showDateTime(it.created_at)}</span>
              </div>
            </div>

            <div className="ai-msg bot">
              <img src="/insaf-logo.svg" alt="" className="ai-avatar" />
              <div className="ai-bubble">
                <Answer text={it.answer} />

                {it.sources.length > 0 && (
                  <div className="ai-part">
                    <b>Sources</b>
                    <div className="ai-sources">
                      {it.sources.map(s => {
                        // "s. 8: title", but just "Schedule" / "Preamble" (not "s. schedule: SCHEDULE")
                        const part = /^\d/.test(s.section) ? `s. ${s.section}: ${s.title}` : s.section[0].toUpperCase() + s.section.slice(1)
                        const label = `📘 ${s.short_name} · ${part}`
                        const tip = s.amended_up_to ? `Amended up to ${s.amended_up_to}` : ''
                        return s.source_url
                          ? <a key={`${s.short_name}-${s.section}`} className="ai-source" href={s.source_url} target="_blank" rel="noreferrer" title={tip}>{label}</a>
                          : <span key={`${s.short_name}-${s.section}`} className="ai-source" title={tip}>{label}</span>
                      })}
                    </div>
                  </div>
                )}

                {it.lawyers.length > 0 && (
                  <div className="ai-part">
                    <b>INSAF lawyers who can help</b>
                    <div className="ai-lawyers">
                      {it.lawyers.map(l => (
                        <Link key={l.user_id} href={`/lawyer/${l.user_id}`} className="ai-lawyer">
                          <span>{l.full_name[0]}</span>
                          <div>{l.full_name}<small>{l.city || 'View profile'} →</small></div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                <div className="ai-note">ⓘ {it.note}</div>
              </div>
            </div>
          </div>
        ))}

        {busy && (
          <>
            <div className="ai-msg me">
              <div className="ai-bubble">{pending}<span className="ai-time">Sending...</span></div>
            </div>
            <div className="ai-msg bot">
              <img src="/insaf-logo.svg" alt="" className="ai-avatar" />
              <div className="ai-bubble ai-typing"><i /><i /><i /></div>
            </div>
          </>
        )}
      </div>

      {error && <p className="ai-error">{error}</p>}
      <form className="ai-composer" style={{ marginTop: 12 }} onSubmit={e => { e.preventDefault(); ask() }}>
        <textarea value={question} maxLength={500} rows={1} placeholder="Ask a legal question... *"
          onChange={e => {
            setQuestion(e.target.value)
            e.target.style.height = 'auto'                                 // the box grows with the text
            e.target.style.height = Math.min(e.target.scrollHeight, 160) + 'px'
          }}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!busy) ask() } }} />
        <button type="submit" className="ai-send" aria-label="Ask" disabled={busy || !question.trim()}>➤</button>
      </form>
      <div className="ai-foot">
        <span>Enter to send · Shift+Enter for a new line</span>
        <span>{question.length}/500</span>
      </div>
    </div>
  )
}