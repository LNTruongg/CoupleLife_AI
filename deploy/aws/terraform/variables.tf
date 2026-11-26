# ==============================================================================
# Variables — CoupleLife AI AWS Infrastructure
# ==============================================================================

variable "aws_region" {
  type        = string
  description = "Primary AWS region for deployment"
  default     = "ap-southeast-1"
}

variable "project_name" {
  type        = string
  description = "Project identifier for tagging and resource naming"
  default     = "CoupleLifeAI"
}

variable "environment" {
  type        = string
  description = "Deployment environment name"
  default     = "ProductionDemo"
}

variable "owner" {
  type        = string
  description = "Project owner"
  default     = "ProjectOwner"
}

variable "created_at" {
  type        = string
  description = "Creation date (YYYY-MM-DD)"
  default     = "2026-11-26"
}

variable "expires_at" {
  type        = string
  description = "Expiration date after 30-day demo (YYYY-MM-DD)"
  default     = "2026-12-26"
}

# ==============================================================================
# Architecture Toggle: 1 NAT Gateway (Demo) vs 2 NAT Gateways (Target Production)
# ==============================================================================
variable "nat_gateway_count" {
  type        = number
  description = "Number of NAT Gateways (1 for Production Demo cost optimization, 2 for Multi-AZ Target Architecture)"
  default     = 1

  validation {
    condition     = contains([1, 2], var.nat_gateway_count)
    error_message = "nat_gateway_count must be either 1 (Cost-Optimized Demo) or 2 (Full HA Target)."
  }
}

variable "vpc_cidr" {
  type        = string
  description = "CIDR block for the dedicated VPC"
  default     = "10.0.0.0/16"
}

variable "ec2_instance_type" {
  type        = string
  description = "EC2 instance size for Backend and AI Service"
  default     = "t3.micro"
}

variable "db_instance_class" {
  type        = string
  description = "RDS instance class for PostgreSQL"
  default     = "db.t3.micro"
}

variable "db_name" {
  type        = string
  description = "PostgreSQL initial database name"
  default     = "couplelife_db"
}

variable "db_username" {
  type        = string
  description = "PostgreSQL master username"
  default     = "couplelife_admin"
}

variable "budget_limit_usd" {
  type        = number
  description = "Total spending limit for 30-day demo in USD"
  default     = 130.0
}

variable "notification_email" {
  type        = string
  description = "Email address for AWS Budget and CloudWatch alerts"
  default     = "admin@couplelife.vn"
}

variable "domain_name" {
  type        = string
  description = "Custom domain name (optional, leaves blank to use CloudFront/ALB default domains)"
  default     = ""
}


variable "cloudflare_account_id" {
  type        = string
  description = "Cloudflare Account ID for Workers AI"
  default     = "YOUR_CLOUDFLARE_ACCOUNT_ID"
}

variable "cloudflare_api_token" {
  type        = string
  description = "Cloudflare API Token for Workers AI inference"
  sensitive   = true
  default     = ""
}

variable "groq_api_key" {
  type        = string
  description = "Groq API Key for LLM model inference"
  sensitive   = true
  default     = ""
}
