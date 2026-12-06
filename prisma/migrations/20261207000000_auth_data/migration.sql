BEGIN;

-- CreateEnum
CREATE TYPE "TeamKind" AS ENUM ('HOME', 'OPPONENT');

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('TOP', 'JUNGLE', 'MID', 'ADC', 'SUPPORT');

-- CreateEnum
CREATE TYPE "Side" AS ENUM ('BLUE', 'RED');

-- CreateEnum
CREATE TYPE "MatchSource" AS ENUM ('RIOT', 'DEMO');

-- CreateEnum
CREATE TYPE "TimelineStatus" AS ENUM ('AVAILABLE', 'UNAVAILABLE', 'FAILED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'PAUSED', 'PARTIAL', 'COMPLETED', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "is_demo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "token_hash" CHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("token_hash")
);

-- CreateTable
CREATE TABLE "login_buckets" (
    "id" SMALLINT NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "attempts" INTEGER NOT NULL,

    CONSTRAINT "login_buckets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "teams" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "kind" "TeamKind" NOT NULL,
    "region" TEXT NOT NULL,

    CONSTRAINT "teams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "players" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "display_name" TEXT NOT NULL,
    "game_name" TEXT NOT NULL,
    "tag_line" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "puuid" TEXT,

    CONSTRAINT "players_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "team_rosters" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "team_kind" "TeamKind" NOT NULL,
    "player_id" UUID NOT NULL,
    "home_slot" SMALLINT,
    "primary_role" "Role" NOT NULL,
    "eligible_roles" "Role"[] NOT NULL,
    "active_from" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "active_to" TIMESTAMPTZ(3),

    CONSTRAINT "team_rosters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "champions" (
    "id" INTEGER NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "catalog_version" TEXT NOT NULL,

    CONSTRAINT "champions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matches" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "external_match_id" TEXT NOT NULL,
    "source" "MatchSource" NOT NULL,
    "queue_id" INTEGER,
    "patch" TEXT NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "played_at" TIMESTAMPTZ(3) NOT NULL,
    "winning_side" "Side",

    CONSTRAINT "matches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_participants" (
    "match_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "participant_slot" SMALLINT NOT NULL,
    "player_id" UUID,
    "external_puuid" TEXT,
    "side" "Side" NOT NULL,
    "role" "Role",
    "champion_id" INTEGER NOT NULL,

    CONSTRAINT "match_participants_pkey" PRIMARY KEY ("match_id","participant_slot")
);

-- CreateTable
CREATE TABLE "match_timelines" (
    "match_id" UUID NOT NULL,
    "status" "TimelineStatus" NOT NULL,
    "fetched_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "match_timelines_pkey" PRIMARY KEY ("match_id")
);

-- CreateTable
CREATE TABLE "sync_jobs" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "cursor" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "retry_at" TIMESTAMPTZ(3),
    "lease_until" TIMESTAMPTZ(3),
    "error_code" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sync_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "sessions_user_id_expires_at_idx" ON "sessions"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "teams_owner_id_kind_idx" ON "teams"("owner_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "teams_id_owner_id_kind_key" ON "teams"("id", "owner_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "players_id_owner_id_key" ON "players"("id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "players_owner_id_puuid_key" ON "players"("owner_id", "puuid");

-- CreateIndex
CREATE INDEX "team_rosters_team_id_active_to_idx" ON "team_rosters"("team_id", "active_to");

-- CreateIndex
CREATE INDEX "matches_owner_id_played_at_idx" ON "matches"("owner_id", "played_at");

-- CreateIndex
CREATE UNIQUE INDEX "matches_id_owner_id_key" ON "matches"("id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "matches_owner_id_external_match_id_key" ON "matches"("owner_id", "external_match_id");

-- CreateIndex
CREATE INDEX "match_participants_player_id_role_idx" ON "match_participants"("player_id", "role");

-- CreateIndex
CREATE INDEX "sync_jobs_owner_id_player_id_idx" ON "sync_jobs"("owner_id", "player_id");

-- CreateIndex
CREATE INDEX "sync_jobs_status_retry_at_idx" ON "sync_jobs"("status", "retry_at");

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teams" ADD CONSTRAINT "teams_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "players" ADD CONSTRAINT "players_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "team_rosters" ADD CONSTRAINT "team_rosters_team_id_owner_id_team_kind_fkey" FOREIGN KEY ("team_id", "owner_id", "team_kind") REFERENCES "teams"("id", "owner_id", "kind") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "team_rosters" ADD CONSTRAINT "team_rosters_player_id_owner_id_fkey" FOREIGN KEY ("player_id", "owner_id") REFERENCES "players"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matches" ADD CONSTRAINT "matches_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_participants" ADD CONSTRAINT "match_participants_match_id_owner_id_fkey" FOREIGN KEY ("match_id", "owner_id") REFERENCES "matches"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "match_participants" ADD CONSTRAINT "match_participants_player_id_owner_id_fkey" FOREIGN KEY ("player_id", "owner_id") REFERENCES "players"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "match_participants" ADD CONSTRAINT "match_participants_champion_id_fkey" FOREIGN KEY ("champion_id") REFERENCES "champions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_timelines" ADD CONSTRAINT "match_timelines_match_id_fkey" FOREIGN KEY ("match_id") REFERENCES "matches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sync_jobs" ADD CONSTRAINT "sync_jobs_player_id_owner_id_fkey" FOREIGN KEY ("player_id", "owner_id") REFERENCES "players"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

ALTER TABLE users ADD CONSTRAINT users_email_normalized
    CHECK (email = lower(btrim(email)) AND email <> '');
ALTER TABLE login_buckets ADD CONSTRAINT login_bucket_bounds
    CHECK (id BETWEEN 0 AND 4095 AND attempts BETWEEN 1 AND 10);
CREATE UNIQUE INDEX teams_one_home ON teams(owner_id) WHERE kind = 'HOME';
CREATE UNIQUE INDEX roster_active_member ON team_rosters(team_id, player_id) WHERE active_to IS NULL;
CREATE UNIQUE INDEX roster_active_home_slot ON team_rosters(team_id, home_slot)
    WHERE active_to IS NULL AND team_kind = 'HOME';

CREATE FUNCTION distinct_role_count("Role"[]) RETURNS integer
    LANGUAGE sql IMMUTABLE STRICT AS 'SELECT count(DISTINCT role)::integer FROM unnest($1) AS role';
ALTER TABLE team_rosters ADD CONSTRAINT roster_valid_roles
    CHECK (primary_role = ANY(eligible_roles) AND cardinality(eligible_roles) BETWEEN 1 AND 5
           AND array_ndims(eligible_roles) = 1 AND cardinality(eligible_roles) = distinct_role_count(eligible_roles));
ALTER TABLE team_rosters ADD CONSTRAINT roster_slot_bounds
    CHECK ((team_kind = 'HOME' AND home_slot IS NOT NULL AND home_slot BETWEEN 1 AND 6)
        OR (team_kind = 'OPPONENT' AND home_slot IS NULL));
ALTER TABLE team_rosters ADD CONSTRAINT roster_dates CHECK (active_to IS NULL OR active_to >= active_from);
ALTER TABLE match_participants ADD CONSTRAINT match_slot_bounds CHECK (participant_slot BETWEEN 1 AND 10);
ALTER TABLE matches ADD CONSTRAINT match_duration CHECK (duration_seconds >= 0);
ALTER TABLE sync_jobs ADD CONSTRAINT job_attempts CHECK (attempts >= 0);

COMMIT;
