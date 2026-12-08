ALTER TABLE team_rosters ALTER COLUMN primary_role DROP NOT NULL;
ALTER TABLE team_rosters DROP CONSTRAINT roster_valid_roles;
ALTER TABLE team_rosters ADD CONSTRAINT roster_valid_roles CHECK (
  (team_kind='OPPONENT' AND primary_role IS NULL AND cardinality(eligible_roles)=0)
  OR (primary_role IS NOT NULL AND primary_role=ANY(eligible_roles)
    AND cardinality(eligible_roles) BETWEEN 1 AND 5 AND array_ndims(eligible_roles)=1
    AND cardinality(eligible_roles)=distinct_role_count(eligible_roles))
);
CREATE TABLE scouting_reports (
  id uuid PRIMARY KEY, owner_id uuid NOT NULL, opponent_id uuid NOT NULL,
  kind "TeamKind" NOT NULL DEFAULT 'OPPONENT' CHECK (kind='OPPONENT'),
  computed_at timestamptz(3) NOT NULL, evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object'),
  CONSTRAINT scouting_reports_opponent_id_owner_id_kind_fkey FOREIGN KEY(opponent_id,owner_id,kind)
    REFERENCES teams(id,owner_id,kind) ON UPDATE RESTRICT ON DELETE RESTRICT
);
CREATE UNIQUE INDEX scouting_reports_id_opponent_id_owner_id_key ON scouting_reports(id,opponent_id,owner_id);
CREATE INDEX scouting_reports_owner_id_opponent_id_computed_at_idx ON scouting_reports(owner_id,opponent_id,computed_at);
ALTER TABLE matchup_preparations ADD COLUMN scouting_id uuid,
  ADD CHECK (scouting_id IS NULL OR opponent_id IS NOT NULL),
  ADD CONSTRAINT matchup_preparations_scouting_id_opponent_id_owner_id_fkey FOREIGN KEY(scouting_id,opponent_id,owner_id)
    REFERENCES scouting_reports(id,opponent_id,owner_id) ON UPDATE RESTRICT ON DELETE RESTRICT;
CREATE FUNCTION protect_scouting_report() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Saved scouting evidence is immutable' USING ERRCODE='23514';
END $$;
CREATE TRIGGER protect_scouting_report BEFORE UPDATE ON scouting_reports
  FOR EACH ROW EXECUTE FUNCTION protect_scouting_report();
CREATE TRIGGER protect_attached_report BEFORE UPDATE OF scouting_id ON matchup_preparations
  FOR EACH ROW WHEN (OLD.scouting_id IS NOT NULL AND NEW.scouting_id IS DISTINCT FROM OLD.scouting_id)
  EXECUTE FUNCTION protect_scouting_report();
