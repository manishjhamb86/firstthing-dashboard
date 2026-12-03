/**
 * One-off (2026-12-04, the user's rule): every agreement file follows one
 * name — "<Society-In-Title-Case>-Agreement-<signing date>.pdf", hyphens
 * throughout (agreementFileName in src/lib/document-keys.ts).
 *
 * For each agreement's executed scan and each agreement filed under a
 * society's documents: copy the object to its new name in the same folder,
 * then point the rows at it. The date is the agreement's signing date; a
 * filed agreement that is not an agreement's own scan takes the signing date
 * of the society's agreement signed in its month, else its month. Two files
 * that would share a name take -v2, -v3 in version order.
 *
 * The old objects stay in the bucket: this app's credentials cannot delete.
 * Run with --dry-run first. DATABASE_URL picks the database.
 */
import { CopyObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { db } from "@/lib/db";
import { titleHyphen } from "@/lib/document-keys";

const dry = process.argv.includes("--dry-run");
const s3 = new S3Client({ region: process.env.AWS_REGION });
const Bucket = process.env.AWS_S3_BUCKET!;
const day = (d: Date) => d.toISOString().slice(0, 10);

async function exists(Key: string) {
  try {
    await s3.send(new HeadObjectCommand({ Bucket, Key }));
    return true;
  } catch {
    return false;
  }
}

async function main() {
  const agreements = await db.agreement.findMany({
    where: { executedS3Key: { not: null } },
    select: { id: true, executedS3Key: true, signedAt: true, pipeline: { select: { societyId: true, society: { select: { name: true } } } } },
  });
  const docs = await db.storedDocument.findMany({
    where: { docType: "agreement" },
    orderBy: [{ societyId: "asc" }, { period: "asc" }, { version: "asc" }],
    select: { id: true, s3Key: true, period: true, version: true, societyId: true, society: { select: { name: true } } },
  });
  const signedIn = (societyId: string, period: string) =>
    agreements
      .filter((a) => a.pipeline.societyId === societyId && a.signedAt && day(a.signedAt).slice(0, 7) === period)
      .sort((a, b) => b.signedAt!.getTime() - a.signedAt!.getTime())[0]?.signedAt ?? null;

  // One entry per distinct old key: its society, date and the rows that point at it.
  type Plan = { oldKey: string; society: string; date: string; order: number; agreementIds: string[]; docIds: string[] };
  const plans = new Map<string, Plan>();
  const plan = (oldKey: string, society: string, date: string, order: number) => {
    const p = plans.get(oldKey) ?? { oldKey, society, date, order, agreementIds: [], docIds: [] };
    plans.set(oldKey, p);
    return p;
  };
  for (const a of agreements) {
    const date = a.signedAt ? day(a.signedAt) : a.executedS3Key!.match(/(\d{4}-\d{2}(-\d{2})?)/)?.[1] ?? "undated";
    plan(a.executedS3Key!, a.pipeline.society.name, date, 0).agreementIds.push(a.id);
  }
  for (const d of docs) {
    const linked = plans.get(d.s3Key);
    if (linked) {
      linked.docIds.push(d.id);
      continue;
    }
    const signed = signedIn(d.societyId, d.period);
    plan(d.s3Key, d.society.name, signed ? day(signed) : d.period, d.version).docIds.push(d.id);
  }

  // Names: one per (society, date) across every folder; an agreement's own
  // scan takes the plain name, other files after it take -v2, -v3.
  const taken = new Map<string, number>();
  const rows = [...plans.values()].sort(
    (a, b) => Number(a.agreementIds.length === 0) - Number(b.agreementIds.length === 0) || a.order - b.order || a.oldKey.localeCompare(b.oldKey),
  );
  const renames: { p: Plan; newKey: string; name: string }[] = [];
  for (const p of rows) {
    const folder = p.oldKey.slice(0, p.oldKey.lastIndexOf("/"));
    const ext = p.oldKey.split(".").pop()?.toLowerCase() || "pdf";
    const stem = `${titleHyphen(p.society)}|${p.date}`;
    const n = (taken.get(stem) ?? 0) + 1;
    taken.set(stem, n);
    const name = `${titleHyphen(p.society)}-Agreement-${p.date}${n > 1 ? `-v${n}` : ""}.${ext}`;
    renames.push({ p, newKey: `${folder}/${name}`, name });
  }

  let copied = 0;
  let missing = 0;
  for (const { p, newKey, name } of renames) {
    const same = newKey === p.oldKey;
    const there = await exists(p.oldKey);
    console.log(`${same ? "same " : there ? "copy " : "MISSING"}  ${p.oldKey}\n        → ${name}  (${p.agreementIds.length} agreement, ${p.docIds.length} document)`);
    if (!there) {
      missing++;
      continue;
    }
    if (dry) continue;
    if (!same) {
      await s3.send(new CopyObjectCommand({ Bucket, Key: newKey, CopySource: `${Bucket}/${encodeURIComponent(p.oldKey).replace(/%2F/g, "/")}`, MetadataDirective: "COPY" }));
      copied++;
    }
    await db.$transaction([
      ...p.agreementIds.map((id) => db.agreement.update({ where: { id }, data: { executedS3Key: newKey, executedFileName: name } })),
      ...p.docIds.map((id) => db.storedDocument.update({ where: { id }, data: { s3Key: newKey, fileName: name } })),
    ]);
  }
  console.log(`\n${renames.length} files · ${dry ? "dry run, nothing written" : `${copied} copied, rows updated`} · ${missing} missing from the bucket (left as they are)`);
}

main()
  .then(() => process.exit(0))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
