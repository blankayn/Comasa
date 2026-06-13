"""
Cebu Civic Connect - Backend API
FastAPI + MongoDB
Auth: JWT email/password + Emergent Google Auth (session_token)
Reports: CRUD, geotagged, status tracking, comments, upvotes, department auto-assignment
Notifications: in-app + SMS (Twilio, mocked if no creds)
"""
from fastapi import FastAPI, APIRouter, HTTPException, Header, Depends, status, Query
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field
from typing import List, Optional, Literal
from datetime import datetime, timezone, timedelta
from pathlib import Path
import os
import uuid
import logging
import math
import bcrypt
import jwt as pyjwt
import httpx

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(levelname)s - %(message)s")
logger = logging.getLogger("cebu_civic")

# ---------------- Mongo ----------------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

# ---------------- Config ----------------
JWT_SECRET = os.environ["JWT_SECRET_KEY"]
JWT_ALGO = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXPIRE_DAYS = int(os.environ.get("JWT_EXPIRE_DAYS", "30"))
TWILIO_SID = os.environ.get("TWILIO_ACCOUNT_SID", "")
TWILIO_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN", "")
TWILIO_FROM = os.environ.get("TWILIO_PHONE_NUMBER", "")

# Resend (email forwarding to government departments)
RESEND_API_KEY = os.environ.get("RESEND_API_KEY", "")
RESEND_FROM = os.environ.get("RESEND_FROM", "Cebu Civic Connect <onboarding@resend.dev>")
RESEND_AUDIT_BCC = os.environ.get("RESEND_AUDIT_BCC", "")

EMERGENT_SESSION_URL = "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data"

# ---------------- App ----------------
app = FastAPI(title="Cebu Civic Connect API")
api = APIRouter(prefix="/api")

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------- Models ----------------
class UserPublic(BaseModel):
    user_id: str
    email: str
    name: str
    picture: Optional[str] = None
    phone: Optional[str] = None
    auth_provider: str
    role: str = "citizen"
    dept_id: Optional[str] = None
    dept_name: Optional[str] = None
    created_at: datetime


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=2)
    phone: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class GoogleSessionRequest(BaseModel):
    session_id: str


class UpdateProfileRequest(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None


CATEGORIES = [
    "road", "flood", "garbage", "streetlight",
    "water", "crime", "noise", "other"
]

CATEGORY_TO_DEPT = {
    "road": "dpwh-cebu",
    "flood": "lgu-cebu-city",
    "garbage": "lgu-cebu-city",
    "streetlight": "lgu-cebu-city",
    "water": "mcwd",
    "crime": "pnp-cebu",
    "noise": "barangay",
    "other": "lgu-cebu-city",
}


class ReportCreate(BaseModel):
    title: str = Field(min_length=3, max_length=120)
    description: str = Field(min_length=10, max_length=2000)
    category: Literal["road", "flood", "garbage", "streetlight", "water", "crime", "noise", "other"]
    latitude: float
    longitude: float
    address: Optional[str] = None
    photo_base64: Optional[str] = None  # data URL or raw b64
    is_anonymous: bool = False


class ReportStatusUpdate(BaseModel):
    status: Literal["pending", "in_progress", "resolved"]
    note: Optional[str] = None


class CommentCreate(BaseModel):
    text: str = Field(min_length=1, max_length=500)


# ---------------- Helpers ----------------
def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id(prefix: str = "u") -> str:
    return f"{prefix}_{uuid.uuid4().hex[:12]}"


def hash_password(plain: str) -> str:
    return bcrypt.hashpw(plain.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))
    except Exception:
        return False


def issue_jwt(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": utcnow(),
        "exp": utcnow() + timedelta(days=JWT_EXPIRE_DAYS),
        "type": "jwt",
    }
    return pyjwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    R = 6371.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlmb = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlmb / 2) ** 2
    return 2 * R * math.asin(math.sqrt(a))


async def send_sms(to_phone: str, body: str) -> bool:
    """Send SMS via Twilio. MOCKED — logs only if credentials are not configured."""
    if not (TWILIO_SID and TWILIO_TOKEN and TWILIO_FROM and to_phone):
        logger.info("[SMS MOCKED] to=%s body=%s", to_phone, body)
        return False
    try:
        from twilio.rest import Client as TwilioClient
        c = TwilioClient(TWILIO_SID, TWILIO_TOKEN)
        c.messages.create(body=body, from_=TWILIO_FROM, to=to_phone)
        return True
    except Exception as e:
        logger.warning("Twilio send failed: %s", e)
        return False


