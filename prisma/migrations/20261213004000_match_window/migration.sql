-- Preserve old jobs/checkpoints; only new rows use the new default.
ALTER TABLE sync_jobs ALTER COLUMN requested_count SET DEFAULT 20;
