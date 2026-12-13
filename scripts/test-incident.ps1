$body = @{
  service = "orders-api"
  environment = "dev"
  symptoms = @("database connection timeout", "HTTP 500 increased", "pod restarts increased")
} | ConvertTo-Json -Depth 5

$result = Invoke-RestMethod -Method Post `
  -Uri "http://localhost:3000/api/v1/incidents/analyze" `
  -ContentType "application/json" -Body $body

$result | ConvertTo-Json -Depth 10
Write-Host "Incident ID:" $result.incidentId
