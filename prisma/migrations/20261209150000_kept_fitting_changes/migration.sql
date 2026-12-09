-- CreateTable
CREATE TABLE "kept_fitting_changes" (
    "id" TEXT NOT NULL,
    "circuit_device_id" TEXT NOT NULL,
    "effective_date" TIMESTAMP(3) NOT NULL,
    "count" INTEGER NOT NULL,
    "wattage" DOUBLE PRECISION NOT NULL,
    "hours_per_day" DOUBLE PRECISION NOT NULL,
    "note" TEXT NOT NULL,
    "recorded_by_id" TEXT NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voided_at" TIMESTAMP(3),
    "voided_by_id" TEXT,
    "void_reason" TEXT,

    CONSTRAINT "kept_fitting_changes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "kept_fitting_changes_circuit_device_id_effective_date_idx" ON "kept_fitting_changes"("circuit_device_id", "effective_date");

-- AddForeignKey
ALTER TABLE "kept_fitting_changes" ADD CONSTRAINT "kept_fitting_changes_circuit_device_id_fkey" FOREIGN KEY ("circuit_device_id") REFERENCES "circuit_devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kept_fitting_changes" ADD CONSTRAINT "kept_fitting_changes_recorded_by_id_fkey" FOREIGN KEY ("recorded_by_id") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "kept_fitting_changes" ADD CONSTRAINT "kept_fitting_changes_voided_by_id_fkey" FOREIGN KEY ("voided_by_id") REFERENCES "admin_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

