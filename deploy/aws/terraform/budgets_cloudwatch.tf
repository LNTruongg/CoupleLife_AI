# ==============================================================================
# AWS Budgets (30-Day Cost Control) & CloudWatch Logging
# ==============================================================================

# 1. AWS Budgets ($130 USD Target, Cumulative 30-Day Tracking, Alerts at 50, 100, 120, 140, 150)
resource "aws_budgets_budget" "demo_30day" {
  name              = "${var.project_name}-30Day-Demo-Budget"
  budget_type       = "COST"
  limit_amount      = tostring(var.budget_limit_usd)
  limit_unit        = "USD"
  time_unit         = "MONTHLY" # Monitors calendar month expenditure

  # Alert 1: 38.46% (~$50 USD) - Early tracking notification
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 38.46
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.notification_email]
  }

  # Alert 2: 76.92% (~$100 USD) - Midway checkpoint
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 76.92
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.notification_email]
  }

  # Alert 3: 92.31% (~$120 USD) - High usage alert (approaching $130 target)
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 92.31
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.notification_email]
  }

  # Alert 4: 107.69% (~$140 USD) - Budget exceeded alert ($10 allowable variance)
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 107.69
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.notification_email]
  }

  # Alert 5: 115.38% (~$150 USD) - EMERGENCY TEARDOWN THRESHOLD (Leaves $20 buffer from $170 credits)
  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 115.38
    threshold_type             = "PERCENTAGE"
    notification_type          = "ACTUAL"
    subscriber_email_addresses = [var.notification_email]
  }
}

# 2. CloudWatch Log Groups (Retention 14 days to prevent storage bloat)
resource "aws_cloudwatch_log_group" "backend" {
  name              = "/couplelife/backend"
  retention_in_days = 14

  tags = {
    Name = "${var.project_name}-Logs-Backend"
  }
}

resource "aws_cloudwatch_log_group" "ai" {
  name              = "/couplelife/ai-service"
  retention_in_days = 14

  tags = {
    Name = "${var.project_name}-Logs-AIService"
  }
}

# 3. CloudWatch Alarms for Health & High Usage
resource "aws_cloudwatch_metric_alarm" "backend_cpu" {
  alarm_name          = "${var.project_name}-Backend-CPU-High"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "Triggers when Backend EC2 CPU exceeds 80% for 10 minutes"
  dimensions = {
    InstanceId = aws_instance.backend.id
  }
}

resource "aws_cloudwatch_metric_alarm" "ai_cpu" {
  alarm_name          = "${var.project_name}-AIService-CPU-High"
  comparison_operator = "GreaterThanThreshold"
  evaluation_periods  = 2
  metric_name         = "CPUUtilization"
  namespace           = "AWS/EC2"
  period              = 300
  statistic           = "Average"
  threshold           = 80
  alarm_description   = "Triggers when AI Service EC2 CPU exceeds 80% for 10 minutes"
  dimensions = {
    InstanceId = aws_instance.ai.id
  }
}
