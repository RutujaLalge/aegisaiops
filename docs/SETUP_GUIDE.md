# AegisAIops — Step-by-step setup guide

This guide starts with a local working version. Do not create AWS infrastructure until the
local flow works. Commands are written for PowerShell unless noted.

## Step 0 — Prerequisites

Install:
- Git
- Docker Desktop (make sure Docker Compose works)
- Node.js 22 LTS (only needed if you want to run services without Docker)
- AWS CLI v2 (needed only for the optional Bedrock/Terraform steps)
- Terraform 1.9 or later (needed only for Terraform)

Verify Docker:

```powershell
docker --version
docker compose version
```

## Step 1 — Extract and open the project

1. Extract `aegisaiops-project.zip`.
2. Open the extracted `aegisops` folder in VS Code.
3. Open the VS Code terminal in that folder.
4. Confirm you can see `services`, `docs`, `terraform`, `kubernetes` and `docker-compose.yml`.

## Step 2 — Create your local environment file

```powershell
Copy-Item .env.example .env
```

Keep `BEDROCK_ENABLED=false` for the first run. No AWS credentials are required in local mode.

## Step 3 — Build and start all services

```powershell
docker compose up --build
```

Wait until all three services report healthy. Keep this terminal open.

To stop the services later, press `Ctrl+C`, then run:

```powershell
docker compose down
```

## Step 4 — Verify service health

Open a second PowerShell terminal in the project folder:

```powershell
Invoke-RestMethod http://localhost:3000/health
Invoke-RestMethod http://localhost:3001/health
Invoke-RestMethod http://localhost:3002/health
```

Expected: each response contains `"status": "ok"`.

Check API readiness:

```powershell
Invoke-RestMethod http://localhost:3000/ready
```

Expected: `"status": "ready"`.

## Step 5 — Submit a test incident

Run:

```powershell
$body = @{
  service = "orders-api"
  environment = "dev"
  symptoms = @(
    "database connection timeout",
    "HTTP 500 increased",
    "pod restarts increased"
  )
} | ConvertTo-Json -Depth 5

$result = Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:3000/api/v1/incidents/analyze `
  -ContentType "application/json" `
  -Body $body

$result | ConvertTo-Json -Depth 10
```

Expected:
- An `incidentId` beginning with `INC-`.
- `status` is `analyzed`.
- `analysis.probableCause` refers to possible database connection saturation.
- `analysis.runbooks` includes `database-timeout.md`.
- `analysis.recommendedActions` contains investigation steps.

This first milestone uses deterministic local rules and local Markdown runbooks. It does not call an AI model.

## Step 6 — List and retrieve incidents

```powershell
Invoke-RestMethod http://localhost:3000/api/v1/incidents |
  ConvertTo-Json -Depth 10
```

To retrieve one incident:

```powershell
$incidentId = $result.incidentId
Invoke-RestMethod "http://localhost:3000/api/v1/incidents/$incidentId" |
  ConvertTo-Json -Depth 10
```

Note: incidents are stored in memory. They are cleared when the API service restarts.

## Step 7 — Test remediation approval safely

Use an action from the allow-list. This is a simulation only; it will not run kubectl or modify AWS.

```powershell
$approval = @{
  incidentId = $result.incidentId
  action = "restart_unhealthy_pods"
  approved = $true
} | ConvertTo-Json

Invoke-RestMethod `
  -Method Post `
  -Uri http://localhost:3000/api/v1/remediation/approve `
  -ContentType "application/json" `
  -Body $approval
```

Expected: `status` is `simulation_only` and the response explicitly says no infrastructure action was executed.

Negative test — change `approved` to `$false`; expected HTTP 403.
Unknown action test — use `delete_database`; expected HTTP 400.

## Step 8 — Run API tests locally (optional)

From the project root:

```powershell
cd services/api
npm install
npm run build
npm test
cd ../..
```

Build the other services:

```powershell
cd services/incident-engine
npm install
npm run build
cd ../..

cd services/remediation-service
npm install
npm run build
cd ../..
```

## Step 9 — Enable Amazon Bedrock analysis (optional; may incur charges)