async def send_resend_email(to: List[str], subject: str, html: str,
                             cc: Optional[List[str]] = None,
                             attachments: Optional[List[dict]] = None,
                             reply_to: Optional[str] = None) -> dict:
    """Send email via Resend API. Returns {status, message_id?, error?}."""
    if not RESEND_API_KEY:
        logger.info("[EMAIL MOCKED] to=%s subject=%s", to, subject)
        return {"status": "mocked", "error": "RESEND_API_KEY not configured"}
    payload: dict = {"from": RESEND_FROM, "to": to, "subject": subject, "html": html}
    if cc: payload["cc"] = cc
    if RESEND_AUDIT_BCC: payload["bcc"] = [RESEND_AUDIT_BCC]
    if reply_to: payload["reply_to"] = reply_to
    if attachments: payload["attachments"] = attachments
    try:
        async with httpx.AsyncClient(timeout=20.0) as hc:
            r = await hc.post(
                "https://api.resend.com/emails",
                headers={"Authorization": f"Bearer {RESEND_API_KEY}", "Content-Type": "application/json"},
                json=payload,
            )
        if r.status_code in (200, 201, 202):
            data = r.json()
            return {"status": "sent", "message_id": data.get("id")}
        return {"status": "failed", "error": f"{r.status_code}: {r.text[:300]}"}
    except Exception as e:
        return {"status": "failed", "error": str(e)[:300]}


def _strip_data_url(b64: str) -> str:
    if not b64: return ""
    if b64.startswith("data:"):
        comma = b64.find(",")
        return b64[comma + 1:] if comma >= 0 else ""
    return b64


def _build_dept_email_html(report: dict, dept: dict, reporter: Optional[dict]) -> str:
    cat = report.get("category", "other").title()
    title = report.get("title", "")
    desc = report.get("description", "")
    addr = report.get("address") or f"{report.get('latitude'):.5f}, {report.get('longitude'):.5f}"
    lat, lng = report.get("latitude"), report.get("longitude")
    gmaps = f"https://www.google.com/maps?q={lat},{lng}"
    when = report.get("created_at")
    when_s = when.isoformat() if hasattr(when, "isoformat") else str(when)
    reporter_block = ""
    if reporter and not report.get("is_anonymous"):
        rname = reporter.get("name") or ""
        remail = reporter.get("email") or ""
        rphone = reporter.get("phone") or "—"
        reporter_block = f"""
          <tr><td style="padding:6px 0;color:#64748B;width:140px">Reporter</td><td><strong>{rname}</strong></td></tr>
          <tr><td style="padding:6px 0;color:#64748B">Email</td><td>{remail}</td></tr>
          <tr><td style="padding:6px 0;color:#64748B">Phone</td><td>{rphone}</td></tr>
        """
    else:
        reporter_block = """<tr><td style="padding:6px 0;color:#64748B">Reporter</td><td>Anonymous</td></tr>"""

    photo_block = ""
    if report.get("photo_base64"):
        # show inline if data URL; attachment is sent separately
        photo_block = '<p style="margin:16px 0 4px 0;color:#64748B;font-size:13px;">Photo attached (see attachment).</p>'

    return f"""
<!doctype html>
<html><body style="margin:0;padding:0;background:#F8FAFC;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1E293B;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#F8FAFC;padding:24px 0;">
    <tr><td align="center">
      <table width="600" cellpadding="0" cellspacing="0" style="background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
        <tr><td style="background:#08415C;padding:18px 22px;color:#FFFFFF;">
          <div style="font-size:11px;letter-spacing:0.6px;text-transform:uppercase;opacity:0.85;">Cebu Civic Connect — Citizen Report</div>
          <div style="font-size:20px;font-weight:800;margin-top:2px;">{title}</div>
        </td></tr>
        <tr><td style="padding:18px 22px;">
          <table width="100%" style="border-collapse:collapse;font-size:13px;">
            <tr><td style="padding:6px 0;color:#64748B;width:140px;">Department</td><td><strong>{dept.get('name','')}</strong></td></tr>
            <tr><td style="padding:6px 0;color:#64748B;">Category</td><td>{cat}</td></tr>
            <tr><td style="padding:6px 0;color:#64748B;">Status</td><td>{report.get('status','pending').upper()}</td></tr>
            <tr><td style="padding:6px 0;color:#64748B;">Submitted</td><td>{when_s}</td></tr>
            <tr><td style="padding:6px 0;color:#64748B;">Location</td><td>{addr}<br/><a href="{gmaps}" style="color:#08415C;">Open in Google Maps ↗</a></td></tr>
            {reporter_block}
          </table>
          <div style="margin-top:14px;padding:12px 14px;background:#F1F5F9;border-radius:10px;font-size:13px;line-height:1.55;white-space:pre-wrap;">{desc}</div>
          {photo_block}
          <p style="margin-top:18px;font-size:11px;color:#94A3B8;">This message was forwarded automatically by Cebu Civic Connect on behalf of a Cebu resident. Please reply to coordinate with the reporter (CC'd above).</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>
""".strip()


