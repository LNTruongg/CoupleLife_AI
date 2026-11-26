# ==============================================================================
# Main Provider Setup & Default Resource Tagging
# ==============================================================================

terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.50"
    }
  }
}

provider "aws" {
  region = var.aws_region

  # Mandatory Resource Tagging for all supported resources
  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "InfrastructureAsCode"
      CreatedAt   = var.created_at
      ExpiresAt   = var.expires_at
      Owner       = var.owner
    }
  }
}

# Secondary provider for CloudFront ACM Certificate & WAF in us-east-1
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  default_tags {
    tags = {
      Project     = var.project_name
      Environment = var.environment
      ManagedBy   = "InfrastructureAsCode"
      CreatedAt   = var.created_at
      ExpiresAt   = var.expires_at
      Owner       = var.owner
    }
  }
}

data "aws_availability_zones" "available" {
  state = "available"
}
