CREATE TABLE "auth_rate_limit_buckets" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "window_started_at" TIMESTAMPTZ NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    CONSTRAINT "auth_rate_limit_buckets_pkey" PRIMARY KEY ("key"),
    CONSTRAINT "auth_rate_limit_buckets_count_check" CHECK ("count" > 0)
);

CREATE INDEX "auth_rate_limit_buckets_expires_at_idx"
ON "auth_rate_limit_buckets"("expires_at");
