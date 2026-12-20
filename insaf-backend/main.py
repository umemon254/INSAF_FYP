import os, json, smtplib, urllib.request, threading, time
from datetime import datetime, timedelta, timezone
from uuid import UUID
from email.message import EmailMessage
from fastapi import FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

URL = os.environ["SUPABASE_URL"]
ANON = os.environ["SUPABASE_ANON_KEY"]
GMAIL = os.environ["SMTP_USER"]
GMAIL_PASS = os.environ["SMTP_PASS"]
# secret key (Supabase > Project Settings > API Keys), only for the reminder emails. Never put it in the frontend.
SERVICE = os.environ.get("SUPABASE_SERVICE_KEY", "")

app = FastAPI()

#work between request and response
# allowed: the app on port 3000 of this computer or the local network,
# or a VS Code dev tunnel of port 3000 (https://xxxx-3000.xxxx.devtunnels.ms)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+):3000"
                       r"|https://[a-z0-9-]+-3000\.[a-z0-9]+\.devtunnels\.ms",
    allow_methods=["*"],
    allow_headers=["*"],
)


# retrieve data from supabase 
def get(path, token):
    headers = {"apikey": ANON, "Authorization": f"Bearer {token}"}
    with urllib.request.urlopen(urllib.request.Request(URL + path, headers=headers)) as r:
        return json.load(r)

