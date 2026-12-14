# DoctorFlow — Project Walkthrough

A learner's guide to what DoctorFlow does, how the code is put together, and the concepts behind it. The diagrams are written in Mermaid, so GitHub and VS Code (with a Mermaid preview extension) draw them.

---

## 1. What DoctorFlow is for

DoctorFlow is a dashboard for a small clinic.

- **Doctor:** signs in, registers patients, books appointments and follow-ups, and sees today's schedule.
- **Patient:** never logs in. They only get **WhatsApp messages**: "you're registered", "your visit is booked / moved / cancelled", and a reminder the day before.

**What we did, in order:**

| Step | Why |
|---|---|
| Cut to a **doctor-only v1** | Ship something small and sellable first. Patient features moved to `docs/V2_Feature_Backlog.md`. |
| **SQLite → PostgreSQL** | Postgres is hosted for you (Neon), handles many users, and has backups. |
| **Side panels → modals** | One shared `Modal` component, so every popup behaves the same. |
| **Reply routing** | One WhatsApp number serves many doctors, so a reply must reach the patient's own doctor. |
| **Templates submitted to Meta** | WhatsApp only lets businesses message first with approved templates. |
| **Deployed to Vercel + Neon** | So it runs on the internet, not just on your laptop. |
| **Date of birth instead of age** | Store the real birth date and work out the age from it. |
| **RTK Query + skeletons** | One place for all API calls, automatic caching and refreshing, and loading screens shaped like the real content. |

### Architecture

```mermaid
flowchart LR
  Browser["Doctor's browser<br/>(React + RTK Query)"]
  subgraph Vercel["Next.js app on Vercel"]
    MW["Middleware<br/>session check"]
    Pages["Pages + API routes<br/>src/app"]
    Lib["Shared logic<br/>src/lib"]
    MW --> Pages --> Lib
  end
  DB[("Neon Postgres")]
  Cron["Vercel cron<br/>10:00 IST"]
  Meta["Meta WhatsApp<br/>Cloud API"]
  Phone["Patient's phone"]

  Browser <--> MW
  Lib <--> DB
  Cron --> Pages
  Lib -- templates --> Meta
  Meta -- webhook --> Pages
  Meta <--> Phone
```

---

## 2. The framework: Next.js App Router

Next.js is **React plus a server**: one project holds both the screens and the backend.

**The folder is the URL.** `src/app/patients/page.tsx` is the `/patients` page, and `src/app/api/patients/route.ts` is the `/api/patients` endpoint.

**Two kinds of components:**

- **Server components** (the default, like `dashboard/page.tsx`)
  - They run on the server and can query the database directly.
  - They send finished HTML to the browser, and their code never reaches it, so secrets stay safe.
  - `Promise.all` runs the dashboard's 5 queries at the same time instead of one after another.
- **Client components** (files starting with `"use client"`)
  - They run in the browser and handle clicks, typing and `useState`.
  - They can't touch the database. They call the API through RTK Query hooks.

**DoctorFlow loads data in two ways:**

| Loaded on the server | Loaded in the browser (RTK Query) |
|---|---|
| Dashboard, calendar, patient record page | Patients list, follow-ups list, every modal |
| Refreshed with `router.refresh()` | Refreshed automatically by cache tags |

The patients page shows the difference. `patients/page.tsx` is only a heading plus `<PatientsClient />`, so the page appears at once and the list loads inside it.

**Route handlers** (`route.ts`) are your REST API. Each one exports functions named after HTTP methods (`GET`, `POST`, `PATCH`, `DELETE`).

**Middleware** (`src/middleware.ts`) runs before every request and works like a guard at the door:

```ts
const doctorId = token ? await verifySessionToken(token) : null;
if (isPublic || doctorId) return NextResponse.next();   // let it through
if (pathname.startsWith("/api/")) return 401;           // APIs get an error
return redirect("/login");                              // pages go to login
```

Two routes are public, but each checks a secret of its own:

- the WhatsApp webhook, which checks Meta's signature
- the cron route, which checks `CRON_SECRET`

---

## 3. RTK Query

### The problem it solves

Before, each component wrote its own `fetch()`, kept its own `loading` and `error` state, and refetched lists by hand after a change. That meant a lot of repeated code, and it was easy to forget a refresh: you'd book a patient, and the patients list would still show the old visit count.

**Redux Toolkit (RTK)** is a library for app-wide state. **RTK Query** is the part of it built for server data. You describe your API once, and it generates React hooks that handle fetching, caching, loading flags, errors and refreshing for you.

