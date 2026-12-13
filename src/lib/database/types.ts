/** Visits the doctor books start CONFIRMED. */
export const appointmentStatuses = ["CONFIRMED", "COMPLETED", "CANCELLED"] as const;
export type AppointmentStatus = (typeof appointmentStatuses)[number];

export const followUpStatuses = ["PENDING", "COMPLETED", "CANCELLED"] as const;
export type FollowUpStatus = (typeof followUpStatuses)[number];

export type Patient = {
  id: string;
  doctorId: string;
  name: string;
  phone: string;
  email: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Doctor = {
  id: string;
  name: string;
  email: string;
  phone: string;
  specialization: string;
  clinicName: string;
};

export type Appointment = {
  id: string;
  doctorId: string;
  patientId: string;
  appointmentDate: string;
  appointmentTime: string;
  reason: string | null;
  notes: string | null;
  status: AppointmentStatus;
  createdAt: string;
  updatedAt: string;
  patient: Patient;
};

export type FollowUp = {
  id: string;
  doctorId: string;
  patientId: string;
  appointmentId: string | null;
  followUpDate: string;
  followUpTime: string;
  reason: string | null;
  notes: string | null;
  status: FollowUpStatus;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
  patient?: Patient;
};
