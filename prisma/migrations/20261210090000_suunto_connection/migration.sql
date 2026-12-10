-- CreateTable
CREATE TABLE "device_connections_suunto" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "suuntoUsername" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT NOT NULL,
    "tokenExpiresAt" TIMESTAMP(3) NOT NULL,
    "scope" TEXT,
    "connectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSyncAt" TIMESTAMP(3),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "deregisteredAt" TIMESTAMP(3),

    CONSTRAINT "device_connections_suunto_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suunto_webhook_events" (
    "id" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "username" TEXT,
    "workoutKey" TEXT,
    "payload" JSONB NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,

    CONSTRAINT "suunto_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "suunto_activities" (
    "id" TEXT NOT NULL,
    "workoutKey" TEXT NOT NULL,
    "suuntoUsername" TEXT NOT NULL,
    "activityTypeId" INTEGER NOT NULL,
    "startTime" TIMESTAMP(3) NOT NULL,
    "gearName" TEXT,
    "gearManufacturer" TEXT,
    "gearProductType" TEXT,
    "raw" JSONB NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "activityId" TEXT NOT NULL,

    CONSTRAINT "suunto_activities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "device_connections_suunto_userId_key" ON "device_connections_suunto"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "device_connections_suunto_suuntoUsername_key" ON "device_connections_suunto"("suuntoUsername");

-- CreateIndex
CREATE INDEX "suunto_webhook_events_processedAt_receivedAt_idx" ON "suunto_webhook_events"("processedAt", "receivedAt");

-- CreateIndex
CREATE INDEX "suunto_webhook_events_username_idx" ON "suunto_webhook_events"("username");

-- CreateIndex
CREATE UNIQUE INDEX "suunto_activities_workoutKey_key" ON "suunto_activities"("workoutKey");

-- CreateIndex
CREATE UNIQUE INDEX "suunto_activities_activityId_key" ON "suunto_activities"("activityId");

-- CreateIndex
CREATE INDEX "suunto_activities_suuntoUsername_startTime_idx" ON "suunto_activities"("suuntoUsername", "startTime");

-- AddForeignKey
ALTER TABLE "device_connections_suunto" ADD CONSTRAINT "device_connections_suunto_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "suunto_activities" ADD CONSTRAINT "suunto_activities_activityId_fkey" FOREIGN KEY ("activityId") REFERENCES "activities"("id") ON DELETE CASCADE ON UPDATE CASCADE;

