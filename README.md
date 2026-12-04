# studentForm

A web application for student declarations. A student fills in a form, the application generates a PDF from it, the student signs the document and downloads it. Administrators review and download the signed documents.

Built with React, NestJS, TypeORM and PostgreSQL.

## Features

**Students**
- Sign in with a one-time code sent by email to their `@student.unitbv.ro` address
- Fill in the form: full name, email, course, notes (optional)
- Generate a PDF from the form data
- Sign by drawing on screen or by uploading a PNG/JPEG image
- Preview and download the signed PDF

**Administrators**
- List of signed documents with student name, course, generation date and signature
- Search and download of signed documents
- Password sign-in at `/admin`, with password setup by invitation link and recovery by email

**Owners**
- Everything an administrator can do
- Add, deactivate and remove administrators and other owners

The interface is responsive and works on phones.

## Roles

| Role | Access |
|---|---|
| Student | Own form and document |
| Admin | Signed documents |
| Owner | Signed documents and user management |

New administrators and owners receive an email with a link to set their password. The admin sign-in page is not linked from the student pages.

## Running locally

Requirements: Node.js 20 or newer, Docker.

```bash
docker compose up -d          # PostgreSQL on port 5432

cd backend
cp .env.example .env          # set JWT_SECRET and the SMTP_* values
npm install
npm run start:dev             # API on http://localhost:4000/api

cd ../frontend                # in a second terminal
npm install
npm run dev                   # app on http://localhost:5173
```

The database schema is created automatically on first start. API documentation (Swagger) is available locally at http://localhost:4000/api/docs.

Default owner account: open http://localhost:5173/admin and sign in with `admin@admin.ro` / `admin`.

## Configuration

Backend settings live in `backend/.env`; see `backend/.env.example` for every option.

| Variable | Purpose |
|---|---|
| `JWT_SECRET` | Signs session tokens. Use a long random value. |
| `FRONTEND_URL` | Address of the app, used in email links and for CORS |
| `DB_*` or `DATABASE_URL` | Local PostgreSQL, or a hosted connection string (SSL) |
| `SMTP_*` | Outgoing mail for local development (e.g. Gmail with an app password) |
| `BREVO_API_KEY` | Outgoing mail when hosted; replaces SMTP |
| `MAIL_FROM` | Sender name and address |
| `SUPERADMIN_EMAIL`, `SUPERADMIN_PASSWORD` | Default owner account |
| `STUDENT_EMAIL_DOMAIN` | Domain allowed for student sign-in |

## Project structure

```
backend/     NestJS API
  auth/        student codes, staff passwords, sessions, role guard
  students/    form submissions
  documents/   PDF generation and signing
  admin/       signed documents and user management endpoints
  users/       staff accounts and invitations
  mail/        email delivery (SMTP or Brevo)
  reset/       scheduled demo resets
frontend/    React app (Vite)
api/         serverless entry point for Vercel
```

## Demo resets

This is a public demo, so data is not kept:

- every 15 minutes, added administrators and owners are removed and the default owner is restored
- every hour, all students, documents and sign-in codes are removed

A timer under the header shows the time until the next reset.

## Deployment

The app runs on Vercel with a Neon database and Brevo for email, all on free plans. See [DEPLOY.md](DEPLOY.md) for step-by-step instructions.
