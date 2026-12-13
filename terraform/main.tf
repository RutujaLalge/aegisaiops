locals {
  name_prefix = "${var.project_name}-${var.environment}"
}

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

# Keeps the existing bucket naming convention so an existing Terraform-managed
# bucket can continue to be managed by its current state.
resource "aws_s3_bucket" "knowledge" {
  bucket = "${local.name_prefix}-knowledge-${data.aws_caller_identity.current.account_id}"
}

resource "aws_s3_bucket_versioning" "knowledge" {
  bucket = aws_s3_bucket.knowledge.id

  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "knowledge" {
  bucket = aws_s3_bucket.knowledge.id

  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "knowledge" {
  bucket                  = aws_s3_bucket.knowledge.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_lifecycle_configuration" "knowledge" {
  bucket = aws_s3_bucket.knowledge.id

  rule {
    id     = "expire-noncurrent-versions"
    status = "Enabled"

    noncurrent_version_expiration {
      noncurrent_days = 30
    }
  }
}

output "knowledge_bucket_name" {
  value = aws_s3_bucket.knowledge.bucket
}


module "iam" {
  source = "./modules/iam"

  project_name         = var.project_name
  environment          = var.environment
  knowledge_bucket_arn = aws_s3_bucket.knowledge.arn
}
