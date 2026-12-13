# AegisAIops — AI-assisted Cloud Incident Analysis Platform

AegisAIops is an AWS DevOps + GenAI portfolio project. It accepts incident symptoms,
analyzes them against operational runbooks, optionally calls Amazon Bedrock, and provides
an approval-gated remediation simulation.

## What works in this repository now

- Three TypeScript/Fastify services: API, incident engine and remediation service.
- Local incident analysis using the included Markdown runbooks (no AWS credentials needed).
- Optional Amazon Bedrock Converse integration in the incident engine.
- Incident creation and in-memory incident listing through the API.
- Remediation allow-list and explicit approval checks. Remediation is simulation-only.
- Docker Compose local environment.
- API validation tests and GitHub Actions build/test workflow.
- Terraform-managed S3 knowledge bucket with versioning, encryption, public-access blocking
  and noncurrent-version lifecycle expiration.

## Important implementation boundaries

- Local incident records are stored in memory and disappear when the API container restarts.
  This is intentional for the first runnable milestone.
- The Bedrock integration sends runbook text in the model prompt. It is not yet a managed
  Bedrock Knowledge Base or vector-search/RAG implementation.
- Remediation does not execute Kubernetes or AWS changes. It only validates an approved,
  allow-listed request and returns `simulation_only`.
- Terraform currently provisions the S3 knowledge bucket only. VPC/EKS/ECR/IRSA/monitoring
  modules and production deployment are future milestones, not completed features.

## Quick start

Requirements: Docker Desktop with Docker Compose.

1. Copy `.env.example` to `.env` (optional; defaults work locally).
2. Run `docker compose up --build`.
3. Open `http://localhost:3000/health`.
4. Submit a sample incident:

```bash
curl -X POST http://localhost:3000/api/v1/incidents/analyze \
  -H "content-type: application/json" \
  -d '{
    "service": "orders-api",
    "environment": "dev",
    "symptoms": [
      "database connection timeout",
      "HTTP 500 increased",
      "pod restarts increased"
    ]
  }'
```

5. Copy the returned `incidentId`, list incidents at `GET /api/v1/incidents`, and test an
   approved remediation using the instructions in `docs/SETUP_GUIDE.md`.

## Documentation

- `docs/SETUP_GUIDE.md` — numbered Windows-friendly setup and verification steps.
- `docs/architecture.md` — request and service flow.
- `docs/security.md` — security boundaries.
- `docs/runbooks/` — operational knowledge used by local analysis.
- `docs/resume-project-summary.md` — resume wording to use only after completing the listed work.

## Do not commit

Never commit `.env`, AWS credentials, Terraform state, kubeconfig, access tokens or production
secrets. Use AWS CLI/SSO and IAM roles for AWS access.
