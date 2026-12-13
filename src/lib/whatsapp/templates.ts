/**
 * The message templates the clinic sends. Patients never message first, so
 * WhatsApp only accepts pre-approved templates. Create each one in Meta
 * (WhatsApp Manager → Message templates), category **Utility**, with exactly
 * this name and body. See docs/WhatsApp_Setup_Guide.md.
 *
 * {{1}}, {{2}}, ... are filled in from `params`, in order.
 */
export const TEMPLATES = {
  // Worded as a registration notice: Meta files a plain "welcome" as Marketing.
  patient_registered: {
    body: "Hi {{1}}, you are now registered as a patient at {{2}}. Your appointment and follow-up updates will be sent to this number.",
    example: ["Aarav", "Meera Care Clinic"],
  },
  visit_scheduled: {
    body: "Hi {{1}}, your {{2}} with {{3}} is scheduled for {{4}} at {{5}}. Please arrive 10 minutes early.",
    example: ["Aarav", "follow-up visit", "Dr. Meera Shah, Meera Care Clinic", "Tue, 15 Dec", "4:30 pm"],
  },
  visit_rescheduled: {
    body: "Hi {{1}}, your {{2}} with {{3}} has been moved to {{4}} at {{5}}. Please arrive 10 minutes early, and contact the clinic if the new time does not suit you.",
    example: ["Aarav", "appointment", "Dr. Meera Shah, Meera Care Clinic", "Wed, 16 Dec", "11:00 am"],
  },
  visit_cancelled: {
    body: "Hi {{1}}, your {{2}} with {{3}} on {{4}} at {{5}} has been cancelled. Please contact the clinic if you need a new time.",
    example: ["Aarav", "appointment", "Dr. Meera Shah, Meera Care Clinic", "Tue, 15 Dec", "4:30 pm"],
  },
  visit_reminder: {
    body: "Reminder: Hi {{1}}, your {{2}} with {{3}} is tomorrow, {{4}} at {{5}}. Please arrive 10 minutes early and bring any previous prescriptions or reports.",
    example: ["Aarav", "follow-up visit", "Dr. Meera Shah, Meera Care Clinic", "Tue, 15 Dec", "4:30 pm"],
  },
} as const;

export type TemplateName = keyof typeof TEMPLATES;

/** The text the patient sees, for the message log. */
export function renderTemplate(name: TemplateName, params: string[]) {
  return TEMPLATES[name].body.replace(/\{\{(\d+)\}\}/g, (_, n: string) => params[Number(n) - 1] ?? "");
}
