# Client Demo Script (about 10 minutes)

## Before the client arrives

1. **Fresh demo data:** stop the server, delete `data/pglite`, then start the server again. It reseeds with visits for today and the next few days.
2. Run `npm run build` and then `npm start` (faster than dev mode), and open <http://localhost:3000>.
   - In this mode the sign-in cookie is HTTPS-only.
   - Use `localhost` or an https tunnel address, not `http://192.168…` from another device.
3. Sign in as `meera.shah@doctorflow.test` with the password in `DOCTORFLOW_DEMO_PASSWORD`.
4. **Real WhatsApp:** you need three things (see `WhatsApp_Setup_Guide.md`):
   - the 5 templates approved
   - `WHATSAPP_PROVIDER=meta`
   - the client's phone added as a test number

   **Without Meta**, demo mode shows the exact same messages on the patient's page.

## The story

**1. The day at a glance (dashboard, 1 min).**
Show today's appointments, follow-ups due today and overdue, and upcoming visits.

**2. A new patient walks in (2 min).**
**Patients → Register patient**: enter the client's own phone number.
- Their phone gets "Hi …, you are now registered as a patient at Meera Care Clinic."
- Open the patient's page: the message is there with its delivery status (sent, delivered, read).

**3. The doctor sets a follow-up (2 min).**
On the patient's page, click **+ Add Follow-up** and pick a date and **time**.
- The phone gets "your follow-up visit … is scheduled for … at …".
- The patient doesn't need to do anything.

**4. Plans change (1 min).**
**Follow-ups** → open the follow-up → **Change date & time**. The patient is told the new time. **Cancel** sends a cancellation.

**5. Booking an appointment (2 min).**
Press **N** (or **New booking**), type the phone number, and pick **Later** with a date and time.
- A new number gets the welcome message first, then the booking.
- **Now (walk-in)** records a patient who is already at the desk. No booking message goes out for a walk-in.

**6. Reminders (1 min).**
Each morning the reminder job messages everyone with a visit tomorrow.

**7. If a patient replies (1 min).**
Reply "Hi" from the client's phone. They get one polite message once a day: "this number only sends updates, please call the clinic". Their message is saved on their page.

## Questions clients ask

- **Can patients book themselves?** Not in v1; it's planned for v2 (`V2_Feature_Backlog.md`).
- **What does WhatsApp cost?** Meta charges a small fee per template message. Replies to patients are free.
- **Where is the data?** In the clinic's Postgres database. You can choose an India region; see `Deployment_Plan.md`.