async def forward_report_to_department(report_id: str) -> dict:
    """Compose and email the report to the assigned department via Resend.
       Updates report.email_log with delivery status."""
    r = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    if not r:
        return {"status": "failed", "error": "Report not found"}
    dept = await db.departments.find_one({"dept_id": r.get("department_id")}, {"_id": 0})
    if not dept or not dept.get("email"):
        return {"status": "skipped", "error": "Department email not configured"}

    reporter = None
    if r.get("reporter_id"):
        reporter = await db.users.find_one({"user_id": r["reporter_id"]}, {"_id": 0})

    cc: List[str] = []
    if reporter and reporter.get("email") and not r.get("is_anonymous"):
        cc.append(reporter["email"])

    attachments = []
    if r.get("photo_base64"):
        b64 = _strip_data_url(r["photo_base64"])
        if b64:
            attachments.append({"filename": f"report-{report_id}.jpg", "content": b64})

    subject = f"[Cebu Civic Connect] {r.get('category','').title()} report — {r.get('title','')[:80]}"
    html = _build_dept_email_html(r, dept, reporter)
    reply_to = reporter.get("email") if (reporter and not r.get("is_anonymous")) else None

    result = await send_resend_email(
        to=[dept["email"]],
        subject=subject,
        html=html,
        cc=cc or None,
        attachments=attachments or None,
        reply_to=reply_to,
    )
    entry = {
        "at": utcnow(),
        "to": dept["email"],
        "cc": cc,
        "status": result.get("status"),
        "message_id": result.get("message_id"),
        "error": result.get("error"),
    }
    await db.reports.update_one(
        {"report_id": report_id},
        {"$push": {"email_log": entry}, "$set": {"last_email_status": result.get("status")}},
    )
    return result


async def notify_user(user_id: str, title: str, body: str, report_id: Optional[str] = None):
    """Create in-app notification and optionally SMS the user."""
    notif = {
        "notification_id": new_id("n"),
        "user_id": user_id,
        "title": title,
        "body": body,
        "report_id": report_id,
        "read": False,
        "created_at": utcnow(),
    }
    await db.notifications.insert_one(notif)
    user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "phone": 1})
    if user and user.get("phone"):
        await send_sms(user["phone"], f"{title}: {body}")


async def auto_assign_department(category: str, lat: float, lon: float) -> str:
    """Assign by category mapping; fallback nearest barangay if 'barangay'."""
    dept_id = CATEGORY_TO_DEPT.get(category, "lgu-cebu-city")
    if dept_id == "barangay":
        # find nearest barangay department by lat/lon
        nearest = None
        nearest_d = 1e9
        async for d in db.departments.find({"type": "barangay"}, {"_id": 0}):
            if d.get("center"):
                dist = haversine_km(lat, lon, d["center"]["lat"], d["center"]["lng"])
                if dist < nearest_d:
                    nearest_d = dist
                    nearest = d
        if nearest:
            return nearest["dept_id"]
        return "lgu-cebu-city"
    return dept_id


def user_public_dict(u: dict) -> dict:
    return {
        "user_id": u["user_id"],
        "email": u["email"],
        "name": u.get("name", u["email"].split("@")[0]),
        "picture": u.get("picture"),
        "phone": u.get("phone"),
        "auth_provider": u.get("auth_provider", "local"),
        "role": u.get("role", "citizen"),
        "dept_id": u.get("dept_id"),
        "dept_name": u.get("dept_name"),
        "created_at": u["created_at"],
    }


# ---------------- Auth dependency ----------------
async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    user = await _resolve_user_from_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


async def get_current_user_optional(authorization: Optional[str] = Header(None)) -> Optional[dict]:
    return await _resolve_user_from_token(authorization)


async def _resolve_user_from_token(authorization: Optional[str]) -> Optional[dict]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        return None

    sess = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if sess:
        exp = sess.get("expires_at")
        if exp and exp.tzinfo is None:
            exp = exp.replace(tzinfo=timezone.utc)
        if exp and exp < utcnow():
            await db.user_sessions.delete_one({"session_token": token})
            return None
        return await db.users.find_one({"user_id": sess["user_id"]}, {"_id": 0})

    try:
        payload = pyjwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
        user_id = payload.get("sub")
        if not user_id:
            return None
        return await db.users.find_one({"user_id": user_id}, {"_id": 0})
    except pyjwt.PyJWTError:
        return None


