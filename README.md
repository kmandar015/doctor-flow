# DoctorFlow

A practice dashboard for one doctor or clinic. The doctor records patients, books appointments and sets follow-ups. Patients are kept informed on **WhatsApp** automatically:
- a registration message when they are added
- a message when a visit is booked, moved or cancelled
- a reminder the day before

Patients don't use a website or book on WhatsApp.

Next.js 15 (App Router) · PostgreSQL (`pg`; PGlite for local development) · Tailwind CSS.

Features removed from v1 are written up in [docs/V2_Feature_Backlog.md](docs/V2_Feature_Backlog.md):
- the WhatsApp booking bot
- accept/reject requests
- reports
- availability
- the WhatsApp inbox

## Run it

Requires **Node.js 22.13+**.

```powershell
npm install
Copy-Item .env.example .env.local   # then fill in AUTH_SECRET and DOCTORFLOW_DEMO_PASSWORD
npm run dev
```

Open <http://localhost:3000> and sign in as `meera.shah@doctorflow.test` with the password from `DOCTORFLOW_DEMO_PASSWORD`.

The local database is created in `data/pglite` with demo data on first start. No Postgres install is needed. Delete that folder to start fresh.

### Add a doctor login

Run this in PowerShell. On your machine, stop `npm run dev` first, because only one program can open `data/pglite` at a time. On a server, set `DATABASE_URL` first.

```powershell
$env:DOCTOR_PASSWORD = "choose-a-password"
node scripts/create-doctor.mjs --email doctor@example.com --name "Dr. Name" --clinic "Clinic Name" --phone "+91 98765 43210"
Remove-Item Env:DOCTOR_PASSWORD
```

If you run it again with an email that already exists, only that doctor's password changes. Passwords need at least 8 characters. Leave out `DOCTOR_PASSWORD` and a strong password is generated and printed once.

WhatsApp starts in **demo mode**: nothing is sent, and the messages appear on each patient's page. To send real messages, follow [docs/WhatsApp_Setup_Guide.md](docs/WhatsApp_Setup_Guide.md).

## Production

- Hosting, database choice and go-live checklist: [docs/Deployment_Plan.md](docs/Deployment_Plan.md)
- Create or reset a doctor login: set `DATABASE_URL`, then follow [Add a doctor login](#add-a-doctor-login).
- Day-before reminders: schedule `GET /api/cron/reminders` with `Authorization: Bearer <CRON_SECRET>`. It is safe to call hourly; each visit is reminded once, between 08:00 and 21:00.

## Docs

- [WhatsApp setup and message templates](docs/WhatsApp_Setup_Guide.md)
- [Deployment plan](docs/Deployment_Plan.md)
- [Demo script](docs/Demo_Script.md)
- [v2 feature backlog](docs/V2_Feature_Backlog.md)
- API collection: `docs/DoctorFlow.postman_collection.json`
- Daily reports, kept for history: `docs/day-3-changes.md` … `docs/Day9_Implementation_Report.md`

## Checks

```powershell
npx tsc --noEmit
npm run lint
npm run build
```
