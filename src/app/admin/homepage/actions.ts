"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { resolveAdmin } from "@/lib/admin-permissions";
import { logger } from "@/lib/logger";
import { refusePhotoKey, refuseTestimonial } from "@/lib/homepage-content";
import { presignTestimonialPhoto, testimonialPhotoScope } from "@/lib/testimonial-photo";

// The back office's say over the public homepage (2026-11-25, user-asked).
// Pipeline access, the same as Website enquiries — this is marketing content.

type Result = { error?: string };

async function staff() {
  const admin = await resolveAdmin();
  return admin && admin.permissions.includes("manage_pipeline") ? admin : null;
}

function refresh() {
  revalidatePath("/admin/homepage/testimonials");
  revalidatePath("/admin/homepage/societies");
  revalidatePath("/marketing");
  revalidatePath("/");
}

/** A URL to upload a testimonial photo, in the society's folder (or General). */
export async function getAdminTestimonialPhotoUploadUrl(input: { role: "author" | "building"; contentType: string; size: number; societyId: string }) {
  const admin = await staff();
  if (!admin) return { error: "Uploading needs pipeline access." };
  const society = input.societyId ? await db.society.findUnique({ where: { id: input.societyId }, select: { name: true } }) : null;
  return presignTestimonialPhoto({ scope: testimonialPhotoScope(society?.name), role: input.role === "building" ? "building" : "author", contentType: input.contentType, size: input.size });
}

/** Publish, hold or reject a testimonial. Rejecting needs a reason. */
export async function reviewTestimonial(id: string, status: "published" | "held" | "rejected", note: string): Promise<Result> {
  const admin = await staff();
  if (!admin) {
    logger.warn("testimonial.review_refused", { id, reason: "permission" });
    return { error: "Reviewing testimonials needs pipeline access." };
  }
  const t = await db.testimonial.findUnique({ where: { id }, select: { status: true } });
  if (!t) return { error: "That testimonial is no longer on record." };
  if (status === "rejected" && !note.trim()) return { error: "Say why it is rejected — it is kept with the record." };
  await db.testimonial.update({
    where: { id },
    data: { status, reviewedById: admin.id, reviewedAt: new Date(), reviewNote: note.trim() || null },
  });
  logger.info("testimonial.reviewed", { actorId: admin.id, id, from: t.status, to: status });
  refresh();
  return {};
}

/** Correct a testimonial's words or how it is attributed, and its order. */
export async function updateTestimonial(id: string, input: { quote: string; authorName: string; authorRole: string; place: string; priority: number; authorPhotoKey?: string | null; buildingPhotoKey?: string | null }): Promise<Result> {
  const admin = await staff();
  if (!admin) return { error: "Editing testimonials needs pipeline access." };
  const refusal = refuseTestimonial({ quote: input.quote, authorName: input.authorName });
  if (refusal) return { error: refusal };
  if (!Number.isInteger(input.priority) || input.priority < 0 || input.priority > 999) return { error: "Order is a whole number from 0 to 999." };
  const photoRefusal = refusePhotoKey(input.authorPhotoKey) ?? refusePhotoKey(input.buildingPhotoKey);
  if (photoRefusal) return { error: photoRefusal };
  await db.testimonial.update({
    where: { id },
    data: {
      quote: input.quote.trim(),
      authorName: input.authorName.trim(),
      authorRole: input.authorRole.trim() || null,
      place: input.place.trim() || null,
      priority: input.priority,
      // undefined leaves a photo as it is; null removes it.
      ...(input.authorPhotoKey !== undefined ? { authorPhotoKey: input.authorPhotoKey } : {}),
      ...(input.buildingPhotoKey !== undefined ? { buildingPhotoKey: input.buildingPhotoKey } : {}),
    },
  });
  logger.info("testimonial.edited", { actorId: admin.id, id });
  refresh();
  return {};
}