```mermaid
flowchart TB
  PL["Patients list<br/>useGetPatientsQuery(search)"]
  NB["New booking modal<br/>useCreateAppointmentMutation"]
  Cache["RTK Query cache (Redux store)<br/>results labelled by tag"]
  FBQ["fetchBaseQuery<br/>fetch() to /api/*"]
  API["API routes + Postgres<br/>(unchanged)"]

  PL -- "read: cache hit or miss" --> Cache
  NB -. "invalidates Patient LIST" .-> Cache
  Cache -- "on miss or stale" --> FBQ --> API
```

### The three files

**1. `src/lib/store/api.ts`: the API slice, where every endpoint is described once**

```ts
export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({ baseUrl: "/api" }),   // every call goes to /api/...
  tagTypes: ["Patient", "Appointment", "FollowUp", "Account"],
  refetchOnMountOrArgChange: true,
  endpoints: (build) => ({ ... }),
});
```

There are two kinds of endpoint:

- **Queries read data** (`build.query`). For example, `getPatients`, `getAppointment` and `getFollowUps`.
- **Mutations change data** (`build.mutation`). For example, `createAppointment`, `rescheduleAppointment` and `login`.

RTK names a hook after each endpoint: `getPatients` becomes `useGetPatientsQuery`, and `createAppointment` becomes `useCreateAppointmentMutation`.

**`transformResponse`** unwraps the reply. The API sends `{ patients: [...] }`, and the component just gets the array:

```ts
transformResponse: (res: { patients: PatientWithStats[] }) => res.patients,
```

**2. `src/lib/store/store.ts`: the Redux store, the box the cache lives in**

```ts
export function makeStore() {
  const store = configureStore({
    reducer: { [api.reducerPath]: api.reducer },                     // cache storage
    middleware: (getDefault) => getDefault().concat(api.middleware), // runs fetches, timers, refetches
  });
  setupListeners(store.dispatch);  // refetch when the tab regains focus or the network returns
  return store;
}
```

`useAppDispatch` and `useAppSelector` are the same Redux hooks with your types attached, so TypeScript knows the shape of your state.

**3. `src/app/components/StoreProvider.tsx`: plugs the store into React**

```tsx
"use client";
export function StoreProvider({ children }) {
  const [store] = useState(makeStore);   // created once per visitor
  return <Provider store={store}>{children}</Provider>;
}
```

`layout.tsx` wraps the whole app in `<StoreProvider>`, so any client component can use the hooks.

**Why `makeStore()` is a function and not one shared `const store`:** on a server, a module-level variable is shared by *every visitor*. One doctor could end up with another doctor's cached patients. Creating the store inside `useState` gives each browser tab its own store. This is a classic Next.js + Redux mistake that the code avoids.

### Using a query: the patients list

```tsx
const { data: patients, isFetching, isError } = useGetPatientsQuery(search);
const isLoading = isFetching && !patients;
...
{isLoading && <TableRowsSkeleton columns={COLUMNS} avatar />}
```

That's the whole data layer for the page. There's no `useEffect`, no `fetch` and no manual loading state.

- **The argument is the cache key.** `useGetPatientsQuery("ravi")` and `useGetPatientsQuery("")` are cached separately. If you search "ravi", clear it, then search "ravi" again, the second answer comes from the cache instantly.
- **`isLoading` vs `isFetching`:**
  - `isFetching` is true during *any* request, including background refreshes.
  - The code shows skeletons only when there's no data yet (`isFetching && !patients`). On a refresh, the old list stays on screen until the new one arrives. This pattern is called **stale-while-revalidate**: show what you have, then check for newer data.

### Using a mutation: the booking form

```tsx
const [createAppointment, { isLoading: isPending }] = useCreateAppointmentMutation();

createAppointment({ patient, walkIn, appointmentDate, ... })
  .unwrap()
  .then((appointment) => { showToast("Appointment booked."); router.refresh(); ... })
  .catch((error) => { setServerError(apiErrorMessage(error, "Could not create appointment...")); });
```

- **The mutation hook returns a pair:** the function to call, and its status (`isPending` disables the Book button).
- **`.unwrap()`** turns the result into a normal promise. It resolves with the data, or rejects with the error, so `.then` / `.catch` work as usual.
- **`apiErrorMessage`** pulls the server's own message out of the error (for example the 409 "time slot already booked" text), or uses the fallback text.
- **`router.refresh()`** is still needed, because the dashboard and calendar are server components and RTK's cache doesn't cover them.

### Tags: how lists refresh themselves (the key idea)

Each query **labels** its cached result, and each mutation says which labels it **makes stale**:

```ts
getPatients:       providesTags    → [{ type: "Patient", id: "LIST" }, { type: "Patient", id: "p1" }, ...]
createAppointment: invalidatesTags → [{ type: "Appointment", id: "LIST" }, { type: "Patient", id: "LIST" }]
```

Think of tags as sticky notes on cached data:

1. The patients list loads, and its cached result gets the note "Patient LIST".
2. You book an appointment. The booking can add a patient and changes their visit count, so it says "Patient LIST is out of date".
3. RTK finds every cached query with that note. If one is on screen, it refetches it automatically.

The two tag shapes do different jobs:

- **`id: "LIST"`** means "the whole list". Creating something new invalidates it.
- **`id: <record id>`** means "one record". `updateAppointmentStatus` invalidates `{ type: "Appointment", id }`, so an open appointment modal reloads, plus the LIST tags, so the lists update too.

This is **declarative** cache management: you say *what* depends on *what*, and RTK works out *when* to refetch.

### Clearing the cache on sign-in and sign-out (security)

```ts
dispatch(api.util.resetApiState());   // in LoginForm.tsx and AppHeader.tsx
```

The cache lives in the browser tab. Without this line, if doctor A signs out and doctor B signs in on the same computer, B could briefly see A's cached patient list. Wiping the cache at both moments prevents that. Remember this rule whenever cached data belongs to a user.

### Skeleton loading screens

There are two parts:

- **`loading.tsx` files** (`dashboard/`, `calendar/`, `patients/[id]/`, `account/`)
  - This is a Next.js convention. While a server component page is loading, Next shows `loading.tsx` automatically.
  - Under the hood it's a **React Suspense** boundary.
- **`Skeleton.tsx` components** (`TableRowsSkeleton`, `DetailModalSkeleton`, `CardSkeleton`, …)
  - Grey pulsing blocks shaped like the real content: `animate-pulse` plus `aria-hidden`.
  - Skeletons feel faster than a spinner and stop the layout from jumping when data arrives.
  - **`LoadingRegion`** wraps them with a label, so a screen reader hears "Loading patients" once instead of a pile of empty shapes. That's accessibility.

---

## 4. One booking, step by step

```mermaid
sequenceDiagram
  participant F as New Booking form
  participant R as RTK Query
  participant M as Middleware
  participant A as /api/appointments
  participant D as Postgres
  participant W as WhatsApp (Meta)

  F->>R: createAppointment(body)
  R->>M: POST /api/appointments
  M->>A: session cookie OK
  A->>A: validate again, doctorId from cookie
  A->>D: transaction: conflict check, find/create patient, insert
  D-->>A: appointment
  A->>W: visit_scheduled (+ patient_registered if new)
  W-->>A: sent or failed (logged, never throws)
  A-->>R: 201 Created
  R-->>F: unwrap() resolves → toast
  R->>R: invalidate Patient LIST, Appointment LIST → lists refetch
  F->>F: router.refresh() → server pages redraw
```

1. **The form** (`NewBookingDrawer.tsx`)
   - It checks fields in the browser for instant feedback: a name is present, the date of birth isn't in the future.
   - **Patient lookup:** as you type a phone number, a debounce timer waits a moment, then calls `findPatients(value, true)`. That's the *lazy* query `useLazyGetPatientsQuery`, which runs only when you call it rather than on render. The `true` means "use the cache if this search was already made".
   - It then calls `createAppointment(...)`. RTK's `fetchBaseQuery` sends `POST /api/appointments` with JSON.
2. **Middleware** checks the session cookie.
3. **The API route** checks everything again. **Never trust the browser:** anyone can send any data. It takes the doctor ID from the **cookie**, never from the body, so a doctor can't book into another clinic. That kind of attack is called **IDOR**.
4. **The database transaction** (`createAppointment` in `lib/database/appointments.ts`)

   ```ts
   return transaction(async (tx) => {
     if (await hasConflict(tx, doctorId, date, time)) throw new Error("CONFLICT");
     let patient = await getPatientByPhone(doctorId, phone, tx);
     if (!patient) patient = newPatient = await createPatient(...);
     await tx.query(`INSERT INTO appointments ... VALUES ($1, $2, ...)`, [...]);
   });
   ```

   - **Transaction:** the steps either all succeed or all are undone. You never get a patient saved without their appointment.
   - **`$1, $2` placeholders** (parameterised queries) send values separately from the SQL text, which makes **SQL injection** impossible. Never build SQL by joining strings.
   - **Errors as signals:** it throws `CONFLICT` or `PAST`, and the route turns them into friendly 409 / 400 messages.
