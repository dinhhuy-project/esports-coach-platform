CREATE UNIQUE INDEX matchup_preparations_id_owner_id_selected_id_key
  ON matchup_preparations(id, owner_id, selected_id);

CREATE TABLE tactical_revisions (
  preparation_id uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  owner_id uuid NOT NULL,
  option_id uuid NOT NULL,
  generated jsonb NOT NULL CHECK (jsonb_typeof(generated)='object'),
  edits jsonb NOT NULL CHECK (jsonb_typeof(edits)='object'),
  finalized boolean NOT NULL DEFAULT false,
  created_at timestamptz(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (preparation_id, revision),
  CONSTRAINT tactical_revisions_preparation_id_owner_id_option_id_fkey
    FOREIGN KEY(preparation_id,owner_id,option_id) REFERENCES matchup_preparations(id,owner_id,selected_id)
    ON UPDATE RESTRICT ON DELETE RESTRICT
);

CREATE FUNCTION protect_tactical_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Tactical revisions are append only' USING ERRCODE='23514';
END $$;
CREATE TRIGGER protect_tactical_revision BEFORE UPDATE ON tactical_revisions
  FOR EACH ROW EXECUTE FUNCTION protect_tactical_revision();
