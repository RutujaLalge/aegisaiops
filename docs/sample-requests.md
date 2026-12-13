# Sample API requests

## Analyze a database timeout incident

```http
POST http://localhost:3000/api/v1/incidents/analyze
Content-Type: application/json

{
  "service": "orders-api",
  "environment": "dev",
  "symptoms": [
    "database connection timeout",
    "HTTP 500 increased",
    "pod restarts increased"
  ],
  "telemetry": {
    "source": "manual-demo",
    "observedAt": "2026-11-29T10:00:00Z"
  }
}
```

## List incidents

```http
GET http://localhost:3000/api/v1/incidents
```

## Approve a simulated remediation

```http
POST http://localhost:3000/api/v1/remediation/approve
Content-Type: application/json

{
  "incidentId": "REPLACE_WITH_RETURNED_INCIDENT_ID",
  "action": "restart_unhealthy_pods",
  "approved": true
}
```

The remediation endpoint returns `simulation_only`. It does not execute a cluster operation.
