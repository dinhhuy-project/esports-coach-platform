BEGIN;
-- Admin may register an externally managed opponent; coaches only register their HOME team.
ALTER TABLE tournament_entries DROP CONSTRAINT tournament_entries_check;
ALTER TABLE tournament_entries ADD CHECK(revision>=0 AND rule_version>=0 AND valid_registered_roster(roster));
CREATE OR REPLACE FUNCTION valid_registered_roster(value jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE STRICT AS $$
 SELECT CASE WHEN jsonb_typeof(value)='array' AND jsonb_array_length(value)=6 THEN
   (SELECT count(DISTINCT p->>'playerId')=6 AND bool_and(COALESCE(
      jsonb_typeof(p)='object' AND p->>'playerId' ~ '^[0-9a-f-]{36}$'
      AND p->>'membershipId' ~ '^[0-9a-f-]{36}$'
      AND (p->>'primaryRole' IN ('TOP','JUNGLE','MID','ADC','SUPPORT') OR p->'primaryRole'='null'::jsonb)
      AND jsonb_typeof(p->'eligibleRoles')='array',false)) FROM jsonb_array_elements(value) p)
 ELSE false END
$$;
COMMIT;
