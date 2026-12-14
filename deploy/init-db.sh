#!/bin/sh
set -eu
psql --username postgres --dbname "$POSTGRES_DB" --set=ON_ERROR_STOP=1   --set=app_password="$APP_DB_PASSWORD" --set=app_db="$POSTGRES_DB" <<'SQL'
CREATE ROLE coach_release LOGIN PASSWORD :'app_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION;
ALTER DATABASE :"app_db" OWNER TO coach_release;
SQL
