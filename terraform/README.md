# Terraform

Current scope: the root module manages the existing AegisOps knowledge S3 bucket, including
versioning, server-side encryption, public-access blocking and noncurrent-version expiration.

Run `terraform init -backend=false` and `terraform validate` first.

Before applying:
- configure AWS credentials using AWS CLI/SSO
- inspect existing Terraform state and the existing bucket
- back up the state file
- review `terraform plan`
- review estimated AWS charges

The VPC, EKS, ECR, IAM and observability modules are placeholders and are not provisioned yet.
Do not describe those resources as deployed until the modules are implemented and tested.
