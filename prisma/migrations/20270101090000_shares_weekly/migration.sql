-- CreateTable
CREATE TABLE "shares_profiles" (
    "userId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "demo" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "shares_profiles_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "shares_runs" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "source" "ActivitySource" NOT NULL,
    "externalId" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL,
    "startTimeOffsetSeconds" INTEGER NOT NULL,
    "title" TEXT,
    "activityType" "ActivityType" NOT NULL,
    "deviceName" TEXT,
    "distanceMeters" INTEGER NOT NULL,
    "durationSeconds" INTEGER NOT NULL,
    "elevationGainMeters" INTEGER,
    "avgHeartRate" INTEGER,
    "samples" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shares_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shares_runs_expiresAt_idx" ON "shares_runs"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "shares_runs_userId_source_externalId_key" ON "shares_runs"("userId", "source", "externalId");

-- AddForeignKey
ALTER TABLE "shares_profiles" ADD CONSTRAINT "shares_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shares_runs" ADD CONSTRAINT "shares_runs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;