# ---------------- Auth Routes ----------------
@api.post("/auth/register")
async def register(req: RegisterRequest):
    existing = await db.users.find_one({"email": req.email.lower()}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user = {
        "user_id": new_id("u"),
        "email": req.email.lower(),
        "name": req.name.strip(),
        "phone": (req.phone or "").strip() or None,
        "password_hash": hash_password(req.password),
        "auth_provider": "local",
        "role": "citizen",
        "dept_id": None,
        "dept_name": None,
        "picture": None,
        "created_at": utcnow(),
    }
    await db.users.insert_one(user)
    token = issue_jwt(user["user_id"])
    return {"access_token": token, "token_type": "bearer", "user": user_public_dict(user)}


@api.post("/auth/login")
async def login(req: LoginRequest):
    user = await db.users.find_one({"email": req.email.lower()}, {"_id": 0})
    if not user or user.get("auth_provider") != "local" or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = issue_jwt(user["user_id"])
    return {"access_token": token, "token_type": "bearer", "user": user_public_dict(user)}


@api.post("/auth/google/session")
async def google_session(req: GoogleSessionRequest):
    """Exchange Emergent session_id for app session_token + upsert user."""
    if not req.session_id:
        raise HTTPException(status_code=400, detail="session_id required")
    try:
        async with httpx.AsyncClient(timeout=15.0) as hc:
            r = await hc.get(EMERGENT_SESSION_URL, headers={"X-Session-ID": req.session_id})
        if r.status_code != 200:
            raise HTTPException(status_code=401, detail="Invalid Emergent session")
        data = r.json()
    except HTTPException:
        raise
    except Exception as e:
        logger.warning("Emergent session-data failed: %s", e)
        raise HTTPException(status_code=502, detail="Auth provider error")

    email = (data.get("email") or "").lower()
    if not email:
        raise HTTPException(status_code=400, detail="Email missing from Google profile")

    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {
                "name": data.get("name") or existing.get("name"),
                "picture": data.get("picture") or existing.get("picture"),
                "auth_provider": existing.get("auth_provider") or "google",
            }},
        )
        user = await db.users.find_one({"user_id": user_id}, {"_id": 0})
    else:
        user = {
            "user_id": new_id("u"),
            "email": email,
            "name": data.get("name") or email.split("@")[0],
            "picture": data.get("picture"),
            "phone": None,
            "password_hash": None,
            "auth_provider": "google",
            "created_at": utcnow(),
        }
        await db.users.insert_one(user)

    session_token = data.get("session_token") or new_id("st")
    await db.user_sessions.insert_one({
        "session_id": new_id("sid"),
        "session_token": session_token,
        "user_id": user["user_id"],
        "expires_at": utcnow() + timedelta(days=7),
        "created_at": utcnow(),
    })
    return {"access_token": session_token, "token_type": "bearer", "user": user_public_dict(user)}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user_public_dict(user)


@api.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


@api.patch("/auth/me")
async def update_me(req: UpdateProfileRequest, user: dict = Depends(get_current_user)):
    update = {}
    if req.name is not None:
        update["name"] = req.name.strip()
    if req.phone is not None:
        update["phone"] = req.phone.strip() or None
    if update:
        await db.users.update_one({"user_id": user["user_id"]}, {"$set": update})
    refreshed = await db.users.find_one({"user_id": user["user_id"]}, {"_id": 0})
    return user_public_dict(refreshed)


# ---------------- Departments ----------------
@api.get("/departments")
async def list_departments():
    items = await db.departments.find({}, {"_id": 0}).to_list(200)
    return items


@api.get("/departments/{dept_id}")
async def get_department(dept_id: str):
    d = await db.departments.find_one({"dept_id": dept_id}, {"_id": 0})
    if not d:
        raise HTTPException(status_code=404, detail="Department not found")
    return d


# ---------------- Reports ----------------
def report_public(r: dict, current_user_id: Optional[str] = None) -> dict:
    upvotes = r.get("upvotes", [])
    return {
        "report_id": r["report_id"],
        "title": r["title"],
        "description": r["description"],
        "category": r["category"],
        "status": r.get("status", "pending"),
        "latitude": r["latitude"],
        "longitude": r["longitude"],
        "address": r.get("address"),
        "photo_base64": r.get("photo_base64"),
        "is_anonymous": r.get("is_anonymous", False),
        "reporter_id": None if r.get("is_anonymous") else r.get("reporter_id"),
        "reporter_name": "Anonymous" if r.get("is_anonymous") else r.get("reporter_name"),
        "reporter_picture": None if r.get("is_anonymous") else r.get("reporter_picture"),
        "department_id": r.get("department_id"),
        "department_name": r.get("department_name"),
        "upvote_count": len(upvotes),
        "has_upvoted": (current_user_id in upvotes) if current_user_id else False,
        "comment_count": r.get("comment_count", 0),
        "status_history": r.get("status_history", []),
        "email_log": r.get("email_log", []),
        "last_email_status": r.get("last_email_status"),
        "created_at": r["created_at"],
        "updated_at": r.get("updated_at", r["created_at"]),
    }


