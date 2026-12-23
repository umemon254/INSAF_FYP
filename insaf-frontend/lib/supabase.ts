import { createClient } from '@supabase/supabase-js'

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export const pic = (path: string) =>
  supabase.storage.from('lawyer-pictures').getPublicUrl(path).data.publicUrl

export const passwordError = (p: string) =>
  p.length < 8 ? 'Password must be at least 8 characters.'
  : !/[0-9]/.test(p) ? 'Password needs at least 1 number.'
  : !/[^A-Za-z0-9]/.test(p) ? 'Password needs at least 1 symbol (for example @ # $ !).'
  : ''

export const onlyDigits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max)

export const fmtCnic = (v: string) => {
  const d = v.replace(/\D/g, '').slice(0, 13)
  let o = d.slice(0, 5)
  if (d.length > 5) o += '-' + d.slice(5, 12)
  if (d.length > 12) o += '-' + d.slice(12)
  return o
}

export const cleanName = (v: string) => v.replace(/[^A-Za-z .'-]/g, '').replace(/\s{2,}/g, ' ').slice(0, 50)

export const QUALIFICATIONS = ['LL.B. (5 Years)', 'LL.B. (3 Years)', 'LL.M.', 'Bar-at-Law / Barrister', 'Ph.D. in Law', 'Other']

export const LICENSE_LEVELS = ['Advocate (Subordinate / District Courts)', 'Advocate High Court', 'Advocate Supreme Court', 'Other']

// A saved value that is not in the list was typed under "Other", so show it that way
export const splitChoice = (value: string | null, options: string[]) =>
  !value ? ['', ''] : options.includes(value) ? [value, ''] : ['Other', value]

// appointment helpers, used on the lawyer profile, My appointments and the lawyer dashboard
export const CONSULTATION_TYPES = ['In-person', 'Phone call']

// The one list of lawyer specializations, used everywhere (home page, apply form,
// lawyer dashboard, admin chart and booking). Same names as "Areas of law".
export const SPECIALIZATIONS = [
  'Estate Planning', 'Personal Injury', 'Family', 'Immigration',
  'Employment', 'Civil Rights', 'Criminal Defense', 'Harassment', 'Tax',
  'Real Estate', 'Intellectual Property (IP)', 'Corporate',
]

export const CASE_TYPES = [...SPECIALIZATIONS, 'Other']

// Uploads: JPG, PNG or WEBP pictures (and PDF where pdfOk), at most 5 MB.
// Some browsers call a JPG "image/jpg", so both names are allowed.
export const IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp']

export const fileError = (f: File, pdfOk = true) =>
  ![...IMAGE_TYPES, ...(pdfOk ? ['application/pdf'] : [])].includes(f.type)
    ? `${f.name}: only JPG, PNG, WEBP${pdfOk ? ' or PDF' : ''} files are allowed.`
  : f.size > 5 * 1024 * 1024 ? `${f.name} is bigger than 5 MB.`
  : ''

// dates are shown as dd/mm/yyyy, for example "14/12/2026"
export const showDate = (iso: string) => {
  const d = new Date(iso)
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

// "Mon, 14/12/2026, 11:00 am"
export const showDateTime = (iso: string) => {
  const d = new Date(iso)
  return `${DAYS[d.getDay()].slice(0, 3)}, ${showDate(iso)}, ${showTime(`${d.getHours()}:${d.getMinutes()}`)}`
}

// days for lawyer working hours (0 = Sunday, same numbers as JavaScript getDay)
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

// "17:00:00" -> "5:00 pm"
export const showTime = (t: string) => {
  const [h, m] = t.split(':').map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

export const nameOk = (v: string) => /^[A-Za-z][A-Za-z .'-]{1,49}$/.test(v.trim())


export async function logoutAndRedirect() {
  await supabase.auth.signOut().catch(() => {})
  sessionStorage.clear()                                   // also removes any email handed over from sign-up
  Object.keys(localStorage).forEach(k => { if (k.startsWith('sb-')) localStorage.removeItem(k) })
  window.location.replace('/')                             // full reload to the home page: all form state is gone
}

// email the other person about an appointment, through the INSAF backend (insaf-backend/main.py).
// event: booked, accepted, rejected, cancelled, proposed, time_accepted or time_declined.
// The action is already saved, so a failed email only shows in the browser console.
export async function appointmentEmail(id: number, event: string) {
  const host = window.location.hostname
  const api = host.endsWith('devtunnels.ms') ? `https://${host.replace('-3000.', '-8000.')}` : 'http://localhost:8000'
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch(`${api}/appointment-email`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
      body: JSON.stringify({ appointment_id: id, event }),
    })
    if (!res.ok) console.error('Appointment email not sent:', await res.text())
  } catch (e) { console.error('Appointment email not sent:', e) }
}