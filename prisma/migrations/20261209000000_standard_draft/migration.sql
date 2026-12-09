CREATE TABLE draft_plans (
  id uuid PRIMARY KEY,
  preparation_id uuid NOT NULL,
  owner_id uuid NOT NULL,
  option_id uuid NOT NULL,
  own_side "Side" NOT NULL,
  ruleset text NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  assignments jsonb NOT NULL CHECK (jsonb_typeof(assignments)='object'),
  catalog jsonb NOT NULL CHECK (jsonb_typeof(catalog)='array' AND jsonb_array_length(catalog)>=20),
  tactical_revision integer,
  created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(preparation_id,owner_id,option_id) REFERENCES matchup_preparations(id,owner_id,selected_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  FOREIGN KEY(preparation_id,tactical_revision) REFERENCES tactical_revisions(preparation_id,revision) ON DELETE RESTRICT ON UPDATE RESTRICT
);
CREATE INDEX draft_plans_preparation_id_created_at_idx ON draft_plans(preparation_id,created_at);
CREATE TABLE draft_actions (
  draft_id uuid NOT NULL REFERENCES draft_plans(id) ON DELETE CASCADE ON UPDATE RESTRICT,
  sequence integer NOT NULL CHECK (sequence BETWEEN 1 AND 20),
  kind text NOT NULL CHECK (kind IN ('BAN','PICK')),
  side "Side" NOT NULL,
  champion_id integer NOT NULL REFERENCES champions(id) ON DELETE RESTRICT ON UPDATE RESTRICT,
  PRIMARY KEY(draft_id,sequence),
  UNIQUE(draft_id,champion_id)
);
CREATE FUNCTION protect_standard_draft() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF OLD.tactical_revision IS NOT NULL OR
     (NEW.id,NEW.preparation_id,NEW.owner_id,NEW.option_id,NEW.own_side,NEW.ruleset,NEW.catalog)
     IS DISTINCT FROM (OLD.id,OLD.preparation_id,OLD.owner_id,OLD.option_id,OLD.own_side,OLD.ruleset,OLD.catalog)
  THEN RAISE EXCEPTION 'Immutable draft context' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_standard_draft BEFORE UPDATE ON draft_plans
  FOR EACH ROW EXECUTE FUNCTION protect_standard_draft();
CREATE FUNCTION protect_standard_actions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN RAISE EXCEPTION 'Replace draft turns via undo' USING ERRCODE='23514'; END IF;
  IF EXISTS(SELECT 1 FROM draft_plans WHERE id=COALESCE(NEW.draft_id,OLD.draft_id) AND tactical_revision IS NOT NULL)
  THEN RAISE EXCEPTION 'Confirmed draft' USING ERRCODE='23514'; END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER protect_standard_actions BEFORE INSERT OR UPDATE OR DELETE ON draft_actions
  FOR EACH ROW EXECUTE FUNCTION protect_standard_actions();
