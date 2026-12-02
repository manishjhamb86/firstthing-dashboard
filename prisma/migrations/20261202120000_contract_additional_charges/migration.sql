-- AlterTable
ALTER TABLE "contract_term_versions" ADD COLUMN     "additional_charges" JSONB NOT NULL DEFAULT '[]';

