output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.sgm.id
}

output "cognito_issuer" {
  value = "https://cognito-idp.${var.region}.amazonaws.com/${aws_cognito_user_pool.sgm.id}"
}

output "cognito_local_client_id" {
  value = aws_cognito_user_pool_client.local.id
}

output "cognito_domain_url" {
  value = "https://${aws_cognito_user_pool_domain.sgm.domain}.auth.${var.region}.amazoncognito.com"
}

output "redirect_uri_para_google_y_microsoft" {
  description = "Pegar esta URL como URI de redirección en Google Cloud y en Microsoft Entra."
  value       = "https://${aws_cognito_user_pool_domain.sgm.domain}.auth.${var.region}.amazoncognito.com/oauth2/idpresponse"
}

output "ecr_registry" {
  value = split("/", values(aws_ecr_repository.svc)[0].repository_url)[0]
}

output "ses_identidades" {
  value = [for i in aws_sesv2_email_identity.demo : i.email_identity]
}
