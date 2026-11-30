import { randomBytes } from "node:crypto";

/**
 * A complete email as raw MIME (2026-11-30, user-caught: attachments sent
 * through SES's "simple" content arrived empty or unopenable). Building the
 * message here means the attachment bytes are base64-encoded by us, exactly,
 * and the sender's display name ("FirsThing.earth") is set in the From line.
 */
export type MimeAttachment = { fileName: string; contentType: string; bytes: Uint8Array };

/** RFC 2047: a header value that may hold non-ASCII text. */
export function encodeHeader(value: string): string {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

/** Base64 wrapped at 76 characters, as MIME requires. */
export function base64Lines(bytes: Uint8Array | Buffer): string {
  return (Buffer.from(bytes).toString("base64").match(/.{1,76}/g) ?? []).join("\r\n");
}

export function formatFrom(name: string, address: string): string {
  const safe = name.replace(/["\\\r\n]/g, "");
  return /^[\x20-\x7e]*$/.test(safe) ? `"${safe}" <${address}>` : `${encodeHeader(safe)} <${address}>`;
}

export function buildMimeMessage(input: {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
  attachments?: MimeAttachment[];
}): Buffer {
  const mixed = `mixed_${randomBytes(12).toString("hex")}`;
  const alt = `alt_${randomBytes(12).toString("hex")}`;
  const lines: string[] = [
    `From: ${input.from}`,
    `To: ${input.to.join(", ")}`,
    `Subject: ${encodeHeader(input.subject)}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${mixed}"`,
    "",
    `--${mixed}`,
    `Content-Type: multipart/alternative; boundary="${alt}"`,
    "",
    `--${alt}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(Buffer.from(input.text, "utf8")),
    `--${alt}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(Buffer.from(input.html, "utf8")),
    `--${alt}--`,
  ];
  for (const a of input.attachments ?? []) {
    const name = a.fileName.replace(/["\\\r\n]/g, "");
    lines.push(
      `--${mixed}`,
      `Content-Type: ${a.contentType}; name="${encodeHeader(name)}"`,
      "Content-Transfer-Encoding: base64",
      `Content-Disposition: attachment; filename="${encodeHeader(name)}"`,
      "",
      base64Lines(a.bytes),
    );
  }
  lines.push(`--${mixed}--`, "");
  return Buffer.from(lines.join("\r\n"), "utf8");
}
