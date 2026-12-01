/** Labels for the email history (2026-12-01). Plain module — the client imports it. */
export const EMAIL_KIND_LABEL: Record<string, string> = {
  monthly_close: "Monthly report & invoice",
  monthly_close_test: "Test — monthly email",
  invoice_ready: "Invoice ready",
  settings_test: "Test — settings",
  other: "Other",
};

export type StoredAttachment = { fileName: string; contentType: string; size: number | null; key: string | null };

export function attachmentsOf(json: unknown): StoredAttachment[] {
  return Array.isArray(json) ? (json as StoredAttachment[]) : [];
}
