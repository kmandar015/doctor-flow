# Deployment Plan

DoctorFlow v1 is a Next.js app with a PostgreSQL database. Three things need to run:

1. the web app
2. a Postgres database
3. a scheduler that calls `/api/cron/reminders` once a day (or hourly) for the day-before reminders

Prices and plans change, so check each provider's pricing page before you quote a clinic.

## Recommended setups

| | Option A: simplest, one bill | Option B: India region, least server work | Option C: budget |
|---|---|---|---|
| App | **Railway** service (Singapore) | **Vercel**, region `bom1` (Mumbai), set in `vercel.json` | **Render** web service (Singapore) |
| Database | **Railway Postgres** in the same project | **Supabase** Postgres, region Mumbai (`ap-south-1`) | **Neon** free tier, or Render Postgres |
| Reminders | Railway cron service, or cron-job.org | Built in: `vercel.json` already calls it daily at 10:00 IST | cron-job.org (free) |
| Rough cost | Hobby plan, about US $5/month plus usage | Vercel **Pro** (the free Hobby plan is for non-commercial use) plus Supabase Free, or Pro at about $25/month for daily backups | about $7/month, plus a database |
| Good for | First clinics, quick start | Health data kept in India, auto-scaling | Testing and demos |

**My pick for a first paying clinic:** Option A for speed, or Option B if keeping patient data in India matters (India's DPDP Act). Supabase and AWS both offer Mumbai.

Also workable:
- **DigitalOcean App Platform** with Managed Postgres (Bangalore region)
- **AWS Lightsail** (Mumbai)

These cost a little more, and you manage more of the setup yourself.

## Which database

v1 uses **PostgreSQL**. All SQL is plain Postgres in `src/lib/database/`, so any hosted Postgres works:

| Database | Why pick it |
|---|---|
| **Supabase** | Mumbai region, daily backups (paid plan), a table editor for support work, connection pooler for serverless. Free projects pause after a week without use, so production needs Pro. |
| **Neon** | Serverless Postgres with a generous free tier and instant branches for testing. Scales to zero. |
| **Railway Postgres** | Lives next to the app on Railway: one dashboard, one bill. |
| **AWS RDS / Aurora** (Mumbai) | When you need enterprise compliance and have the budget. |

Not recommended here:
- MongoDB: the data is relational (patients → visits → follow-ups).
- SQLite: the previous version. It needs a server with a persistent disk, and the backups are yours to manage.

## Step by step: Railway (Option A)

1. Push the repo to GitHub.
2. railway.com → **New project → Deploy from GitHub repo** → pick the repo.
3. In the project, **+ New → Database → PostgreSQL**.
4. On the app service, set **Variables**:
   - `DATABASE_URL` = `${{Postgres.DATABASE_URL}}` (Railway fills it in)
   - `AUTH_SECRET`: a new random value (`node -p "require('crypto').randomBytes(32).toString('base64url')"`)
   - `CRON_SECRET`: another random value
   - `NEXT_PUBLIC_CLINIC_TIME_ZONE=Asia/Kolkata`
   - WhatsApp values from [WhatsApp_Setup_Guide.md](WhatsApp_Setup_Guide.md)
   - `NIXPACKS_NODE_VERSION=22`: the app needs Node 22.13 or newer
5. Railway runs `npm run build` and `npm start`. On first start the app creates its tables.
6. **Settings → Networking → Generate domain**.
7. Create the doctor's login from your laptop, using the database's public URL from Railway:

   ```powershell
   $env:DATABASE_URL = "<public Postgres URL from Railway>"
   node scripts/create-doctor.mjs --email dr@clinic.in --name "Dr. Name" --clinic "Clinic Name" --phone "+91 98765 43210" --specialization "General Physician"
   ```

   It prints the doctor ID and a password. For the first doctor, set `WHATSAPP_DOCTOR_ID` to that ID: it receives replies from numbers no doctor knows. Later doctors need nothing extra, because all doctors share one WhatsApp number and each patient's reply goes to their own doctor. Run the same command again with only `--email` to reset a password.
8. Reminders: add a Railway **Cron** service (schedule `30 4 * * *`, which is 10:00 IST) that runs:

   ```bash
   curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://<app-domain>/api/cron/reminders
   ```

   Or use cron-job.org with the same URL and header.
9. In Meta, set the webhook to `https://<app-domain>/api/whatsapp/webhook`.

## Step by step: Vercel + Supabase (Option B)

1. Supabase → **New project**, region **Mumbai**. Then **Connect → Transaction pooler**: copy the URI (port 6543).
2. Vercel → **Import** the GitHub repo. Add these environment variables:
   - `DATABASE_URL`: the pooler URI from step 1
   - `DATABASE_POOL_SIZE=1`
   - `AUTH_SECRET` and `CRON_SECRET`
   - the WhatsApp values

   Vercel sends `CRON_SECRET` to the cron route automatically.
3. Deploy, then open the site once so the tables are created.
4. Run `npm run create-doctor` as in Railway step 7, using Supabase's **Session pooler** or direct URI.
5. Set the Meta webhook to `https://<project>.vercel.app/api/whatsapp/webhook`.

## Before go-live checklist

- [ ] `AUTH_SECRET`, `CRON_SECRET`, `WHATSAPP_APP_SECRET` set. Each is long and random.
- [ ] `SEED_DEMO_DATA` is **not** set on the clinic's site, so no demo patients.
- [ ] Doctor login created with `npm run create-doctor`, and `WHATSAPP_DOCTOR_ID` is set to an existing doctor (used for replies from unknown numbers).
- [ ] The 5 WhatsApp templates are **Approved** in Meta, with a permanent System User token.
- [ ] Webhook verified and subscribed to **messages**. Test: add yourself as a patient and receive the registration message.
- [ ] Reminder job scheduled. Test: call the URL with the bearer header and get `{"sent":…}`.
- [ ] Database backups turned on (Supabase Pro or Railway backups).
- [ ] Custom domain with HTTPS. Sign-in cookies are secure-only in production.

## Local development

`npm run dev` needs no database setup. Without `DATABASE_URL`, the app runs Postgres in-process (PGlite) and stores it in `./data/pglite` with demo data. Delete that folder to start fresh. To use a real Postgres locally, set `DATABASE_URL` in `.env.local`.
