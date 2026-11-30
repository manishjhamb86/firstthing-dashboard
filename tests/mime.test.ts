import { describe, expect, it } from "vitest";
import { buildMimeMessage, formatFrom } from "@/lib/mime";

describe("raw MIME email (2026-11-30)", () => {
  it("carries an attachment's bytes exactly", () => {
    const pdf = new Uint8Array(5000).map((_, i) => (i * 37) % 256);
    const raw = buildMimeMessage({
      from: formatFrom("FirsThing.earth", "bill@firsthing.earth"),
      to: ["a@b.c"],
      subject: "Your bill — November ₹",
      text: "hi",
      html: "<p>hi</p>",
      attachments: [{ fileName: "x.pdf", contentType: "application/pdf", bytes: pdf }],
    }).toString("utf8");
    expect(raw).toContain('From: "FirsThing.earth" <bill@firsthing.earth>');
    expect(raw).toMatch(/Subject: =\?UTF-8\?B\?/);
    const part = raw.split('filename="x.pdf"\r\n\r\n')[1].split("\r\n--")[0];
    expect(Buffer.from(part.replace(/\r\n/g, ""), "base64").equals(Buffer.from(pdf))).toBe(true);
    expect(part.split("\r\n").every((l) => l.length <= 76)).toBe(true);
  });
});
