provider "aws" {
  alias               = "us_east_1"
  region              = "us-east-1"
  profile             = var.aws_profile
  allowed_account_ids = var.allowed_account_ids
}

resource "aws_acm_certificate" "app" {
  count    = var.domain_name == "" ? 0 : 1
  provider = aws.us_east_1

  domain_name       = var.domain_name
  validation_method = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_acm_certificate_validation" "app" {
  count    = var.domain_name == "" || !var.domain_validated ? 0 : 1
  provider = aws.us_east_1

  certificate_arn = aws_acm_certificate.app[0].arn
}

output "certificate_validation_record" {
  description = "Add this CNAME on Cloudflare, DNS only (grey cloud), then set domain_validated = true."
  value = var.domain_name == "" ? "" : join("\n", [
    for o in aws_acm_certificate.app[0].domain_validation_options :
    "${o.resource_record_name}  ${o.resource_record_type}  ${o.resource_record_value}"
  ])
}

output "app_cname_target" {
  description = "Point the subdomain at this with a CNAME on Cloudflare, DNS only (grey cloud)."
  value       = aws_cloudfront_distribution.app.domain_name
}
