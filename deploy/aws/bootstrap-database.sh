#!/bin/bash
# ==============================================================================
# Database Bootstrap & Seed — Run Once from EC2 Host via SSM
# Dynamic credential retrieval from AWS Secrets Manager (No hardcoding)
# Uses production backend container (cached from ECR) — No Docker Hub dependency
# ==============================================================================
set -euo pipefail

AWS_REGION="ap-southeast-1"
RDS_ENDPOINT="couplelife-db.cdi0omi0keio.ap-southeast-1.rds.amazonaws.com"
RDS_MASTER_SECRET_ID="${RDS_MASTER_SECRET_ID:-arn:aws:secretsmanager:${AWS_REGION}:${AWS_ACCOUNT_ID}:secret:rds!db-master-credentials}"
BACKEND_SECRET_ID="couplelife/production/backend"
IMAGE_TAG="f4ab56c"
BACKEND_IMAGE="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/couplelife-backend:${IMAGE_TAG}"

echo "=== [1/4] Retrieving Master Credentials dynamically from Secrets Manager ==="
RDS_SECRET_JSON=$(aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$RDS_MASTER_SECRET_ID" --query SecretString --output text)
MASTER_USER=$(echo "$RDS_SECRET_JSON" | jq -r .username)
MASTER_PASS=$(echo "$RDS_SECRET_JSON" | jq -r .password)

echo "=== [2/4] Retrieving Application DB Credentials from Backend Secret ==="
BACKEND_SECRET_JSON=$(aws secretsmanager get-secret-value --region "$AWS_REGION" --secret-id "$BACKEND_SECRET_ID" --query SecretString --output text)
APP_DB_URL=$(echo "$BACKEND_SECRET_JSON" | jq -r .DATABASE_URL)

# Parse APP_USER and APP_PASS from DATABASE_URL
# Format: postgresql+psycopg2://user:password@host:port/dbname
APP_USER=$(echo "$APP_DB_URL" | sed -E 's|.*://([^:]+):([^@]+)@.*|\1|')
APP_PASS=$(echo "$APP_DB_URL" | sed -E 's|.*://([^:]+):([^@]+)@.*|\2|')
DB_NAME=$(echo "$APP_DB_URL" | sed -E 's|.*/([^?]+).*|\1|')

echo "=== [3/4] Initializing Database: $DB_NAME & User: $APP_USER via Backend Container ==="
docker run --rm \
  -e RDS_HOST="$RDS_ENDPOINT" \
  -e MASTER_USER="$MASTER_USER" \
  -e MASTER_PASS="$MASTER_PASS" \
  -e DB_NAME="$DB_NAME" \
  -e APP_USER="$APP_USER" \
  -e APP_PASS="$APP_PASS" \
  "$BACKEND_IMAGE" python -c "
import os, sys, psycopg2
from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT

rds_host = os.environ['RDS_HOST']
master_user = os.environ['MASTER_USER']
master_pass = os.environ['MASTER_PASS']
db_name = os.environ['DB_NAME']
app_user = os.environ['APP_USER']
app_pass = os.environ['APP_PASS']

print(f'Connecting to {rds_host} as {master_user} to check/create database {db_name}...')
conn = psycopg2.connect(host=rds_host, user=master_user, password=master_pass, dbname='postgres', connect_timeout=10)
conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
cur = conn.cursor()
cur.execute('SELECT 1 FROM pg_database WHERE datname = %s', (db_name,))
if not cur.fetchone():
    print(f'Creating database {db_name}...')
    cur.execute(f'CREATE DATABASE \"{db_name}\"')
else:
    print(f'Database {db_name} already exists.')
cur.close()
conn.close()

print(f'Connecting to {db_name} to configure user {app_user}...')
conn2 = psycopg2.connect(host=rds_host, user=master_user, password=master_pass, dbname=db_name, connect_timeout=10)
conn2.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
cur2 = conn2.cursor()
cur2.execute(f'''
DO \$\$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = '{app_user}') THEN
    CREATE ROLE \"{app_user}\" LOGIN PASSWORD '{app_pass}';
  ELSE
    ALTER ROLE \"{app_user}\" WITH PASSWORD '{app_pass}';
  END IF;
END
\$\$;
GRANT ALL PRIVILEGES ON DATABASE \"{db_name}\" TO \"{app_user}\";
GRANT ALL ON SCHEMA public TO \"{app_user}\";
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO \"{app_user}\";
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO \"{app_user}\";
''')
cur2.close()
conn2.close()
print('Database and role configured successfully!')
"

echo "=== [4/4] Running Alembic Migrations & Seed Data via Production Backend Container ==="
docker run --rm --env-file /etc/couplelife/backend.env \
  "$BACKEND_IMAGE" \
  alembic upgrade head

docker run --rm --env-file /etc/couplelife/backend.env \
  "$BACKEND_IMAGE" \
  python scripts/seed_places.py

echo "=== Database Bootstrap & Seed Completed Successfully! ==="
