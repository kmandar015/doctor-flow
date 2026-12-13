# WhatsApp Setup Guide (Meta WhatsApp Cloud API)

DoctorFlow sends patients **notifications only**. Patients don't book or chat on WhatsApp.

| When | What the patient gets | Template |
|---|---|---|
| The doctor adds a new patient (or books one whose number is new) | "Hi Aarav, you are now registered as a patient at Meera Care Clinic. …" | `patient_registered` |
| The doctor books an appointment or sets a follow-up | "…your follow-up visit with Dr. Meera Shah is scheduled for Tue, 15 Dec at 4:30 pm…" | `visit_scheduled` |
| The doctor changes the date or time | "…has been moved to …" | `visit_rescheduled` |
| The doctor cancels it | "…has been cancelled…" | `visit_cancelled` |
| The day before, sent by the reminder job | "Reminder: … is tomorrow, …" | `visit_reminder` |
| The patient writes to the number | One auto-reply a day: "This number only sends appointment updates … please call <clinic phone>." | free text |

**Several doctors, one number.** Every doctor's patients get messages from the same WhatsApp number, with the doctor and clinic named in each message. When a patient replies, the reply is saved under the doctor who last messaged them (or who registered them), and the auto-reply gives that doctor's phone. `WHATSAPP_DOCTOR_ID` only catches replies from numbers no doctor knows. Because the number serves many clinics, give it your own business's display name (for example "DoctorFlow"), not a clinic's.

Until this is set up, the app runs in **demo mode** (`WHATSAPP_PROVIDER=simulated`). Nothing is sent, and each message is saved and shown on the patient's page marked "demo".

---

## Why templates

WhatsApp only lets a business send **free text within 24 hours of the patient's last message**. Our patients never write first, so every message must be a **template that Meta has approved**. The texts live in [`src/lib/whatsapp/templates.ts`](../src/lib/whatsapp/templates.ts). The names and bodies in Meta must match that file exactly.

## 1. Create the Meta app (about 15 minutes)

1. Go to <https://developers.facebook.com/apps> → **Create app**.
2. Choose the **Connect on WhatsApp** use case (older screens: type **Business**, then **WhatsApp → Set up**).
3. Meta creates a test WhatsApp Business Account and a **test phone number**.
4. **WhatsApp → API Setup → To → Manage phone number list**: add up to 5 phones for testing. Each gets a code on WhatsApp.

## 2. Create the 5 templates

In **WhatsApp Manager → Message templates → Create template**, create each template with:
- category **Utility**
- language **English** (or the one in `WHATSAPP_TEMPLATE_LANGUAGE`)
- the body below, copied exactly

When Meta asks for samples, use the example values given with each template.

| Name | Body | Sample values |
|---|---|---|
| `patient_registered` | `Hi {{1}}, you are now registered as a patient at {{2}}. Your appointment and follow-up updates will be sent to this number.` | Aarav · Meera Care Clinic |
| `visit_scheduled` | `Hi {{1}}, your {{2}} with {{3}} is scheduled for {{4}} at {{5}}. Please arrive 10 minutes early.` | Aarav · follow-up visit · Dr. Meera Shah, Meera Care Clinic · Tue, 15 Dec · 4:30 pm |
| `visit_rescheduled` | `Hi {{1}}, your {{2}} with {{3}} has been moved to {{4}} at {{5}}. Please arrive 10 minutes early, and contact the clinic if the new time does not suit you.` | Aarav · appointment · Dr. Meera Shah, Meera Care Clinic · Wed, 16 Dec · 11:00 am |
| `visit_cancelled` | `Hi {{1}}, your {{2}} with {{3}} on {{4}} at {{5}} has been cancelled. Please contact the clinic if you need a new time.` | Aarav · appointment · Dr. Meera Shah, Meera Care Clinic · Tue, 15 Dec · 4:30 pm |
| `visit_reminder` | `Reminder: Hi {{1}}, your {{2}} with {{3}} is tomorrow, {{4}} at {{5}}. Please arrive 10 minutes early and bring any previous prescriptions or reports.` | Aarav · follow-up visit · Dr. Meera Shah, Meera Care Clinic · Tue, 15 Dec · 4:30 pm |

