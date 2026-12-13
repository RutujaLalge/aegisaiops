import Fastify from "fastify";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { BedrockRuntimeClient, ConverseCommand } from "@aws-sdk/client-bedrock-runtime";

const app = Fastify({ logger: true });
const runbooksDir = process.env.RUNBOOKS_DIR ?? path.resolve(process.cwd(), "../../docs/runbooks");
const bedrockEnabled = (process.env.BEDROCK_ENABLED ?? "false").toLowerCase() === "true";
const region = process.env.AWS_REGION ?? "ap-south-1";
const modelId = process.env.BEDROCK_MODEL_ID ?? "";
const bedrock = new BedrockRuntimeClient({ region });

type AnalyzeBody = {
  service: string;
  environment?: string;
  symptoms: string[];
  telemetry?: Record<string, unknown>;
};

type Runbook = { name: string; content: string };

async function loadRunbooks(): Promise<Runbook[]> {
  try {
    const files = (await readdir(runbooksDir)).filter((file) => file.endsWith(".md"));
    return await Promise.all(files.map(async (name) => ({
      name,
      content: await readFile(path.join(runbooksDir, name), "utf8")
    })));
  } catch (error) {
    app.log.warn({ error, runbooksDir }, "Runbooks directory unavailable");
    return [];
  }
}

function localAnalysis(symptoms: string[], runbooks: Runbook[]) {
  const text = symptoms.join(" ").toLowerCase();
  let probableCause = "Insufficient evidence: manual investigation required";
  let severity: "low" | "medium" | "high" | "critical" = "medium";
  let recommendedActions = [
    "Review recent deployments and application logs.",
    "Check CPU, memory, dependency health and service events.",
    "Follow the relevant operational runbook before taking action."
  ];
  let matched = runbooks.filter((r) => symptoms.some((s) =>
    r.content.toLowerCase().includes(s.toLowerCase()) ||
    (s.toLowerCase().includes("database") && r.name.includes("database")) ||
    (s.toLowerCase().includes("cpu") && r.name.includes("cpu")) ||
    (s.toLowerCase().includes("crash") && r.name.includes("crash"))
  ));

  if (/database|connection timeout|connection pool|db timeout/.test(text)) {
    probableCause = "Possible database connection saturation or downstream database latency";
    severity = "high";
    recommendedActions = [
      "Check database connection utilization and connection-pool limits.",
      "Inspect database health and recent application deployments.",
      "Identify unhealthy application pods; restart only after explicit approval.",
      "Verify error rate and latency after the approved action."
    ];
    matched = runbooks.filter((r) => r.name.includes("database"));
  } else if (/cpu|high utilization|latency increased/.test(text)) {
    probableCause = "Possible CPU saturation or a release-related processing regression";
    severity = "high";
    recommendedActions = [
      "Check pod CPU usage, throttling and request volume.",
      "Compare latency and CPU metrics with the previous release.",
      "Consider scaling only if resource capacity and HPA configuration allow it.",
      "Roll back a suspected bad release only after approval."
    ];
    matched = runbooks.filter((r) => r.name.includes("cpu"));
  } else if (/crashloop|crash|pod restart|imagepull/.test(text)) {
    probableCause = "Possible application startup, configuration, image or dependency failure";
    severity = "high";
    recommendedActions = [
      "Inspect pod events and previous container logs.",
      "Verify image tag, environment variables and secret references.",
      "Compare the current deployment with the last healthy revision.",
      "Use an approved rollback or restart procedure, then verify readiness."
    ];
    matched = runbooks.filter((r) => r.name.includes("crash") || r.name.includes("deployment"));
  } else if (/5xx|http 500|internal server error/.test(text)) {
    probableCause = "Application or downstream dependency failure causing HTTP 5xx responses";
    severity = "high";
    matched = runbooks.filter((r) => r.name.includes("api"));
  }

  return {
    analysisStatus: "completed_local_rules",
    probableCause,
    confidence: probableCause.startsWith("Possible") ? 0.72 : 0.25,
    severity,
    evidence: symptoms,
    recommendedActions,
    runbooks: matched.map((r) => r.name),
    model: "local-rule-engine"
  };
}

async function bedrockAnalysis(body: AnalyzeBody, runbooks: Runbook[]) {
  if (!modelId) throw new Error("BEDROCK_MODEL_ID must be set when BEDROCK_ENABLED=true");
  const knowledge = runbooks.map((r) => `### ${r.name}\n${r.content}`).join("\n\n").slice(0, 18000);
  const prompt = [
    "Analyze this DevOps incident using only the supplied symptoms, telemetry and runbooks.",
    "Do not invent metric values or claim that an action was executed.",
    "Return only valid JSON with keys: probableCause, confidence (0 to 1), severity (low|medium|high|critical), evidence (string array), recommendedActions (string array), runbooks (string array).",
    `Service: ${body.service}`,
    `Environment: ${body.environment ?? "dev"}`,
    `Symptoms: ${JSON.stringify(body.symptoms)}`,
    `Telemetry: ${JSON.stringify(body.telemetry ?? {})}`,
    `Operational runbooks:\n${knowledge || "No runbooks were available."}`
  ].join("\n\n");

  const response = await bedrock.send(new ConverseCommand({
    modelId,
    system: [{ text: "You are a cautious site reliability engineering assistant. Be evidence-based. Never execute actions." }],
    messages: [{ role: "user", content: [{ text: prompt }] }],
    inferenceConfig: { maxTokens: 900, temperature: 0.1 }
  }));

  const output = response.output?.message?.content
    ?.map((item) => ("text" in item ? item.text : ""))
    .join("\n") ?? "";
  const jsonText = output.match(/\{[\s\S]*\}/)?.[0];
  if (!jsonText) throw new Error("Bedrock response did not contain valid JSON");
  const parsed = JSON.parse(jsonText) as {
    probableCause: string; confidence: number; severity: "low" | "medium" | "high" | "critical";
    evidence: string[]; recommendedActions: string[]; runbooks: string[];
  };
  return {
    analysisStatus: "completed_bedrock",
    ...parsed,
    confidence: Math.max(0, Math.min(1, Number(parsed.confidence) || 0)),
    model: modelId
  };
}

app.get("/health", async () => ({
  status: "ok",
  service: "aegisaiops-incident-engine",
  bedrockEnabled,
  timestamp: new Date().toISOString()
}));

app.post<{ Body: AnalyzeBody }>("/analyze", {
  schema: {
    body: {
      type: "object",
      required: ["service", "symptoms"],
      properties: {
        service: { type: "string", minLength: 1 },
        environment: { type: "string" },
        symptoms: { type: "array", minItems: 1, items: { type: "string", minLength: 1 } },
        telemetry: { type: "object", additionalProperties: true }
      }
    }
  }
}, async (request, reply) => {
  const runbooks = await loadRunbooks();
  if (bedrockEnabled) {
    try {
      return await bedrockAnalysis(request.body, runbooks);
    } catch (error) {
      request.log.error(error, "Bedrock analysis failed; falling back to local rules");
      const fallback = localAnalysis(request.body.symptoms, runbooks);
      return reply.send({ ...fallback, analysisStatus: "completed_local_fallback", warning: "Bedrock analysis failed; local rules were used." });
    }
  }
  return localAnalysis(request.body.symptoms, runbooks);
});

app.listen({
  port: Number(process.env.PORT ?? 3001),
  host: process.env.HOST ?? "0.0.0.0"
}).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
