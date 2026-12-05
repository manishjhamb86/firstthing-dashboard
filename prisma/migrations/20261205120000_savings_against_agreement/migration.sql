-- AlterEnum
ALTER TYPE "savings_against" ADD VALUE 'agreement';

-- AlterTable
ALTER TABLE "circuits" ADD COLUMN     "agreement_kwh_per_light" DOUBLE PRECISION;


-- Backfill: each circuit's consumption per light as its deal's latest
-- accepted offer states it (the same rule as termKwhPerLight in
-- src/lib/offer.ts). syncAgreementKwhPerLight keeps it current afterwards.
WITH latest AS (
  SELECT DISTINCT ON (pipeline_id) pipeline_id, circuit_terms
  FROM offers
  WHERE status = 'accepted' AND jsonb_typeof(circuit_terms) = 'array'
  ORDER BY pipeline_id, version DESC
), t AS (
  SELECT e->>'circuitId' AS cid,
         COALESCE((e->>'representedLightCount')::float, 0) + COALESCE((e->>'demoLightCount')::float, 0) AS lights,
         (e->>'preInstallKwhPerDay')::float AS kpd,
         (e->>'preInstallBaseline')::float AS base,
         (e->>'meteredLightCount')::float AS met
  FROM latest, jsonb_array_elements(circuit_terms) e
)
UPDATE circuits c
SET agreement_kwh_per_light = CASE
  WHEN t.kpd > 0 AND t.lights > 0 THEN t.kpd / t.lights
  WHEN t.base > 0 AND t.met > 0 THEN t.base / t.met
END
FROM t
WHERE c.id = t.cid;
