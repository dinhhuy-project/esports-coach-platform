BEGIN;
ALTER TABLE teams ADD COLUMN coach_id UUID;
UPDATE teams SET coach_id=owner_id WHERE kind='HOME';
ALTER TABLE teams ADD CONSTRAINT teams_coach_id_fkey FOREIGN KEY(coach_id) REFERENCES users(id) ON DELETE RESTRICT;
CREATE UNIQUE INDEX teams_coach_id_key ON teams(coach_id);
DROP INDEX teams_one_home;
ALTER TABLE teams ADD CONSTRAINT assigned_team_home CHECK(coach_id IS NULL OR kind='HOME');
CREATE FUNCTION default_home_coach() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind='HOME' AND NEW.coach_id IS NULL AND EXISTS(SELECT 1 FROM users WHERE id=NEW.owner_id AND role='USER') THEN
   NEW.coach_id=NEW.owner_id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER default_home_coach BEFORE INSERT ON teams FOR EACH ROW EXECUTE FUNCTION default_home_coach();
ALTER TABLE scouting_reports ADD COLUMN prepared_for_team_id UUID REFERENCES teams(id) ON DELETE RESTRICT;
COMMIT;