Approval usually takes minutes to a few hours. Until a template is approved, sends that use it show as **not delivered** on the patient's page, with Meta's reason when you hover.

> The test number can also use Meta's built-in `hello_world` template. Ours still need approval, even on the test number.

## 3. Copy the IDs and secrets

| Value | Where | Environment variable |
|---|---|---|
| Phone number ID | WhatsApp → API Setup | `WHATSAPP_PHONE_NUMBER_ID` |
| Number as patients see it | WhatsApp → API Setup | `NEXT_PUBLIC_WHATSAPP_NUMBER` |
| App secret | App settings → Basic → App secret | `WHATSAPP_APP_SECRET` |
| Access token | see below | `WHATSAPP_ACCESS_TOKEN` |
| Verify token | any long string you make up | `WHATSAPP_VERIFY_TOKEN` |

**Access token.** The token on the API Setup page **expires after 24 hours**. For production, make a permanent one:

1. <https://business.facebook.com/settings> → **Users → System users** → **Add** (role Admin).
2. **Assign assets**: the app and the WhatsApp account, both with full control.
3. **Generate new token** for the app:
   - expiry **Never**
   - permissions `whatsapp_business_messaging` and `whatsapp_business_management`

Then set `WHATSAPP_PROVIDER=meta` and restart the app. **My account** should say "Sending from …".

## 4. Connect the webhook

The webhook is not needed to send messages. It brings back two things:
- **delivery ticks**: sent, delivered, read and not delivered show on each message
- **patient replies**: each one is saved, and the patient gets the auto-reply

1. Meta app → **WhatsApp → Configuration → Webhook → Edit**.
2. Callback URL: `https://<your-domain>/api/whatsapp/webhook`. On a laptop, use `cloudflared tunnel --url http://localhost:3000` to get a temporary address.
3. Verify token: the same value as `WHATSAPP_VERIFY_TOKEN`.
4. **Verify and save**, then subscribe to the **messages** field.
5. If messages only appear in Meta's "Test webhooks" view, the app is not subscribed to the WhatsApp account. Fix it once with:
   `POST https://graph.facebook.com/v23.0/<WABA_ID>/subscribed_apps` and the access token.

In production, requests without a valid `X-Hub-Signature-256` are refused. `WHATSAPP_APP_SECRET` is required there.

## 5. Try it

1. Add a patient using a phone number from step 1. It should get the welcome message.
2. Set a follow-up for that patient. It should get the "scheduled" message.

Both messages show on the patient's page, with their delivery status.

---

## Going live with the clinic's own number

1. Verify the business in Meta Business Manager (business documents).
2. Add the clinic's number to the WhatsApp account. It must **not** be active on the normal WhatsApp app, or it has to be moved off it first.
3. Get the display name approved and add a payment method.
4. Create the 5 templates on that account. Templates belong to the WhatsApp account, not to the number.
5. Change `WHATSAPP_PHONE_NUMBER_ID` and `NEXT_PUBLIC_WHATSAPP_NUMBER`. Nothing else changes.

**Cost:**
- Meta charges per **utility template** message. In India this is a fraction of a rupee each.
- The auto-reply is free, because it answers the patient's own message.
- Check Meta's current "WhatsApp Business Platform pricing" before quoting a clinic.

## Without Meta directly

Any official **WhatsApp Business Solution Provider (BSP)** sends the same approved templates through a simpler dashboard and INR billing. Examples: Interakt, AiSensy, WATI, Gupshup, MSG91, Twilio.

They usually charge a platform fee on top of Meta's rate. Switching means rewriting `callMeta()` in [`src/lib/whatsapp/client.ts`](../src/lib/whatsapp/client.ts) for the provider's send-template API. The rest of the app stays the same.

Avoid unofficial "WhatsApp Web" libraries (Baileys, whatsapp-web.js). They break WhatsApp's terms, and the clinic's number can be banned.
