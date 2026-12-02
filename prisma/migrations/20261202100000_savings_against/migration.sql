-- CreateEnum
CREATE TYPE "savings_against" AS ENUM ('benchmark', 'theoretical');

-- AlterTable
ALTER TABLE "circuits" ADD COLUMN     "theoretical_baseline" DOUBLE PRECISION,
ADD COLUMN     "savings_against" "savings_against" NOT NULL DEFAULT 'benchmark',
ADD COLUMN     "savings_against_reason" TEXT,
ADD COLUMN     "savings_against_by_id" TEXT,
ADD COLUMN     "savings_against_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "circuit_fee_lines" ADD COLUMN     "savings_against" "savings_against" NOT NULL DEFAULT 'benchmark';

-- Backfill the theoretical consumption of every commissioned circuit, by the
-- rule resyncCircuitFigures now keeps: the load inventory's Σ count × W × h ÷ 1000
-- when its lines add up to the lights the demos metered, else lights × the
-- circuit's own wattage × working hours. The commissioned light count is the
-- first live rescale's "previous" count, else the current count.
UPDATE "circuits" c
SET "theoretical_baseline" = x.kwh
FROM (
  SELECT
    c2."id" AS circuit_id,
    CASE
      WHEN d.n IS NOT NULL AND d.n = k.lights THEN d.kwh
      ELSE k.lights * c2."wattage" * COALESCE(c2."working_hours", 24) / 1000.0
    END AS kwh
  FROM "circuits" c2
  CROSS JOIN LATERAL (
    SELECT COALESCE(
      (SELECT e."previous_light_count" FROM "benchmark_rescale_events" e
        WHERE e."circuit_id" = c2."id" AND e."voided_at" IS NULL
        ORDER BY e."effective_date" ASC LIMIT 1),
      c2."metered_light_count"
    ) AS lights
  ) k
  LEFT JOIN (
    SELECT "circuit_id", SUM("count") AS n, SUM("count" * "wattage" * "hours_per_day") / 1000.0 AS kwh
    FROM "circuit_devices" GROUP BY "circuit_id"
  ) d ON d."circuit_id" = c2."id"
  WHERE c2."pre_install_baseline" IS NOT NULL
) x
WHERE c."id" = x.circuit_id AND x.kwh > 0;
