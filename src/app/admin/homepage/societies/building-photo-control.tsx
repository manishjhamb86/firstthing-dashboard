"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from "@/lib/homepage-content";
import { uploadTestimonialPhoto } from "@/components/testimonial-photo-picker";
import { getSocietyBuildingPhotoUploadUrl, setSocietyBuildingPhoto } from "../actions";

/**
 * The society's own building photo for the homepage card and its public page.
 * `fallbackUrl` is its published testimonial's building photo, shown (and
 * used) when no photo of its own is set.
 */
export function BuildingPhotoControl({ societyId, name, url, fallbackUrl }: { societyId: string; name: string; url: string | null; fallbackUrl: string | null }) {
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  const shown = url ?? fallbackUrl;
  const id = `bp-${societyId}`;

  return (
    <span className="flex items-center gap-2.5">
      <span className="grid h-12 w-[72px] shrink-0 place-items-center overflow-hidden rounded-[var(--r-sm)] border border-dashed border-[var(--border)] bg-[var(--surface-sunken)] text-[11px] text-[var(--text-subtle)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {shown ? <img src={shown} alt={`${name} building`} className="h-full w-full object-cover" /> : "Stock"}
      </span>
      <span className="flex min-w-0 flex-col gap-1">
        <span className="flex flex-wrap gap-1.5">
          <label htmlFor={id} className={`btn-secondary btn-sm cursor-pointer ${pending ? "pointer-events-none opacity-60" : ""}`}>
            {pending ? "Saving…" : url ? "Change" : "Upload photo"}
          </label>
          {url && (
            <button
              type="button"
              className="btn-secondary btn-sm"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(undefined);
                  const r = await setSocietyBuildingPhoto(societyId, null);
                  if (r.error) setError(r.error);
                  else router.refresh();
                })
              }
            >
              Remove
            </button>
          )}
        </span>
        <span className="text-[11.5px] text-[var(--text-subtle)]">{url ? "Own photo" : fallbackUrl ? "From its testimonial" : "No photo — stock image shown"}</span>
        {error && <span className="text-xs text-[var(--bad-fg)]">{error}</span>}
      </span>
      <input
        id={id}
        type="file"
        accept={PHOTO_TYPES.join(",")}
        className="sr-only"
        disabled={pending}
        onChange={(e) => {
          const f = e.target.files?.[0] ?? null;
          e.target.value = "";
          setError(undefined);
          if (!f) return;
          if (!(PHOTO_TYPES as readonly string[]).includes(f.type)) return setError("Choose a JPG, PNG or WebP photo.");
          if (f.size > PHOTO_MAX_BYTES) return setError("Choose a photo under 5 MB.");
          start(async () => {
            try {
              const key = await uploadTestimonialPhoto(f, (i) => getSocietyBuildingPhotoUploadUrl({ societyId, ...i }));
              const r = await setSocietyBuildingPhoto(societyId, key);
              if (r.error) setError(r.error);
              else router.refresh();
            } catch (err) {
              setError(err instanceof Error ? err.message : "The photo did not upload. Try again.");
            }
          });
        }}
      />
    </span>
  );
}
