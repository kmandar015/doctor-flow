import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import type {
  Appointment,
  AppointmentStatus,
  Doctor,
  FollowUp,
} from "@/lib/database/types";
import type { PatientWithStats } from "@/lib/database/patients";

export type FollowUpFilter = "today" | "upcoming" | "overdue" | "completed" | "all";

/** What the booking form sends to POST /api/appointments. */
export type NewAppointmentBody = {
  patient: {
    name: string;
    phone: string;
    email?: string;
    dateOfBirth?: string;
    gender?: string;
  };
  walkIn: boolean;
  appointmentDate?: string;
  appointmentTime?: string;
  reason?: string;
  notes?: string;
};

export type NewPatientBody = {
  firstName: string;
  lastName: string;
  phone: string;
  email?: string;
  dateOfBirth?: string;
  gender?: string;
  address?: string;
  notes?: string;
};

export type NewFollowUpBody = {
  patientId: string;
  appointmentId?: string;
  followUpDate: string;
  followUpTime: string;
  reason?: string;
  notes?: string;
};

export type FollowUpChange =
  | { status: "COMPLETED" | "CANCELLED" }
  | { followUpDate: string; followUpTime: string };

export type ProfileBody = Pick<
  Doctor,
  "name" | "phone" | "specialization" | "clinicName"
>;

/**
 * Every call the dashboard makes to its own API. Lists and records are cached
 * by tag, so a change made in one modal refreshes the lists that show it.
 */