Do this only after local mode works.

1. Confirm Bedrock model access is enabled in your AWS account and selected region.
2. Configure AWS CLI using an approved profile or IAM Identity Center:

```powershell
aws configure sso
aws sso login --profile YOUR_PROFILE
$env:AWS_PROFILE = "YOUR_PROFILE"
aws sts get-caller-identity
```

3. Copy `.env.example` to `.env` if not already done.
4. Set the following in `.env`:

```text
AWS_REGION=ap-south-1
BEDROCK_ENABLED=true
BEDROCK_MODEL_ID=YOUR_ENABLED_BEDROCK_MODEL_ID
```

5. Ensure the identity used by the container can call `bedrock:InvokeModel` for the selected model. Do not put access keys in `.env`.
6. Restart:

```powershell
docker compose down
docker compose up --build
```

7. Check `http://localhost:3001/health`; `bedrockEnabled` should be `true`.
8. Submit the same test incident. Expected analysis status is `completed_bedrock`, or `completed_local_fallback` if the Bedrock call fails.

Docker Desktop on Windows does not automatically inherit your AWS SSO credential cache in every setup. If the container cannot access the profile, first test the Bedrock call from the host using AWS CLI and then configure a secure credential mount for local development. Never bake credentials into an image.

The current Bedrock implementation supplies the repository's Markdown runbooks as prompt context. It is not yet a Bedrock Knowledge Base, vector database or full RAG pipeline.

## Step 10 — Validate Terraform safely (no AWS resources created)

```powershell
cd terraform
terraform fmt -recursive
terraform init -backend=false
terraform validate
cd ..
```

This validates the Terraform configuration. It does not create resources.

## Step 11 — Review the existing S3 bucket before applying Terraform

The Terraform bucket name follows the existing convention:
`aegisops-dev-knowledge-ACCOUNT_ID`.

Before applying:
1. Check whether this bucket already exists in your AWS account.
2. Check whether the bucket is already tracked in the Terraform state you used previously.
3. If you already have a state file, preserve it and back it up.
4. If the bucket exists but is not in the state, do not run `terraform apply` blindly. Import it into the correct state first or use a separate test environment.
5. Review the plan carefully. The new configuration adds encryption, public-access blocking and lifecycle configuration.

Only after reviewing the state and plan should you consider `terraform plan` and `terraform apply`.

## Step 12 — GitHub

1. Push the project to your GitHub repository.
2. The workflow at `.github/workflows/ci.yml` runs builds for all three services, API tests, and Terraform formatting/validation.
3. Do not add AWS credentials as GitHub repository secrets for this local CI workflow.
4. For a later AWS deployment workflow, prefer GitHub OIDC federation with a narrowly scoped IAM role.

## Troubleshooting

- Docker daemon error: start Docker Desktop and wait until it is ready.
- Port already in use: stop the process using ports 3000, 3001 or 3002, or change the host port mapping in `docker-compose.yml`.
- API `/ready` returns 503: check whether the incident-engine container is healthy.
- Analysis returns 502/503: inspect `docker compose logs incident-engine api`.
- Runbook list is empty: verify the `./docs/runbooks:/app/runbooks:ro` volume in Compose.
- Bedrock access denied: verify model access, region, model ID and `bedrock:InvokeModel` permission.
- Terraform bucket already exists: inspect Terraform state and import/reconcile before applying; do not delete the bucket to fix the error.

## Current scope and next engineering milestones

The supplied project is a runnable local milestone, not a finished production deployment. The next phases are:
1. Persist incidents in DynamoDB or PostgreSQL.
2. Add CloudWatch log subscription/event ingestion into the incident API.
3. Implement Bedrock Knowledge Bases or another retrieval/vector-store layer.
4. Add authentication and authorization to the API.
5. Add Terraform modules for VPC, ECR, EKS, IAM and observability.
6. Add EKS deployment with IRSA/EKS Pod Identity and GitHub OIDC.
7. Replace remediation simulation with a narrowly scoped Kubernetes client, approval records and post-action health checks.
8. Add Prometheus/Grafana deployment and end-to-end integration tests.