@api.post("/reports")
async def create_report(req: ReportCreate, user: dict = Depends(get_current_user)):
    dept_id = await auto_assign_department(req.category, req.latitude, req.longitude)
    dept = await db.departments.find_one({"dept_id": dept_id}, {"_id": 0})

    now = utcnow()
    rid = new_id("r")
    doc = {
        "report_id": rid,
        "title": req.title.strip(),
        "description": req.description.strip(),
        "category": req.category,
        "status": "pending",
        "latitude": req.latitude,
        "longitude": req.longitude,
        "address": req.address,
        "photo_base64": req.photo_base64,
        "is_anonymous": req.is_anonymous,
        "reporter_id": user["user_id"],
        "reporter_name": user.get("name"),
        "reporter_picture": user.get("picture"),
        "department_id": dept_id,
        "department_name": dept["name"] if dept else dept_id,
        "upvotes": [],
        "comment_count": 0,
        "status_history": [
            {"status": "pending", "note": "Report submitted", "at": now}
        ],
        "created_at": now,
        "updated_at": now,
    }
    await db.reports.insert_one(doc)

    await notify_user(
        user["user_id"],
        "Report Submitted",
        f"Your report '{doc['title']}' is now PENDING. Forwarded to {doc['department_name']}.",
        report_id=rid,
    )

    return report_public(doc, user["user_id"])


@api.get("/reports")
async def list_reports(
    category: Optional[str] = None,
    status_: Optional[str] = Query(None, alias="status"),
    mine: bool = False,
    limit: int = 100,
    user: Optional[dict] = Depends(get_current_user_optional),
):
    q = {}
    if category and category != "all":
        q["category"] = category
    if status_ and status_ != "all":
        q["status"] = status_
    if mine:
        if not user:
            raise HTTPException(status_code=401, detail="Login required for 'mine'")
        q["reporter_id"] = user["user_id"]
    cur = db.reports.find(q, {"_id": 0}).sort("created_at", -1).limit(limit)
    items = await cur.to_list(limit)
    return [report_public(r, user["user_id"] if user else None) for r in items]


@api.get("/reports/map")
async def map_reports(limit: int = 500, user: Optional[dict] = Depends(get_current_user_optional)):
    """Lightweight payload for map markers (no photo data)."""
    cur = db.reports.find({}, {"_id": 0, "photo_base64": 0}).sort("created_at", -1).limit(limit)
    items = await cur.to_list(limit)
    out = []
    for r in items:
        out.append({
            "report_id": r["report_id"],
            "title": r["title"],
            "category": r["category"],
            "status": r.get("status", "pending"),
            "latitude": r["latitude"],
            "longitude": r["longitude"],
            "department_name": r.get("department_name"),
            "created_at": r["created_at"],
        })
    return out


@api.get("/reports/{report_id}")
async def get_report(report_id: str, user: Optional[dict] = Depends(get_current_user_optional)):
    r = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    return report_public(r, user["user_id"] if user else None)


@api.post("/reports/{report_id}/upvote")
async def toggle_upvote(report_id: str, user: dict = Depends(get_current_user)):
    r = await db.reports.find_one({"report_id": report_id}, {"_id": 0, "upvotes": 1})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    uid = user["user_id"]
    if uid in r.get("upvotes", []):
        await db.reports.update_one({"report_id": report_id}, {"$pull": {"upvotes": uid}})
        upvoted = False
    else:
        await db.reports.update_one({"report_id": report_id}, {"$addToSet": {"upvotes": uid}})
        upvoted = True
    fresh = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    return {"has_upvoted": upvoted, "upvote_count": len(fresh.get("upvotes", []))}


