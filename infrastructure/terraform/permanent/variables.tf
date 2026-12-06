variable "region" {
  type    = string
  default = "us-east-1"
}

variable "budget_email" {
  description = "Correo que recibe las alertas de presupuesto."
  type        = string
}

variable "budget_limit_usd" {
  type    = number
  default = 10
}

variable "ses_emails" {
  description = "Correos que SES puede usar en modo sandbox (remitente y destinatarios de la demo)."
  type        = list(string)
}

variable "cognito_domain_prefix" {
  description = "Prefijo único del dominio de Cognito, por ejemplo sgm-katty-2026."
  type        = string
}

variable "local_callback_urls" {
  type    = list(string)
  default = ["http://localhost:5173/auth/callback"]
}

variable "local_logout_urls" {
  type    = list(string)
  default = ["http://localhost:5173/"]
}

# Proveedores externos. Vacíos en la primera ejecución: se llenan después de
# registrar la app en Google Cloud y en Microsoft Entra.
variable "google_client_id" {
  type    = string
  default = ""
}

variable "google_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "microsoft_client_id" {
  type    = string
  default = ""
}

variable "microsoft_client_secret" {
  type      = string
  default   = ""
  sensitive = true
}

variable "microsoft_tenant" {
  description = "ID del tenant de Microsoft. El valor por defecto es el de cuentas personales (Outlook, Hotmail). Con \"common\" Cognito rechaza el token (Bad id_token issuer)."
  type        = string
  default     = "9188040d-6c67-4c5b-b112-36a304b66dad"
}

variable "demo_users" {
  description = "Cuentas nativas solo para la demo. Clave = rol."
  type        = map(string)
  default     = {}
}

variable "demo_password" {
  type      = string
  default   = ""
  sensitive = true
}

variable "ecr_repositories" {
  type = list(string)
  default = [
    "academic-service", "evidence-service", "followup-service", "notifications-service",
    "audit-service", "reports-service", "chatbot-service", "nginx",
  ]
}
