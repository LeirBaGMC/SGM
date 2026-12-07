locals {
  google_enabled    = var.google_client_id != ""
  microsoft_enabled = var.microsoft_client_id != ""
  roles             = ["admin", "coordinador", "tutor", "postulante"]

  identity_providers = concat(
    ["COGNITO"],
    local.google_enabled ? ["Google"] : [],
    local.microsoft_enabled ? ["Microsoft"] : [],
  )
}

resource "aws_cognito_user_pool" "sgm" {
  name                     = "sgm"
  username_attributes      = ["email"]
  auto_verified_attributes = ["email"]
  deletion_protection      = "ACTIVE"

  # Solo el administrador crea cuentas nativas (las de la demo).
  # Microsoft y Google sí pueden registrarse solos al primer login.
  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  password_policy {
    minimum_length    = 12
    require_lowercase = true
    require_uppercase = true
    require_numbers   = true
    require_symbols   = true
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "verified_email"
      priority = 1
    }
  }

  schema {
    name                = "email"
    attribute_data_type = "String"
    required            = true
    mutable             = true

    string_attribute_constraints {
      min_length = 3
      max_length = 254
    }
  }
}

resource "aws_cognito_user_pool_domain" "sgm" {
  domain                = var.cognito_domain_prefix
  user_pool_id          = aws_cognito_user_pool.sgm.id
  managed_login_version = 2 # Managed Login: cada cliente necesita su estilo (marca UIDE, ver abajo)
}

resource "aws_cognito_user_group" "rol" {
  for_each     = toset(local.roles)
  name         = each.value
  user_pool_id = aws_cognito_user_pool.sgm.id
}

resource "aws_cognito_identity_provider" "google" {
  count         = local.google_enabled ? 1 : 0
  user_pool_id  = aws_cognito_user_pool.sgm.id
  provider_name = "Google"
  provider_type = "Google"

  provider_details = {
    client_id        = var.google_client_id
    client_secret    = var.google_client_secret
    authorize_scopes = "openid email profile"
  }

  attribute_mapping = {
    email       = "email"
    given_name  = "given_name"
    family_name = "family_name"
    username    = "sub"
  }
}

resource "aws_cognito_identity_provider" "microsoft" {
  count         = local.microsoft_enabled ? 1 : 0
  user_pool_id  = aws_cognito_user_pool.sgm.id
  provider_name = "Microsoft"
  provider_type = "OIDC"

  provider_details = {
    client_id                 = var.microsoft_client_id
    client_secret             = var.microsoft_client_secret
    attributes_request_method = "GET"
    oidc_issuer               = "https://login.microsoftonline.com/${var.microsoft_tenant}/v2.0"
    authorize_scopes          = "openid email profile"
  }

  attribute_mapping = {
    email       = "email"
    given_name  = "given_name"
    family_name = "family_name"
    username    = "sub"
  }
}

# Cliente para desarrollo local. El cliente de la demo (callback en CloudFront)
# vive en la capa "demo", que se crea y destruye.
resource "aws_cognito_user_pool_client" "local" {
  name                                 = "sgm-local"
  user_pool_id                         = aws_cognito_user_pool.sgm.id
  generate_secret                      = false
  allowed_oauth_flows_user_pool_client = true
  allowed_oauth_flows                  = ["code"]
  allowed_oauth_scopes                 = ["openid", "email", "profile"]
  callback_urls                        = var.local_callback_urls
  logout_urls                          = var.local_logout_urls
  supported_identity_providers         = local.identity_providers
  prevent_user_existence_errors        = "ENABLED"
  enable_token_revocation              = true

  access_token_validity  = 60
  id_token_validity      = 60
  refresh_token_validity = 7

  token_validity_units {
    access_token  = "minutes"
    id_token      = "minutes"
    refresh_token = "days"
  }

  depends_on = [aws_cognito_identity_provider.google, aws_cognito_identity_provider.microsoft]
}

# Estilo del Managed Login con la marca UIDE (granate, fondo claro y logo). El mismo archivo lo usa
# el cliente de la capa demo. Se edita en infrastructure/terraform/marca/managed-login.json.
resource "aws_cognito_managed_login_branding" "local" {
  user_pool_id = aws_cognito_user_pool.sgm.id
  client_id    = aws_cognito_user_pool_client.local.id
  settings     = file("${path.module}/../marca/managed-login.json")

  asset {
    category   = "FORM_LOGO"
    color_mode = "LIGHT"
    extension  = "PNG"
    bytes      = filebase64("${path.module}/../marca/logo-uide.png")
  }
}

# ---------- Cuentas de la demo (una por rol) ----------
resource "aws_cognito_user" "demo" {
  for_each     = nonsensitive(var.demo_password == "") ? {} : var.demo_users
  user_pool_id = aws_cognito_user_pool.sgm.id
  username     = each.value
  password     = var.demo_password

  attributes = {
    email          = each.value
    email_verified = "true"
  }
}

resource "aws_cognito_user_in_group" "demo" {
  for_each     = aws_cognito_user.demo
  user_pool_id = aws_cognito_user_pool.sgm.id
  group_name   = aws_cognito_user_group.rol[each.key].name
  username     = each.value.username
}