@api.patch("/reports/{report_id}/status")
async def update_status(report_id: str, req: ReportStatusUpdate, user: dict = Depends(get_current_user)):
    """Status updates allowed by:
       - The reporter (citizen self-track)
       - Dept staff assigned to the same department as the report
    """
    r = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")

    role = user.get("role", "citizen")
    is_reporter = r.get("reporter_id") == user["user_id"]
    is_assigned_staff = role == "dept_staff" and user.get("dept_id") == r.get("department_id")
    if not (is_reporter or is_assigned_staff):
        raise HTTPException(status_code=403, detail="Only the reporter or the assigned department can update this report")

    now = utcnow()
    actor_label = user.get("dept_name") if is_assigned_staff else (user.get("name") or "Reporter")
    entry = {
        "status": req.status,
        "note": req.note or "",
        "at": now,
        "by": user["user_id"],
        "by_name": actor_label,
        "by_role": role,
    }
    await db.reports.update_one(
        {"report_id": report_id},
        {"$set": {"status": req.status, "updated_at": now}, "$push": {"status_history": entry}},
    )
    # Notify reporter (skip if reporter is the one updating)
    if r.get("reporter_id") and r["reporter_id"] != user["user_id"]:
        await notify_user(
            r["reporter_id"],
            f"Report {req.status.replace('_', ' ').title()}",
            f"{actor_label} marked '{r['title']}' as {req.status.upper()}."
            + (f" Note: {req.note}" if req.note else ""),
            report_id=report_id,
        )
    fresh = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    return report_public(fresh, user["user_id"])


@api.post("/reports/{report_id}/resend-email")
async def resend_email(report_id: str, user: dict = Depends(get_current_user)):
    r = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    # Only the reporter or dept staff for the assigned dept may resend
    role = user.get("role", "citizen")
    is_reporter = r.get("reporter_id") == user["user_id"]
    is_assigned_staff = role == "dept_staff" and user.get("dept_id") == r.get("department_id")
    if not (is_reporter or is_assigned_staff):
        raise HTTPException(status_code=403, detail="Not allowed")
    result = await forward_report_to_department(report_id)
    fresh = await db.reports.find_one({"report_id": report_id}, {"_id": 0})
    return {"result": result, "report": report_public(fresh, user["user_id"])}


