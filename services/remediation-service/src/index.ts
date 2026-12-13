import Fastify from "fastify";

const app = Fastify({ logger: true });

const ALLOWED_ACTIONS = new Set([
  "restart_unhealthy_pods",
  "scale_deployment",
  "rollback_deployment"
]);

app.get("/health", async () => ({
  status: "ok",
  service: "aegisaiops-remediation-service",
  executionMode: "simulation"
}));

app.post<{
  Body: { incidentId: string; action: string; approved: boolean };
}>("/remediate", {
  schema: {
    body: {
      type: "object",
      required: ["incidentId", "action", "approved"],
      additionalProperties: false,
      properties: {
        incidentId: { type: "string", minLength: 1 },
        action: { type: "string", minLength: 1 },
        approved: { type: "boolean" }
      }
    }
  }
}, async (request, reply) => {
  const { incidentId, action, approved } = request.body;

  if (!approved) {
    return reply.code(403).send({
      incidentId, status: "rejected", reason: "Explicit approval is required."
    });
  }
  if (!ALLOWED_ACTIONS.has(action)) {
    return reply.code(400).send({
      incidentId, status: "rejected", reason: "Action is not on the remediation allow-list."
    });
  }

  // Safe portfolio behavior: validates and records the proposed operation,
  // but never executes kubectl, shell commands, or cloud mutations.
  return {
    incidentId,
    action,
    status: "simulation_only",
    executionMode: "simulation",
    message: "Approval and policy checks passed. No infrastructure action was executed."
  };
});

app.listen({
  port: Number(process.env.PORT ?? 3002),
  host: process.env.HOST ?? "0.0.0.0"
}).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
