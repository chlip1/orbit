resource "aws_cognito_user_pool" "users" {
  name                = "${var.service_name}-users"
  deletion_protection = "ACTIVE"

  username_configuration {
    case_sensitive = false
  }

  password_policy {
    minimum_length                   = 12
    require_lowercase                = true
    require_numbers                  = true
    require_symbols                  = false
    require_uppercase                = false
    temporary_password_validity_days = 7
  }

  admin_create_user_config {
    allow_admin_create_user_only = true
  }

  account_recovery_setting {
    recovery_mechanism {
      name     = "admin_only"
      priority = 1
    }
  }
}

resource "aws_cognito_user_pool_client" "web" {
  name         = "${var.service_name}-web"
  user_pool_id = aws_cognito_user_pool.users.id

  generate_secret              = false
  explicit_auth_flows          = ["ALLOW_USER_PASSWORD_AUTH", "ALLOW_REFRESH_TOKEN_AUTH"]
  supported_identity_providers = ["COGNITO"]

  access_token_validity  = 1
  id_token_validity      = 1
  refresh_token_validity = 365

  token_validity_units {
    access_token  = "hours"
    id_token      = "hours"
    refresh_token = "days"
  }

  prevent_user_existence_errors = "ENABLED"
}

resource "aws_apigatewayv2_authorizer" "cognito" {
  api_id           = aws_apigatewayv2_api.api.id
  name             = "${var.service_name}-cognito"
  authorizer_type  = "JWT"
  identity_sources = ["$request.header.Authorization"]

  jwt_configuration {
    audience = [aws_cognito_user_pool_client.web.id]
    issuer   = "https://${aws_cognito_user_pool.users.endpoint}"
  }
}

resource "aws_apigatewayv2_route" "health" {
  api_id    = aws_apigatewayv2_api.api.id
  route_key = "GET ${local.api_base_path}/health"
  target    = "integrations/${aws_apigatewayv2_integration.api.id}"
}

# Admini: zakładają grupy i konta z poziomu apki. Claim cognito:groups trafia do tokenu.
resource "aws_cognito_user_group" "admins" {
  name         = "admins"
  user_pool_id = aws_cognito_user_pool.users.id
  description  = "Orbit admins: manage groups and accounts"
}

resource "aws_cognito_user_in_group" "admins" {
  for_each     = toset(var.admin_usernames)
  user_pool_id = aws_cognito_user_pool.users.id
  group_name   = aws_cognito_user_group.admins.name
  username     = each.value
}

resource "aws_cognito_user_group" "workouts" {
  name         = "workouts"
  user_pool_id = aws_cognito_user_pool.users.id
  description  = "Day journal: workout log enabled"
}

resource "aws_cognito_user_in_group" "workouts" {
  for_each     = toset(var.workout_usernames)
  user_pool_id = aws_cognito_user_pool.users.id
  group_name   = aws_cognito_user_group.workouts.name
  username     = each.value
}
