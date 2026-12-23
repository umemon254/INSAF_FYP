// 'use client'
// import { useEffect, useState } from 'react'
// import { useRouter } from 'next/navigation'
// import { supabase, pic, logoutAndRedirect, SPECIALIZATIONS, DAYS, showDate, passwordError } from '@/lib/supabase'

// const apiBase = () =>
//   window.location.hostname.endsWith('devtunnels.ms')
//     ? `https://${window.location.hostname.replace('-3000.', '-8000.')}`
//     : 'http://localhost:8000'



// const items = [['dashboard', 'Dashboard'], ['pending', 'Lawyer Requests'], ['approved', 'Approved'],
//                ['rejected', 'Rejected'], ['blocked', 'Blocked'], ['cnic', 'User CNIC'], ['users', 'Users'],
//                ['audit', 'Audit Log'], ['settings', 'Settings']]

// const STATUS_COLORS = [['pending', '#f0a030'], ['approved', '#2e9e5b'], ['rejected', '#d9534f'], ['blocked', '#78909c']]

// export default function Admin() {
//   const router = useRouter()
//   const [apps, setApps] = useState<any[]>([])
//   const [users, setUsers] = useState<any[]>([])
//   const [checks, setChecks] = useState<any[]>([])   // user CNIC uploads (user_verifications)
//   const [logs, setLogs] = useState<any[]>([])       // admin audit log (newest first)
//   const [tab, setTab] = useState('dashboard')
//   const [view, setView] = useState<any>(null)
//   const [viewUser, setViewUser] = useState<any>(null)   // user shown in the Users popup
//   const [q, setQ] = useState('')
//   const [busy, setBusy] = useState(false)
//   const [menu, setMenu] = useState(false)
//   const [confirm, setConfirm] = useState<'' | 'remove' | 'block'>('')
//   const [blockReason, setBlockReason] = useState('')
//   const [today, setToday] = useState('')
//   const [me, setMe] = useState('')   // the admin's own id, so they can't block themselves
//   // Settings tab: change password (the current password must be correct first)
//   const [oldPw, setOldPw] = useState('')
//   const [newPw, setNewPw] = useState('')
//   const [newPw2, setNewPw2] = useState('')
//   const [pwMsg, setPwMsg] = useState('')

//   // CNIC files are private. A fresh 1-minute link is made at the moment the admin clicks,
//   // so the link never expires while the page stays open.
//   async function openCnic(path: string) {
//     const win = window.open('', '_blank')   // opened first, so the browser does not block the new tab
//     const r = await supabase.storage.from('cnic-images').createSignedUrl(path, 60)
//     if (win && r.data) win.location.href = r.data.signedUrl
//     else win?.close()
//   }

//   async function load() {
//     const { data: { user } } = await supabase.auth.getUser()
//     if (!user) return router.push('/login')
//     const a = await supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
//     if (!a.data) return router.push('/')
//     setMe(user.id)

//     const list = (await supabase.from('lawyer_applications').select('*').order('created_at', { ascending: false })).data ?? []
//     const dir = (await supabase.from('lawyer_directory').select('user_id, phone, specializations, picture_path')).data ?? []
//     for (const x of list) {
//       const d = dir.find((r: any) => r.user_id === x.user_id)
//       if (d) { x.phone = d.phone; x.specializations = d.specializations; x.picture_path = d.picture_path }
//     }
//     setApps(list)
//     setUsers((await supabase.from('profiles').select('id, email, full_name, picture_path, blocked, created_at')).data ?? [])

//     const cnicList = (await supabase.from('user_verifications').select('*').order('created_at', { ascending: false })).data ?? []
//     setChecks(cnicList)

//     // the database writes this log by itself (admin_audit_log.sql); show the latest 200 actions
//     setLogs((await supabase.from('admin_audit_log').select('*').order('created_at', { ascending: false }).limit(200)).data ?? [])
//   }

//   async function decideCnic(v: any, ok: boolean) {
//     const reason = ok ? null : prompt('Reason for rejection?')
//     if (!ok && !reason) return
//     const r = await supabase.from('user_verifications')
//       .update({ status: ok ? 'approved' : 'rejected', rejection_reason: reason })
//       .eq('user_id', v.user_id).eq('status', 'pending').select()
//     if (r.error || !r.data?.length) alert(r.error?.message ?? 'This CNIC was already reviewed.')
//     load()
//   }
//   useEffect(() => {
//     load()
//     setToday(`${DAYS[new Date().getDay()]}, ${showDate(new Date().toISOString())}`)   // "Monday, 14/12/2026"
//   }, [])

//   async function notify(id: string) {
//     try {
//       const { data: { session } } = await supabase.auth.getSession()
//       const res = await fetch(`${apiBase()}/notify-lawyer`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
//         body: JSON.stringify({ lawyer_id: id }),
//       })
//       return res.ok
//     } catch (e) { console.error(e); return false }
//   }

//   async function decide(a: any, ok: boolean) {
//     if (busy) return
//     const reason = ok ? null : prompt('Reason for rejection?')
//     if (!ok && !reason) return
//     setBusy(true)
//     const r = await supabase.from('lawyer_applications')
//       .update({ status: ok ? 'approved' : 'rejected', rejection_reason: reason })
//       .eq('user_id', a.user_id).eq('status', 'pending').select()
//     if (r.error || !r.data?.length) {
//       setBusy(false); setView(null)
//       alert(r.error?.message ?? 'This application was already reviewed.')
//       return load()
//     }
//     if (ok) {
//       const d = await supabase.from('lawyer_directory').insert({
//         user_id: a.user_id, full_name: a.full_name, email: a.email,
//         phone: a.phone, specializations: a.specializations, picture_path: a.picture_path,
//         qualification: a.qualification, license_level: a.license_level,
//         experience_years: a.experience_years, services: a.services, city: a.city,
//       })
//       if (d.error) { setBusy(false); return alert(d.error.message) }
//     } else {
//       await supabase.from('lawyer_directory').delete().eq('user_id', a.user_id)
//     }
//     if (!(await notify(a.user_id))) alert('Saved, but the email could not be sent.')
//     setBusy(false); setView(null)
//     load()
//   }

