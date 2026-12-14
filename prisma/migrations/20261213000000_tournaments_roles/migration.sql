BEGIN;
-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'USER');

-- DropForeignKey
ALTER TABLE "matchup_preparations" DROP CONSTRAINT "matchup_preparations_opponent_id_owner_id_opponent_kind_fkey";

-- DropForeignKey
ALTER TABLE "scouting_reports" DROP CONSTRAINT "scouting_reports_opponent_id_owner_id_kind_fkey";

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "disabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "role" "UserRole" NOT NULL DEFAULT 'USER';

-- AlterTable
ALTER TABLE "matchup_preparations" ADD COLUMN     "opponent_registration_id" UUID,
ADD COLUMN     "registration_id" UUID,
ADD COLUMN     "tournament_context" JSONB,
ADD COLUMN     "tournament_id" UUID;

-- CreateTable
CREATE TABLE "tournaments" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "rules" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournaments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tournament_entries" (
    "id" UUID NOT NULL,
    "tournament_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "kind" "TeamKind" NOT NULL DEFAULT 'HOME',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "rule_version" INTEGER NOT NULL,
    "roster" JSONB NOT NULL,
    "registered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tournament_entries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "tournament_entries_owner_id_tournament_id_idx" ON "tournament_entries"("owner_id", "tournament_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_entries_tournament_id_team_id_key" ON "tournament_entries"("tournament_id", "team_id");

-- CreateIndex
CREATE UNIQUE INDEX "tournament_entries_id_tournament_id_team_id_key" ON "tournament_entries"("id", "tournament_id", "team_id");

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_registration_id_tournament_id_team_id_fkey" FOREIGN KEY ("registration_id", "tournament_id", "team_id") REFERENCES "tournament_entries"("id", "tournament_id", "team_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_opponent_registration_id_tournament_i_fkey" FOREIGN KEY ("opponent_registration_id", "tournament_id", "opponent_id") REFERENCES "tournament_entries"("id", "tournament_id", "team_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_opponent_id_fkey" FOREIGN KEY ("opponent_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "scouting_reports" ADD CONSTRAINT "scouting_reports_opponent_id_fkey" FOREIGN KEY ("opponent_id") REFERENCES "teams"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_tournament_id_fkey" FOREIGN KEY ("tournament_id") REFERENCES "tournaments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tournament_entries" ADD CONSTRAINT "tournament_entries_team_id_owner_id_kind_fkey" FOREIGN KEY ("team_id", "owner_id", "kind") REFERENCES "teams"("id", "owner_id", "kind") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Team management is unlimited; six is now a tournament registration invariant.
ALTER TABLE team_rosters DROP CONSTRAINT roster_slot_bounds;
ALTER TABLE team_rosters ADD CONSTRAINT roster_slot_bounds CHECK
 ((team_kind='HOME' AND home_slot IS NOT NULL AND home_slot>=1)
 OR (team_kind='OPPONENT' AND home_slot IS NULL));
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='matchup_preparations'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%opponent_kind%' LOOP
 EXECUTE format('ALTER TABLE matchup_preparations DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE matchup_preparations ADD CHECK (home_kind='HOME' AND revision>=0);
ALTER TABLE scouting_reports ADD FOREIGN KEY(owner_id) REFERENCES users(id) ON DELETE RESTRICT;
ALTER TABLE tournaments ADD CHECK (revision>=0 AND jsonb_typeof(rules)='object');
CREATE FUNCTION valid_registered_roster(value jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT jsonb_typeof(value)='array' AND jsonb_array_length(value)=6
 AND (SELECT count(DISTINCT p->>'playerId')=6
   AND bool_and(jsonb_typeof(p)='object' AND p->>'playerId' ~ '^[0-9a-f-]{36}$'
      AND p->>'membershipId' ~ '^[0-9a-f-]{36}$'
      AND p->>'primaryRole' IN ('TOP','JUNGLE','MID','ADC','SUPPORT')
      AND jsonb_typeof(p->'eligibleRoles')='array')
   FROM jsonb_array_elements(value) p)
$$;
ALTER TABLE tournament_entries ADD CHECK(kind='HOME' AND revision>=0 AND rule_version>=0 AND valid_registered_roster(roster));
ALTER TABLE matchup_preparations ADD CHECK
 ((tournament_id IS NULL AND registration_id IS NULL AND opponent_registration_id IS NULL AND tournament_context IS NULL)
 OR (tournament_id IS NOT NULL AND registration_id IS NOT NULL AND opponent_registration_id IS NOT NULL
 AND opponent_id IS NOT NULL AND team_id<>opponent_id AND jsonb_typeof(tournament_context)='object'));
CREATE FUNCTION protect_tournament_context() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.tournament_id IS NULL THEN RAISE EXCEPTION 'Tournament required' USING ERRCODE='23514'; END IF;
 ELSE
   IF NEW.tournament_id IS DISTINCT FROM OLD.tournament_id OR
      NEW.registration_id IS DISTINCT FROM OLD.registration_id OR
      NEW.opponent_registration_id IS DISTINCT FROM OLD.opponent_registration_id OR
      NEW.tournament_context IS DISTINCT FROM OLD.tournament_context THEN
     RAISE EXCEPTION 'Tournament evidence is immutable' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_preparation_tournament BEFORE INSERT OR UPDATE OF tournament_id,registration_id,opponent_registration_id,tournament_context
 ON matchup_preparations FOR EACH ROW EXECUTE FUNCTION protect_tournament_context();
-- Standard series games may carry their BO game number without a Fearless history.
DO $$ DECLARE c record; BEGIN
 FOR c IN SELECT conname FROM pg_constraint WHERE conrelid='draft_plans'::regclass AND contype='c'
 AND pg_get_constraintdef(oid) LIKE '%series_id%' LOOP
 EXECUTE format('ALTER TABLE draft_plans DROP CONSTRAINT %I',c.conname);
 END LOOP;
END $$;
ALTER TABLE draft_plans ADD CHECK
 ((series_id IS NULL AND history_revision IS NULL AND ruleset='standard-1.0.0' AND (game_number IS NULL OR game_number BETWEEN 1 AND 5))
 OR (series_id IS NOT NULL AND history_revision IS NOT NULL AND game_number BETWEEN 1 AND 5 AND ruleset='hard-fearless-1.0.0'));
COMMIT;
