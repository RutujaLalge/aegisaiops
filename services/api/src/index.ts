
import Fastify, { type FastifyInstance } from "fastify";
import cors from "@fastify/cors";
import { randomUUID } from "node:crypto";
import { pathToFileURL } from "node:url";
import { pool, initializeDatabase } from "./db.js";

type IncidentAnalysis = {
  analysisStatus: string;
  probableCause: string;
  confidence: number;
  severity: "low" | "medium" | "high" | "critical";
  evidence: string[];
  recommendedActions: string[];
  runbooks: string[];
  model: string;
};

type Incident = {
  incidentId: string;
  service: string;
  environment: string;
  symptoms: string[];
  status: "analyzed" | "analysis_failed";
  createdAt: string;
  analysis?: IncidentAnalysis;
};

type IncidentRow = {
  incident_id: string;
  service: string;
  environment: string;
  symptoms: string[];
  status: "analyzed" | "analysis_failed";
  created_at: Date;
  analysis: IncidentAnalysis | null;
};

function mapIncident(row: IncidentRow): Incident {
  return {
    incidentId: row.incident_id,
    service: row.service,
    environment: row.environment,
    symptoms: row.symptoms,
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    ...(row.analysis ? { analysis: row.analysis } : {})
  };
}

export async function buildApp(): Promise<FastifyInstance> {
  await initializeDatabase();

  const app = Fastify({ logger: true });
  await app.register(cors, { origin: true });

  app.addHook("onClose", async () => {
    await pool.end();
  });

  app.get("/health", async () => ({
    status: "ok",
    service: "aegisaiops-api",
    timestamp: new Date().toISOString()
  }));

  app.get("/ready", async (_request, reply) => {
    try {
      await pool.query("SELECT 1");

      const response = await fetch(
        `${process.env.INCIDENT_ENGINE_URL ?? "http://localhost:3001"}/health`
      );

      if (!response.ok) throw new Error("incident engine not ready");

      return { status: "ready" };
    } catch {
      return reply.code(503).send({
        status: "not_ready",
        dependency: "database-or-incident-engine"
      });
    }
  });

  app.get("/api/v1/incidents", async () => {
    const result = await pool.query<IncidentRow>(
      `SELECT incident_id, service, environment, symptoms,
              status, created_at, analysis
       FROM incidents
       ORDER BY created_at DESC`
    );

    return { incidents: result.rows.map(mapIncident) };
  });

  app.get<{ Params: { incidentId: string } }>(
    "/api/v1/incidents/:incidentId",
    async (request, reply) => {
      const result = await pool.query<IncidentRow>(
        `SELECT incident_id, service, environment, symptoms,
                status, created_at, analysis
         FROM incidents
         WHERE incident_id = $1`,
        [request.params.incidentId]
      );

      if (result.rows.length === 0) {
        return reply.code(404).send({ error: "Incident not found" });
      }

      return mapIncident(result.rows[0]!);
    }
  );

  app.post<{
    Body: {
      service: string;
      environment?: string;
      symptoms: string[];
      telemetry?: Record<string, unknown>;
    };
  }>("/api/v1/incidents/analyze", {
    schema: {
      body: {
        type: "object",
        required: ["service", "symptoms"],
        additionalProperties: false,
        properties: {
          service: { type: "string", minLength: 1, maxLength: 100 },
          environment: { type: "string", minLength: 1, maxLength: 40 },
          symptoms: {
            type: "array",
            minItems: 1,
            maxItems: 20,
            items: { type: "string", minLength: 1, maxLength: 500 }
          },
          telemetry: { type: "object", additionalProperties: true }
        }
      }
    }
  }, async (request, reply) => {
    const {
      service,
      environment = "dev",
      symptoms,
      telemetry = {}
    } = request.body;

    const incidentId = `INC-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${randomUUID().slice(0, 8)}`;
    const engineUrl = process.env.INCIDENT_ENGINE_URL ?? "http://localhost:3001";

    try {
      const response = await fetch(`${engineUrl}/analyze`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ service, environment, symptoms, telemetry })
      });

      if (!response.ok) {
        const body = await response.text();
        request.log.error(
          { status: response.status, body },
          "Incident engine request failed"
        );
        return reply.code(502).send({
          incidentId,
          error: "Incident analysis service failed"
        });
      }

      const analysis = await response.json() as IncidentAnalysis;

      const incident: Incident = {
        incidentId,
        service,
        environment,
        symptoms,
        status: "analyzed",
        createdAt: new Date().toISOString(),
        analysis
      };

      await pool.query(
        `INSERT INTO incidents
         (incident_id, service, environment, symptoms, status, created_at, analysis)
         VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7::jsonb)`,
        [
          incident.incidentId,
          incident.service,
          incident.environment,
          JSON.stringify(incident.symptoms),
          incident.status,
          incident.createdAt,
          JSON.stringify(incident.analysis)
        ]
      );

      return reply.code(201).send(incident);
    } catch (error) {
      request.log.error(error, "Incident analysis or database operation failed");
      return reply.code(503).send({
        incidentId,
        error: "Incident analysis or database service is unavailable"
      });
    }
  });

  app.post<{
    Body: { incidentId: string; action: string; approved: boolean };
  }>("/api/v1/remediation/approve", {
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

    const incidentResult = await pool.query(
      "SELECT 1 FROM incidents WHERE incident_id = $1",
      [incidentId]
    );

    if (incidentResult.rows.length === 0) {
      return reply.code(404).send({
        incidentId,
        status: "rejected",
        message: "Unknown incident."
      });
    }

    if (!approved) {
      return reply.code(403).send({
        incidentId,
        status: "rejected",
        message: "Explicit approval is required."
      });
    }

    try {
      const response = await fetch(
        `${process.env.REMEDIATION_SERVICE_URL ?? "http://localhost:3002"}/remediate`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ incidentId, action, approved })
        }
      );

      const result = await response.json();
      return reply.code(response.status).send(result);
    } catch (error) {
      request.log.error(error, "Could not reach remediation service");
      return reply.code(503).send({
        incidentId,
        status: "unavailable",
        message: "Remediation service is unavailable."
      });
    }
  });

  return app;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await buildApp();
  const port = Number(process.env.PORT ?? 3000);
  const host = process.env.HOST ?? "0.0.0.0";

  app.listen({ port, host }).catch((error) => {
    app.log.error(error);
    process.exit(1);
  });
}
