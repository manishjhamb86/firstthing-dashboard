import "./load-env";
import { readDocumentForReview } from "../src/lib/document-review-read";
import { db } from "../src/lib/db";
(async () => {
  const id = process.argv[2];
  const t = Date.now();
  console.log(await readDocumentForReview(id), Math.round((Date.now() - t) / 1000) + "s");
  console.log(JSON.stringify(await db.documentAiReading.findUnique({ where: { storedDocumentId: id } }), null, 1));
  process.exit(0);
})();
