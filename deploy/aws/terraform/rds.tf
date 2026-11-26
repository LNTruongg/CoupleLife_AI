# ==============================================================================
# RDS PostgreSQL Database (Single-AZ, Private Subnet Group)
# ==============================================================================

# Subnet Group across 2 Private DB Subnets
resource "aws_db_subnet_group" "rds" {
  name        = "${lower(var.project_name)}-db-subnet-group"
  description = "Private Subnet Group for CoupleLife RDS PostgreSQL"
  subnet_ids  = [aws_subnet.private_db_1a.id, aws_subnet.private_db_1b.id]

  tags = {
    Name = "${var.project_name}-DB-Subnet-Group"
  }
}

# Random Master Password generated securely
resource "random_password" "db_password" {
  length  = 24
  special = false # Avoid special characters that complicate database connection strings
}

# RDS PostgreSQL Instance
resource "aws_db_instance" "postgres" {
  identifier        = "${lower(var.project_name)}-db"
  allocated_storage = 20
  max_allocated_storage = 50
  storage_type      = "gp2"
  engine            = "postgres"
  engine_version    = "16.11"
  instance_class    = var.db_instance_class

  db_name  = var.db_name
  username = var.db_username
  password = random_password.db_password.result

  db_subnet_group_name   = aws_db_subnet_group.rds.name
  vpc_security_group_ids = [aws_security_group.rds.id]
  publicly_accessible    = false
  multi_az               = false # Single-AZ for demo cost optimization

  backup_retention_period   = 7
  backup_window             = "18:00-19:00" # UTC
  maintenance_window        = "Sun:19:00-Sun:20:00" # UTC
  auto_minor_version_upgrade = true
  skip_final_snapshot       = true # Demo setting; automated script creates snapshot before teardown
  deletion_protection       = false

  storage_encrypted = true

  tags = {
    Name = "${var.project_name}-RDS-PostgreSQL"
  }
}
