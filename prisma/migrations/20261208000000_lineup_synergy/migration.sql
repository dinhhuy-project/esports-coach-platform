BEGIN;
-- CreateTable
CREATE TABLE "player_synergies" (
    "owner_id" UUID NOT NULL,
    "player_a" UUID NOT NULL,
    "player_b" UUID NOT NULL,
    "role_a" "Role" NOT NULL,
    "role_b" "Role" NOT NULL,
    "source" "MatchSource" NOT NULL,
    "computed_at" TIMESTAMPTZ(3) NOT NULL,
    "evidence" JSONB NOT NULL,

    CONSTRAINT "player_synergies_pkey" PRIMARY KEY ("player_a","player_b","role_a","role_b","source")
);

-- CreateTable
CREATE TABLE "matchup_preparations" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "team_id" UUID NOT NULL,
    "opponent_id" UUID,
    "home_kind" "TeamKind" NOT NULL DEFAULT 'HOME',
    "opponent_kind" "TeamKind" NOT NULL DEFAULT 'OPPONENT',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "context" JSONB,
    "reason" TEXT,
    "selected_id" UUID,
    "confirmation" JSONB,

    CONSTRAINT "matchup_preparations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lineup_options" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "preparation_id" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "outcome" JSONB NOT NULL,

    CONSTRAINT "lineup_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lineup_members" (
    "option_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "role" "Role",

    CONSTRAINT "lineup_members_pkey" PRIMARY KEY ("option_id","player_id")
);

-- CreateIndex
CREATE INDEX "matchup_preparations_owner_id_team_id_created_at_idx" ON "matchup_preparations"("owner_id", "team_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "matchup_preparations_id_owner_id_key" ON "matchup_preparations"("id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "lineup_options_id_preparation_id_owner_id_key" ON "lineup_options"("id", "preparation_id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "lineup_options_id_owner_id_key" ON "lineup_options"("id", "owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "lineup_options_preparation_id_revision_key_key" ON "lineup_options"("preparation_id", "revision", "key");

-- CreateIndex
CREATE UNIQUE INDEX "lineup_members_option_id_role_key" ON "lineup_members"("option_id", "role");

-- AddForeignKey
ALTER TABLE "player_synergies" ADD CONSTRAINT "player_synergies_player_a_owner_id_fkey" FOREIGN KEY ("player_a", "owner_id") REFERENCES "players"("id", "owner_id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "player_synergies" ADD CONSTRAINT "player_synergies_player_b_owner_id_fkey" FOREIGN KEY ("player_b", "owner_id") REFERENCES "players"("id", "owner_id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_team_id_owner_id_home_kind_fkey" FOREIGN KEY ("team_id", "owner_id", "home_kind") REFERENCES "teams"("id", "owner_id", "kind") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_opponent_id_owner_id_opponent_kind_fkey" FOREIGN KEY ("opponent_id", "owner_id", "opponent_kind") REFERENCES "teams"("id", "owner_id", "kind") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matchup_preparations" ADD CONSTRAINT "matchup_preparations_selected_id_id_owner_id_fkey" FOREIGN KEY ("selected_id", "id", "owner_id") REFERENCES "lineup_options"("id", "preparation_id", "owner_id") ON DELETE NO ACTION ON UPDATE RESTRICT DEFERRABLE INITIALLY IMMEDIATE;

-- AddForeignKey
ALTER TABLE "lineup_options" ADD CONSTRAINT "lineup_options_preparation_id_owner_id_fkey" FOREIGN KEY ("preparation_id", "owner_id") REFERENCES "matchup_preparations"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lineup_members" ADD CONSTRAINT "lineup_members_option_id_owner_id_fkey" FOREIGN KEY ("option_id", "owner_id") REFERENCES "lineup_options"("id", "owner_id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lineup_members" ADD CONSTRAINT "lineup_members_player_id_owner_id_fkey" FOREIGN KEY ("player_id", "owner_id") REFERENCES "players"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;


ALTER TABLE player_synergies ADD CHECK (player_a < player_b AND jsonb_typeof(evidence) = 'object');
ALTER TABLE matchup_preparations ADD CHECK (home_kind='HOME' AND opponent_kind='OPPONENT' AND revision >= 0),
  ADD CHECK ((selected_id IS NULL) = (confirmation IS NULL)),
  ADD CHECK (context IS NULL OR jsonb_typeof(context)='object'),
  ADD CHECK (confirmation IS NULL OR jsonb_typeof(confirmation)='object');
ALTER TABLE lineup_options ADD CHECK (revision > 0 AND jsonb_typeof(outcome)='object');
CREATE UNIQUE INDEX lineup_one_bench ON lineup_members(option_id) WHERE role IS NULL;

CREATE FUNCTION protect_confirmed_lineup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.confirmation IS NOT NULL THEN
    RAISE EXCEPTION 'Confirmed lineup evidence is immutable' USING ERRCODE='23514';
  END IF;
  IF NEW.selected_id IS NOT NULL AND
    (SELECT count(*) FROM lineup_members WHERE option_id=NEW.selected_id) <> 6 THEN
    RAISE EXCEPTION 'A confirmed lineup requires five starters and one bench' USING ERRCODE='23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER protect_confirmed_lineup BEFORE UPDATE OF selected_id, confirmation, context, revision, team_id, opponent_id, owner_id
  ON matchup_preparations FOR EACH ROW EXECUTE FUNCTION protect_confirmed_lineup();
COMMIT;