//   async function resend(a: any) {
//     alert((await notify(a.user_id)) ? 'Email sent.' : 'The email could not be sent.')
//   }

//     function done() { setBusy(false); setConfirm(''); setBlockReason(''); setView(null); load() }

//   // the backend blocks the lawyer (block_lawyer in lawyer_block.sql), cancels their pending
//   // requests, and emails the lawyer and those users
//   async function block(a: any) {
//     if (!blockReason.trim()) return alert('Please write the reason for blocking.')
//     setBusy(true)
//     try {
//       const { data: { session } } = await supabase.auth.getSession()
//       const res = await fetch(`${apiBase()}/block-lawyer`, {
//         method: 'POST',
//         headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
//         body: JSON.stringify({ lawyer_id: a.user_id, reason: blockReason.trim() }),
//       })
//       const out = await res.json()
//       if (!res.ok) { setBusy(false); return alert(out.detail ?? 'Not blocked.') }
//       alert(`Blocked. ${out.cancelled} pending appointment request(s) cancelled.` +
//         (out.failed ? ' Some emails could not be sent.' : ''))
//     } catch (e) {
//       console.error(e); setBusy(false)
//       return alert('Could not reach the server. The lawyer was not blocked.')
//     }
//     done()
//   }

//   async function unblock(a: any) {
//     setBusy(true)
//     const r = await supabase.from('lawyer_applications').update({ status: 'approved', block_reason: null }).eq('user_id', a.user_id).select()
//     if (r.error || !r.data?.length) { setBusy(false); return alert(r.error?.message ?? 'Not saved.') }
//     const d = await supabase.from('lawyer_directory').insert({
//       user_id: a.user_id, full_name: a.full_name, email: a.email,
//       phone: a.phone, specializations: a.specializations, picture_path: a.picture_path,
//       qualification: a.qualification, license_level: a.license_level,
//       experience_years: a.experience_years, services: a.services, city: a.city,
//     })
//     if (d.error) alert(d.error.message)
//     done()
//   }

//   // block or unblock a user account. A blocked user can't log in.
//   async function setBlocked(u: any, blocked: boolean) {
//     if (blocked && !window.confirm(`Block ${u.full_name || u.email}? They will not be able to log in.`)) return
//     const r = await supabase.from('profiles').update({ blocked }).eq('id', u.id).select()
//     if (r.error || !r.data?.length) return alert(r.error?.message ?? 'Not saved. Run block_users.sql first.')
//     setViewUser(null)
//     load()
//   }

//   // check the current password by logging in with it (Supabase checks it), then save the new one
//   async function changePassword() {
//     setPwMsg('')
//     if (!oldPw) return setPwMsg('Enter your current password.')
//     if (passwordError(newPw)) return setPwMsg(passwordError(newPw))
//     if (newPw !== newPw2) return setPwMsg('The new passwords do not match.')
//     if (newPw === oldPw) return setPwMsg('The new password must be different from the current one.')
//     setBusy(true)
//     const { data: { user } } = await supabase.auth.getUser()
//     const check = await supabase.auth.signInWithPassword({ email: user!.email!, password: oldPw })
//     if (check.error) { setBusy(false); return setPwMsg('Your current password is not correct.') }
//     const r = await supabase.auth.updateUser({ password: newPw })
//     setBusy(false)
//     if (r.error) return setPwMsg(r.error.message)
//     setOldPw(''); setNewPw(''); setNewPw2('')
//     setPwMsg('Password changed.')
//   }

//   async function remove(a: any) {
//     setBusy(true)
//     const r = await supabase.from('lawyer_applications').delete().eq('user_id', a.user_id).select()
//     if (r.error || !r.data?.length) { setBusy(false); return alert(r.error?.message ?? 'Not removed.') }
//     await supabase.from('lawyer_directory').delete().eq('user_id', a.user_id)
//     if (a.picture_path) await supabase.storage.from('lawyer-pictures').remove([a.picture_path])
//     if (a.cnic_path) await supabase.storage.from('cnic-images').remove([a.cnic_path])
//     done()
//   }

//   const count = (s: string) => apps.filter(a => a.status === s).length
//   // the Users tab shows normal users only: approved (and blocked) lawyers have their own tabs
//   const lawyerIds = apps.filter(a => a.status === 'approved' || a.status === 'blocked').map(a => a.user_id)
//   const plainUsers = users.filter(u => !lawyerIds.includes(u.id))
//   const userCnic = viewUser && checks.find(v => v.user_id === viewUser.id)   // CNIC details of the user in the popup
//   const pendingCnic = checks.filter(v => v.status === 'pending').length
//   const isList = ['pending', 'approved', 'rejected', 'blocked'].includes(tab)
//   const list = apps.filter(a => a.status === tab &&
//     [a.full_name, a.email, a.bar_council_id].join(' ').toLowerCase().includes(q.toLowerCase()))

//   // numbers for the statistics chart, bars are sized against the biggest one
//   const chart: [string, number, string][] = [
//     ['Total users', users.length, '#1a3d6d'],
//     ['Approved lawyers', count('approved'), '#2e9e5b'],
//     ['Pending requests', count('pending'), '#f0a030'],
//   ]
//   const chartMax = Math.max(...chart.map(c => c[1]), 1)

//   // donut: each status gets a slice from where the last one ended, e.g. "#2e9e5b 20% 80%"
//   let sliceStart = 0
//   const slices = STATUS_COLORS.map(([status, color]) => {
//     const end = sliceStart + (apps.length ? count(status) / apps.length * 100 : 0)
//     const slice = `${color} ${sliceStart}% ${end}%`
//     sliceStart = end
//     return slice
//   })
//   const donut = apps.length ? `conic-gradient(${slices.join(', ')})` : '#eef2f9'

//   // how many approved lawyers handle each specialization
//   const approved = apps.filter(a => a.status === 'approved')
//   const specCounts: [string, number][] = SPECIALIZATIONS.map(s => [s, approved.filter(a => (a.specializations ?? []).includes(s)).length])
//   const specMax = Math.max(...specCounts.map(c => c[1]), 1)

