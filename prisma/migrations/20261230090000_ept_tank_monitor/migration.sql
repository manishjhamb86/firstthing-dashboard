-- EPT tank monitors beside Smart Life (Tuya) sensors (2026-12-30).

CREATE TYPE "tank_provider" AS ENUM ('tuya', 'ept');

ALTER TABLE "tank_api_config" ADD COLUMN "provider" "tank_provider" NOT NULL DEFAULT 'tuya';

ALTER TABLE "water_tanks" ADD COLUMN "provider" "tank_provider" NOT NULL DEFAULT 'tuya';
ALTER TABLE "water_tanks" RENAME COLUMN "tuya_device_id" TO "device_id";
DROP INDEX "water_tanks_tuya_device_id_key";
CREATE UNIQUE INDEX "water_tanks_provider_device_id_key" ON "water_tanks"("provider", "device_id");

ALTER TABLE "water_tanks" ADD COLUMN "last_volume_litres" DOUBLE PRECISION;
ALTER TABLE "water_tanks" ADD COLUMN "total_volume_litres" DOUBLE PRECISION;
ALTER TABLE "water_tanks" ADD COLUMN "last_sleeping" BOOLEAN;
