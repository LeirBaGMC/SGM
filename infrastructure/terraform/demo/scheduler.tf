resource "aws_sqs_queue" "failed" {
  name                      = "${var.name}-daily-review-dlq"
  message_retention_seconds = 1209600
  sqs_managed_sse_enabled   = true
}
resource "aws_sqs_queue" "daily" {
  name                       = "${var.name}-daily-review"
  visibility_timeout_seconds = 120
  message_retention_seconds  = 86400
  sqs_managed_sse_enabled    = true
  redrive_policy             = jsonencode({ deadLetterTargetArn = aws_sqs_queue.failed.arn, maxReceiveCount = 3 })
}
resource "aws_scheduler_schedule_group" "demo" { name = var.name }
resource "aws_iam_role" "scheduler" {
  name_prefix = "${var.name}-scheduler-"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect    = "Allow", Principal = { Service = "scheduler.amazonaws.com" }, Action = "sts:AssumeRole",
    Condition = { StringEquals = { "aws:SourceAccount" = local.account_id }, ArnEquals = { "aws:SourceArn" = aws_scheduler_schedule_group.demo.arn } }
  }] })
}
resource "aws_iam_role_policy" "scheduler" {
  role = aws_iam_role.scheduler.id
  policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Action = ["sqs:SendMessage"], Resource = [aws_sqs_queue.daily.arn, aws_sqs_queue.failed.arn]
  }] })
}
resource "aws_scheduler_schedule" "daily" {
  name                         = "daily-review"
  group_name                   = aws_scheduler_schedule_group.demo.name
  schedule_expression          = "cron(0 8 * * ? *)"
  schedule_expression_timezone = "America/Guayaquil"
  flexible_time_window { mode = "OFF" }
  target {
    arn      = aws_sqs_queue.daily.arn
    role_arn = aws_iam_role.scheduler.arn
    # Scheduler sustituye el marcador literal. jsonencode escapa los delimitadores.
    input = <<-JSON
      {"tipo":"revision.diaria","scheduledTime":"<aws.scheduler.scheduled-time>"}
    JSON
    retry_policy {
      maximum_event_age_in_seconds = 3600
      maximum_retry_attempts       = 3
    }
    dead_letter_config { arn = aws_sqs_queue.failed.arn }
  }
  depends_on = [aws_iam_role_policy.scheduler]
}
