# Hosting on Vercel (free)

The whole app runs as **one Vercel project**: the React site plus the NestJS API as a single serverless function (`api/index.js`), on one address. You need four free accounts:

| Service | Used for | Free plan |
| --- | --- | --- |
| **GitHub** | Holds the code; Vercel deploys from it | Free |
| **Neon** | PostgreSQL database | Free, no credit card |
| **Brevo** | Sends the emails (codes and invitations) | Free, a few hundred emails a day |
| **Vercel** | Runs the site and the API | Hobby plan, free |

Why Brevo and not Gmail: hosting platforms block the SMTP ports that Gmail sending uses. Brevo sends over HTTPS, which isn't blocked. Locally, Gmail keeps working as before.

Total time: about 30 minutes.

---

## Step 1 — Put the code on GitHub

1. Create an account at [github.com](https://github.com) if you don't have one.
2. Click **New repository**. Name it e.g. `studentForm`, set it to **Private** or Public, and **don't** add a README (the project has one). Click **Create repository**.
3. In a terminal, in the project folder (`~/Projects/studentForm`):

   ```bash
   git init
   git add .
   git commit -m "studentForm"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/studentForm.git
   git push -u origin main
   ```

4. Check on GitHub that **`backend/.env` is not there**. It holds your passwords and is excluded by `.gitignore`; if you ever see it online, change the Gmail app password immediately.

---

## Step 2 — Create the database on Neon

1. Sign up at [neon.com](https://neon.com) (GitHub login works).
2. Create a project: any name, region **Europe (Frankfurt)** (closest to Romania), Postgres version as offered.
3. On the project dashboard click **Connect**. Turn on **Connection pooling**, and copy the connection string. It looks like:

   ```
   postgresql://neondb_owner:abc123@ep-cool-name-pooler.eu-central-1.aws.neon.tech/neondb?sslmode=require
   ```

4. Keep it for step 4 (it's the `DATABASE_URL`). The tables are created automatically on the first request.

---

## Step 3 — Set up email on Brevo

1. Sign up at [brevo.com](https://www.brevo.com) (free plan).
2. **Verify the sender address.** Go to **Settings → Senders, domains & dedicated IPs → Senders → Add a sender**. Name: `Declaratii Studenti`, email: your Gmail address (e.g. `nu.sunt.spam.jur@gmail.com`). Brevo emails that address a confirmation link; click it.
3. **Create an API key.** Go to **Settings → SMTP & API → API keys → Generate a new API key**. Name it `vercel`, copy the key (starts with `xkeysib-`). It's shown only once.
4. If Brevo asks you to activate your account for transactional emails (it sometimes asks a few questions about what you send), complete that; codes won't send until it's done.

---

## Step 4 — Deploy on Vercel

1. Sign up at [vercel.com](https://vercel.com) with your GitHub account.
2. Click **Add New → Project**, pick the `studentForm` repository, click **Import**.
3. Leave **Root Directory** as `./` and **Framework Preset** as **Other**. The build settings come from `vercel.json`; don't change them.
4. Open **Environment Variables** and add these (name → value):

   | Name | Value |
   | --- | --- |
   | `DATABASE_URL` | the Neon connection string from step 2 |
   | `JWT_SECRET` | a long random string; make one with `openssl rand -hex 32` in a terminal |
   | `BREVO_API_KEY` | the Brevo key from step 3 |
   | `MAIL_FROM` | `Declaratii Studenti <nu.sunt.spam.jur@gmail.com>` (the address you verified in Brevo) |
   | `SUPERADMIN_EMAIL` | `admin@unitbv.ro` |
   | `SUPERADMIN_PASSWORD` | `admin` (or something else) |
   | `STUDENT_EMAIL_DOMAIN` | `student.unitbv.ro` |

5. Click **Deploy**. The first build takes 2–3 minutes.
6. When it's done, Vercel shows your address, e.g. `https://studentForm.vercel.app`. Copy it.
7. Add one more variable: **Settings → Environment Variables →** `FRONTEND_URL` = that address (no trailing slash). It's the link inside invitation emails. Then **Deployments → ⋯ on the latest → Redeploy** so it takes effect.

---

## Step 5 — Check that it works

Open your Vercel address:

1. **Admin:** click *Cont de administrator*, type `admin@unitbv.ro`, password `admin`. You should land on *Documente*.
2. **Student:** sign out, type your student email before `@student.unitbv.ro`, click *Trimite codul*. The code should arrive within a minute (check Spam the first time and mark it *Not spam*). Fill in the form, sign, download the PDF.
3. **Admin again:** the signed document appears in *Documente*.

The first request after a quiet period can take a few seconds while Vercel starts the function. That's normal.

**Resets** work on the clock: added admins are removed at :00, :15, :30 and :45, and all students and documents at every full hour. They run on the first request after those times, so there's nothing to schedule.

---

## Updating the site

Every `git push` to `main` deploys automatically:

```bash
git add .
git commit -m "What changed"
git push
```

---

## If something goes wrong

Open the project on Vercel → **Logs** (or **Deployments → the deployment → Functions**) to see the API's errors.

| Symptom | Likely cause |
| --- | --- |
| Build fails | Read the build log. `npm ci` fails if a `package-lock.json` is out of date: run `npm install` in `backend/` or `frontend/` locally and push. |
| Site loads, but every action shows an error | The API can't start. Check the logs: usually a missing or wrong `DATABASE_URL` or `JWT_SECRET`. |
| `Cannot find module …` in the logs | A file wasn't shipped with the function. Add its path to `includeFiles` in `vercel.json` and push. |
| "Emailul nu a putut fi trimis" | Wrong `BREVO_API_KEY`, the sender in `MAIL_FROM` isn't verified in Brevo, or the Brevo account isn't activated yet. The logs show Brevo's exact answer. |
| Code email never arrives | Check Spam. University mail filters new senders harshly; mark the first one as *Not spam*. |
| The invitation link points to localhost | `FRONTEND_URL` isn't set; see step 4.7. |

## Running locally (unchanged)

```bash
docker compose up -d
cd backend && npm run start:dev      # uses backend/.env (Gmail SMTP)
cd frontend && npm run dev           # http://localhost:5173
```
