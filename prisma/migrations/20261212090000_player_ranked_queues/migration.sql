BEGIN;
ALTER TABLE players ADD COLUMN flex_rank JSONB;
ALTER TABLE player_role_profiles ADD COLUMN queue_id INTEGER NOT NULL DEFAULT 420
  CHECK (queue_id IN (420, 440) AND profile->>'queueId' IS NOT NULL AND (profile->>'queueId')::integer = queue_id);
ALTER TABLE player_role_profiles DROP CONSTRAINT player_role_profiles_pkey,
  ADD PRIMARY KEY (player_id, role, source, queue_id);
COMMIT;
