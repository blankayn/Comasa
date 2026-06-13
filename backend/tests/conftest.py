import os
import pytest
import requests

BASE_URL = os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ.get("EXPO_BACKEND_URL")
if not BASE_URL:
    # fall back to frontend/.env public URL
    from pathlib import Path
    env_path = Path("/app/frontend/.env")
    if env_path.exists():
        for line in env_path.read_text().splitlines():
            if line.startswith("EXPO_PUBLIC_BACKEND_URL="):
                BASE_URL = line.split("=", 1)[1].strip().strip('"')
                break

assert BASE_URL, "EXPO_PUBLIC_BACKEND_URL must be set"
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"


@pytest.fixture(scope="session")
def api_base():
    return API


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def demo_token(session):
    r = session.post(f"{API}/auth/login", json={"email": "demo@cebu.ph", "password": "demo1234"})
    assert r.status_code == 200, f"demo login failed: {r.status_code} {r.text}"
    return r.json()["access_token"]


@pytest.fixture(scope="session")
def demo_user(session, demo_token):
    r = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {demo_token}"})
    assert r.status_code == 200
    return r.json()


@pytest.fixture(scope="session")
def new_user_token(session):
    import uuid
    email = f"TEST_{uuid.uuid4().hex[:8]}@cebu.ph"
    r = session.post(f"{API}/auth/register", json={
        "email": email, "password": "testpass123", "name": "TEST User", "phone": "+639171234567"
    })
    assert r.status_code == 200, r.text
    return {"token": r.json()["access_token"], "user": r.json()["user"], "email": email}
