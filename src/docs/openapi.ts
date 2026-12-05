import { z } from "zod";
import { env } from "../config/env.js";
import { birthDataSchema, moonPhaseSchema } from "../routes/astrology.js";

type JsonSchema = Record<string, unknown>;
type JsonObject = Record<string, unknown>;

/**
 * Convert a Zod request schema to a JSON Schema suitable for OpenAPI 3.1.
 * `io: "input"` keeps refinements, coercions and transforms on the request
 * side; the `$schema` marker is removed because OpenAPI documents carry the
 * dialect at the document root.
 */
export function toJsonSchema(schema: z.ZodType): JsonSchema {
  const json = z.toJSONSchema(schema, {
    io: "input",
    unrepresentable: "any",
  }) as JsonSchema;
  delete json["$schema"];
  return json;
}

const errorResponse = {
  description: "Error",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: { error: { type: "string" } },
        required: ["error"],
      },
    },
  },
};

const jsonOk = (description: string) => ({
  description,
  content: {
    "application/json": {
      schema: { type: "object", additionalProperties: true },
    },
  },
});

const textOk = (description: string) => ({
  description,
  content: {
    "text/plain": { schema: { type: "string" } },
  },
});

const jsonBody = (schema: z.ZodType) => ({
  required: true,
  content: { "application/json": { schema: toJsonSchema(schema) } },
});

const langParameter = {
  name: "lang",
  in: "path",
  required: true,
  description: "Language used for translated labels",
  schema: { type: "string", enum: ["ro", "en"] },
};

const typeParameter = {
  name: "type",
  in: "path",
  required: true,
  description: "Astral data subset",
  schema: { type: "string", enum: ["natal", "karmic"] },
};

const healthResponse = {
  description: "Service health",
  content: {
    "application/json": {
      schema: {
        type: "object",
        properties: {
          status: { type: "string" },
          uptime: { type: "number" },
          timestamp: { type: "string", format: "date-time" },
          node: { type: "string" },
          memory: {
            type: "object",
            properties: {
              rss: { type: "string" },
              heapUsed: { type: "string" },
            },
            required: ["rss", "heapUsed"],
          },
          environment: { type: "string" },
        },
        required: [
          "status",
          "uptime",
          "timestamp",
          "node",
          "memory",
          "environment",
        ],
      },
    },
  },
};

const birthDataResponses = {
  "200": jsonOk("Payload from the upstream astrology service"),
  "400": errorResponse,
  "429": { description: "Rate limit exceeded" },
  "500": errorResponse,
};

export function buildOpenApiDocument(): JsonObject {
  return {
    openapi: "3.1.0",
    info: {
      title: "AstroLumina Astrology API",
      version: "1.0.0",
      description:
        "Astrological calculations for AstroLumina. Docs are available only outside production.",
    },
    servers: [
      {
        url: `http://localhost:${env.ASTROLOGY_API_SERVER_PORT}`,
        description: "Local",
      },
      {
        url: "https://staging.k8s.astrolumina.ro/api/astrology",
        description: "Staging",
      },
    ],
    tags: [
      { name: "Astrology", description: "Astrological calculations" },
      { name: "Health", description: "Service health" },
    ],
    paths: {
      "/api/v2/{lang}/birth-data": {
        post: {
          tags: ["Astrology"],
          summary: "Full birth chart",
          description:
            "Returns the complete birth chart payload from the upstream astrology service.",
          parameters: [langParameter],
          requestBody: jsonBody(birthDataSchema),
          responses: birthDataResponses,
        },
      },
      "/api/v2/{lang}/astral-data": {
        post: {
          tags: ["Astrology"],
          summary: "Astral data",
          description:
            "Returns all astral data for the given birth details.",
          parameters: [langParameter],
          requestBody: jsonBody(birthDataSchema),
          responses: birthDataResponses,
        },
      },
      "/api/v2/{lang}/astral-data/{type}": {
        post: {
          tags: ["Astrology"],
          summary: "Astral data by type",
          description:
            "Returns either the natal or the karmic astral data subset.",
          parameters: [langParameter, typeParameter],
          requestBody: jsonBody(birthDataSchema),
          responses: birthDataResponses,
        },
      },
      "/api/v2/{lang}/astral-chart": {
        post: {
          tags: ["Astrology"],
          summary: "Astral chart",
          description: "Returns the astral chart payload.",
          parameters: [langParameter],
          requestBody: jsonBody(birthDataSchema),
          responses: birthDataResponses,
        },
      },
      "/api/v2/{lang}/lunar-data": {
        post: {
          tags: ["Astrology"],
          summary: "Lunar phase",
          description:
            "Returns the lunar phase overview for the given birth details.",
          parameters: [langParameter],
          requestBody: jsonBody(moonPhaseSchema),
          responses: birthDataResponses,
        },
      },
      "/health": {
        get: {
          tags: ["Health"],
          summary: "Service health",
          responses: { "200": healthResponse },
        },
      },
      "/": {
        get: {
          tags: ["Health"],
          summary: "Liveness probe",
          responses: { "200": textOk("API is up and running") },
        },
      },
    },
  };
}
