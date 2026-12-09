-- CreateEnum
CREATE TYPE "spare_event_kind" AS ENUM ('opening', 'society_swap', 'visit', 'correction');

-- CreateEnum
CREATE TYPE "spare_exchange_status" AS ENUM ('open', 'taken', 'done', 'cancelled');

-- CreateTable
CREATE TABLE "spare_light_events" (
    "id" TEXT NOT NULL,
    "society_id" TEXT NOT NULL,
    "kind" "spare_event_kind" NOT NULL,
    "working_delta" INTEGER NOT NULL,
    "faulty_delta" INTEGER NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "area" TEXT,
    "replaced_by" TEXT,
    "reason" TEXT,
    "note" TEXT,
    "recorded_by_admin_id" TEXT,
    "recorded_by_profile_id" TEXT,
    "exchange_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spare_light_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spare_exchanges" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "society_id" TEXT NOT NULL,
    "status" "spare_exchange_status" NOT NULL DEFAULT 'open',
    "planned_give" INTEGER NOT NULL,
    "planned_collect" INTEGER NOT NULL,
    "taken_by_id" TEXT,
    "taken_at" TIMESTAMP(3),
    "visit_on" TIMESTAMP(3),
    "task_id" TEXT,
    "given" INTEGER,
    "collected" INTEGER,
    "short_reason" TEXT,
    "short_note" TEXT,
    "visited_at" TIMESTAMP(3),
    "signed_key" TEXT,
    "signed_file_name" TEXT,
    "stored_document_id" TEXT,
    "closed_at" TIMESTAMP(3),
    "closed_by_id" TEXT,
    "cancelled_at" TIMESTAMP(3),
    "cancelled_by_id" TEXT,
    "cancel_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spare_exchanges_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "spare_light_events_society_id_occurred_at_idx" ON "spare_light_events"("society_id", "occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "spare_exchanges_number_key" ON "spare_exchanges"("number");

-- CreateIndex
CREATE UNIQUE INDEX "spare_exchanges_task_id_key" ON "spare_exchanges"("task_id");

-- CreateIndex
CREATE UNIQUE INDEX "spare_exchanges_stored_document_id_key" ON "spare_exchanges"("stored_document_id");

-- CreateIndex
CREATE INDEX "spare_exchanges_society_id_status_idx" ON "spare_exchanges"("society_id", "status");

-- CreateIndex
CREATE INDEX "spare_exchanges_status_idx" ON "spare_exchanges"("status");

-- AddForeignKey
ALTER TABLE "spare_light_events" ADD CONSTRAINT "spare_light_events_society_id_fkey" FOREIGN KEY ("society_id") REFERENCES "societies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spare_light_events" ADD CONSTRAINT "spare_light_events_exchange_id_fkey" FOREIGN KEY ("exchange_id") REFERENCES "spare_exchanges"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spare_exchanges" ADD CONSTRAINT "spare_exchanges_society_id_fkey" FOREIGN KEY ("society_id") REFERENCES "societies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spare_exchanges" ADD CONSTRAINT "spare_exchanges_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "scheduled_events"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- At most one open (or taken) exchange per society: a later report adds to it.
CREATE UNIQUE INDEX "spare_exchanges_one_live_per_society" ON "spare_exchanges"("society_id") WHERE "status" IN ('open', 'taken');
