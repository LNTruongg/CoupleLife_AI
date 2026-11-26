# ==============================================================================
# AWS Secrets Manager Configuration
# ==============================================================================

# 1. Random JWT Secret Key
resource "random_password" "jwt_secret_key" {
  length  = 48
  special = false
}

# 2. Random Internal Token for Microservice Communication
resource "random_password" "internal_token" {
  length  = 48
  special = false
}

# 3. Backend Secret
resource "aws_secretsmanager_secret" "backend" {
  name                    = "couplelife/production/backend"
  description             = "Production configuration and secrets for CoupleLife Backend Gateway"
  recovery_window_in_days = 0 # Immediate deletion for clean teardown

  tags = {
    Name = "${var.project_name}-Secret-Backend"
  }
}

resource "aws_secretsmanager_secret_version" "backend" {
  secret_id = aws_secretsmanager_secret.backend.id
  secret_string = jsonencode({
    ENV             = "production"
    PORT            = "8080"
    SECRET_KEY      = random_password.jwt_secret_key.result
    INTERNAL_TOKEN  = random_password.internal_token.result
    DATABASE_URL    = "postgresql+psycopg2://${var.db_username}:${random_password.db_password.result}@${aws_route53_record.postgres.fqdn}:5432/${var.db_name}"
    AI_SERVICE_URL  = "http://${aws_route53_record.ai_service.fqdn}:8000"
    CORS_ORIGINS    = "https://${aws_cloudfront_distribution.cdn.domain_name}"
  })
}

# 4. AI Service Secret
resource "aws_secretsmanager_secret" "ai" {
  name                    = "couplelife/production/ai-service"
  description             = "Production configuration and secrets for CoupleLife AI Service Engine"
  recovery_window_in_days = 0

  tags = {
    Name = "${var.project_name}-Secret-AIService"
  }
}

resource "aws_secretsmanager_secret_version" "ai" {
  secret_id = aws_secretsmanager_secret.ai.id
  secret_string = jsonencode({
    PORT                  = "8000"
    EMBED_PROVIDER        = "cloudflare"
    AI_PROVIDER           = "groq"
    INTERNAL_API_SECRET   = random_password.internal_token.result
    # User injects these credentials before or during deployment
    CLOUDFLARE_ACCOUNT_ID = "YOUR_CLOUDFLARE_ACCOUNT_ID"
    CLOUDFLARE_API_TOKEN  = "PLACEHOLDER_INJECTED_AT_DEPLOYMENT"
    GROQ_API_KEY          = "PLACEHOLDER_INJECTED_AT_DEPLOYMENT"
    GROQ_MODEL            = "openai/gpt-oss-20b"
  })

  lifecycle {
    ignore_changes = [secret_string]
  }
}
