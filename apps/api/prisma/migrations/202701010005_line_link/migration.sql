-- AlterTable
ALTER TABLE "users" ADD COLUMN "line_user_id" TEXT,
ADD COLUMN "line_code" TEXT,
ADD COLUMN "line_code_until" TIMESTAMPTZ(3);

-- CreateIndex
CREATE UNIQUE INDEX "users_line_user_id_key" ON "users"("line_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_line_code_key" ON "users"("line_code");
