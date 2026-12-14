BEGIN;
CREATE FUNCTION validate_tournament_registration() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE matches integer; current_version integer;
BEGIN
 IF TG_OP='UPDATE' AND (NEW.team_id IS DISTINCT FROM OLD.team_id OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
 OR NEW.tournament_id IS DISTINCT FROM OLD.tournament_id OR NEW.kind IS DISTINCT FROM OLD.kind) THEN
   RAISE EXCEPTION 'Registration identity is immutable' USING ERRCODE='23514';
 END IF;
 SELECT revision INTO current_version FROM tournaments WHERE id=NEW.tournament_id FOR SHARE;
 IF NEW.rule_version IS DISTINCT FROM current_version THEN
   RAISE EXCEPTION 'Registration requires current tournament rules' USING ERRCODE='23514';
 END IF;
 PERFORM id FROM teams WHERE id=NEW.team_id FOR SHARE;
 IF NOT valid_registered_roster(NEW.roster) THEN
   RAISE EXCEPTION 'Six distinct registered players required' USING ERRCODE='23514';
 END IF;
 SELECT count(*) INTO matches FROM jsonb_to_recordset(NEW.roster)
   AS r("playerId" uuid,"membershipId" uuid,"primaryRole" text,"eligibleRoles" jsonb)
 JOIN team_rosters m ON m.id=r."membershipId" AND m.player_id=r."playerId"
   AND m.owner_id=NEW.owner_id AND m.team_id=NEW.team_id AND m.active_to IS NULL
 WHERE m.primary_role::text IS NOT DISTINCT FROM r."primaryRole"
   AND to_jsonb(m.eligible_roles) @> r."eligibleRoles"
   AND cardinality(m.eligible_roles)=jsonb_array_length(r."eligibleRoles");
 IF matches<>6 THEN RAISE EXCEPTION 'Registration members must belong to this team with current roles' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_registration BEFORE INSERT OR UPDATE ON tournament_entries
 FOR EACH ROW EXECUTE FUNCTION validate_tournament_registration();
CREATE OR REPLACE FUNCTION protect_tournament_context() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE home_row tournament_entries; away_row tournament_entries; tournament_row tournaments;
BEGIN
 IF TG_OP='INSERT' THEN
   IF NEW.tournament_id IS NULL THEN RAISE EXCEPTION 'Tournament required' USING ERRCODE='23514'; END IF;
   SELECT * INTO tournament_row FROM tournaments WHERE id=NEW.tournament_id FOR SHARE;
   SELECT * INTO home_row FROM tournament_entries WHERE id=NEW.registration_id;
   SELECT * INTO away_row FROM tournament_entries WHERE id=NEW.opponent_registration_id;
   IF NEW.tournament_context->>'tournamentId' IS DISTINCT FROM NEW.tournament_id::text
     OR NEW.tournament_context->>'ruleVersion' IS DISTINCT FROM tournament_row.revision::text
     OR NEW.tournament_context->'rules' IS DISTINCT FROM tournament_row.rules
     OR home_row.rule_version IS DISTINCT FROM tournament_row.revision
     OR away_row.rule_version IS DISTINCT FROM tournament_row.revision
     OR NEW.tournament_context->'home'->>'id' IS DISTINCT FROM NEW.registration_id::text
     OR NEW.tournament_context->'away'->>'id' IS DISTINCT FROM NEW.opponent_registration_id::text
     OR NEW.tournament_context->'home'->'roster' IS DISTINCT FROM home_row.roster
     OR NEW.tournament_context->'away'->'roster' IS DISTINCT FROM away_row.roster
     OR NEW.tournament_context->'home'->>'revision' IS DISTINCT FROM home_row.revision::text
     OR NEW.tournament_context->'away'->>'revision' IS DISTINCT FROM away_row.revision::text THEN
     RAISE EXCEPTION 'Tournament snapshot does not match registered evidence' USING ERRCODE='23514';
   END IF;
 ELSE
   IF NEW.tournament_id IS DISTINCT FROM OLD.tournament_id OR NEW.registration_id IS DISTINCT FROM OLD.registration_id
     OR NEW.opponent_registration_id IS DISTINCT FROM OLD.opponent_registration_id
     OR NEW.tournament_context IS DISTINCT FROM OLD.tournament_context THEN
     RAISE EXCEPTION 'Tournament evidence is immutable' USING ERRCODE='23514';
   END IF;
 END IF;
 RETURN NEW;
END $$;
COMMIT;
