-- CreateEnum
CREATE TYPE "OutreachType" AS ENUM ('ACCOUNT_INVITE', 'ONBOARDING_REMINDER');

-- CreateEnum
CREATE TYPE "OutreachStatus" AS ENUM ('SENT', 'FAILED');

-- CreateTable
CREATE TABLE "outreach_emails" (
    "id" TEXT NOT NULL,
    "waitlistEntryId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "type" "OutreachType" NOT NULL,
    "statusAtSend" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "OutreachStatus" NOT NULL DEFAULT 'SENT',
    "resendId" TEXT,
    "error" TEXT,
    "sentById" TEXT NOT NULL,
    "sentAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "outreach_emails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "outreach_emails_waitlistEntryId_sentAt_idx" ON "outreach_emails"("waitlistEntryId", "sentAt");

-- AddForeignKey
ALTER TABLE "outreach_emails" ADD CONSTRAINT "outreach_emails_waitlistEntryId_fkey" FOREIGN KEY ("waitlistEntryId") REFERENCES "WaitlistEntry"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "outreach_emails" ADD CONSTRAINT "outreach_emails_sentById_fkey" FOREIGN KEY ("sentById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

