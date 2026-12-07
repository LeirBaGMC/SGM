resource "aws_db_subnet_group" "demo" {
  name       = var.name
  subnet_ids = aws_subnet.private[*].id
}
resource "aws_db_instance" "demo" {
  identifier                  = var.name
  engine                      = "postgres"
  engine_version              = "16"
  instance_class              = "db.t4g.micro"
  allocated_storage           = 20
  storage_type                = "gp3"
  storage_encrypted           = true
  db_name                     = "sgm"
  username                    = "sgm_admin"
  manage_master_user_password = true
  db_subnet_group_name        = aws_db_subnet_group.demo.name
  vpc_security_group_ids      = [aws_security_group.db.id]
  publicly_accessible         = false
  multi_az                    = false
  backup_retention_period     = 0
  delete_automated_backups    = true
  skip_final_snapshot         = true
  deletion_protection         = false
  apply_immediately           = true
  auto_minor_version_upgrade  = true
  copy_tags_to_snapshot       = true
}

resource "aws_s3_bucket" "demo" {
  for_each      = toset(["frontend", "evidencias"])
  bucket_prefix = "${var.name}-${each.key}-"
  force_destroy = true
}
resource "aws_s3_bucket_public_access_block" "demo" {
  for_each                = aws_s3_bucket.demo
  bucket                  = each.value.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}
resource "aws_s3_bucket_ownership_controls" "demo" {
  for_each = aws_s3_bucket.demo
  bucket   = each.value.id
  rule { object_ownership = "BucketOwnerEnforced" }
}
resource "aws_s3_bucket_server_side_encryption_configuration" "demo" {
  for_each = aws_s3_bucket.demo
  bucket   = each.value.id
  rule {
    apply_server_side_encryption_by_default { sse_algorithm = "AES256" }
  }
}
resource "aws_s3_bucket_cors_configuration" "evidencias" {
  bucket = aws_s3_bucket.demo["evidencias"].id
  cors_rule {
    allowed_headers = ["content-type", "x-amz-*"]
    allowed_methods = ["GET", "HEAD", "PUT"]
    allowed_origins = ["https://${aws_cloudfront_distribution.demo.domain_name}"]
    expose_headers  = ["ETag"]
    max_age_seconds = 300
  }
}
resource "aws_cloudwatch_log_group" "app" {
  name              = "/sgm/${var.name}"
  retention_in_days = 7
}
resource "random_password" "origin" {
  length  = 48
  special = false
}
resource "random_password" "internal" {
  length  = 48
  special = false
}
# Contraseñas de los usuarios por servicio en RDS y de RabbitMQ. Las lee la EC2; nunca salen en logs.
resource "random_password" "db_services" {
  length  = 40
  special = false
}
resource "random_password" "rabbitmq" {
  length  = 40
  special = false
}
resource "aws_secretsmanager_secret" "runtime" {
  name_prefix             = "${var.name}-runtime-"
  recovery_window_in_days = 0
}
resource "aws_secretsmanager_secret_version" "runtime" {
  secret_id = aws_secretsmanager_secret.runtime.id
  secret_string = jsonencode({
    ORIGIN_VERIFY_SECRET = random_password.origin.result
    INTERNAL_TOKEN       = random_password.internal.result
    DB_SERVICES_PASSWORD = random_password.db_services.result
    RABBITMQ_PASSWORD    = random_password.rabbitmq.result
  })
}
