# Resume Project Summary — use only after implementation and verification

## AegisAIops — AI-Assisted Cloud Incident Analysis Platform

**Current implemented scope:** TypeScript/Fastify microservices, Docker Compose, runbook-grounded local incident analysis, optional Amazon Bedrock Converse integration, approval-gated remediation simulation, API tests, GitHub Actions CI, and Terraform-managed S3 knowledge storage security.

### Resume bullets for the current verified scope
- Developed a TypeScript/Fastify incident management API with incident submission, analysis orchestration, and incident retrieval endpoints.
- Implemented runbook-grounded incident analysis using operational Markdown documentation, with optional Amazon Bedrock Converse integration for AI-assisted root-cause analysis.
- Containerized API, incident-analysis and remediation services using Docker and orchestrated local development with Docker Compose.
- Implemented approval checks and an action allow-list for remediation requests; kept execution simulation-only to prevent unapproved infrastructure changes.
- Added GitHub Actions CI for TypeScript builds, API tests and Terraform validation.
- Hardened Terraform-managed S3 knowledge storage with versioning, server-side encryption, public-access blocking and lifecycle configuration.

### Add these bullets only after completing future phases
- Provisioned VPC, EKS, ECR and IAM resources using reusable Terraform modules.
- Implemented CloudWatch event ingestion and persistent incident storage.
- Built a Bedrock Knowledge Base/RAG retrieval workflow over operational runbooks and incident history.
- Deployed services to EKS and implemented Prometheus/Grafana observability.
- Implemented audited, approval-gated Kubernetes remediation and post-action health verification.

Replace qualitative statements with measured results after testing the actual system.
