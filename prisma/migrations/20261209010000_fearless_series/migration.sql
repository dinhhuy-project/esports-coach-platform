CREATE TABLE match_series (
 id uuid PRIMARY KEY, preparation_id uuid NOT NULL, owner_id uuid NOT NULL,
 best_of integer NOT NULL CHECK(best_of IN (1,3,5)), ruleset text NOT NULL CHECK(ruleset='hard-fearless-1.0.0'),
 catalog jsonb NOT NULL CHECK(jsonb_typeof(catalog)='array'), revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE(id,preparation_id,owner_id),
 FOREIGN KEY(preparation_id,owner_id) REFERENCES matchup_preparations(id,owner_id) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX match_series_preparation_id_created_at_idx ON match_series(preparation_id,created_at);
CREATE TABLE series_histories (
 series_id uuid NOT NULL REFERENCES match_series(id) ON DELETE CASCADE ON UPDATE RESTRICT,
 revision integer NOT NULL, changed_game integer NOT NULL, games jsonb NOT NULL,
 created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(series_id,revision),
 CHECK(jsonb_typeof(games)='array' AND jsonb_array_length(games) BETWEEN 0 AND 5),
 CHECK((revision=0 AND changed_game=0 AND jsonb_array_length(games)=0) OR
       (revision>0 AND changed_game BETWEEN 1 AND 5 AND jsonb_array_length(games)=changed_game))
);
ALTER TABLE draft_plans ADD COLUMN series_id uuid, ADD COLUMN game_number integer, ADD COLUMN history_revision integer,
 ADD FOREIGN KEY(series_id,preparation_id,owner_id) REFERENCES match_series(id,preparation_id,owner_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
 ADD FOREIGN KEY(series_id,history_revision) REFERENCES series_histories(series_id,revision) ON DELETE RESTRICT ON UPDATE RESTRICT,
 ADD CHECK ((series_id IS NULL AND game_number IS NULL AND history_revision IS NULL AND ruleset='standard-1.0.0')
  OR (series_id IS NOT NULL AND game_number IS NOT NULL AND game_number BETWEEN 1 AND 5 AND history_revision IS NOT NULL AND ruleset='hard-fearless-1.0.0'));
CREATE INDEX draft_plans_series_id_game_number_idx ON draft_plans(series_id,game_number);
CREATE FUNCTION protect_fearless_context() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='UPDATE' AND (OLD.series_id,OLD.game_number,OLD.history_revision) IS DISTINCT FROM (NEW.series_id,NEW.game_number,NEW.history_revision)
 THEN RAISE EXCEPTION 'Immutable series context' USING ERRCODE='23514'; END IF;
 IF NEW.series_id IS NOT NULL AND NOT EXISTS (SELECT FROM match_series WHERE id=NEW.series_id AND best_of>=NEW.game_number)
 THEN RAISE EXCEPTION 'Invalid series game' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_fearless_context BEFORE INSERT OR UPDATE OF series_id,game_number,history_revision ON draft_plans FOR EACH ROW EXECUTE FUNCTION protect_fearless_context();
CREATE TRIGGER protect_series_history BEFORE UPDATE ON series_histories FOR EACH ROW EXECUTE FUNCTION protect_tactical_revision();