5. **WhatsApp notify** sends the templates. **Notifications never throw:** a failure is logged in `whatsapp_messages` and the server logs, and the booking still succeeds.
6. **The 201 response comes back**, and then:
   - `.unwrap().then(...)` shows the toast.
   - `invalidatesTags` makes the patients list and appointment lists refetch.
   - `router.refresh()` redraws the server-rendered dashboard and calendar.

---

## 5. Auth and security

**Passwords** (`lib/auth/password.ts`)

- Passwords are never stored. The app stores a **scrypt hash with a random salt**: `scrypt$<salt>$<hash>`.
- **Hash:** one way only, so you can't get the password back from it.
- **Salt:** two doctors with the same password get different hashes.
- **scrypt:** deliberately slow, which makes guessing millions of passwords expensive.
- **`timingSafeEqual`:** compares in constant time, so an attacker learns nothing from how long the check takes.

**Sessions** (`lib/auth/session.ts`)

- After login, the browser gets a cookie `df_session` = `payload.signature`.
  - **Payload:** `{ sub: doctorId, exp: expiry }` (12 hours)
  - **Signature:** **HMAC-SHA256** of the payload, using `AUTH_SECRET`
- If someone edits the doctor ID in the cookie, the signature no longer matches, so it's rejected. Same idea as a JWT, written by hand.
- It uses **Web Crypto** (`crypto.subtle`), which runs in both middleware and normal server code.

**Defense in depth.** Middleware checks the cookie, *and* `getCurrentDoctorId()` checks it again before any data access.

**Login and logout are RTK mutations** (`useLoginMutation`, `useLogoutMutation`). The server sets and clears the cookie as before. A **per-visitor store** plus **`resetApiState()`** makes sure cached data never leaks between doctors.

**Secrets** (`AUTH_SECRET`, `CRON_SECRET`, the WhatsApp token) live only in `.env.local` locally and in Vercel's environment variables in production — never in git or chat. Production has its own freshly generated `AUTH_SECRET` and `CRON_SECRET`.

---

## 6. The database

```mermaid
erDiagram
  DOCTORS ||--o{ PATIENTS : has
  DOCTORS ||--o{ APPOINTMENTS : owns
  DOCTORS ||--o{ FOLLOW_UPS : owns
  DOCTORS ||--o{ WHATSAPP_MESSAGES : logs
  PATIENTS ||--o{ APPOINTMENTS : books
  PATIENTS ||--o{ FOLLOW_UPS : gets
  APPOINTMENTS |o--o{ FOLLOW_UPS : "leads to"
  PATIENTS |o--o{ WHATSAPP_MESSAGES : "sent/received"

  DOCTORS {
    text id PK
    text email
    text name
    text clinic_name
    text password_hash
  }
  PATIENTS {
    text id PK
    text doctor_id FK
    text name
    text phone "UNIQUE with doctor_id"
    date date_of_birth
    text gender
    timestamptz welcomed_at
  }
  APPOINTMENTS {
    text id PK
    text doctor_id FK
    text patient_id FK
    date appointment_date
    time appointment_time
    text status "CONFIRMED / COMPLETED / CANCELLED"
    timestamptz reminder_sent_at
  }
  FOLLOW_UPS {
    text id PK
    text doctor_id FK
    text patient_id FK
    text appointment_id FK
    date follow_up_date
    time follow_up_time
    text status "PENDING / COMPLETED / CANCELLED"
  }
  WHATSAPP_MESSAGES {
    text id PK
    text doctor_id FK
    text patient_id FK
    text phone
    text direction "IN / OUT"
    text kind
    text status "SENT / DELIVERED / READ / FAILED ..."
  }
```

**Tables:**

- **`doctors`** owns everything. Every table has a `doctor_id`, and every query filters by it. This is **multi-tenancy**: many clinics in one database, each seeing only its own data.
- **`patients`** has `UNIQUE (doctor_id, phone)`, so a doctor can't have the same phone twice. That's how New Booking finds existing patients.
- **`appointments` / `follow_ups`**
  - `status` is limited by a `CHECK` constraint.
  - `reminder_sent_at` makes sure each reminder is sent **only once** — **idempotency**.
- **`whatsapp_messages`** logs every message sent or received, with its delivery status.

**Concepts in `lib/database/db.ts`:**

