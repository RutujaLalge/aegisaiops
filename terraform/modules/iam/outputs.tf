
output "ecs_execution_role_arn" {
  value = aws_iam_role.ecs_execution.arn
}

output "api_task_role_arn" {
  value = aws_iam_role.api_task.arn
}

output "incident_engine_task_role_arn" {
  value = aws_iam_role.incident_engine_task.arn
}

output "remediation_task_role_arn" {
  value = aws_iam_role.remediation_task.arn
}
