
variable "project_name" {
  description = "Project name used in IAM resource names."
  type        = string
}

variable "environment" {
  description = "Deployment environment."
  type        = string
}

variable "knowledge_bucket_arn" {
  description = "ARN of the existing knowledge S3 bucket."
  type        = string
}
