# MSME Credit Scoring Platform — REST API Documentation

Base URL (local): `http://localhost:5000/api`

All protected endpoints require a verified Firebase ID Token in the request header:
```http
Authorization: Bearer <FIREBASE_ID_TOKEN>
```
The backend extracts `uid` and `role` strictly from the verified token and server-side records—never from client-supplied user IDs.

## Public
- `GET /api/health` — Returns backend status, Firebase Admin connection mode, and Python ML service health.

## Authentication & User Settings
- `GET /api/auth/me` — Verifies token, ensures user document exists, returns user profile, role, business name, and unread notification count.
- `POST /api/auth/register-profile` — Saves user profile (`fullName`, `phone`, `role` in `msme|lender`) and generates a welcome notification.
- `PUT /api/auth/settings` — Updates user `fullName`, `phone`, and notification `preferences`.

## Business Profile
- `GET /api/business` — Retrieves the authenticated user's MSME business profile.
- `POST /api/business` & `PUT /api/business` — Creates or updates the authenticated user's business profile (`businessName`, `ownerName`, `registrationNumber`, `businessType`, `industry`, `address`, `state`, `city`, `establishmentYear`, `employeeCount`, `phone`, `businessEmail`) and computes `profileCompletion`.

## Financial Records & Credit Assessments
- `GET /api/financial` — Lists financial submissions owned by the authenticated user.
- `POST /api/financial` — Validates and stores a financial record.
- `PUT /api/financial/:recordId` — Updates an owned financial record (403 if owned by another user).
- `POST /api/credit/calculate` — Stateless preview calculation returning rule-based `scoring`, `mlPrediction`, and `recommendations`.
- `POST /api/assessments` — Validates financials, saves `financial_records`, executes the weighted `300–900` scoring engine, calls the Python FastAPI `/predict` service, persists `credit_assessments`, `credit_scores`, `recommendations`, and triggers notifications.
- `GET /api/credit/latest?assessmentId=...` — Retrieves the latest (or specified) assessment breakdown and recommendations.
- `GET /api/dashboard` — Aggregated dashboard payload (business, latest score, score delta, financial overview, score history, recommendations, notifications).

## Analytics, Recommendations & History
- `GET /api/analytics?range=all|1y|6m|30d` — Returns chronological financial trends, credit score trajectory, factor breakdown, and risk distribution.
- `GET /api/recommendations` — Returns personalized, indicator-linked recommendations for the latest assessment.
- `GET /api/history` — Lists past assessments for the authenticated user.
- `GET /api/history/:assessmentId` — Retrieves full details of an owned assessment (403 if not owner/admin).
- `GET /api/history/compare?leftId=...&rightId=...` — Compares two owned assessments side-by-side.

## Notifications
- `GET /api/notifications` — Lists notifications and `unreadCount`.
- `POST /api/notifications` — Creates a notification for the authenticated user.
- `PATCH /api/notifications/:id/read` — Marks a single notification as read.
- `PATCH /api/notifications/read-all` — Marks all notifications for the user as read.

## Admin Console (Requires `admin` role / custom claim)
- `GET /api/admin/stats` — Platform totals (users, businesses, assessments, average score), risk distribution, recent assessments, and activity stream.
- `GET /api/admin/users` — Lists all registered users with business and assessment counts.
- `PATCH /api/admin/users/:uid/role` — Updates user role (`msme|lender|admin`) and syncs Firebase custom claims.
- `GET /api/admin/assessments` — Monitors all platform assessments.
