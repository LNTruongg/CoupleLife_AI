# ==============================================================================
# AWS WAF v2 (Web Application Firewall & Rate Limiting)
# ==============================================================================

resource "aws_wafv2_web_acl" "main" {
  name        = "${var.project_name}-WAF"
  description = "WAF protecting CoupleLife APIs against DDoS and common attacks"
  scope       = "REGIONAL" # Regional scope for ALB

  default_action {
    allow {}
  }

  # Rule 1: IP Rate Limiting (Chống spam request / DoS: max 300 requests / 5 mins per IP)
  rule {
    name     = "RateLimitRule"
    priority = 1

    action {
      block {}
    }

    statement {
      rate_based_statement {
        limit              = 300
        aggregate_key_type = "IP"
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "CoupleLifeRateLimitMetric"
      sampled_requests_enabled   = true
    }
  }

  # Rule 2: AWS Managed Rules Common Rule Set (SQLi, XSS, Bad Inputs)
  rule {
    name     = "AWSManagedRulesCommonRuleSet"
    priority = 2

    override_action {
      none {}
    }

    statement {
      managed_rule_group_statement {
        name        = "AWSManagedRulesCommonRuleSet"
        vendor_name = "AWS"

        rule_action_override {
          name = "SizeRestrictions_BODY"
          action_to_use {
            count {}
          }
        }
      }
    }

    visibility_config {
      cloudwatch_metrics_enabled = true
      metric_name                = "CoupleLifeCommonRuleSetMetric"
      sampled_requests_enabled   = true
    }
  }

  visibility_config {
    cloudwatch_metrics_enabled = true
    metric_name                = "CoupleLifeWAFWebACLMetric"
    sampled_requests_enabled   = true
  }

  tags = {
    Name = "${var.project_name}-WAF"
  }
}

# Associate WAF with Application Load Balancer
resource "aws_wafv2_web_acl_association" "alb" {
  resource_arn = aws_lb.main.arn
  web_acl_arn  = aws_wafv2_web_acl.main.arn
}
