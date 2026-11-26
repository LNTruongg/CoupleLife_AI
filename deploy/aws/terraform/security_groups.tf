# ==============================================================================
# Security Groups — Zero Public SSH, Strict Tier Isolation
# (Standalone rules used to prevent Terraform dependency cycles)
# ==============================================================================

# 1. ALB Security Group (Public)
resource "aws_security_group" "alb" {
  name        = "${var.project_name}-SG-ALB"
  description = "Controls public inbound traffic to Application Load Balancer"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-SG-ALB"
  }
}

# 2. Backend EC2 Security Group (Private App Subnet)
resource "aws_security_group" "backend" {
  name        = "${var.project_name}-SG-EC2-Backend"
  description = "Controls traffic to Backend Gateway instance"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-SG-EC2-Backend"
  }
}

# 3. AI Service EC2 Security Group (Private App Subnet)
resource "aws_security_group" "ai" {
  name        = "${var.project_name}-SG-EC2-AI"
  description = "Controls traffic to AI Service instance"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-SG-EC2-AI"
  }
}

# 4. RDS PostgreSQL Security Group (Private DB Subnet)
resource "aws_security_group" "rds" {
  name        = "${var.project_name}-SG-RDS"
  description = "Controls access to RDS PostgreSQL database"
  vpc_id      = aws_vpc.main.id

  tags = {
    Name = "${var.project_name}-SG-RDS"
  }
}

# ==============================================================================
# Security Group Rules: ALB
# ==============================================================================

resource "aws_security_group_rule" "alb_ingress_https" {
  type              = "ingress"
  security_group_id = aws_security_group.alb.id
  description       = "Allow HTTPS from anywhere"
  from_port         = 443
  to_port           = 443
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
}

resource "aws_security_group_rule" "alb_ingress_http" {
  type              = "ingress"
  security_group_id = aws_security_group.alb.id
  description       = "Allow HTTP for redirect to HTTPS"
  from_port         = 80
  to_port           = 80
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
}

resource "aws_security_group_rule" "alb_egress_backend" {
  type                     = "egress"
  security_group_id        = aws_security_group.alb.id
  description              = "Allow outbound to Backend EC2 port 8080 only"
  from_port                = 8080
  to_port                  = 8080
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.backend.id
}

# ==============================================================================
# Security Group Rules: Backend EC2
# ==============================================================================

resource "aws_security_group_rule" "backend_ingress_alb" {
  type                     = "ingress"
  security_group_id        = aws_security_group.backend.id
  description              = "Allow HTTP from ALB on port 8080"
  from_port                = 8080
  to_port                  = 8080
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.alb.id
}

resource "aws_security_group_rule" "backend_egress_ai" {
  type                     = "egress"
  security_group_id        = aws_security_group.backend.id
  description              = "Allow internal communication to AI Service"
  from_port                = 8000
  to_port                  = 8000
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.ai.id
}

resource "aws_security_group_rule" "backend_egress_rds" {
  type                     = "egress"
  security_group_id        = aws_security_group.backend.id
  description              = "Allow SQL communication to RDS PostgreSQL"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.rds.id
}

resource "aws_security_group_rule" "backend_egress_nat" {
  type              = "egress"
  security_group_id = aws_security_group.backend.id
  description       = "Allow outbound HTTPS via NAT Gateway"
  from_port         = 443
  to_port           = 443
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
}

# ==============================================================================
# Security Group Rules: AI Service EC2
# ==============================================================================

resource "aws_security_group_rule" "ai_ingress_backend" {
  type                     = "ingress"
  security_group_id        = aws_security_group.ai.id
  description              = "Allow internal traffic from Backend on port 8000"
  from_port                = 8000
  to_port                  = 8000
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.backend.id
}

resource "aws_security_group_rule" "ai_egress_nat" {
  type              = "egress"
  security_group_id = aws_security_group.ai.id
  description       = "Allow outbound HTTPS to Cloudflare and Groq APIs via NAT Gateway"
  from_port         = 443
  to_port           = 443
  protocol          = "tcp"
  cidr_blocks       = ["0.0.0.0/0"]
}

# ==============================================================================
# Security Group Rules: RDS PostgreSQL
# ==============================================================================

resource "aws_security_group_rule" "rds_ingress_backend" {
  type                     = "ingress"
  security_group_id        = aws_security_group.rds.id
  description              = "Allow PostgreSQL access strictly from Backend EC2"
  from_port                = 5432
  to_port                  = 5432
  protocol                 = "tcp"
  source_security_group_id = aws_security_group.backend.id
}
