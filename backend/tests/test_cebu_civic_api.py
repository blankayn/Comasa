"""Cebu Civic Connect — backend API tests."""
import os
import uuid
import requests


# ---------------- Auth ----------------
class TestAuth:
    def test_register_returns_jwt_and_user(self, session, api_base):
        email = f"TEST_{uuid.uuid4().hex[:8]}@cebu.ph"
        r = session.post(f"{api_base}/auth/register", json={
            "email": email, "password": "secret123", "name": "Reg User"
        })
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["token_type"] == "bearer"
        assert isinstance(data["access_token"], str) and len(data["access_token"]) > 20
        assert data["user"]["email"] == email.lower()
        assert data["user"]["user_id"].startswith("u_")

    def test_register_duplicate_email_400(self, session, api_base):
        email = f"TEST_{uuid.uuid4().hex[:8]}@cebu.ph"
        p = {"email": email, "password": "secret123", "name": "Dup"}
        assert session.post(f"{api_base}/auth/register", json=p).status_code == 200
        r2 = session.post(f"{api_base}/auth/register", json=p)
        assert r2.status_code == 400

    def test_login_demo_seeded(self, session, api_base):
        r = session.post(f"{api_base}/auth/login", json={"email": "demo@cebu.ph", "password": "demo1234"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["user"]["email"] == "demo@cebu.ph"
        assert data["access_token"]

    def test_login_wrong_password_401(self, session, api_base):
        r = session.post(f"{api_base}/auth/login", json={"email": "demo@cebu.ph", "password": "wrongpw"})
        assert r.status_code == 401

    def test_me_with_token(self, session, api_base, demo_token):
        r = session.get(f"{api_base}/auth/me", headers={"Authorization": f"Bearer {demo_token}"})
        assert r.status_code == 200
        assert r.json()["email"] == "demo@cebu.ph"

    def test_me_without_token_401(self, api_base):
        r = requests.get(f"{api_base}/auth/me")
        assert r.status_code == 401

    def test_me_bad_token_401(self, session, api_base):
        r = session.get(f"{api_base}/auth/me", headers={"Authorization": "Bearer not.a.valid.jwt"})
        assert r.status_code == 401

    def test_patch_me_updates_name_phone(self, session, api_base, new_user_token):
        tok = new_user_token["token"]
        r = session.patch(
            f"{api_base}/auth/me",
            json={"name": "Updated Name", "phone": "+639179999999"},
            headers={"Authorization": f"Bearer {tok}"},
        )
        assert r.status_code == 200, r.text
        u = r.json()
        assert u["name"] == "Updated Name"
        assert u["phone"] == "+639179999999"

    def test_google_session_invalid(self, session, api_base):
        r = session.post(f"{api_base}/auth/google/session", json={"session_id": "totally-fake-session-xyz"})
        assert r.status_code in (401, 502), f"got {r.status_code}: {r.text}"


# ---------------- Departments ----------------
class TestDepartments:
    def test_list_seeded(self, session, api_base):
        r = session.get(f"{api_base}/departments")
        assert r.status_code == 200
        items = r.json()
        ids = {d["dept_id"] for d in items}
        required = {"lgu-cebu-city", "dpwh-cebu", "mcwd", "pnp-cebu", "denr-r7",
                    "brgy-lahug", "brgy-mabolo", "brgy-guadalupe"}
        assert required.issubset(ids), f"missing depts: {required - ids}"
        assert len(items) >= 8


# ---------------- Reports list / filters / map ----------------
class TestReportsRead:
    def test_list_default_returns_seed(self, session, api_base):
        r = session.get(f"{api_base}/reports")
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 5
        valid_status = {"pending", "in_progress", "resolved"}
        for it in items:
            assert it["status"] in valid_status
            assert it["department_id"]
            assert it["department_name"]
            # ensure _id leakage guard
            assert "_id" not in it

    def test_filter_category_road(self, session, api_base):
        r = session.get(f"{api_base}/reports", params={"category": "road"})
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        for it in items:
            assert it["category"] == "road"

    def test_map_payload_no_photo(self, session, api_base):
        r = session.get(f"{api_base}/reports/map")
        assert r.status_code == 200
        items = r.json()
        assert len(items) >= 1
        for it in items:
            assert "photo_base64" not in it
            assert "latitude" in it and "longitude" in it

    def test_get_report_404(self, session, api_base):
        r = session.get(f"{api_base}/reports/r_doesnotexist")
        assert r.status_code == 404


# ---------------- Stats ----------------
class TestStats:
    def test_stats_matches_counts(self, session, api_base):
        s = session.get(f"{api_base}/stats").json()
        items = session.get(f"{api_base}/reports", params={"limit": 500}).json()
        # totals at least match list length (list is capped at limit)
        assert s["total"] >= 5
        # sum equals total
        assert s["pending"] + s["in_progress"] + s["resolved"] == s["total"]
        # spot check vs items
        pending_items = sum(1 for it in items if it["status"] == "pending")
        # if items < total there could be a mismatch, but they should be present
        assert pending_items <= s["pending"] + 0  # sanity


# ---------------- Reports CRUD + flows ----------------
class TestReportsFlows:
    def test_create_report_auto_assigns_dept(self, session, api_base, demo_token):
        payload = {
            "title": "TEST_Broken streetlight Lahug",
            "description": "TEST seed: streetlight near IT park out for 2 nights",
            "category": "streetlight",
            "latitude": 10.3354, "longitude": 123.8946,
            "address": "TEST_Lahug, Cebu City",
            "is_anonymous": False,
        }
        r = session.post(f"{api_base}/reports", json=payload,
                         headers={"Authorization": f"Bearer {demo_token}"})
        assert r.status_code == 200, r.text
        rep = r.json()
        assert rep["status"] == "pending"
        assert rep["department_id"] == "lgu-cebu-city"
        assert rep["department_name"]
        assert isinstance(rep["status_history"], list) and len(rep["status_history"]) == 1
        assert rep["status_history"][0]["status"] == "pending"

        # in-app notification created for reporter
        n = session.get(f"{api_base}/notifications",
                        headers={"Authorization": f"Bearer {demo_token}"}).json()
        assert any(item.get("report_id") == rep["report_id"] for item in n["items"]), \
            "Expected notification for new report"

        return rep

    def test_create_report_barangay_nearest(self, session, api_base, demo_token):
        # noise -> barangay, near Mabolo coords (10.3231, 123.9085)
        payload = {
            "title": "TEST_Loud karaoke Mabolo",
            "description": "TEST seed loud noise mabolo area",
            "category": "noise",
            "latitude": 10.3231, "longitude": 123.9085,
            "is_anonymous": False,
        }
        r = session.post(f"{api_base}/reports", json=payload,
                         headers={"Authorization": f"Bearer {demo_token}"})
        assert r.status_code == 200, r.text
        assert r.json()["department_id"] == "brgy-mabolo"

    def test_upvote_toggles(self, session, api_base, demo_token, new_user_token):
        # create a report from new user
        tok2 = new_user_token["token"]
        rep = session.post(f"{api_base}/reports", json={
            "title": "TEST_Upvote target",
            "description": "TEST_upvote toggle target description",
            "category": "garbage",
            "latitude": 10.32, "longitude": 123.9,
        }, headers={"Authorization": f"Bearer {tok2}"}).json()
        rid = rep["report_id"]

        # demo user upvotes
        r1 = session.post(f"{api_base}/reports/{rid}/upvote",
                          headers={"Authorization": f"Bearer {demo_token}"})
        assert r1.status_code == 200
        assert r1.json()["has_upvoted"] is True
        assert r1.json()["upvote_count"] == 1

        # toggle off
        r2 = session.post(f"{api_base}/reports/{rid}/upvote",
                          headers={"Authorization": f"Bearer {demo_token}"})
        assert r2.json()["has_upvoted"] is False
        assert r2.json()["upvote_count"] == 0

    def test_comment_adds_and_increments(self, session, api_base, demo_token):
        rep = session.post(f"{api_base}/reports", json={
            "title": "TEST_Comments target",
            "description": "TEST_comment increment target",
            "category": "other",
            "latitude": 10.31, "longitude": 123.88,
        }, headers={"Authorization": f"Bearer {demo_token}"}).json()
        rid = rep["report_id"]
        c = session.post(f"{api_base}/reports/{rid}/comments", json={"text": "TEST_first comment"},
                         headers={"Authorization": f"Bearer {demo_token}"})
        assert c.status_code == 200, c.text
        assert c.json()["text"] == "TEST_first comment"
        fresh = session.get(f"{api_base}/reports/{rid}").json()
        assert fresh["comment_count"] == 1

    def test_status_update_appends_history_and_notifies(self, session, api_base, demo_token):
        rep = session.post(f"{api_base}/reports", json={
            "title": "TEST_Status update target",
            "description": "TEST_status update target description",
            "category": "road",
            "latitude": 10.33, "longitude": 123.89,
        }, headers={"Authorization": f"Bearer {demo_token}"}).json()
        rid = rep["report_id"]
        r = session.patch(f"{api_base}/reports/{rid}/status",
                          json={"status": "in_progress", "note": "TEST_started work"},
                          headers={"Authorization": f"Bearer {demo_token}"})
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["status"] == "in_progress"
        assert len(data["status_history"]) == 2
        assert data["status_history"][-1]["status"] == "in_progress"

        # notification for reporter
        n = session.get(f"{api_base}/notifications",
                        headers={"Authorization": f"Bearer {demo_token}"}).json()
        assert any(("in_progress" in (i.get("title", "").lower() + i.get("body", "").lower())) and i.get("report_id") == rid
                   for i in n["items"]), "Status notification not found"

    def test_anonymous_hides_reporter_in_public_but_visible_with_mine(self, session, api_base, new_user_token):
        tok = new_user_token["token"]
        rep = session.post(f"{api_base}/reports", json={
            "title": "TEST_Anon report",
            "description": "TEST_anonymous reporter hidden",
            "category": "crime",
            "latitude": 10.30, "longitude": 123.90,
            "is_anonymous": True,
        }, headers={"Authorization": f"Bearer {tok}"}).json()
        rid = rep["report_id"]

        # public payload (no auth) should hide reporter
        pub = session.get(f"{api_base}/reports/{rid}").json()
        assert pub["reporter_id"] is None
        assert pub["reporter_name"] == "Anonymous"
        assert pub["reporter_picture"] is None

        # mine=true should still show in list for reporter (reporter_id intentionally null in public payload,
        # but the list filter uses underlying reporter_id)
        mine = session.get(f"{api_base}/reports", params={"mine": "true"},
                           headers={"Authorization": f"Bearer {tok}"}).json()
        assert any(it["report_id"] == rid for it in mine), "Anonymous report should appear in mine=true"


# ---------------- Notifications ----------------
class TestNotifications:
    def test_list_and_read_all(self, session, api_base, demo_token):
        # ensure at least one notification exists
        session.post(f"{api_base}/reports", json={
            "title": "TEST_Notif trigger",
            "description": "TEST_notification trigger description",
            "category": "other",
            "latitude": 10.31, "longitude": 123.88,
        }, headers={"Authorization": f"Bearer {demo_token}"})

        n = session.get(f"{api_base}/notifications",
                        headers={"Authorization": f"Bearer {demo_token}"}).json()
        assert "items" in n and "unread" in n
        assert n["unread"] >= 1

        r = session.post(f"{api_base}/notifications/read-all",
                         headers={"Authorization": f"Bearer {demo_token}"})
        assert r.status_code == 200
        n2 = session.get(f"{api_base}/notifications",
                         headers={"Authorization": f"Bearer {demo_token}"}).json()
        assert n2["unread"] == 0


# ---------------- SMS dispatcher mocked ----------------
class TestSmsMocked:
    def test_sms_does_not_throw_when_phone_set_but_no_twilio_creds(self, session, api_base, new_user_token):
        """User has a phone, Twilio creds are blank -> send_sms should log and return False, not raise.
        We trigger notify_user via create_report and assert success path."""
        tok = new_user_token["token"]  # this user has phone +639171234567
        r = session.post(f"{api_base}/reports", json={
            "title": "TEST_SMS path",
            "description": "TEST_SMS mocked path triggers notify_user with phone",
            "category": "water",
            "latitude": 10.31, "longitude": 123.89,
        }, headers={"Authorization": f"Bearer {tok}"})
        assert r.status_code == 200, r.text