//   return (
//     <div className="shell">
//       <nav className={menu ? 'side open' : 'side'}>
//         <div className="side-top">
//           <h3><img src="/insaf-logo.svg" alt="" />INSAF Admin</h3>
//           <button type="button" className="menu-btn" aria-label="Menu" onClick={() => setMenu(!menu)} />
//         </div>
//         <div className="side-links">
//           {items.map(([k, label]) => (
//             <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setMenu(false) }}>
//               {label}
//               {k === 'pending' && count('pending') > 0 && <span className="badge pending" style={{ marginLeft: 8 }}>{count('pending')}</span>}
//               {k === 'cnic' && pendingCnic > 0 && <span className="badge pending" style={{ marginLeft: 8 }}>{pendingCnic}</span>}
//             </button>
//           ))}
//           <span className="spacer" />
//           <button onClick={logoutAndRedirect}>Logout</button>
//         </div>
//       </nav>

//       <div className="main">
//         <div className="topbar">
//           <h1>{items.find(i => i[0] === tab)?.[1]}</h1>
//           {isList && <input className="search" placeholder="Search name, email or Bar ID" value={q} onChange={e => setQ(e.target.value)} />}
//         </div>

//         {tab === 'dashboard' && (
//           <div className="hero admin-hero">
//             <div>
//               <h2>Welcome, Admin</h2>
//               <p>{count('pending') > 0
//                 ? `You have ${count('pending')} lawyer request${count('pending') > 1 ? 's' : ''} waiting.`
//                 : 'No lawyer requests are waiting right now.'}</p>
//               <small>{today}</small>
//             </div>
//             <button onClick={() => setTab('pending')}>Review requests</button>
//           </div>
//         )}

//         {tab === 'dashboard' && (
//           <div className="stats">
//             <div className="stat s1"><b>{count('pending')}</b>Pending requests</div>
//             <div className="stat s2"><b>{count('approved')}</b>Approved lawyers</div>
//             <div className="stat s3"><b>{count('rejected')}</b>Rejected</div>
//             <div className="stat s4"><b>{users.length}</b>Total users</div>
//           </div>
//         )}

//         {tab === 'dashboard' && (
//           <div className="chart stats-chart">
//             <h3>Statistics</h3>
//             {chart.map(([label, value, color]) => (
//               <div key={label} className="bar-row">
//                 <span>{label}</span>
//                 <div className="bar"><div style={{ width: `${value / chartMax * 100}%`, background: color }} /></div>
//                 <b>{value}</b>
//               </div>
//             ))}
//           </div>
//         )}

//         {tab === 'dashboard' && (
//           <div className="dash-grid">
//             <div className="chart">
//               <h3>Applications by status</h3>
//               <div className="donut">
//                 <div className="ring" style={{ background: donut }}>
//                   <span><b>{apps.length}</b>applications</span>
//                 </div>
//                 <div>
//                   {STATUS_COLORS.map(([status, color]) => (
//                     <p key={status} className="legend"><i style={{ background: color }} />{status}: {count(status)}</p>
//                   ))}
//                 </div>
//               </div>
//             </div>
//             <div className="chart">
//               <h3>Lawyers by specialization</h3>
//               {specCounts.map(([spec, n]) => (
//                 <div key={spec} className="bar-row">
//                   <span>{spec}</span>
//                   <div className="bar"><div style={{ width: `${n / specMax * 100}%`, background: '#3b6cb7' }} /></div>
//                   <b>{n}</b>
//                 </div>
//               ))}
//             </div>
//           </div>
//         )}

//         {tab === 'dashboard' && (
//           <div className="chart recent">
//             <h3>Recent applications</h3>
//             {apps.length === 0 && <p>No applications yet.</p>}
//             {apps.slice(0, 5).map(a => (
//               <div key={a.user_id} className="row">
//                 {a.picture_path ? <img src={pic(a.picture_path)} alt="" /> : <div className="avatar">{a.full_name?.[0]}</div>}
//                 <div className="grow">
//                   <b>{a.full_name}</b> <span className={`badge ${a.status}`}>{a.status}</span><br />
//                   {(a.specializations ?? []).join(', ')}
//                 </div>
//                 <button onClick={() => setView(a)}>View</button>
//               </div>
//             ))}
//           </div>
//         )}

//         {isList && list.length === 0 && <p>Nothing here.</p>}
//         {isList && list.map(a => (
//           <div key={a.user_id} className="row">
//             {a.picture_path ? <img src={pic(a.picture_path)} alt="" /> : <div className="avatar">{a.full_name?.[0]}</div>}
//             <div className="grow">
//               <b>{a.full_name}</b> <span className={`badge ${a.status}`}>{a.status}</span><br />
//               {a.email}<br />
//               {a.province ? `${a.province} · ` : ''}{a.bar_council_id} · {(a.specializations ?? []).join(', ')}
//             </div>
//             <button onClick={() => setView(a)}>View</button>
//           </div>
//         ))}

//         {tab === 'cnic' && checks.length === 0 && <p>No users have uploaded a CNIC yet.</p>}
//         {tab === 'cnic' && checks.map(v => {
//           const u = users.find(x => x.id === v.user_id)
//           return (
//             <div key={v.user_id} className="row">
//               {u?.picture_path ? <img src={pic(u.picture_path)} alt="" /> : <div className="avatar">{u?.full_name?.[0]}</div>}
//               <div className="grow">
//                 <b>{u?.full_name || '-'}</b> <span className={`badge ${v.status}`}>{v.status}</span><br />
//                 {u?.email}<br />
//                 {v.phone && <>{v.phone} · {v.city}<br /></>}
//                 CNIC: {v.cnic} · <a href="#" onClick={e => { e.preventDefault(); openCnic(v.front_path) }}>Front</a> · <a href="#" onClick={e => { e.preventDefault(); openCnic(v.back_path) }}>Back</a>
//                 {v.rejection_reason && <><br />Reason: {v.rejection_reason}</>}
//               </div>
//               {v.status === 'pending' && (
//                 <>
//                   <button onClick={() => decideCnic(v, true)}>Approve</button>
//                   <button className="ghost" onClick={() => decideCnic(v, false)}>Reject</button>
//                 </>
//               )}
//             </div>
//           )
//         })}

