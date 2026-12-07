BEGIN;
CREATE TABLE player_role_profiles (
    player_id UUID NOT NULL,
    owner_id UUID NOT NULL,
    role "Role" NOT NULL,
    source "MatchSource" NOT NULL,
    algorithm_version TEXT NOT NULL,
    computed_at TIMESTAMPTZ(3) NOT NULL,
    profile JSONB NOT NULL CHECK (jsonb_typeof(profile) = 'object'),
    overrides JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(overrides) = 'object'),
    PRIMARY KEY (player_id, role, source),
    FOREIGN KEY (player_id, owner_id) REFERENCES players(id, owner_id) ON DELETE CASCADE ON UPDATE RESTRICT
);
COMMIT;
