# ==============================================================================
# Terraform Outputs
# ==============================================================================

output "vpc_id" {
  description = "ID of the dedicated CoupleLife VPC"
  value       = aws_vpc.main.id
}

output "public_subnets" {
  description = "IDs of Public Subnets (ALB & NAT GW)"
  value       = [aws_subnet.public_1a.id, aws_subnet.public_1b.id]
}

output "private_app_subnets" {
  description = "IDs of Private App Subnets (EC2 Instances)"
  value       = [aws_subnet.private_app_1a.id, aws_subnet.private_app_1b.id]
}

output "private_db_subnets" {
  description = "IDs of Private DB Subnets (RDS PostgreSQL)"
  value       = [aws_subnet.private_db_1a.id, aws_subnet.private_db_1b.id]
}

output "ec2_backend_id" {
  description = "Instance ID of Backend EC2"
  value       = aws_instance.backend.id
}

output "ec2_backend_private_ip" {
  description = "Private IP of Backend EC2"
  value       = aws_instance.backend.private_ip
}

output "ec2_ai_service_id" {
  description = "Instance ID of AI Service EC2"
  value       = aws_instance.ai.id
}

output "ec2_ai_service_private_ip" {
  description = "Private IP of AI Service EC2"
  value       = aws_instance.ai.private_ip
}

output "rds_endpoint" {
  description = "Endpoint address of RDS PostgreSQL"
  value       = aws_db_instance.postgres.endpoint
}

output "alb_dns_name" {
  description = "Public DNS name of Application Load Balancer"
  value       = aws_lb.main.dns_name
}

output "s3_frontend_bucket" {
  description = "Name of private S3 Bucket hosting Frontend SPA"
  value       = aws_s3_bucket.frontend.id
}

output "cloudfront_domain_name" {
  description = "Primary CloudFront URL for testing the live website"
  value       = aws_cloudfront_distribution.cdn.domain_name
}

output "cloudfront_distribution_id" {
  description = "ID of CloudFront distribution for CI/CD cache invalidation"
  value       = aws_cloudfront_distribution.cdn.id
}

output "github_actions_deployer_role_arn" {
  description = "IAM Role ARN for GitHub Actions OIDC deployer"
  value       = aws_iam_role.github_actions_deployer.arn
}

output "budget_name" {
  description = "Name of AWS Budget tracking $130 USD limit"
  value       = aws_budgets_budget.demo_30day.name
}
