variable "region" {
  description = "AWS region for the table, the Lambda, the API and the buckets."
  type        = string
  default     = "eu-central-1"
}

variable "aws_profile" {
  description = "Named AWS profile to deploy with."
  type        = string
}

variable "allowed_account_ids" {
  description = "Account ids this stack may touch; a mismatch aborts before any API call."
  type        = list(string)
}

variable "service_name" {
  description = "Base name for every resource."
  type        = string
  default     = "orbit"
}

variable "domain_name" {
  description = "Custom domain, e.g. orbit.chlipala.dev. Empty serves from the CloudFront domain."
  type        = string
  default     = ""
}

variable "domain_validated" {
  description = "Flip to true once the ACM validation CNAME resolves on Cloudflare."
  type        = bool
  default     = false
}

variable "cors_allow_origins" {
  description = "Origins allowed to call the API and upload photos directly (local Vite)."
  type        = list(string)
  default     = ["http://localhost:5173"]
}

variable "log_retention_days" {
  type    = number
  default = 14
}

variable "admin_usernames" {
  description = "Cognito usernames that may create groups and accounts."
  type        = list(string)
  default     = ["lukasz"]
}

variable "workout_usernames" {
  description = "Cognito usernames that see the workout log in the day journal."
  type        = list(string)
  default     = []
}