# call a Supabase function (rpc) as the logged-in caller
def rpc(name, token, data):
    headers = {"apikey": ANON, "Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    req = urllib.request.Request(URL + "/rest/v1/rpc/" + name, data=json.dumps(data).encode(), headers=headers)
    with urllib.request.urlopen(req) as r:
        return json.load(r)

class Body(BaseModel):
    lawyer_id: UUID

@app.post("/notify-lawyer")
def notify(body: Body, authorization: str = Header(...)):
    token = authorization.replace("Bearer ", "")
    try:
        caller = get("/auth/v1/user", token)
        admin = get(f"/rest/v1/admins?user_id=eq.{caller['id']}&select=user_id", token)
        rows = get(f"/rest/v1/lawyer_applications?user_id=eq.{body.lawyer_id}"
                   "&select=full_name,email,status,rejection_reason", token)
    except Exception as e:
        print("SUPABASE CHECK FAILED:", e)
        raise HTTPException(401, "Check failed")
    if not admin:
        raise HTTPException(403, "Admins only")
    if not rows:
        raise HTTPException(404, "Application not found")
    a = rows[0]

    if a["status"] == "approved":
        subject = "INSAF: Your lawyer account is approved"
        text = f"Dear {a['full_name']},\n\nYour application is approved. You are now listed in the INSAF lawyers directory.\n\nINSAF Team"
    elif a["status"] == "rejected":
        subject = "INSAF: Your lawyer application was rejected"
        text = f"Dear {a['full_name']},\n\nYour application was rejected.\nReason: {a['rejection_reason']}\n\nINSAF Team"
    else:
        raise HTTPException(400, "Application is still pending")

    m = EmailMessage()
    m["Subject"], m["From"], m["To"] = subject, GMAIL, a["email"]
    m.set_content(text)
    try:
        with smtplib.SMTP_SSL("smtp.gmail.com", 465) as s:
            s.login(GMAIL, GMAIL_PASS)
            s.send_message(m)
    except Exception as e:
        print("EMAIL FAILED:", e)
        raise HTTPException(500, "Email failed")
    return {"sent": True}


# ---------- appointment emails ----------
PKT = timezone(timedelta(hours=5))   # Pakistan time (no daylight saving)

def show_time(iso):
    return datetime.fromisoformat(iso).astimezone(PKT).strftime("%a %d/%m/%Y, %I:%M %p")   # "Mon 14/12/2026, 11:00 AM"

def send_email(to, subject, text):
    m = EmailMessage()
    m["Subject"], m["From"], m["To"] = subject, GMAIL, to
    m.set_content(text)
    with smtplib.SMTP_SSL("smtp.gmail.com", 465) as s:
        s.login(GMAIL, GMAIL_PASS)
        s.send_message(m)

class ApptBody(BaseModel):
    appointment_id: int
    event: str   # booked, accepted, rejected, cancelled, proposed, time_accepted, time_declined

@app.post("/appointment-email")
def appointment_email(body: ApptBody, authorization: str = Header(...)):
    token = authorization.replace("Bearer ", "")
    try:
        caller = get("/auth/v1/user", token)
        # Supabase rules only show an appointment to its own user and lawyer
        rows = get(f"/rest/v1/appointments?id=eq.{body.appointment_id}"
                   "&select=user_id,lawyer_id,appointment_at,proposed_at,status,reject_reason,cancel_reason", token)
        a = rows[0]
        user = get(f"/rest/v1/profiles?id=eq.{a['user_id']}&select=full_name,email", token)[0]
        lawyer = get(f"/rest/v1/lawyer_directory?user_id=eq.{a['lawyer_id']}&select=full_name,email", token)[0]
    except Exception as e:
        print("SUPABASE CHECK FAILED:", e)
        raise HTTPException(404, "Appointment not found")

    by_user = caller["id"] == a["user_id"]
    user_name = user["full_name"] or user["email"]
    lawyer_name = "Adv. " + lawyer["full_name"]
    when = show_time(a["appointment_at"])
    ev = body.event

    # who gets the email and what it says. The event must match the appointment as it is now.
    if ev == "booked" and by_user and a["status"] == "pending":
        to, subject = lawyer, "INSAF: New appointment request"
        text = f"{user_name} requested an appointment on {when}.\nOpen your INSAF dashboard to accept or reject it."
    elif ev in ("accepted", "rejected") and not by_user and a["status"] == ev:
        to, subject = user, f"INSAF: Your appointment was {ev}"
        text = f"{lawyer_name} {ev} your appointment on {when}."
        if ev == "rejected" and a["reject_reason"]:
            text += f"\nReason: {a['reject_reason']}"
    elif ev == "cancelled" and a["status"] == "cancelled":
        to = lawyer if by_user else user
        who = user_name if by_user else lawyer_name
        subject = "INSAF: Appointment cancelled"
        text = f"{who} cancelled the appointment on {when}."
        if not by_user and a["cancel_reason"]:
            text += f"\nReason: {a['cancel_reason']}"
    elif ev == "proposed" and not by_user and a["proposed_at"]:
        to, subject = user, "INSAF: New time proposed for your appointment"
        text = (f"{lawyer_name} proposed a new time: {show_time(a['proposed_at'])}\n"
                f"(the current time is {when}).\nOpen My appointments on INSAF to accept or decline it.")
    elif ev in ("time_accepted", "time_declined") and by_user:
        answer, now = ("accepted", "is now") if ev == "time_accepted" else ("declined", "stays")
        to, subject = lawyer, f"INSAF: New time {answer}"
        text = f"{user_name} {answer} the new time you proposed. The appointment {now} on {when}."
    else:
        raise HTTPException(400, "This email does not match the appointment")

    try:
        send_email(to["email"], subject, f"Dear {to['full_name'] or 'user'},\n\n{text}\n\nINSAF Team")
    except Exception as e:
        print("EMAIL FAILED:", e)
        raise HTTPException(500, "Email failed")
    return {"sent": True}


# ---------- admin blocks a lawyer ----------
class BlockBody(BaseModel):
    lawyer_id: UUID
    reason: str

@app.post("/block-lawyer")
def block_lawyer(body: BlockBody, authorization: str = Header(...)):
    token = authorization.replace("Bearer ", "")
    # block_lawyer (lawyer_block.sql) checks the caller is an admin, saves the block,
    # cancels the lawyer's pending requests and returns who must get an email
    try:
        res = rpc("block_lawyer", token, {"p_lawyer": str(body.lawyer_id), "p_reason": body.reason})
    except Exception as e:
        print("BLOCK FAILED:", e)
        detail = json.load(e).get("message", "Not blocked") if hasattr(e, "read") else "Not blocked"
        raise HTTPException(400, detail)

    lawyer = res["lawyer"]
    emails = [(lawyer["email"], "INSAF: Your lawyer account was blocked",
               f"Dear {lawyer['full_name']},\n\nYour lawyer account on INSAF was blocked by the admin.\n"
               f"Reason: {body.reason.strip()}\n\nYour pending appointment requests were cancelled.\n"
               "If you think this is a mistake, please contact insaf.team3@gmail.com.\n\nINSAF Team")]
    for u in res["users"]:
        emails.append((u["email"], "INSAF: Appointment request cancelled",
                       f"Dear {u['full_name'] or 'user'},\n\nYour appointment request with Adv. {lawyer['full_name']} "
                       f"on {show_time(u['appointment_at'])} was cancelled because the lawyer is no longer available on INSAF.\n"
                       "You can book another lawyer on INSAF.\n\nINSAF Team"))

    # the block is already saved, so a failed email only gets counted
    failed = 0
    for to, subject, text in emails:
        try:
            send_email(to, subject, text)
        except Exception as e:
            print("EMAIL FAILED:", e)
            failed += 1
    return {"cancelled": len(res["users"]), "failed": failed}

# ---------- reminder emails (24 hours and 1 hour before) ----------
# read (GET) or update (PATCH) with the secret key; it can see every appointment
def service(path, data=None):
    headers = {"apikey": SERVICE, "Authorization": f"Bearer {SERVICE}", "Content-Type": "application/json"}
    body = json.dumps(data).encode() if data else None
    req = urllib.request.Request(URL + path, data=body, headers=headers, method="PATCH" if data else "GET")
    with urllib.request.urlopen(req) as r:
        return None if data else json.load(r)

def send_reminders():
    now = datetime.now(timezone.utc)
    start = now.strftime("%Y-%m-%dT%H:%M:%SZ")
    end = (now + timedelta(hours=24)).strftime("%Y-%m-%dT%H:%M:%SZ")
    # accepted appointments in the next 24 hours that still need a reminder
    rows = service("/rest/v1/appointments?status=eq.accepted&reminder_1h_sent=is.false"
                   f"&appointment_at=gt.{start}&appointment_at=lte.{end}"
                   "&select=id,user_id,lawyer_id,appointment_at,consultation_type,reminder_24h_sent")
    for a in rows:
        one_hour = datetime.fromisoformat(a["appointment_at"]) - now <= timedelta(hours=1)
        if not one_hour and a["reminder_24h_sent"]:
            continue   # 24 hour reminder already sent, wait for the 1 hour one
        users = service(f"/rest/v1/profiles?id=eq.{a['user_id']}&select=full_name,email")
        lawyers = service(f"/rest/v1/lawyer_directory?user_id=eq.{a['lawyer_id']}&select=full_name,email")
        if not users or not lawyers:
            continue
        user, lawyer = users[0], lawyers[0]
        when = show_time(a["appointment_at"])
        soon = "in about 1 hour" if one_hour else "within 24 hours"
        try:
            send_email(user["email"], f"INSAF reminder: appointment {soon}",
                       f"Dear {user['full_name'] or 'user'},\n\nReminder: your {a['consultation_type']} appointment with "
                       f"Adv. {lawyer['full_name']} is {soon}, on {when}.\n\nINSAF Team")
            send_email(lawyer["email"], f"INSAF reminder: appointment {soon}",
                       f"Dear Adv. {lawyer['full_name']},\n\nReminder: your {a['consultation_type']} appointment with "
                       f"{user['full_name'] or user['email']} is {soon}, on {when}.\n\nINSAF Team")
        except Exception as e:
            print("REMINDER EMAIL FAILED:", e)   # not marked as sent, so it is tried again next time
            continue
        done = {"reminder_24h_sent": True, "reminder_1h_sent": True} if one_hour else {"reminder_24h_sent": True}
        service(f"/rest/v1/appointments?id=eq.{a['id']}", done)

# checks every 5 minutes while the backend is running
def reminder_loop():
    while True:
        try:
            send_reminders()
        except Exception as e:
            print("REMINDERS FAILED:", e)
        time.sleep(300)

if SERVICE:
    threading.Thread(target=reminder_loop, daemon=True).start()
else:
    print("Reminder emails are off: SUPABASE_SERVICE_KEY is not set.")