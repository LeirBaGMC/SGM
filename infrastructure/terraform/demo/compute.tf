data "aws_ssm_parameter" "al2023" {
  name = "/aws/service/ami-amazon-linux-latest/al2023-ami-kernel-default-x86_64"
}
data "aws_ecr_repository" "service" {
  for_each = local.services
  name     = "sgm/${each.value}"
}
resource "aws_iam_role" "app" {
  name_prefix = "${var.name}-ec2-"
  assume_role_policy = jsonencode({ Version = "2012-10-17", Statement = [{
    Effect = "Allow", Principal = { Service = "ec2.amazonaws.com" }, Action = "sts:AssumeRole"
  }] })
}
resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.app.name
  policy_arn = "arn:${local.partition}:iam::aws:policy/AmazonSSMManagedInstanceCore"
}
resource "aws_iam_role_policy" "app" {
  role = aws_iam_role.app.id
  policy = jsonencode({ Version = "2012-10-17", Statement = concat([
    { Effect = "Allow", Action = ["ecr:GetAuthorizationToken"], Resource = "*" },
    { Effect = "Allow", Action = ["ecr:BatchCheckLayerAvailability", "ecr:GetDownloadUrlForLayer", "ecr:BatchGetImage"], Resource = [for repo in data.aws_ecr_repository.service : repo.arn] },
    { Effect = "Allow", Action = ["s3:ListBucket"], Resource = aws_s3_bucket.demo["evidencias"].arn },
    { Effect = "Allow", Action = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"], Resource = "${aws_s3_bucket.demo["evidencias"].arn}/*" },
    { Effect = "Allow", Action = ["bedrock:InvokeModel", "bedrock:InvokeModelWithResponseStream"], Resource = [for id in var.bedrock_model_ids : "arn:${local.partition}:bedrock:${var.region}::foundation-model/${id}"] },
    { Effect = "Allow", Action = ["sqs:ReceiveMessage", "sqs:DeleteMessage", "sqs:ChangeMessageVisibility", "sqs:GetQueueAttributes"], Resource = aws_sqs_queue.daily.arn },
    { Effect = "Allow", Action = ["secretsmanager:GetSecretValue"], Resource = [aws_secretsmanager_secret.runtime.arn, aws_db_instance.demo.master_user_secret[0].secret_arn] },
    { Effect = "Allow", Action = ["logs:CreateLogStream", "logs:PutLogEvents", "logs:DescribeLogStreams"], Resource = "${aws_cloudwatch_log_group.app.arn}:*" },
    { Effect = "Allow", Action = ["cognito-idp:AdminGetUser", "cognito-idp:AdminListGroupsForUser", "cognito-idp:AdminAddUserToGroup", "cognito-idp:AdminRemoveUserFromGroup", "cognito-idp:AdminEnableUser", "cognito-idp:AdminDisableUser"], Resource = local.pool_arn }
    ], length(data.terraform_remote_state.permanent.outputs.ses_identidades) > 0 ? [{
      Effect   = "Allow", Action = ["ses:SendEmail", "ses:SendRawEmail"],
      Resource = [for identity in data.terraform_remote_state.permanent.outputs.ses_identidades : "arn:${local.partition}:ses:${var.region}:${local.account_id}:identity/${identity}"]
  }] : []) })
}
resource "aws_iam_instance_profile" "app" {
  name_prefix = "${var.name}-"
  role        = aws_iam_role.app.name
}
resource "aws_instance" "app" {
  ami                         = data.aws_ssm_parameter.al2023.value
  instance_type               = var.instance_type
  subnet_id                   = aws_subnet.public.id
  associate_public_ip_address = true
  vpc_security_group_ids      = [aws_security_group.app.id, aws_security_group.cloudfront.id]
  iam_instance_profile        = aws_iam_instance_profile.app.name
  user_data_replace_on_change = true
  user_data = templatefile("${path.module}/user-data.sh.tftpl", {
    compose_version = var.compose_version
    region          = var.region
    secret_arn      = aws_secretsmanager_secret.runtime.arn
    log_group       = aws_cloudwatch_log_group.app.name
  })
  metadata_options {
    http_tokens                 = "required"
    http_endpoint               = "enabled"
    http_put_response_hop_limit = 2
  }
  root_block_device {
    encrypted             = true
    volume_size           = 30
    volume_type           = "gp3"
    delete_on_termination = true
  }
  tags       = { Name = var.name }
  depends_on = [aws_route_table_association.public, aws_iam_role_policy.app, aws_iam_role_policy_attachment.ssm, aws_secretsmanager_secret_version.runtime]
}
