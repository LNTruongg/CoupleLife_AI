#!/bin/bash
# ==============================================================================
# Database Bootstrap & Seed — Run Once from EC2 Host via SSM
# Dynamic credential retrieval from AWS Secrets Manager (No hardcoding)
# ==============================================================================
set -euo pipefail

AWS_REGION="ap-southeast-1"
RDS_ENDPOINT="couplelife-db.cdi0omi0keio.ap-southeast-1.rds.amazonaws.com"
RDS_MASTER_SECRET_ID="arn:aws:secretsmanager:ap-southeast-1:762948750428:secret:rds!db-master-credentials"
BACKEND_SECRET_ID="couplelife/production/backend"

echo "=== [1/4] Retrieving Master Credentials dynamically from Secrets Manager ==="
RDS_SECRET_JSON=$(aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$RDS_MASTER_SECRET_ID" --query SecretString --output text)
MASTER_USER=$(echo "$RDS_SECRET_JSON" | jq -r .username)
export PGPASSWORD=$(echo "$RDS_SECRET_JSON" | jq -r .password)

echo "=== [2/4] Retrieving Application DB Credentials from Backend Secret ==="
BACKEND_SECRET_JSON=$(aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$BACKEND_SECRET_ID" --query SecretString --output text)
APP_DB_URL=$(echo "$BACKEND_SECRET_JSON" | jq -r .DATABASE_URL)

# Parse APP_USER and APP_PASS from DATABASE_URL
# Format: postgresql+psycopg2://user:password@host:port/dbname
APP_USER=$(echo "$APP_DB_URL" | sed -E 's|.*://([^:]+):([^@]+)@.*|\1|')
APP_PASS=$(echo "$APP_DB_URL" | sed -E 's|.*://([^:]+):([^@]+)@.*|\2|')
DB_NAME=$(echo "$APP_DB_URL" | sed -E 's|.*/([^?]+).*|\1|')

echo "=== [3/4] Initializing Database: $DB_NAME & User: $APP_USER ==="
# 1. Create database if not exists
docker run --rm -e PGPASSWORD="$PGPASSWORD" postgres:17-alpine psql -h "$RDS_ENDPOINT" -U "$MASTER_USER" -d postgres -tc "SELECT 1 FROM pg_database WHERE datname = '$DB_NAME'" | grep -q 1 || \
docker run --rm -e PGPASSWORD="$PGPASSWORD" postgres:17-alpine psql -h "$RDS_ENDPOINT" -U "$MASTER_USER" -d postgres -c "CREATE DATABASE $DB_NAME;"

# 2. Create app user and grant permissions
docker run --rm -e PGPASSWORD="$PGPASSWORD" postgres:17-alpine psql -h "$RDS_ENDPOINT" -U "$MASTER_USER" -d "$DB_NAME" -c "
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '$APP_USER') THEN
    CREATE ROLE $APP_USER LOGIN PASSWORD '$APP_PASS';
  ELSE
    ALTER ROLE $APP_USER WITH PASSWORD '$APP_PASS';
  END IF;
END
\$\$;
GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $APP_USER;
GRANT ALL ON SCHEMA public TO $APP_USER;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO $APP_USER;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO $APP_USER;
"

echo "=== [4/4] Running Alembic Migrations & Seed Data via Production Backend Container ==="
docker run --rm --env-file /etc/couplelife/backend.env \
  762948750428.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:f4ab56c \
  alembic upgrade head

docker run --rm --env-file /etc/couplelife/backend.env \
  762948750428.dkr.ecr.ap-southeast-1.amazonaws.com/couplelife-backend:f4ab56c \
  python scripts/seed_places.py

echo "=== Database Bootstrap & Seed Completed Successfully! ==="
