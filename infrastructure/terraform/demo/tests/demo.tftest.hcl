mock_provider "aws" {
  mock_data "aws_caller_identity" {
    defaults = { account_id = "123456789012" }
  }
  mock_data "aws_partition" {
    defaults = { partition = "aws" }
  }
  mock_data "aws_availability_zones" {
    defaults = { names = ["us-east-1a", "us-east-1b"] }
  }
  mock_data "aws_ssm_parameter" {
    defaults = { value = "ami-0123456789abcdef0" }
  }
  mock_resource "aws_db_instance" {
    defaults = {
      master_user_secret = [{ secret_arn = "arn:aws:secretsmanager:us-east-1:123456789012:secret:demo-db-123456", secret_status = "active", kms_key_id = "test" }]
    }
  }
}
mock_provider "random" {}
override_data {
  target = data.terraform_remote_state.permanent
  values = {
    outputs = {
      cognito_user_pool_id = "us-east-1_example"
      cognito_domain_url   = "https://example.auth.us-east-1.amazoncognito.com"
      ecr_registry         = "123456789012.dkr.ecr.us-east-1.amazonaws.com"
      ses_identidades      = ["demo@example.test"]
    }
  }
}
run "demo_contract" {
  command = plan
  assert {
    condition     = aws_db_instance.demo.publicly_accessible == false && aws_db_instance.demo.storage_encrypted && aws_db_instance.demo.skip_final_snapshot
    error_message = "RDS debe ser privado, cifrado y temporal sin snapshot final."
  }
  assert {
    condition     = aws_db_instance.demo.instance_class == "db.t4g.micro" && aws_db_instance.demo.engine_version == "16"
    error_message = "La demo exige PostgreSQL 16 en db.t4g.micro."
  }
  assert {
    condition     = aws_scheduler_schedule.daily.schedule_expression == "cron(0 8 * * ? *)" && aws_scheduler_schedule.daily.schedule_expression_timezone == "America/Guayaquil"
    error_message = "La revisión debe ejecutarse a las 08:00 de Guayaquil."
  }
  assert {
    condition     = aws_vpc_security_group_ingress_rule.cloudfront.from_port == 80 && aws_vpc_security_group_ingress_rule.cloudfront.to_port == 80
    error_message = "CloudFront solo debe entrar por el puerto 80."
  }
  assert {
    condition     = aws_cloudfront_distribution.demo.ordered_cache_behavior[0].path_pattern == "/api/*" && aws_cloudfront_distribution.demo.ordered_cache_behavior[0].viewer_protocol_policy == "https-only"
    error_message = "La API debe tener comportamiento propio y exigir HTTPS."
  }
  assert {
    condition     = alltrue([for b in aws_s3_bucket_public_access_block.demo : b.block_public_acls && b.block_public_policy && b.ignore_public_acls && b.restrict_public_buckets])
    error_message = "Todos los buckets deben bloquear acceso público."
  }
  assert {
    condition     = aws_instance.app.metadata_options[0].http_tokens == "required"
    error_message = "EC2 requiere IMDSv2."
  }
}