- **Two drivers, one interface.** In production, `pg` connects to Neon. Locally, **PGlite** runs real Postgres inside Node (WebAssembly) in `data/pglite`, so you install nothing. Both return the same `{ query, transaction }` shape.
- **Connection pool.** Opening a connection is slow, so a pool keeps a few open and reuses them. On Vercel `DATABASE_POOL_SIZE=1`, because serverless starts many copies and each opening several connections would exhaust the database.
- **Schema on startup.** `CREATE TABLE IF NOT EXISTS ...` runs on first connect. **`pg_advisory_xact_lock`** makes several starting copies take turns.
- **Indexes** make lookups fast, e.g. `whatsapp_messages_sender_idx` for "who last messaged this phone?".
- **Singleton on `globalThis`:** stops hot reload in development from opening a new connection each time (PGlite allows only one).

---

## 7. WhatsApp

**Sending** (`lib/whatsapp/client.ts → callMeta`) is a plain HTTPS POST to Meta's Graph API, with the access token in the `Authorization: Bearer` header.

**Templates and the 24-hour window**

- A business may message someone first **only with a template Meta has approved**. Free text is allowed only within 24 hours after the patient writes.
- Our templates: `patient_registered`, `visit_scheduled`, `visit_rescheduled`, `visit_cancelled`, `visit_reminder` (all Utility).
- Lessons from review:
  - A "welcome" message was filed as **Marketing**, so it was reworded as a registration notice to stay **Utility**.
  - Two templates were rejected for "too many variables for its length", so more fixed words were added around the blanks.
- Until templates are approved, sends fail with error `132001`. That's logged, and bookings still work.

**Receiving: the webhook** (`api/whatsapp/webhook/route.ts`)

- Instead of polling Meta, **Meta calls your URL** whenever something happens.
- **GET** happens once, when the URL is saved in Meta: echo the challenge back if the verify token matches.
- **POST** arrives for each incoming message and status update. The `x-hub-signature-256` header is an HMAC of the body made with the **app secret**; fake calls fail with 401.
- Each incoming message is de-duplicated, matched to a doctor, logged, and answered with at most **one auto-reply per day**.

**Reply routing** (`doctorForIncoming`) — one sender number, many doctors:

1. the doctor who last messaged this phone
2. otherwise, the doctor who has this phone as a patient
3. otherwise, the fallback `WHATSAPP_DOCTOR_ID`

---

## 8. Daily reminders (cron)

- `vercel.json` has `"30 4 * * *"`: 04:30 UTC daily, 10:00 in India.
- Vercel calls `/api/cron/reminders` with `CRON_SECRET` as a Bearer token, compared with `timingSafeEqual`.
- `sendDueReminders` finds tomorrow's visits where `reminder_sent_at IS NULL`, sends `visit_reminder`, and marks them as sent. If cron fires twice, nobody gets two reminders.

---

## 9. Deployment

| Piece | Role |
|---|---|
| **GitHub** | Stores the code. |
| **Vercel** | Builds (`next build`) and runs the app as **serverless functions**. Region `bom1` = Mumbai. |
| **Neon** | Hosted Postgres, added through Vercel, so `DATABASE_URL` is filled in and kept hidden. |
| **Environment variables** | Same code, different behaviour: PGlite locally, Neon in production. |
| **Auto-deploy** | A push to `master` → Vercel builds → the site is live. The start of **CI/CD**. |

**Lessons learned:**

- The first deploy returned 404 everywhere because the project had no framework set. `"framework": "nextjs"` in `vercel.json` fixed it.
- `npm run build` and `npm run dev` both write to `.next`, so don't run them in the same folder at once.
- On PowerShell, run scripts with `node scripts/create-doctor.mjs ...` — `npm run x -- --flag` drops the `--`.

---

## 10. Concepts to study next

1. Server vs client components, and when to load data on which side
2. **RTK Query:** queries vs mutations, cache keys, `providesTags` / `invalidatesTags`, `unwrap()`, lazy queries
3. **Caching ideas:** stale-while-revalidate, cache invalidation, why per-user caches must be cleared
4. **React Suspense** and `loading.tsx`
5. **SQL basics:** joins, indexes, transactions, constraints
6. **HTTP:** methods, status codes (200, 201, 400, 401, 403, 404, 409, 500), headers, cookies
7. Hashing vs encryption vs signing (scrypt, HMAC)
8. Webhooks, idempotency, and handling secrets
9. Serverless, and why connection pools must be small

**Exercises:**

- Open `src/lib/store/api.ts` and, for each mutation, predict which lists refresh after it runs. Then check in the app. For example: after marking an appointment Completed, does the patients list's visit count update? Which tag causes that?
- Read `src/lib/database/appointments.ts` and `src/app/api/whatsapp/webhook/route.ts` top to bottom and explain each function to yourself.
