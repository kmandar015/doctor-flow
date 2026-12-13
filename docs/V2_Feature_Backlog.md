# DoctorFlow v2 Feature Backlog

v1 is cut down to one job: **the doctor manages patients and visits, and patients get WhatsApp notifications.**
Patients can no longer book or chat with the clinic number.

Everything below was **built and working**, then removed from v1 to keep the product small.
The full code is still in git history. Last commit with all of it: **`fa9dfcb`** ("Log rejected WhatsApp webhook calls").

To look at or bring back a file:

```powershell
git show fa9dfcb:src/lib/whatsapp/bot.ts
git checkout fa9dfcb -- src/app/reports
```

> v1 moved the database from SQLite to PostgreSQL and made every DB function `async`.
> Old files use the synchronous SQLite API (`getDatabase().prepare(...).get()`), so port them
> to `query()` / `queryOne()` from `src/lib/database/db.ts` when you bring them back.

---

## 1. WhatsApp booking assistant (patient self-booking)

**What it did:** patients messaged the clinic number and a numbered-menu bot answered:

```
MENU ── 1 ──> (ASK_NAME) ──> PICK_DATE ──> PICK_TIME ──> ASK_REASON ──> request sent
     ── 2 ──> my upcoming appointments
     ── 3 ──> my pending follow-ups
     ── 4 ──> PICK_CANCEL ──> cancelled
     ── 5 ──> clinic timings
```

- "0", "menu" or "hi" went back to the menu. State was kept per phone in a `whatsapp_sessions` table and reset after 30 minutes.
- Bookings arrived as **PENDING** with source `WHATSAPP`.
- Dates and times came from the doctor's Availability (section 4).

**Code (at `fa9dfcb`):**

| File | Role |
|---|---|
| `src/lib/whatsapp/bot.ts` | Conversation steps |
| `src/app/api/whatsapp/webhook/route.ts` | Sent incoming messages to `handleIncomingMessage` |
| `whatsapp_sessions` table in `src/lib/database/db.ts` | Conversation state |

**Planned but never built:** a guided Q&A instead of the menu. On a greeting, ask name → age → sex → date → time, then reply "Request sent to the doctor". Returning patients would skip name, age and sex.

**To bring back:** restore `bot.ts`, re-add the `whatsapp_sessions` table, and call the bot from the webhook POST instead of the v1 auto-reply. You also need sections 2 and 4.

## 2. Booking requests inbox (accept / reject)

**What it did:** WhatsApp bookings waited as **PENDING**. The doctor accepted or rejected them, and the patient got a WhatsApp message either way.

**Code (at `fa9dfcb`):**

| File | Role |
|---|---|
| `src/app/bookings/` | Bookings page with the full list and filters |
| `src/app/dashboard/components/PendingRequests.tsx` | "Pending requests" card on the dashboard |
| `src/app/components/SourceBadge.tsx` | Green "WhatsApp" badge on bookings that came from the bot |
| `PENDING` / `REJECTED` statuses and `source` column | In `appointments`. `validTransitions` lives in `src/lib/database/appointments.ts` |
| `notifyAppointmentStatus()` | In `src/lib/whatsapp/notify.ts`: messages for confirmed, rejected, cancelled and completed |
| `AutoRefresh.tsx` | Refreshed the dashboard every few seconds so new requests showed up |

## 3. WhatsApp page (simulator and conversation inbox)

**What it did:**
- `/whatsapp` listed every conversation, newest first, with the full chat for each number.
- In `simulated` mode the doctor could act as a patient and chat with the bot, so demos worked without Meta.

**Code (at `fa9dfcb`):**

| File | Role |
|---|---|
| `src/app/whatsapp/` | Page and `WhatsAppClient.tsx` |
| `src/app/api/whatsapp/simulate/route.ts` | Plays a patient message through the bot |
| `src/app/api/whatsapp/messages/route.ts` | Messages for one phone number |
| `listConversations()` / `listMessagesForPhone()` | In `src/lib/whatsapp/messages.ts` |

**Kept in v1:** each patient's page still shows the messages sent to them, with delivery status.

## 4. Availability (working hours and slots)

**What it did:** the doctor set working days, start and end times, a break, and slot length. The app used these to:
- offer free slots in the bot and in the "New booking" drawer
- refuse bookings outside working hours (`PAST`, `NON_WORKING_DAY`, `OUTSIDE_HOURS`, `BREAK`)
- draw the slot grid on the Calendar

**Code (at `fa9dfcb`):**

| File | Role |
|---|---|
| `src/app/availability/` | Availability page |
| `src/app/api/availability/route.ts` | Read and save availability |
| `src/app/api/availability/slots/route.ts` | Free slots for a day |
| `src/lib/database/availability.ts` | Includes `checkSlot` and `getAvailableSlots` |
| `doctor_availability` table | Stored settings |

**v1 instead:** the doctor types any date and time. Only an exact double-booking is refused.

## 5. Reports

**What it did:** `/reports` had a date-range picker and showed:
- appointment totals by status
- new and returning patients
- follow-up completion rate
- daily trend charts

The dashboard also had a "This month" summary card.

**Code (at `fa9dfcb`):**

| File | Role |
|---|---|
| `src/app/reports/` | Page, including `ReportsClient.tsx` (charts drawn by hand, no chart library) |
| `src/app/api/reports/route.ts` | Report data |
| `src/lib/database/reports.ts` | Queries |
| `src/app/dashboard/components/ReportSummary.tsx` | Monthly card on the dashboard |

## 6. Smaller things removed

| Feature | Where (at `fa9dfcb`) |
|---|---|
| "Thank you for visiting" message when a visit was marked completed | `notifyAppointmentStatus()` |
| Warning about other bookings near a walk-in's time | `findNearbyAppointments()` in `appointments.ts`, plus `BookedView` in `NewBookingDrawer.tsx` |
| Reply-with-a-number hints in messages ("Reply *4* to cancel") | `notify.ts` |
| Every message sent as free text, falling back to one generic template outside the 24 h window | `client.ts`. v1 sends approved templates only (see `docs/WhatsApp_Setup_Guide.md`) |

---

## Roadmap ideas (not built yet)

1. **Admin panel** for the owner: create clinics and doctors, set logins, switch access on or off.
2. **One WhatsApp number per clinic**: store each clinic's `phone_number_id` and route the webhook by it. Today all doctors share one number, with the clinic named in each message; replies go to the doctor who last messaged that patient.
3. **Billing**: manual (UPI or bank transfer) first, Razorpay Subscriptions later.
4. **Meta Tech Provider and Embedded Signup**, so clinics connect their own WhatsApp number.
5. **Patient self-booking** again, with sections 1, 2 and 4 together, as a paid add-on.