//         {tab === 'users' && plainUsers.map(u => (
//           <div key={u.id} className="row">
//             {u.picture_path ? <img src={pic(u.picture_path)} alt="" /> : <div className="avatar">{u.full_name?.[0]}</div>}
//             <div className="grow">
//               <b>{u.full_name || '-'}</b> {u.blocked && <span className="badge blocked">blocked</span>}<br />{u.email}
//             </div>
//             <button onClick={() => setViewUser(u)}>View</button>
//           </div>
//         ))}

//         {tab === 'settings' && (
//           <div className="ld-card">
//             <h2 style={{ marginTop: 0 }}>Change password</h2>
//             <label className="ld-label">Current password <span className="req">*</span>
//               <input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)} />
//             </label>
//             <label className="ld-label">New password <span className="req">*</span>
//               <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} />
//             </label>
//             <label className="ld-label">Confirm new password <span className="req">*</span>
//               <input type="password" value={newPw2} onChange={e => setNewPw2(e.target.value)} />
//             </label>
//             <p className="ld-note">At least 8 characters, with at least 1 number and 1 symbol.</p>
//             {pwMsg && <p className={pwMsg === 'Password changed.' ? 'ld-msg ok' : 'ld-msg'}>{pwMsg}</p>}
//             <div className="ld-actions">
//               <button onClick={changePassword} disabled={busy}>{busy ? 'Checking...' : 'Change password'}</button>
//             </div>
//           </div>
//         )}

//         {tab === 'audit' && logs.length === 0 && <p>No admin actions yet.</p>}
//         {tab === 'audit' && logs.map(l => (
//           <div key={l.id} className="row">
//             <div className="grow">
//               <b>{l.action}</b>: {l.target_name || '-'}<br />
//               {l.details && <>Reason: {l.details}<br /></>}
//               <small>{new Date(l.created_at).toLocaleString('en-GB')} · by {users.find(u => u.id === l.admin_id)?.full_name || 'Admin'}</small>
//             </div>
//           </div>
//         ))}
//       </div>

//       {viewUser && (
//         <div className="modal-bg" onClick={() => setViewUser(null)}>
//           <div className="modal" onClick={e => e.stopPropagation()}>
//             <h2 style={{ marginTop: 0 }}>{viewUser.full_name || '-'} {viewUser.blocked && <span className="badge blocked">blocked</span>}</h2>
//             <div className="panels">
//               <div className="panel">
//                 <h3>User Information</h3>
//                 {viewUser.picture_path && <img src={pic(viewUser.picture_path)} width={80} alt="" />}
//                 <p>Name: {viewUser.full_name || '-'}<br />
//                   Email: {viewUser.email}<br />
//                   Joined: {viewUser.created_at ? showDate(viewUser.created_at) : '-'}<br />
//                   Account: {viewUser.blocked ? 'Blocked' : 'Active'}</p>
//               </div>
//               <div className="panel">
//                 <h3>Contact and Identity</h3>
//                 {userCnic ? (
//                   <p>Phone: {userCnic.phone || '-'}<br />
//                     City: {userCnic.city || '-'}<br />
//                     CNIC: {userCnic.cnic}<br />
//                     CNIC status: <span className={`badge ${userCnic.status}`}>{userCnic.status}</span><br />
//                     {userCnic.rejection_reason && <>Reason: {userCnic.rejection_reason}<br /></>}
//                     <a href="#" onClick={e => { e.preventDefault(); openCnic(userCnic.front_path) }}>CNIC front</a> · <a href="#" onClick={e => { e.preventDefault(); openCnic(userCnic.back_path) }}>CNIC back</a></p>
//                 ) : <p>This user has not uploaded a CNIC yet.</p>}
//               </div>
//             </div>
//             {viewUser.id !== me && (viewUser.blocked
//               ? <button onClick={() => setBlocked(viewUser, false)}>Unblock</button>
//               : <button className="danger" onClick={() => setBlocked(viewUser, true)}>Block</button>)}
//             <button className="ghost" onClick={() => setViewUser(null)}>Close</button>
//           </div>
//         </div>
//       )}

//       {view && (
//         <div className="modal-bg" onClick={() => setView(null)}>
//           <div className="modal" onClick={e => e.stopPropagation()}>
//             <h2 style={{ marginTop: 0 }}>{view.full_name}</h2>
//             <div className="panels">
//               <div className="panel">
//                 <h3>Lawyer Information</h3>
//                 {view.picture_path && <img src={pic(view.picture_path)} width={80} alt="" />}
//                 <p>Province: {view.province || '-'}<br />
//                   City: {view.city || '-'}<br />
//                   Bar Council ID: {view.bar_council_id}<br />
//                   Specializations: {(view.specializations ?? []).join(', ')}<br />
//                   Qualification: {view.qualification || '-'}<br />
//                   Licence: {view.license_level || '-'}<br />
//                   Experience: {view.experience_years ?? '-'} years<br />
//                   Services: {view.services || '-'}
//                   {view.status === 'blocked' && view.block_reason && <><br />Block reason: {view.block_reason}</>}</p>
//               </div>
//               <div className="panel">
//                 <h3>Contact and Identity</h3>
//                 <p>Email: {view.email}<br />
//                   Phone: {view.phone}<br />
//                   CNIC: {view.cnic}<br />
//                   {view.cnic_path && <a href="#" onClick={e => { e.preventDefault(); openCnic(view.cnic_path) }}>Open CNIC file</a>}</p>
//               </div>
//             </div>
//                         {confirm ? (
//               <div className="confirm">
//                 <p><b>{confirm === 'remove' ? 'Remove this lawyer permanently?' : 'Block this lawyer?'}</b></p>
//                 <div className="row" style={{ margin: 0, boxShadow: 'none' }}>
//                   {view.picture_path ? <img src={pic(view.picture_path)} alt="" /> : <div className="avatar">{view.full_name?.[0]}</div>}
//                   <div className="grow"><b>{view.full_name}</b><br />{view.phone}<br />{view.email}</div>
//                 </div>
//                 <p>{confirm === 'remove'
//                   ? 'Their application, directory entry, photo and CNIC file will be deleted. They can apply again later.'
//                   : 'They will be hidden from the directory and cannot apply again until you unblock them. Their pending appointment requests will be cancelled, and they and those users get a notification and an email.'}</p>
//                 {confirm === 'block' && (
//                   <input placeholder="Reason for blocking (sent to the lawyer) *" value={blockReason} maxLength={300}
//                     onChange={e => setBlockReason(e.target.value)} />
//                 )}
//                 <button className="danger" disabled={busy}
//                   onClick={() => (confirm === 'remove' ? remove(view) : block(view))}>Yes, {confirm}</button>
//                 <button className="ghost" onClick={() => { setConfirm(''); setBlockReason('') }}>Cancel</button>
//               </div>
//             ) : view.status === 'pending' ? (
//               <>
//                 <button onClick={() => decide(view, true)} disabled={busy}>Approve</button>
//                 <button onClick={() => decide(view, false)} disabled={busy}>Reject</button>
//               </>
//             ) : (
//               <>
//                 {view.status !== 'blocked' && <button onClick={() => resend(view)}>Resend email</button>}
//                 {view.status === 'approved' && <button className="ghost" onClick={() => setConfirm('block')}>Block</button>}
//                 {view.status === 'blocked' && <button onClick={() => unblock(view)} disabled={busy}>Unblock</button>}
//                 <button className="danger" onClick={() => setConfirm('remove')}>Remove</button>
//               </>
//             )}
//             <button className="ghost" onClick={() => { setConfirm(''); setBlockReason(''); setView(null) }}>Close</button>
//           </div>
//         </div>
//       )}
//     </div>
//   )



