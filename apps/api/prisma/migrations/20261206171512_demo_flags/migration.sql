-- AlterTable
ALTER TABLE "group" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user" ADD COLUMN "isDemo" BOOLEAN NOT NULL DEFAULT false;
