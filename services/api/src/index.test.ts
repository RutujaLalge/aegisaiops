
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "./index.js";

describe("AegisAIops API", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let incidentId: string;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it("returns a healthy response", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/health"
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().service).toBe("aegisaiops-api");
  });

  it("validates required incident fields", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/incidents/analyze",
      payload: { service: "orders" }
    });

    expect(response.statusCode).toBe(400);
  });

  it("returns 404 for an incident that does not exist", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/incidents/does-not-exist"
    });

    expect(response.statusCode).toBe(404);
  });

  it("creates and persists an incident in PostgreSQL", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/incidents/analyze",
      payload: {
        service: "test-payment-service",
        environment: "test",
        symptoms: [
          "Database connection timeout",
          "Database connection pool exhausted"
        ],
        telemetry: {
          source: "automated-test"
        }
      }
    });

    expect(response.statusCode).toBe(201);

    const incident = response.json();

    expect(incident.incidentId).toBeDefined();
    expect(incident.service).toBe("test-payment-service");
    expect(incident.status).toBe("analyzed");
    expect(incident.analysis).toBeDefined();

    incidentId = incident.incidentId;
  });

  it("retrieves the persisted incident by ID", async () => {
    const response = await app.inject({
      method: "GET",
      url: `/api/v1/incidents/${incidentId}`
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().incidentId).toBe(incidentId);
    expect(response.json().service).toBe("test-payment-service");
  });

  it("includes the persisted incident in the incident list", async () => {
    const response = await app.inject({
      method: "GET",
      url: "/api/v1/incidents"
    });

    expect(response.statusCode).toBe(200);

    const incidents = response.json().incidents;

    expect(
      incidents.some((incident: { incidentId: string }) =>
        incident.incidentId === incidentId
      )
    ).toBe(true);
  });

  it("rejects remediation without explicit approval", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/remediation/approve",
      payload: {
        incidentId,
        action: "restart_unhealthy_pods",
        approved: false
      }
    });

    expect(response.statusCode).toBe(403);
    expect(response.json().message).toBe("Explicit approval is required.");
  });

  it("rejects remediation for an unknown incident", async () => {
    const response = await app.inject({
      method: "POST",
      url: "/api/v1/remediation/approve",
      payload: {
        incidentId: "INC-UNKNOWN",
        action: "restart_unhealthy_pods",
        approved: true
      }
    });

    expect(response.statusCode).toBe(404);
  });
});
