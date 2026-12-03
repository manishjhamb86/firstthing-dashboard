import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight } from "lucide-react";
import { db } from "@/lib/db";
import { requireAdminPage } from "@/lib/admin-permissions";
import { PageHeader } from "@/components/ui";
import { SocietyTabs } from "../society-tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Records" };

/** One society's records: its filed documents, the checked chronology of its dates, its public page and what is installed. */
export default async function SocietyRecordsPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdminPage();
  const { id } = await params;
  const society = await db.society.findUnique({
    where: { id },
    select: { id: true, name: true, location: true, publicSlug: true, publicPageEnabled: true },
  });
  if (!society) notFound();
  const [docs, withdrawn] = await Promise.all([
    db.storedDocument.count({ where: { societyId: id, voidedAt: null } }),
    db.storedDocument.count({ where: { societyId: id, voidedAt: { not: null } } }),
  ]);
  const links = [
    { href: `/admin/documents/all?society=${id}`, label: "Documents", detail: `${docs} filed${withdrawn ? ` · ${withdrawn} withdrawn` : ""} — KYC, agreements, past reports and site papers.` },
    { href: `/admin/documents?societyId=${id}`, label: "File a document", detail: "Upload a document against this society." },
    { href: `/admin/societies/${id}/timeline`, label: "Timeline", detail: "Every recorded date, step by step, checked in order." },
    { href: `/admin/public-pages/${id}`, label: "Public page", detail: society.publicSlug ? `firsthing.earth/${society.publicSlug} · ${society.publicPageEnabled ? "live" : "switched off"}` : "No address yet." },
    { href: `/admin/societies/${id}/inventory`, label: "Installed devices", detail: "Every FirsThing device and fitting at this society." },
  ];
  return (
    <>
      <PageHeader backHref="/admin/societies" title={society.name} subtitle={society.location} />
      <SocietyTabs societyId={id} active="records" />
      <ul className="card divide-y overflow-hidden" style={{ borderColor: "var(--border)" }}>
        {links.map((l) => (
          <li key={l.href}>
            <Link href={l.href} className="flex items-center gap-3 px-4 py-3.5 hover:bg-[var(--surface-sunken)]">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{l.label}</span>
                <span className="block text-[12.5px] text-[var(--text-muted)]">{l.detail}</span>
              </span>
              <ChevronRight size={16} className="text-[var(--text-subtle)]" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
