BEGIN;
ALTER TABLE players ADD COLUMN solo_rank JSONB;
ALTER TABLE match_participants ADD COLUMN stats JSONB;
ALTER TABLE match_timelines ADD COLUMN payload JSONB;
ALTER TABLE sync_jobs ADD COLUMN requested_count INTEGER NOT NULL DEFAULT 50,
    ADD COLUMN checkpoint JSONB, ADD COLUMN lease_token UUID,
    ADD CONSTRAINT sync_count_bounds CHECK (requested_count BETWEEN 1 AND 50);
CREATE TABLE riot_rate_state (host TEXT PRIMARY KEY, windows JSONB NOT NULL);
COMMIT;