# ---------------- Department Staff ----------------
async def require_dept_staff(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "dept_staff" or not user.get("dept_id"):
        raise HTTPException(status_code=403, detail="Department staff only")
    return user


@api.get("/dept/reports")
async def dept_inbox(
    status_: Optional[str] = Query(None, alias="status"),
    limit: int = 200,
    user: dict = Depends(require_dept_staff),
):
    q: dict = {"department_id": user["dept_id"]}
    if status_ and status_ != "all":
        q["status"] = status_
    cur = db.reports.find(q, {"_id": 0}).sort("created_at", -1).limit(limit)
    items = await cur.to_list(limit)
    return [report_public(r, user["user_id"]) for r in items]


@api.get("/dept/stats")
async def dept_stats(user: dict = Depends(require_dept_staff)):
    dept_id = user["dept_id"]
    total = await db.reports.count_documents({"department_id": dept_id})
    pending = await db.reports.count_documents({"department_id": dept_id, "status": "pending"})
    in_progress = await db.reports.count_documents({"department_id": dept_id, "status": "in_progress"})
    resolved = await db.reports.count_documents({"department_id": dept_id, "status": "resolved"})
    return {
        "dept_id": dept_id,
        "dept_name": user.get("dept_name"),
        "total": total,
        "pending": pending,
        "in_progress": in_progress,
        "resolved": resolved,
    }


# ---------------- Comments ----------------
@api.get("/reports/{report_id}/comments")
async def list_comments(report_id: str):
    cur = db.comments.find({"report_id": report_id}, {"_id": 0}).sort("created_at", 1)
    items = await cur.to_list(500)
    return items


@api.post("/reports/{report_id}/comments")
async def add_comment(report_id: str, req: CommentCreate, user: dict = Depends(get_current_user)):
    r = await db.reports.find_one({"report_id": report_id}, {"_id": 0, "reporter_id": 1, "title": 1})
    if not r:
        raise HTTPException(status_code=404, detail="Report not found")
    c = {
        "comment_id": new_id("c"),
        "report_id": report_id,
        "user_id": user["user_id"],
        "user_name": user.get("name"),
        "user_picture": user.get("picture"),
        "text": req.text.strip(),
        "created_at": utcnow(),
    }
    await db.comments.insert_one(c)
    c.pop("_id", None)
    await db.reports.update_one({"report_id": report_id}, {"$inc": {"comment_count": 1}})
    # Notify reporter if a different user comments
    if r.get("reporter_id") and r["reporter_id"] != user["user_id"]:
        await notify_user(
            r["reporter_id"],
            "New comment on your report",
            f"{user.get('name')}: {req.text[:80]}",
            report_id=report_id,
        )
    return c


# ---------------- Notifications ----------------
@api.get("/notifications")
async def list_notifications(user: dict = Depends(get_current_user)):
    cur = db.notifications.find({"user_id": user["user_id"]}, {"_id": 0}).sort("created_at", -1).limit(100)
    items = await cur.to_list(100)
    unread = sum(1 for n in items if not n.get("read"))
    return {"items": items, "unread": unread}


@api.post("/notifications/{notification_id}/read")
async def mark_read(notification_id: str, user: dict = Depends(get_current_user)):
    await db.notifications.update_one(
        {"notification_id": notification_id, "user_id": user["user_id"]},
        {"$set": {"read": True}},
    )
    return {"ok": True}


@api.post("/notifications/read-all")
async def mark_all_read(user: dict = Depends(get_current_user)):
    await db.notifications.update_many(
        {"user_id": user["user_id"], "read": False}, {"$set": {"read": True}}
    )
    return {"ok": True}


# ---------------- Stats ----------------
@api.get("/stats")
async def stats():
    total = await db.reports.count_documents({})
    pending = await db.reports.count_documents({"status": "pending"})
    in_progress = await db.reports.count_documents({"status": "in_progress"})
    resolved = await db.reports.count_documents({"status": "resolved"})
    return {
        "total": total,
        "pending": pending,
        "in_progress": in_progress,
        "resolved": resolved,
    }


@api.get("/")
async def root():
    return {"app": "Cebu Civic Connect", "status": "ok"}


# ---------------- Seed ----------------
CEBU_DEPARTMENTS = [
    {"dept_id": "lgu-cebu-city", "name": "Cebu City LGU", "type": "lgu", "description": "Cebu City Government — General civic concerns, sanitation, public works.", "contact": "(032) 411-1111", "email": "cebucitygovph@gmail.com", "center": {"lat": 10.3157, "lng": 123.8854}},
    {"dept_id": "dpwh-cebu", "name": "DPWH Cebu", "type": "national", "description": "Department of Public Works and Highways — Roads & bridges.", "contact": "(032) 253-4806", "email": "feedback.r7@dpwh.gov.ph", "center": {"lat": 10.3157, "lng": 123.8854}},
    {"dept_id": "mcwd", "name": "Metro Cebu Water District", "type": "utility", "description": "Water supply and pipe-related issues in Metro Cebu.", "contact": "(032) 269-6311", "email": "customer.service@mcwd.gov.ph", "center": {"lat": 10.3157, "lng": 123.8854}},
    {"dept_id": "pnp-cebu", "name": "PNP Cebu City", "type": "police", "description": "Philippine National Police — Crime & safety incidents.", "contact": "166", "email": "pnpcebucity@gmail.com", "center": {"lat": 10.3157, "lng": 123.8854}},
    {"dept_id": "denr-r7", "name": "DENR Region 7", "type": "national", "description": "Environment & Natural Resources — Pollution & environmental concerns.", "contact": "(032) 412-1331", "email": "r7@denr.gov.ph", "center": {"lat": 10.3157, "lng": 123.8854}},
    {"dept_id": "brgy-lahug", "name": "Barangay Lahug", "type": "barangay", "description": "Barangay Lahug Hall.", "contact": "(032) 232-2424", "email": "brgylahug.cebucity@gmail.com", "center": {"lat": 10.3354, "lng": 123.8946}},
    {"dept_id": "brgy-mabolo", "name": "Barangay Mabolo", "type": "barangay", "description": "Barangay Mabolo Hall.", "contact": "(032) 232-9999", "email": "brgymabolo.cebucity@gmail.com", "center": {"lat": 10.3231, "lng": 123.9085}},
    {"dept_id": "brgy-guadalupe", "name": "Barangay Guadalupe", "type": "barangay", "description": "Barangay Guadalupe Hall.", "contact": "(032) 256-1234", "email": "brgyguadalupe.cebucity@gmail.com", "center": {"lat": 10.3268, "lng": 123.8722}},
]


SEED_REPORTS = [
    {
        "title": "Huge pothole on Gorordo Avenue",
        "description": "Dangerous pothole near corner of Gorordo and Escario causing tricycle accidents. Already 2 motorbikes fell yesterday.",
        "category": "road",
        "latitude": 10.3344, "longitude": 123.8918,
        "address": "Gorordo Ave, Lahug, Cebu City",
        "status": "in_progress",
    },
    {
        "title": "Garbage uncollected for 4 days",
        "description": "Pile of trash blocking the sidewalk along F. Cabahug St. Strong smell, attracts rats.",
        "category": "garbage",
        "latitude": 10.3231, "longitude": 123.9085,
        "address": "F. Cabahug St, Mabolo, Cebu City",
        "status": "pending",
    },
    {
        "title": "Streetlight out near IT Park",
        "description": "Whole stretch from Geonzon to Apple One has no working streetlights. Unsafe at night.",
        "category": "streetlight",
        "latitude": 10.3296, "longitude": 123.9050,
        "address": "Salinas Drive, Lahug, Cebu City",
        "status": "resolved",
    },
    {
        "title": "Flooding after every heavy rain",
        "description": "V. Rama Avenue becomes knee-deep flood. Drainage clogged.",
        "category": "flood",
        "latitude": 10.3041, "longitude": 123.8929,
        "address": "V. Rama Ave, Guadalupe, Cebu City",
        "status": "in_progress",
    },
    {
        "title": "Loud videoke past midnight",
        "description": "Neighbor sings drunken videoke until 3AM every weekend.",
        "category": "noise",
        "latitude": 10.3265, "longitude": 123.8725,
        "address": "Guadalupe, Cebu City",
        "status": "pending",
    },
]


@app.on_event("startup")
async def on_startup():
    # indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.reports.create_index("report_id", unique=True)
    await db.reports.create_index([("created_at", -1)])
    await db.reports.create_index("category")
    await db.reports.create_index("status")
    await db.comments.create_index("report_id")
    await db.notifications.create_index([("user_id", 1), ("created_at", -1)])
    await db.departments.create_index("dept_id", unique=True)

    # seed departments (upsert with newest fields like email)
    for d in CEBU_DEPARTMENTS:
        await db.departments.update_one(
            {"dept_id": d["dept_id"]},
            {"$set": {k: v for k, v in d.items() if k != "dept_id"}, "$setOnInsert": {"dept_id": d["dept_id"]}},
            upsert=True,
        )

    # seed department staff accounts (one per major dept) — they log in to the dept dashboard
    dept_staff_seeds = [
        ("dpwh@cebu.gov.ph",  "dpwh-cebu",       "Engr. Rosa Mendoza",   "DPWH Cebu Officer"),
        ("mcwd@cebu.gov.ph",  "mcwd",            "Carlo Tan",            "MCWD Field Coordinator"),
        ("pnp@cebu.gov.ph",   "pnp-cebu",        "Lt. Marco Reyes",      "PNP Cebu Desk Officer"),
        ("lgu@cebu.gov.ph",   "lgu-cebu-city",   "Maria Cruz",           "Cebu City Hall Officer"),
        ("denr@cebu.gov.ph",  "denr-r7",         "Liza Tagaro",          "DENR-7 Coordinator"),
        ("lahug@cebu.gov.ph", "brgy-lahug",      "Kap. Pedro Alegado",   "Brgy. Lahug Kapitan"),
    ]
    for email, dept_id, full_name, _title in dept_staff_seeds:
        dept = await db.departments.find_one({"dept_id": dept_id}, {"_id": 0})
        if not dept:
            continue
        await db.users.update_one(
            {"email": email},
            {"$setOnInsert": {
                "user_id": new_id("u"),
                "email": email,
                "name": full_name,
                "phone": None,
                "password_hash": hash_password("dept1234"),
                "auth_provider": "local",
                "role": "dept_staff",
                "dept_id": dept_id,
                "dept_name": dept["name"],
                "picture": None,
                "created_at": utcnow(),
            }},
            upsert=True,
        )

    # seed demo user + reports if none exist
    count = await db.reports.count_documents({})
    if count == 0:
        demo = await db.users.find_one({"email": "demo@cebu.ph"}, {"_id": 0})
        if not demo:
            demo = {
                "user_id": new_id("u"),
                "email": "demo@cebu.ph",
                "name": "Juan dela Cruz",
                "phone": None,
                "password_hash": hash_password("demo1234"),
                "auth_provider": "local",
                "role": "citizen",
                "dept_id": None,
                "dept_name": None,
                "picture": None,
                "created_at": utcnow(),
            }
            await db.users.insert_one(demo)
        now = utcnow()
        for idx, sr in enumerate(SEED_REPORTS):
            dept_id = await auto_assign_department(sr["category"], sr["latitude"], sr["longitude"])
            dept = await db.departments.find_one({"dept_id": dept_id}, {"_id": 0})
            doc = {
                "report_id": new_id("r"),
                **sr,
                "photo_base64": None,
                "is_anonymous": False,
                "reporter_id": demo["user_id"],
                "reporter_name": demo["name"],
                "reporter_picture": None,
                "department_id": dept_id,
                "department_name": dept["name"] if dept else dept_id,
                "upvotes": [],
                "comment_count": 0,
                "status_history": [{"status": sr["status"], "note": "Seeded", "at": now}],
                "created_at": now - timedelta(hours=idx * 6),
                "updated_at": now - timedelta(hours=idx * 6),
            }
            await db.reports.insert_one(doc)
        logger.info("Seeded %s demo reports", len(SEED_REPORTS))


@app.on_event("shutdown")
async def on_shutdown():
    client.close()


app.include_router(api)
