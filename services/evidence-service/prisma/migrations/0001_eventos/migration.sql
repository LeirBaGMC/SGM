-- Tablas de outbox e inbox que usa @sgm/events
CREATE TABLE "outbox_event" (
    "event_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "routing_key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMPTZ(6),
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    CONSTRAINT "outbox_event_pkey" PRIMARY KEY ("event_id")
);
CREATE INDEX "outbox_event_pendientes" ON "outbox_event" ("created_at") WHERE "published_at" IS NULL;

CREATE TABLE "processed_event" (
    "event_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "processed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "processed_event_pkey" PRIMARY KEY ("event_id")
);
