'use client'
import { showDateTime } from '@/lib/supabase'

// Full details of one appointment in a box in the middle of the screen.
// Used on My appointments (user side) and the lawyer dashboard.
export default function AppointmentPopup({ appt, title, email, onClose, children }: {
  appt: any, title: string, email?: string, onClose: () => void, children?: React.ReactNode
}) {
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal appt-modal" onClick={e => e.stopPropagation()}>
        <div className="appt-modal-head">
          <h2>{title}</h2>
          <span className={`appt-status ${appt.status}`}>{appt.status}</span>
        </div>

        <div className="appt-details">
          <p><small>Date and time</small>{showDateTime(appt.appointment_at)}{appt.time_changed && <span className="new-time">New time</span>}</p>
          {appt.proposed_at && (appt.status === 'pending' || appt.status === 'accepted') && (
            <p><small>Proposed new time</small>{showDateTime(appt.proposed_at)}</p>
          )}
          <p><small>Consultation type</small>{appt.consultation_type}</p>
          <p><small>Case type</small>{appt.case_type || '-'}</p>
          {appt.city && <p><small>City</small>{appt.city}</p>}
          {appt.phone && <p><small>Client phone</small>{appt.phone}</p>}
          {email && <p><small>Email</small>{email}</p>}
          <p className="ld-full"><small>Reason</small>{appt.reason}</p>
          {appt.status === 'rejected' && appt.reject_reason && (
            <p className="ld-full"><small>Reason for rejecting</small>{appt.reject_reason}</p>
          )}
          {appt.status === 'cancelled' && appt.cancel_reason && (
            <p className="ld-full"><small>Reason for cancelling</small>{appt.cancel_reason}</p>
          )}
        </div>

        {children}
        <button className="ghost" onClick={onClose}>Close</button>
      </div>
    </div>
  )
}