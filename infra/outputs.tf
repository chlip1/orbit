output "app_url" {
  value = var.domain_name != "" && var.domain_validated ? "https://${var.domain_name}" : "https://${aws_cloudfront_distribution.app.domain_name}"
}

output "api_gateway_url" {
  value = "${aws_apigatewayv2_api.api.api_endpoint}${local.api_base_path}"
}

output "app_bucket" {
  value = aws_s3_bucket.app.bucket
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.app.id
}

output "cognito_user_pool_id" {
  value = aws_cognito_user_pool.users.id
}

output "cognito_client_id" {
  value = aws_cognito_user_pool_client.web.id
}

output "ws_url" {
  value = "${aws_apigatewayv2_api.ws.api_endpoint}/live"
}

output "table_name" {
  value = aws_dynamodb_table.main.name
}

output "region" {
  value = var.region
}
