// Public read-only Streamable HTTP Model Context Protocol (2025-06-18 / JSON-RPC 2.0)
// handler for both ClearPort Customs Desk (SITE_ROLE="primary") and
// TariffBeacon Rules Authority (SITE_ROLE="peer").

import { ClearPortData } from "../public/js/clearport-data.js";
import { TariffBeaconData } from "../peer-public/js/tariffbeacon-data.js";

export function mcpCorsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type, accept, mcp-protocol-version, mcp-session-id",
    "Cache-Control": "no-store",
  };
}

export function getMcpDescriptor(role: "primary" | "peer") {
  return role === "peer"
    ? {
        name: "tariffbeacon-rules-mcp",
        version: "1.0.0",
        protocolVersion: "2025-06-18",
        description: "Public read-only statutory HS 6-digit tariff schedule and FTA Rule-of-Origin verification MCP server.",
      }
    : {
        name: "clearport-customs-mcp",
        version: "1.0.0",
        protocolVersion: "2025-06-18",
        description: "Public read-only CIF landed-cost waterfall and FTA Regional Value Content benchmark MCP server.",
      };
}

function listTools(role: "primary" | "peer") {
  if (role === "peer") {
    return [
      {
        name: "lookup_hs_schedule",
        description: "Look up SHA-256-pinned statutory MFN tariff, Section 301/battery surcharge, de-minimis threshold, and port clearance clock.",
        inputSchema: {
          type: "object",
          required: ["hs6"],
          properties: {
            hs6: { type: "string", enum: TariffBeaconData.hsCodes() },
            importMarket: { type: "string", enum: TariffBeaconData.marketCodes() },
          },
          additionalProperties: false,
        },
      },
      {
        name: "check_fta_rule",
        description: "Quote verbatim USMCA, EU-UK TCA, or CPTPP Product-Specific Rule and Build-Down/Net-Cost RVC thresholds.",
        inputSchema: {
          type: "object",
          required: ["hs6", "corridorId"],
          properties: {
            hs6: { type: "string", enum: TariffBeaconData.hsCodes() },
            corridorId: { type: "string", enum: TariffBeaconData.corridorCodes() },
          },
          additionalProperties: false,
        },
      },
    ];
  }
  return [
    {
      name: "get_public_corridors",
      description: "List supported trade corridors and FTA Regional Value Content thresholds.",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
    },
    {
      name: "simulate_landed_duty",
      description: "Simulate CIF landed-cost duty waterfall (MFN exposure vs FTA preferential waiver and MPF/HMF fees).",
      inputSchema: {
        type: "object",
        required: ["hs6", "corridorId", "cifValueUsd", "mfnRatePct", "buildDownRvcPct"],
        properties: {
          hs6: { type: "string" },
          corridorId: { type: "string", enum: ClearPortData.corridorIds() },
          cifValueUsd: { type: "number", minimum: 100 },
          mfnRatePct: { type: "number", minimum: 0, maximum: 100 },
          buildDownRvcPct: { type: "number", minimum: 0, maximum: 100 },
        },
        additionalProperties: false,
      },
    },
  ];
}

function callTool(role: "primary" | "peer", name: string, args: Record<string, any> = {}) {
  if (role === "peer") {
    if (name === "lookup_hs_schedule") {
      return TariffBeaconData.lookupSchedule(args.hs6, args.importMarket || "US");
    }
    if (name === "check_fta_rule") {
      return TariffBeaconData.checkFtaRule(args.hs6, args.corridorId || "MX-US-USMCA");
    }
    return null;
  }
  if (name === "get_public_corridors") {
    return {
      ok: true,
      corridors: Object.values(ClearPortData.CORRIDORS),
    };
  }
  if (name === "simulate_landed_duty") {
    return ClearPortData.simulatePublicWaterfall(args);
  }
  return null;
}

export function handleMcpJsonRpc(role: "primary" | "peer", payload: any): { status: number; body: any } {
  if (!payload || typeof payload !== "object" || payload.jsonrpc !== "2.0") {
    return {
      status: 400,
      body: {
        jsonrpc: "2.0",
        id: payload?.id ?? null,
        error: { code: -32600, message: "Invalid JSON-RPC 2.0 request." },
      },
    };
  }

  const id = payload.id ?? null;
  const method = String(payload.method || "");

  if (method === "notifications/initialized") {
    return { status: 202, body: null };
  }
  if (method === "ping") {
    return { status: 200, body: { jsonrpc: "2.0", id, result: {} } };
  }
  if (method === "initialize") {
    const info = getMcpDescriptor(role);
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-06-18",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: info.name, version: info.version },
        },
      },
    };
  }
  if (method === "tools/list") {
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: { tools: listTools(role) },
      },
    };
  }
  if (method === "tools/call") {
    const toolName = String(payload.params?.name || "");
    const toolArgs = payload.params?.arguments || {};
    const output = callTool(role, toolName, toolArgs);
    if (!output) {
      return {
        status: 200,
        body: {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
        },
      };
    }
    return {
      status: 200,
      body: {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
          structuredContent: output,
          isError: output.ok === false,
        },
      },
    };
  }

  return {
    status: 200,
    body: {
      jsonrpc: "2.0",
      id,
      error: { code: -32601, message: `Method not found: ${method}` },
    },
  };
}