// }


'use client'
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase, pic, logoutAndRedirect, SPECIALIZATIONS, DAYS, showDate, passwordError } from '@/lib/supabase'

const apiBase = () =>
  window.location.hostname.endsWith('devtunnels.ms')
    ? `https://${window.location.hostname.replace('-3000.', '-8000.')}`
    : 'http://localhost:8000'



const items = [['dashboard', 'Dashboard'], ['pending', 'Lawyer Requests'], ['approved', 'Approved'],
               ['rejected', 'Rejected'], ['blocked', 'Blocked'], ['users', 'Users'],
               ['audit', 'Audit Log'], ['settings', 'Settings']]

const STATUS_COLORS = [['pending', '#f0a030'], ['approved', '#2e9e5b'], ['rejected', '#d9534f'], ['blocked', '#78909c']]

export default function Admin() {
  const router = useRouter()
  const [apps, setApps] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [checks, setChecks] = useState<any[]>([])   // user CNIC uploads (user_verifications)
  const [logs, setLogs] = useState<any[]>([])       // admin audit log (newest first)
  const [tab, setTab] = useState('dashboard')
  const [view, setView] = useState<any>(null)
  const [viewUser, setViewUser] = useState<any>(null)   // user shown in the Users popup
  const [q, setQ] = useState('')
  const [busy, setBusy] = useState(false)
  const [menu, setMenu] = useState(false)
  const [confirm, setConfirm] = useState<'' | 'remove' | 'block'>('')
  const [blockReason, setBlockReason] = useState('')
  const [today, setToday] = useState('')
  const [me, setMe] = useState('')   // the admin's own id, so they can't block themselves
  // Settings tab: change password (the current password must be correct first)
  const [oldPw, setOldPw] = useState('')
  const [newPw, setNewPw] = useState('')
  const [newPw2, setNewPw2] = useState('')
  const [pwMsg, setPwMsg] = useState('')

  // CNIC files are private. A fresh 1-minute link is made at the moment the admin clicks,
  // so the link never expires while the page stays open.
  async function openCnic(path: string) {
    const win = window.open('', '_blank')   // opened first, so the browser does not block the new tab
    const r = await supabase.storage.from('cnic-images').createSignedUrl(path, 60)
    if (win && r.data) win.location.href = r.data.signedUrl
    else win?.close()
  }

  async function load() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return router.push('/login')
    const a = await supabase.from('admins').select('user_id').eq('user_id', user.id).maybeSingle()
    if (!a.data) return router.push('/')
    setMe(user.id)

    const list = (await supabase.from('lawyer_applications').select('*').order('created_at', { ascending: false })).data ?? []
    const dir = (await supabase.from('lawyer_directory').select('user_id, phone, specializations, picture_path')).data ?? []
    for (const x of list) {
      const d = dir.find((r: any) => r.user_id === x.user_id)
      if (d) { x.phone = d.phone; x.specializations = d.specializations; x.picture_path = d.picture_path }
    }
    setApps(list)
    setUsers((await supabase.from('profiles').select('id, email, full_name, picture_path, blocked, created_at')).data ?? [])

    const cnicList = (await supabase.from('user_verifications').select('*').order('created_at', { ascending: false })).data ?? []
    setChecks(cnicList)

    // the database writes this log by itself (admin_audit_log.sql); show the latest 200 actions
    setLogs((await supabase.from('admin_audit_log').select('*').order('created_at', { ascending: false }).limit(200)).data ?? [])
  }

  async function decideCnic(v: any, ok: boolean) {
    const reason = ok ? null : prompt('Reason for rejection?')
    if (!ok && !reason) return
    const r = await supabase.from('user_verifications')
      .update({ status: ok ? 'approved' : 'rejected', rejection_reason: reason })
      .eq('user_id', v.user_id).eq('status', 'pending').select()
    if (r.error || !r.data?.length) alert(r.error?.message ?? 'This CNIC was already reviewed.')
    setViewUser(null)
    load()
  }
  useEffect(() => {
    load()
    setToday(`${DAYS[new Date().getDay()]}, ${showDate(new Date().toISOString())}`)   // "Monday, 14/12/2026"
  }, [])

  async function notify(id: string) {
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`${apiBase()}/notify-lawyer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
        body: JSON.stringify({ lawyer_id: id }),
      })
      return res.ok
    } catch (e) { console.error(e); return false }
  }

  async function decide(a: any, ok: boolean) {
    if (busy) return
    const reason = ok ? null : prompt('Reason for rejection?')
    if (!ok && !reason) return
    setBusy(true)
    const r = await supabase.from('lawyer_applications')
      .update({ status: ok ? 'approved' : 'rejected', rejection_reason: reason })
      .eq('user_id', a.user_id).eq('status', 'pending').select()
    if (r.error || !r.data?.length) {
      setBusy(false); setView(null)
      alert(r.error?.message ?? 'This application was already reviewed.')
      return load()
    }
    if (ok) {
      const d = await supabase.from('lawyer_directory').insert({
        user_id: a.user_id, full_name: a.full_name, email: a.email,
        phone: a.phone, specializations: a.specializations, picture_path: a.picture_path,
        qualification: a.qualification, license_level: a.license_level,
        experience_years: a.experience_years, services: a.services, city: a.city,
      })
      if (d.error) { setBusy(false); return alert(d.error.message) }
    } else {
      await supabase.from('lawyer_directory').delete().eq('user_id', a.user_id)
    }
    if (!(await notify(a.user_id))) alert('Saved, but the email could not be sent.')
    setBusy(false); setView(null)
    load()
  }

  async function resend(a: any) {
    alert((await notify(a.user_id)) ? 'Email sent.' : 'The email could not be sent.')
  }

    function done() { setBusy(false); setConfirm(''); setBlockReason(''); setView(null); load() }

  // the backend blocks the lawyer (block_lawyer in lawyer_block.sql), cancels their pending
  // requests, and emails the lawyer and those users
  async function block(a: any) {
    if (!blockReason.trim()) return alert('Please write the reason for blocking.')
    setBusy(true)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch(`${apiBase()}/block-lawyer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session!.access_token}` },
        body: JSON.stringify({ lawyer_id: a.user_id, reason: blockReason.trim() }),
      })
      const out = await res.json()
      if (!res.ok) { setBusy(false); return alert(out.detail ?? 'Not blocked.') }
      alert(`Blocked. ${out.cancelled} pending appointment request(s) cancelled.` +
        (out.failed ? ' Some emails could not be sent.' : ''))
    } catch (e) {
      console.error(e); setBusy(false)
      return alert('Could not reach the server. The lawyer was not blocked.')
    }
    done()
  }

  async function unblock(a: any) {
    setBusy(true)
    const r = await supabase.from('lawyer_applications').update({ status: 'approved', block_reason: null }).eq('user_id', a.user_id).select()
    if (r.error || !r.data?.length) { setBusy(false); return alert(r.error?.message ?? 'Not saved.') }
    const d = await supabase.from('lawyer_directory').insert({
      user_id: a.user_id, full_name: a.full_name, email: a.email,
      phone: a.phone, specializations: a.specializations, picture_path: a.picture_path,
      qualification: a.qualification, license_level: a.license_level,
      experience_years: a.experience_years, services: a.services, city: a.city,
    })
    if (d.error) alert(d.error.message)
    done()
  }

  // block or unblock a user account. A blocked user can't log in.
  async function setBlocked(u: any, blocked: boolean) {
    if (blocked && !window.confirm(`Block ${u.full_name || u.email}? They will not be able to log in.`)) return
    const r = await supabase.from('profiles').update({ blocked }).eq('id', u.id).select()
    if (r.error || !r.data?.length) return alert(r.error?.message ?? 'Not saved. Run block_users.sql first.')
    setViewUser(null)
    load()
  }

  // check the current password by logging in with it (Supabase checks it), then save the new one
  async function changePassword() {
    setPwMsg('')
    if (!oldPw) return setPwMsg('Enter your current password.')
    if (passwordError(newPw)) return setPwMsg(passwordError(newPw))
    if (newPw !== newPw2) return setPwMsg('The new passwords do not match.')
    if (newPw === oldPw) return setPwMsg('The new password must be different from the current one.')
    setBusy(true)
    const { data: { user } } = await supabase.auth.getUser()
    const check = await supabase.auth.signInWithPassword({ email: user!.email!, password: oldPw })
    if (check.error) { setBusy(false); return setPwMsg('Your current password is not correct.') }
    const r = await supabase.auth.updateUser({ password: newPw })
    setBusy(false)
    if (r.error) return setPwMsg(r.error.message)
    setOldPw(''); setNewPw(''); setNewPw2('')
    setPwMsg('Password changed.')
  }

  async function remove(a: any) {
    setBusy(true)
    const r = await supabase.from('lawyer_applications').delete().eq('user_id', a.user_id).select()
    if (r.error || !r.data?.length) { setBusy(false); return alert(r.error?.message ?? 'Not removed.') }
    await supabase.from('lawyer_directory').delete().eq('user_id', a.user_id)
    if (a.picture_path) await supabase.storage.from('lawyer-pictures').remove([a.picture_path])
    if (a.cnic_path) await supabase.storage.from('cnic-images').remove([a.cnic_path])
    done()
  }

  const count = (s: string) => apps.filter(a => a.status === s).length
  // the Users tab shows normal users only: approved (and blocked) lawyers have their own tabs
  const lawyerIds = apps.filter(a => a.status === 'approved' || a.status === 'blocked').map(a => a.user_id)
  const plainUsers = users.filter(u => !lawyerIds.includes(u.id))
  const userCnic = viewUser && checks.find(v => v.user_id === viewUser.id)   // CNIC details of the user in the popup
  const pendingCnic = checks.filter(v => v.status === 'pending' && plainUsers.some(u => u.id === v.user_id)).length   // CNICs waiting (users in the list)
  const isList = ['pending', 'approved', 'rejected', 'blocked'].includes(tab)
  const list = apps.filter(a => a.status === tab &&
    [a.full_name, a.email, a.bar_council_id].join(' ').toLowerCase().includes(q.toLowerCase()))

  // numbers for the statistics chart, bars are sized against the biggest one
  const chart: [string, number, string][] = [
    ['Total users', users.length, '#1a3d6d'],
    ['Approved lawyers', count('approved'), '#2e9e5b'],
    ['Pending requests', count('pending'), '#f0a030'],
  ]
  const chartMax = Math.max(...chart.map(c => c[1]), 1)

  // donut: each status gets a slice from where the last one ended, e.g. "#2e9e5b 20% 80%"
  let sliceStart = 0
  const slices = STATUS_COLORS.map(([status, color]) => {
    const end = sliceStart + (apps.length ? count(status) / apps.length * 100 : 0)
    const slice = `${color} ${sliceStart}% ${end}%`
    sliceStart = end
    return slice
  })
  const donut = apps.length ? `conic-gradient(${slices.join(', ')})` : '#eef2f9'

  // how many approved lawyers handle each specialization
  const approved = apps.filter(a => a.status === 'approved')
  const specCounts: [string, number][] = SPECIALIZATIONS.map(s => [s, approved.filter(a => (a.specializations ?? []).includes(s)).length])
  const specMax = Math.max(...specCounts.map(c => c[1]), 1)

  return (
    <div className="shell">
      <nav className={menu ? 'side open' : 'side'}>
        <div className="side-top">
          <h3><img src="/insaf-logo.svg" alt="" />INSAF Admin</h3>
          <button type="button" className="menu-btn" aria-label="Menu" onClick={() => setMenu(!menu)} />
        </div>
        <div className="side-links">
          {items.map(([k, label]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setMenu(false) }}>
              {label}
              {k === 'pending' && count('pending') > 0 && <span className="badge pending" style={{ marginLeft: 8 }}>{count('pending')}</span>}
              {k === 'users' && pendingCnic > 0 && <span className="badge pending" style={{ marginLeft: 8 }}>{pendingCnic}</span>}
            </button>
          ))}
          <span className="spacer" />
          <button onClick={logoutAndRedirect}>Logout</button>
        </div>
      </nav>

      <div className="main">
        <div className="topbar">
          <h1>{items.find(i => i[0] === tab)?.[1]}</h1>
          {isList && <input className="search" placeholder="Search name, email or Bar ID" value={q} onChange={e => setQ(e.target.value)} />}
        </div>

        {tab === 'dashboard' && (
          <div className="hero admin-hero">
            <div>
              <h2>Welcome, Admin</h2>
              <p>{count('pending') > 0
                ? `You have ${count('pending')} lawyer request${count('pending') > 1 ? 's' : ''} waiting.`
                : 'No lawyer requests are waiting right now.'}</p>
              <small>{today}</small>
            </div>
            <button onClick={() => setTab('pending')}>Review requests</button>
          </div>
        )}

        {tab === 'dashboard' && (
          <div className="stats">
            <div className="stat s1"><b>{count('pending')}</b>Pending requests</div>
            <div className="stat s2"><b>{count('approved')}</b>Approved lawyers</div>
            <div className="stat s3"><b>{count('rejected')}</b>Rejected</div>
            <div className="stat s4"><b>{users.length}</b>Total users</div>
          </div>
        )}

        {tab === 'dashboard' && (
          <div className="chart stats-chart">
            <h3>Statistics</h3>
            {chart.map(([label, value, color]) => (
              <div key={label} className="bar-row">
                <span>{label}</span>
                <div className="bar"><div style={{ width: `${value / chartMax * 100}%`, background: color }} /></div>
                <b>{value}</b>
              </div>
            ))}
          </div>
        )}

        {tab === 'dashboard' && (
          <div className="dash-grid">
            <div className="chart">
              <h3>Applications by status</h3>
              <div className="donut">
                <div className="ring" style={{ background: donut }}>
                  <span><b>{apps.length}</b>applications</span>
                </div>
                <div>
                  {STATUS_COLORS.map(([status, color]) => (
                    <p key={status} className="legend"><i style={{ background: color }} />{status}: {count(status)}</p>
                  ))}
                </div>
              </div>
            </div>
            <div className="chart">
              <h3>Lawyers by specialization</h3>
              {specCounts.map(([spec, n]) => (
                <div key={spec} className="bar-row">
                  <span>{spec}</span>
                  <div className="bar"><div style={{ width: `${n / specMax * 100}%`, background: '#3b6cb7' }} /></div>
                  <b>{n}</b>
                </div>
              ))}
            </div>
          </div>
        )}

        {tab === 'dashboard' && (
          <div className="chart recent">
            <h3>Recent applications</h3>
            {apps.length === 0 && <p>No applications yet.</p>}
            {apps.slice(0, 5).map(a => (
              <div key={a.user_id} className="row">
                {a.picture_path ? <img src={pic(a.picture_path)} alt="" /> : <div className="avatar">{a.full_name?.[0]}</div>}
                <div className="grow">
                  <b>{a.full_name}</b> <span className={`badge ${a.status}`}>{a.status}</span><br />
                  {(a.specializations ?? []).join(', ')}
                </div>
                <button onClick={() => setView(a)}>View</button>
              </div>
            ))}
          </div>
        )}

        {isList && list.length === 0 && <p>Nothing here.</p>}
        {isList && list.map(a => (
          <div key={a.user_id} className="row">
            {a.picture_path ? <img src={pic(a.picture_path)} alt="" /> : <div className="avatar">{a.full_name?.[0]}</div>}
            <div className="grow">
              <b>{a.full_name}</b> <span className={`badge ${a.status}`}>{a.status}</span><br />
              {a.email}<br />
              {a.province ? `${a.province} · ` : ''}{a.bar_council_id} · {(a.specializations ?? []).join(', ')}
            </div>
            <button onClick={() => setView(a)}>View</button>
          </div>
        ))}

        {tab === 'users' && plainUsers.map(u => (
          <div key={u.id} className="row">
            {u.picture_path ? <img src={pic(u.picture_path)} alt="" /> : <div className="avatar">{u.full_name?.[0]}</div>}
            <div className="grow">
              <b>{u.full_name || '-'}</b> {u.blocked && <span className="badge blocked">blocked</span>}
              {checks.some(v => v.user_id === u.id && v.status === 'pending') && <span className="badge pending">CNIC pending</span>}
              <br />{u.email}
            </div>
            <button onClick={() => setViewUser(u)}>View</button>
          </div>
        ))}

        {tab === 'settings' && (
          <div className="ld-card">
            <h2 style={{ marginTop: 0 }}>Change password</h2>
            <label className="ld-label">Current password <span className="req">*</span>
              <input type="password" value={oldPw} onChange={e => setOldPw(e.target.value)} />
            </label>
            <label className="ld-label">New password <span className="req">*</span>
              <input type="password" value={newPw} onChange={e => setNewPw(e.target.value)} />
            </label>
            <label className="ld-label">Confirm new password <span className="req">*</span>
              <input type="password" value={newPw2} onChange={e => setNewPw2(e.target.value)} />
            </label>
            <p className="ld-note">At least 8 characters, with at least 1 number and 1 symbol.</p>
            {pwMsg && <p className={pwMsg === 'Password changed.' ? 'ld-msg ok' : 'ld-msg'}>{pwMsg}</p>}
            <div className="ld-actions">
              <button onClick={changePassword} disabled={busy}>{busy ? 'Checking...' : 'Change password'}</button>
            </div>
          </div>
        )}

        {tab === 'audit' && logs.length === 0 && <p>No admin actions yet.</p>}
        {tab === 'audit' && logs.map(l => (
          <div key={l.id} className="row">
            <div className="grow">
              <b>{l.action}</b>: {l.target_name || '-'}<br />
              {l.details && <>Reason: {l.details}<br /></>}
              <small>{new Date(l.created_at).toLocaleString('en-GB')} · by {users.find(u => u.id === l.admin_id)?.full_name || 'Admin'}</small>
            </div>
          </div>
        ))}
      </div>

      {viewUser && (
        <div className="modal-bg" onClick={() => setViewUser(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>{viewUser.full_name || '-'} {viewUser.blocked && <span className="badge blocked">blocked</span>}</h2>
            <div className="panels">
              <div className="panel">
                <h3>User Information</h3>
                {viewUser.picture_path && <img src={pic(viewUser.picture_path)} width={80} alt="" />}
                <p>Name: {viewUser.full_name || '-'}<br />
                  Email: {viewUser.email}<br />
                  Joined: {viewUser.created_at ? showDate(viewUser.created_at) : '-'}<br />
                  Account: {viewUser.blocked ? 'Blocked' : 'Active'}</p>
              </div>
              <div className="panel">
                <h3>Contact and Identity</h3>
                {userCnic ? (
                  <p>Phone: {userCnic.phone || '-'}<br />
                    City: {userCnic.city || '-'}<br />
                    CNIC: {userCnic.cnic}<br />
                    CNIC status: <span className={`badge ${userCnic.status}`}>{userCnic.status}</span><br />
                    {userCnic.rejection_reason && <>Reason: {userCnic.rejection_reason}<br /></>}
                    <a href="#" onClick={e => { e.preventDefault(); openCnic(userCnic.front_path) }}>CNIC front</a> · <a href="#" onClick={e => { e.preventDefault(); openCnic(userCnic.back_path) }}>CNIC back</a></p>
                ) : <p>This user has not uploaded a CNIC yet.</p>}
              </div>
            </div>
            {userCnic?.status === 'pending' && <>
              <button onClick={() => decideCnic(userCnic, true)}>Approve CNIC</button>
              <button className="ghost" onClick={() => decideCnic(userCnic, false)}>Reject CNIC</button>
            </>}
            {viewUser.id !== me && (viewUser.blocked
              ? <button onClick={() => setBlocked(viewUser, false)}>Unblock</button>
              : <button className="danger" onClick={() => setBlocked(viewUser, true)}>Block</button>)}
            <button className="ghost" onClick={() => setViewUser(null)}>Close</button>
          </div>
        </div>
      )}

      {view && (
        <div className="modal-bg" onClick={() => setView(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>{view.full_name}</h2>
            <div className="panels">
              <div className="panel">
                <h3>Lawyer Information</h3>
                {view.picture_path && <img src={pic(view.picture_path)} width={80} alt="" />}
                <p>Province: {view.province || '-'}<br />
                  City: {view.city || '-'}<br />
                  Bar Council ID: {view.bar_council_id}<br />
                  Specializations: {(view.specializations ?? []).join(', ')}<br />
                  Qualification: {view.qualification || '-'}<br />
                  Licence: {view.license_level || '-'}<br />
                  Experience: {view.experience_years ?? '-'} years<br />
                  Services: {view.services || '-'}
                  {view.status === 'blocked' && view.block_reason && <><br />Block reason: {view.block_reason}</>}</p>
              </div>
              <div className="panel">
                <h3>Contact and Identity</h3>
                <p>Email: {view.email}<br />
                  Phone: {view.phone}<br />
                  CNIC: {view.cnic}<br />
                  {view.cnic_path && <a href="#" onClick={e => { e.preventDefault(); openCnic(view.cnic_path) }}>Open CNIC file</a>}</p>
              </div>
            </div>
                        {confirm ? (
              <div className="confirm">
                <p><b>{confirm === 'remove' ? 'Remove this lawyer permanently?' : 'Block this lawyer?'}</b></p>
                <div className="row" style={{ margin: 0, boxShadow: 'none' }}>
                  {view.picture_path ? <img src={pic(view.picture_path)} alt="" /> : <div className="avatar">{view.full_name?.[0]}</div>}
                  <div className="grow"><b>{view.full_name}</b><br />{view.phone}<br />{view.email}</div>
                </div>
                <p>{confirm === 'remove'
                  ? 'Their application, directory entry, photo and CNIC file will be deleted. They can apply again later.'
                  : 'They will be hidden from the directory and cannot apply again until you unblock them. Their pending appointment requests will be cancelled, and they and those users get a notification and an email.'}</p>
                {confirm === 'block' && (
                  <input placeholder="Reason for blocking (sent to the lawyer) *" value={blockReason} maxLength={300}
                    onChange={e => setBlockReason(e.target.value)} />
                )}
                <button className="danger" disabled={busy}
                  onClick={() => (confirm === 'remove' ? remove(view) : block(view))}>Yes, {confirm}</button>
                <button className="ghost" onClick={() => { setConfirm(''); setBlockReason('') }}>Cancel</button>
              </div>
            ) : view.status === 'pending' ? (
              <>
                <button onClick={() => decide(view, true)} disabled={busy}>Approve</button>
                <button onClick={() => decide(view, false)} disabled={busy}>Reject</button>
              </>
            ) : (
              <>
                {view.status !== 'blocked' && <button onClick={() => resend(view)}>Resend email</button>}
                {view.status === 'approved' && <button className="ghost" onClick={() => setConfirm('block')}>Block</button>}
                {view.status === 'blocked' && <button onClick={() => unblock(view)} disabled={busy}>Unblock</button>}
                <button className="danger" onClick={() => setConfirm('remove')}>Remove</button>
              </>
            )}
            <button className="ghost" onClick={() => { setConfirm(''); setBlockReason(''); setView(null) }}>Close</button>
          </div>
        </div>
      )}
    </div>
  )




}