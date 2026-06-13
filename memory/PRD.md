# Cebu Civic Connect — PRD

## Vision
A mobile civic reporting app for Cebuanos. Citizens snap geotagged photos of issues, and the right Philippine government department is auto-assigned based on category + location. Designed for trust, speed, and zero-friction reporting.

## Target users
- Citizens of Cebu, Philippines (no admin user role in the app).
- Government dept responses are tracked via status updates (demo: triggered from owner; in production restricted by role).

## Tech stack
- Frontend: Expo SDK 54 + expo-router + StyleSheet (no NativeWind). Bottom-tab nav.
- Backend: FastAPI + Motor (MongoDB). All routes under `/api`.
- Storage: MongoDB (reports, users, sessions, comments, notifications, departments).
- Auth: JWT email/password + Emergent Google session_token (unified `/api/auth/me`).
- Map: Leaflet via react-native-webview (OSM tiles).
- Images: base64 in MongoDB (per Emergent rule — URLs do not load in mobile preview).
- SMS: Twilio (MOCKED — logs only until `TWILIO_*` env vars are set).

## Core features (MVP)
- Splash + onboarding (Cebu skyline).
- Auth: email/password (register, login) AND Emergent Google one-tap.
- Tabs: Feed | Map | (FAB Submit) | My Reports | Profile.
- Feed: live stats (Total / Pending / In Progress / Resolved), sticky horizontal category chips, report cards with photo, status, dept, upvote count, comments count.
- Map: Leaflet WebView with color-coded markers (status), popup → opens report.
- Submit: photo (camera/gallery), auto-location with reverse geocode, 8 categories, anonymous toggle, auto-assigned department.
- Report Detail: hero image, status timeline (Pending → In Progress → Resolved), comments thread, upvote.
- My Reports: Active vs Resolved tabs.
- Profile: edit name + phone (for SMS), list of Cebu departments, sign out.
- Notifications: bell badge in feed header → in-app feed; owner gets a notification on status change + each new comment from someone else; SMS dispatched to phone if Twilio configured (else logged).
- Department auto-assignment: category → dept; barangay category → nearest seeded barangay (haversine).

## Seeded data
- 8 Cebu departments (LGU Cebu City, DPWH, MCWD, PNP, DENR-R7, 3 barangays).
- 5 sample reports across categories/status anchored to real Cebu coordinates.
- Demo user `demo@cebu.ph / demo1234`.

## Future / smart enhancements
- True role-based admin app for dept users.
- Top reporters leaderboard (gamification → more engagement).
- Resolution proof photo by dept on close.
- Push notifications (Emergent push) once deployed.
- Object Storage (S3) for images once user provides AWS keys.

## Known limitations
- SMS is MOCKED until user provides Twilio Account SID/Auth Token/From number.
- Status update endpoint is unrestricted for demo (any logged-in user can mark their own reports). Production should restrict to dept role.
