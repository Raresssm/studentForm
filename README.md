# studentForm

Students fill in a form, get a PDF generated from it, sign it and download it. Administrators view and download the signed documents.

Built with React, NestJS, TypeORM and PostgreSQL.

## Features

- Student sign-in with a code sent to the `@student.unitbv.ro` address
- PDF generation from the form data (with Lorem Ipsum text)
- Signature drawn on screen or uploaded as PNG/JPEG
- PDF preview and download
- Admin panel: signed documents with student, course, date and signature
- Administrators sign in with a password, set through an emailed invitation link, with password recovery by email
- Super-admin: add and remove administrators
- Responsive layout

## Run locally

Requires Node.js 20+ and Docker.

```bash
docker compose up -d

cd backend
cp .env.example .env    # set JWT_SECRET and the SMTP_* values
npm install
npm run start:dev

# second terminal
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

Admin: open http://localhost:5173/admin and sign in with `admin@admin.ro` / `admin`.

## Structure

```
backend/    NestJS API (auth, students, documents, admin, users, mail, reset)
frontend/   React app (Vite)
api/        serverless entry point for Vercel
```

## Demo data

Added administrators are removed every 15 minutes and all documents every hour.

## Deployment

See [DEPLOY.md](DEPLOY.md).
