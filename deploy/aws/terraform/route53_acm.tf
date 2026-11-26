# ==============================================================================
# Route 53 Private Hosted Zone (Backend -> AI Service Internal DNS Resolution)
# ==============================================================================

# 1. Route 53 Private Hosted Zone associated with VPC
resource "aws_route53_zone" "internal" {
  name = "couplelife.internal"

  vpc {
    vpc_id     = aws_vpc.main.id
    vpc_region = var.aws_region
  }

  comment = "Private DNS resolution for internal microservices within VPC"

  tags = {
    Name = "${var.project_name}-Private-DNS"
  }
}

# 2. DNS Record for AI Service Engine (ai.couplelife.internal -> Private IP)
resource "aws_route53_record" "ai_service" {
  zone_id = aws_route53_zone.internal.zone_id
  name    = "ai.couplelife.internal"
  type    = "A"
  ttl     = 60
  records = [aws_instance.ai.private_ip]
}

# 3. DNS Record for Backend Gateway (backend.couplelife.internal -> Private IP)
resource "aws_route53_record" "backend" {
  zone_id = aws_route53_zone.internal.zone_id
  name    = "backend.couplelife.internal"
  type    = "A"
  ttl     = 60
  records = [aws_instance.backend.private_ip]
}

# 4. DNS Record for RDS Database (postgres.couplelife.internal -> CNAME)
resource "aws_route53_record" "postgres" {
  zone_id = aws_route53_zone.internal.zone_id
  name    = "postgres.couplelife.internal"
  type    = "CNAME"
  ttl     = 60
  records = [aws_db_instance.postgres.address]
}
