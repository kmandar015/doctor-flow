import "server-only";

import { toWhatsAppId } from "@/lib/phone";
import { getWhatsAppConfig } from "./config";
import { logMessage, type MessageKind } from "./messages";
import { renderTemplate, type TemplateName } from "./templates";

type SendOptions = {
  doctorId: string;
  kind: MessageKind;
  appointmentId?: string | null;
  followUpId?: string | null;
};

export type SendResult = { ok: boolean; status: "SENT" | "FAILED" | "SIMULATED"; error?: string };

async function callMeta(payload: Record<string, unknown>) {
  const config = getWhatsAppConfig();
  const response = await fetch(
    `https://graph.facebook.com/${config.apiVersion}/${config.phoneNumberId}/messages`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ messaging_product: "whatsapp", ...payload }),
      signal: AbortSignal.timeout(10_000),
    },
  );
  const data = (await response.json().catch(() => ({}))) as {
    messages?: Array<{ id: string }>;
    error?: { message?: string; code?: number };
  };
  return {
    ok: response.ok,
    id: data.messages?.[0]?.id ?? null,
    code: data.error?.code,
    error: data.error?.message ?? (response.ok ? undefined : `HTTP ${response.status}`),
  };
}

/** Sends, then records the result in the message log. Never throws. */
async function deliver(
  phone: string,
  body: string,
  payload: Record<string, unknown>,
  options: SendOptions,
): Promise<SendResult> {
  const base = { ...options, phone, direction: "OUT" as const, body };

  if (getWhatsAppConfig().mode === "simulated") {
    await logMessage({ ...base, status: "SIMULATED" });
    return { ok: true, status: "SIMULATED" };
  }

  let result: { ok: boolean; id?: string | null; code?: number; error?: string };
  try {
    result = await callMeta({ to: toWhatsAppId(phone), ...payload });
  } catch (error) {
    result = { ok: false, error: error instanceof Error ? error.message : "Unknown error" };
  }

  try {
    await logMessage({
      ...base,
      status: result.ok ? "SENT" : "FAILED",
      providerMessageId: result.id,
      error: result.error,
    });
  } catch (error) {
    console.error("Could not log WhatsApp message:", error);
  }
  if (!result.ok) {
    console.error("WhatsApp send failed:", result.code, result.error);
    return { ok: false, status: "FAILED", error: result.error };
  }
  return { ok: true, status: "SENT" };
}

/**
 * Sends an approved template (see templates.ts). Used for everything the
 * clinic starts: a failure is logged and never undoes the doctor's action.
 */
export function sendTemplate(phone: string, template: TemplateName, params: string[], options: SendOptions) {
  return deliver(
    phone,
    renderTemplate(template, params),
    {
      type: "template",
      template: {
        name: template,
        language: { code: getWhatsAppConfig().templateLanguage },
        components: [
          {
            type: "body",
            // Template values may not contain line breaks, tabs or 4+ spaces.
            parameters: params.map((text) => ({
              type: "text",
              text: text.replace(/\s+/g, " ").trim().slice(0, 200) || "-",
            })),
          },
        ],
      },
    },
    options,
  );
}

/** Free text. WhatsApp allows it only within 24 h of the patient's last message. */
export function sendText(phone: string, body: string, options: SendOptions) {
  return deliver(phone, body, { type: "text", text: { body, preview_url: false } }, options);
}