export const api = createApi({
  reducerPath: "api",
  baseQuery: fetchBaseQuery({ baseUrl: "/api" }),
  tagTypes: ["Patient", "Appointment", "FollowUp", "Account"],
  // Show what is cached at once, and check for newer data in the background.
  refetchOnMountOrArgChange: true,
  endpoints: (build) => ({
    // ── Patients ──────────────────────────────────────────────────────────
    getPatients: build.query<PatientWithStats[], string>({
      query: (search) => ({
        url: "/patients",
        params: search.trim() ? { search: search.trim() } : undefined,
      }),
      transformResponse: (res: { patients: PatientWithStats[] }) => res.patients,
      providesTags: (patients = []) => [
        { type: "Patient", id: "LIST" },
        ...patients.map(({ id }) => ({ type: "Patient" as const, id })),
      ],
    }),
    getPatient: build.query<PatientWithStats, string>({
      query: (id) => `/patients/${id}`,
      transformResponse: (res: { patient: PatientWithStats }) => res.patient,
      providesTags: (_result, _error, id) => [{ type: "Patient", id }],
    }),
    createPatient: build.mutation<PatientWithStats, NewPatientBody>({
      query: (body) => ({ url: "/patients", method: "POST", body }),
      transformResponse: (res: { patient: PatientWithStats }) => res.patient,
      invalidatesTags: [{ type: "Patient", id: "LIST" }],
    }),
    updatePatientNotes: build.mutation<unknown, { id: string; notes: string }>({
      query: ({ id, notes }) => ({
        url: `/patients/${id}`,
        method: "PATCH",
        body: { notes },
      }),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Patient", id }],
    }),

    // ── Appointments ──────────────────────────────────────────────────────
    getAppointment: build.query<Appointment, string>({
      query: (id) => `/appointments/${id}`,
      transformResponse: (res: { appointment: Appointment }) => res.appointment,
      providesTags: (_result, _error, id) => [{ type: "Appointment", id }],
    }),
    createAppointment: build.mutation<
      Pick<Appointment, "appointmentDate" | "appointmentTime">,
      NewAppointmentBody
    >({
      query: (body) => ({ url: "/appointments", method: "POST", body }),
      transformResponse: (res: { appointment: Appointment }) => res.appointment,
      // A booking can add a patient and changes their visit count.
      invalidatesTags: [
        { type: "Appointment", id: "LIST" },
        { type: "Patient", id: "LIST" },
      ],
    }),
    updateAppointmentStatus: build.mutation<
      Appointment,
      { id: string; status: AppointmentStatus }
    >({
      query: ({ id, status }) => ({
        url: `/appointments/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      transformResponse: (res: { appointment: Appointment }) => res.appointment,
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Appointment", id },
        { type: "Appointment", id: "LIST" },
        { type: "Patient", id: "LIST" },
      ],
    }),
    rescheduleAppointment: build.mutation<
      Appointment,
      { id: string; appointmentDate: string; appointmentTime: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/appointments/${id}`,
        method: "PATCH",
        body,
      }),
      transformResponse: (res: { appointment: Appointment }) => res.appointment,
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Appointment", id },
        { type: "Appointment", id: "LIST" },
        { type: "Patient", id: "LIST" },
      ],
    }),

    // ── Follow-ups ────────────────────────────────────────────────────────
    getFollowUps: build.query<FollowUp[], FollowUpFilter>({
      query: (filter) => ({ url: "/follow-ups", params: { filter } }),
      transformResponse: (res: { followUps: FollowUp[] }) => res.followUps,
      providesTags: (followUps = []) => [
        { type: "FollowUp", id: "LIST" },
        ...followUps.map(({ id }) => ({ type: "FollowUp" as const, id })),
      ],
    }),
    getFollowUp: build.query<FollowUp, string>({
      query: (id) => `/follow-ups/${id}`,
      transformResponse: (res: { followUp: FollowUp }) => res.followUp,
      providesTags: (_result, _error, id) => [{ type: "FollowUp", id }],
    }),
    createFollowUp: build.mutation<FollowUp, NewFollowUpBody>({
      query: (body) => ({ url: "/follow-ups", method: "POST", body }),
      transformResponse: (res: { followUp: FollowUp }) => res.followUp,
      invalidatesTags: [{ type: "FollowUp", id: "LIST" }],
    }),
    updateFollowUp: build.mutation<FollowUp, { id: string; change: FollowUpChange }>({
      query: ({ id, change }) => ({
        url: `/follow-ups/${id}`,
        method: "PATCH",
        body: change,
      }),
      transformResponse: (res: { followUp: FollowUp }) => res.followUp,
      invalidatesTags: (_result, _error, { id }) => [
        { type: "FollowUp", id },
        { type: "FollowUp", id: "LIST" },
      ],
    }),

    // ── Account and session ───────────────────────────────────────────────
    updateAccount: build.mutation<Doctor, ProfileBody>({
      query: (body) => ({ url: "/account", method: "PATCH", body }),
      transformResponse: (res: { doctor: Doctor }) => res.doctor,
      invalidatesTags: ["Account"],
    }),
    login: build.mutation<unknown, { email: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    logout: build.mutation<unknown, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
    }),
  }),
});

export const {
  useGetPatientsQuery,
  useLazyGetPatientsQuery,
  useGetPatientQuery,
  useCreatePatientMutation,
  useUpdatePatientNotesMutation,
  useGetAppointmentQuery,
  useCreateAppointmentMutation,
  useUpdateAppointmentStatusMutation,
  useRescheduleAppointmentMutation,
  useGetFollowUpsQuery,
  useGetFollowUpQuery,
  useCreateFollowUpMutation,
  useUpdateFollowUpMutation,
  useUpdateAccountMutation,
  useLoginMutation,
  useLogoutMutation,
} = api;

/**
 * The message to show for a failed call: the API's own `error` text when it
 * sent one, otherwise the fallback.
 */
export function apiErrorMessage(error: unknown, fallback: string): string {
  if (error && typeof error === "object" && "data" in error) {
    const data = (error as { data?: unknown }).data;
    if (
      data &&
      typeof data === "object" &&
      "error" in data &&
      typeof (data as { error: unknown }).error === "string"
    ) {
      return (data as { error: string }).error;
    }
  }
  return fallback;
}

/** The HTTP status of a failed call, when the server answered. */
export function apiErrorStatus(error: unknown): number | null {
  if (error && typeof error === "object" && "status" in error) {
    const status = (error as { status: unknown }).status;
    return typeof status === "number" ? status : null;
  }
  return null;
}
