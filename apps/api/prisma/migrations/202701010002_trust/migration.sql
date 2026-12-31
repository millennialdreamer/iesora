-- AlterEnum
ALTER TYPE "alert_type" ADD VALUE 'suspicious_listing';

-- AlterTable
ALTER TABLE "agents" ADD COLUMN     "reply_minutes" INTEGER;

-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "sha256" TEXT;

-- CreateTable
CREATE TABLE "roommate_cards" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "user_id" UUID NOT NULL,
    "school_id" UUID NOT NULL,
    "budget_max" INTEGER NOT NULL,
    "move_in" DATE,
    "area" TEXT NOT NULL,
    "habits" TEXT[],
    "about" TEXT NOT NULL,
    "contact" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "roommate_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roommate_hellos" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "from_id" UUID NOT NULL,
    "to_id" UUID NOT NULL,
    "text" TEXT NOT NULL,
    "state" TEXT NOT NULL DEFAULT 'sent',

    CONSTRAINT "roommate_hellos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roommate_cards_user_id_key" ON "roommate_cards"("user_id");

-- CreateIndex
CREATE INDEX "roommate_cards_school_id_active_idx" ON "roommate_cards"("school_id", "active");

-- CreateIndex
CREATE INDEX "roommate_hellos_to_id_idx" ON "roommate_hellos"("to_id");

-- CreateIndex
CREATE UNIQUE INDEX "roommate_hellos_from_id_to_id_key" ON "roommate_hellos"("from_id", "to_id");

-- CreateIndex
CREATE INDEX "assets_sha256_idx" ON "assets"("sha256");

-- AddForeignKey
ALTER TABLE "roommate_cards" ADD CONSTRAINT "roommate_cards_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roommate_hellos" ADD CONSTRAINT "roommate_hellos_from_id_fkey" FOREIGN KEY ("from_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roommate_hellos" ADD CONSTRAINT "roommate_hellos_to_id_fkey" FOREIGN KEY ("to_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