/** Add one from the back office (a quote given by email or phone). It starts on hold. */
export async function addTestimonial(input: { quote: string; authorName: string; authorRole: string; place: string; societyId: string; authorPhotoKey?: string | null; buildingPhotoKey?: string | null }): Promise<Result> {
  const admin = await staff();
  if (!admin) return { error: "Adding testimonials needs pipeline access." };
  const refusal = refuseTestimonial({ quote: input.quote, authorName: input.authorName }) ?? refusePhotoKey(input.authorPhotoKey) ?? refusePhotoKey(input.buildingPhotoKey);
  if (refusal) return { error: refusal };
  const t = await db.testimonial.create({
    data: {
      quote: input.quote.trim(),
      authorName: input.authorName.trim(),
      authorRole: input.authorRole.trim() || null,
      place: input.place.trim() || null,
      societyId: input.societyId || null,
      authorPhotoKey: input.authorPhotoKey || null,
      buildingPhotoKey: input.buildingPhotoKey || null,
      status: "held",
      source: "back_office",
      reviewedById: admin.id,
      reviewedAt: new Date(),
    },
  });
  logger.info("testimonial.added", { actorId: admin.id, id: t.id });
  refresh();
  return {};
}

/** How a society's savings appear on the homepage: auto-ranked, pinned first, or held off. */
export async function setHomepageSocietyStat(societyId: string, mode: "auto" | "pinned" | "held", priority: number): Promise<Result> {
  const admin = await staff();
  if (!admin) {
    logger.warn("homepage.society_stat_refused", { societyId, reason: "permission" });
    return { error: "Changing the homepage needs pipeline access." };
  }
  if (!Number.isInteger(priority) || priority < 0 || priority > 999) return { error: "Order is a whole number from 0 to 999." };
  const society = await db.society.findUnique({ where: { id: societyId }, select: { id: true } });
  if (!society) return { error: "That society is no longer on record." };
  if (mode === "auto") await db.homepageSocietyStat.deleteMany({ where: { societyId } });
  else
    await db.homepageSocietyStat.upsert({
      where: { societyId },
      create: { societyId, mode, priority, updatedById: admin.id },
      update: { mode, priority, updatedById: admin.id },
    });
  logger.info("homepage.society_stat_set", { actorId: admin.id, societyId, mode, priority });
  refresh();
  return {};
}

/** A URL to upload a society's building photo (Featured societies). */
export async function getSocietyBuildingPhotoUploadUrl(input: { societyId: string; contentType: string; size: number }) {
  const admin = await staff();
  if (!admin) return { error: "Changing the homepage needs pipeline access." };
  const society = await db.society.findUnique({ where: { id: input.societyId }, select: { name: true } });
  if (!society) return { error: "That society is no longer on record." };
  return presignTestimonialPhoto({ scope: testimonialPhotoScope(society.name), role: "building", contentType: input.contentType, size: input.size });
}

/**
 * Set or remove a society's own building photo (2026-12-24, user-asked). It
 * is shown on the homepage's results card and the society's public page in
 * place of a stock image. The photo must be one we were sent or took
 * ourselves — never one copied from Google Maps or another site.
 */
export async function setSocietyBuildingPhoto(societyId: string, key: string | null): Promise<Result> {
  const admin = await staff();
  if (!admin) {
    logger.warn("homepage.building_photo_refused", { societyId, reason: "permission" });
    return { error: "Changing the homepage needs pipeline access." };
  }
  const society = await db.society.findUnique({ where: { id: societyId }, select: { name: true, buildingPhotoKey: true } });
  if (!society) return { error: "That society is no longer on record." };
  const refusal = refusePhotoKey(key, testimonialPhotoScope(society.name));
  if (refusal) return { error: refusal };
  await db.society.update({ where: { id: societyId }, data: { buildingPhotoKey: key } });
  logger.info("homepage.building_photo_set", { actorId: admin.id, societyId, from: society.buildingPhotoKey, to: key });
  refresh();
  revalidatePath("/[slug]", "page");
  return {};
}
