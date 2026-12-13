# AegisAIops Architecture

## Services

1. `api` — HTTP API, incident orchestration and in-memory incident registry.
2. `incident-engine` — loads local operational runbooks, applies local symptom rules, and optionally calls Amazon Bedrock Converse.
3. `remediation-service` — checks explicit approval and an action allow-list. Current behavior is simulation-only.

## Incident request flow

Client
→ API (`POST /api/v1/incidents/analyze`)
→ incident-engine (`POST /analyze`)
→ load Markdown runbooks
→ local rule analysis OR optional Bedrock Converse
→ structured analysis response
→ API stores incident in memory and returns it

## Remediation flow

Client
→ API (`POST /api/v1/remediation/approve`)
→ incident existence check
→ remediation-service
→ approval check
→ allow-list check
→ simulation-only response

No shell, kubectl or AWS mutation is executed.

## Current and planned AWS boundaries

- Terraform currently manages the S3 knowledge bucket and its security configuration.
- Bedrock is optional and called by the incident engine when enabled.
- CloudWatch ingestion, persistent incident storage, managed vector retrieval and EKS deployment are planned work, not implemented in this local milestone.
