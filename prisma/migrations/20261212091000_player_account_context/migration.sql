ALTER TABLE players ADD COLUMN riot_profile JSONB CHECK (jsonb_typeof(riot_profile) = 'object');
