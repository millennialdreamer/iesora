-- AlterTable
ALTER TABLE "property_photos" ADD COLUMN     "room" TEXT,
ADD COLUMN     "staged_key" UUID;

-- AddForeignKey
ALTER TABLE "property_photos" ADD CONSTRAINT "property_photos_staged_key_fkey" FOREIGN KEY ("staged_key") REFERENCES "assets"("id") ON DELETE SET NULL ON UPDATE CASCADE;
