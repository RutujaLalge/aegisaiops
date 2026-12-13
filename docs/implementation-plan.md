# AegisAIops Implementation Plan

## Completed in this runnable local milestone
- Three TypeScript/Fastify services.
- API incident creation, listing and retrieval (in-memory).
- Runbook-grounded local rule analysis.
- Optional Bedrock Converse model integration.
- Approval and allow-list validation with simulation-only remediation.
- Docker Compose orchestration.
- API tests and GitHub Actions build/test workflow.
- Terraform S3 bucket security hardening.

## Next phases
1. Persistent incident store (DynamoDB or PostgreSQL).
2. CloudWatch log/metric event ingestion.
3. Bedrock Knowledge Base or vector retrieval (true RAG).
4. API authentication and authorization.
5. Terraform modules for networking, ECR, EKS, IAM and observability.
6. EKS deployment, workload identity and GitHub OIDC.
7. Prometheus/Grafana observability.
8. Remediation execution using a narrowly scoped Kubernetes client, approval audit trail and post-action health checks.
9. Integration tests, security tests and failure simulations.

## Safety rule
No AI-generated command is executed directly. Any future operational action must pass authorization,
an explicit allow-list, an approval record, least-privilege identity and post-action verification.
