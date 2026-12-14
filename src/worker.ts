// Cloudflare Worker entrypoint serving either ClearPort Customs Desk (`wrangler.jsonc`,
// SITE_ROLE="primary") or TariffBeacon Rules Authority (`wrangler.peer.jsonc`, SITE_ROLE="peer").
//
// Enforces:
// 1. Exact Open Agentic Web MVP 0.3 CORS headers ONLY on public discovery/network artifacts.
// 2. Strict Web Worker Content-Security-Policy on `/runtime/sandbox-worker.js`.
// 3. Framing permitted on `/bridge/*` (no X-Frame-Options) for cross-origin ActionBridge iframes.
// 4. Per-IP sliding-window rate limiting (<= 45 req/min on /api/router/v1/*, <= 60 req/min on /mcp).
// 5. Never accepts or forwards visitor Authorization headers on the publisher-funded router.

import { decideGroundedTurn, encodeSseDecision, PUBLISHED_MODELS } from "./grounded-router.ts";
import { getMcpDescriptor, handleMcpJsonRpc, mcpCorsHeaders } from "./mcp-handler.ts";

export interface WorkerEnv {
  ASSETS: { fetch: (req: Request) => Promise<Response> };
  SITE_ROLE?: string;
  NETWORK_FILE?: string;
  UPSTREAM_OPENAI_BASE_URL?: string;
  UPSTREAM_OPENAI_API_KEY?: string;
  UPSTREAM_MODEL?: string;
}

export const SANDBOX_WORKER_CSP =
  "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'";

const ipBuckets = new Map<string, { count: number; resetAt: number }>();

export function checkRateLimit(ip: string, bucket: string, maxPerMin: number): boolean {
  const now = Date.now();
  const key = `${bucket}:${ip}`;
  const entry = ipBuckets.get(key);
  if (!entry || now >= entry.resetAt) {
    ipBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMin) {
    return false;
  }
  entry.count += 1;
  return true;
}

export function isPublicCorsArtifact(pathname: string, networkFile: string): boolean {
  const publicSet = new Set([
    "/agent-manifest.json",
    networkFile,
    "/links.json",
    "/agent-mcp.json",
    "/.well-known/nsdeploy.json",
    "/.well-known/nsdeploy-agent.json",
    "/.well-known/agent-card.json",
  ]);
  return publicSet.has(pathname);
}

function routerCorsHeaders(origin: string | null): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": origin || "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "content-type",
    "Cache-Control": "no-store",
  };
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);
    const pathname = url.pathname;
    const role: "primary" | "peer" = env.SITE_ROLE === "peer" ? "peer" : "primary";
    const networkFile = env.NETWORK_FILE || (role === "peer" ? "/tariff_beacon.network.json" : "/clearport_desk.network.json");
    const clientIp = request.headers.get("cf-connecting-ip") || "127.0.0.1";
    const origin = request.headers.get("origin");

    // 1. Friendly browser redirect if a visitor opens the virtual network URL (/clearport_desk or /tariff_beacon) directly
    if (
      (role === "primary" && (pathname === "/clearport_desk" || pathname === "/clearport_desk/")) ||
      (role === "peer" && (pathname === "/tariff_beacon" || pathname === "/tariff_beacon/"))
    ) {
      return Response.redirect(`${url.origin}/`, 302);
    }

    // 2. Health endpoint
    if (pathname === "/api/health") {
      return new Response(
        JSON.stringify({
          ok: true,
          role,
          networkFile,
          specProfile: "Worldwide Agentic Web MVP 0.3",
          publisherFundedRouter: true,
          mcpEndpoint: "/mcp",
        }),
        {
          status: 200,
          headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
        }
      );
    }

    // 2. Public read-only Streamable HTTP MCP 2025-06-18 endpoint
    if (pathname === "/mcp") {
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: mcpCorsHeaders() });
      }
      if (!checkRateLimit(clientIp, "mcp", 60)) {
        return new Response(JSON.stringify({ error: "Rate limit exceeded (60 req/min)." }), {
          status: 429,
          headers: { ...mcpCorsHeaders(), "Content-Type": "application/json; charset=utf-8" },
        });
      }
      if (request.method === "GET") {
        return new Response(JSON.stringify(getMcpDescriptor(role), null, 2), {
          status: 200,
          headers: { ...mcpCorsHeaders(), "Content-Type": "application/json; charset=utf-8" },
        });
      }
      if (request.method === "POST") {
        let payload: unknown = null;
        try {
          payload = await request.json();
        } catch {
          return new Response(
            JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }),
            { status: 400, headers: { ...mcpCorsHeaders(), "Content-Type": "application/json; charset=utf-8" } }
          );
        }
        const rpc = handleMcpJsonRpc(role, payload);
        if (rpc.status === 202) {
          return new Response(null, { status: 202, headers: mcpCorsHeaders() });
        }
        return new Response(JSON.stringify(rpc.body), {
          status: rpc.status,
          headers: { ...mcpCorsHeaders(), "Content-Type": "application/json; charset=utf-8" },
        });
      }
      return new Response("Method Not Allowed", { status: 405, headers: mcpCorsHeaders() });
    }

    // 3. Publisher-funded OpenAI-compatible router (/api/router/v1/*)
    if (pathname.startsWith("/api/router/v1/")) {
      const cors = routerCorsHeaders(origin);
      if (request.method === "OPTIONS") {
        return new Response(null, { status: 204, headers: cors });
      }
      if (request.headers.has("authorization")) {
        // Spec §4: A publisher-funded router MUST never receive or forward visitor keys.
        return new Response(
          "This site-funded endpoint takes no visitor API key. Choose your own provider URL in AI model settings when using a BYOK key.",
          { status: 400, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
      if (!checkRateLimit(clientIp, "router", 45)) {
        return new Response(
          "This site's free per-minute allowance is temporarily full. Wait a moment, or enter your own key in ⚙ AI model settings.",
          { status: 429, headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" } }
        );
      }
      if (pathname === "/api/router/v1/models" && request.method === "GET") {
        return new Response(
          JSON.stringify({
            object: "list",
            data: PUBLISHED_MODELS.map((id) => ({ id, object: "model" })),
          }),
          { status: 200, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } }
        );
      }
      if (pathname === "/api/router/v1/chat/completions" && request.method === "POST") {
        const rawText = await request.text();
        if (rawText.length > 180_000) {
          return new Response("Request payload exceeds this site's free router size limit.", {
            status: 413,
            headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" },
          });
        }
        let body: any = null;
        try {
          body = JSON.parse(rawText);
        } catch {
          return new Response("Malformed JSON request.", {
            status: 400,
            headers: { ...cors, "Content-Type": "text/plain; charset=utf-8" },
          });
        }

        // Optional server-funded upstream LLM proxy if configured via Worker secrets
        if (env.UPSTREAM_OPENAI_BASE_URL && env.UPSTREAM_OPENAI_API_KEY) {
          const upstreamResp = await fetch(`${env.UPSTREAM_OPENAI_BASE_URL.replace(/\/$/, "")}/chat/completions`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${env.UPSTREAM_OPENAI_API_KEY}`,
            },
            body: JSON.stringify({
              model: env.UPSTREAM_MODEL || body.model || "alibaba/qwen3.8-flash",
              messages: body.messages || [],
              tools: body.tools,
              tool_choice: body.tool_choice,
              stream: true,
              max_tokens: 1024,
            }),
          });
          if (upstreamResp.ok && upstreamResp.body) {
            return new Response(upstreamResp.body, {
              status: 200,
              headers: { ...cors, "Content-Type": "text/event-stream; charset=utf-8" },
            });
          }
        }

        const decision = decideGroundedTurn(
          Array.isArray(body.messages) ? body.messages : [],
          Array.isArray(body.tools) ? body.tools : []
        );
        const sse = encodeSseDecision(String(body.model || "alibaba/qwen3.8-flash"), decision);
        return new Response(sse, {
          status: 200,
          headers: { ...cors, "Content-Type": "text/event-stream; charset=utf-8" },
        });
      }
      return new Response("Not Found", { status: 404, headers: cors });
    }

    // 4. Static assets with exact Open Agentic Web MVP 0.3 headers
    if (isPublicCorsArtifact(pathname, networkFile) && request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
          "Cache-Control": "no-store",
        },
      });
    }

    const assetResp = await env.ASSETS.fetch(request);
    const headers = new Headers(assetResp.headers);
    headers.set("Cache-Control", "no-store");

    if (isPublicCorsArtifact(pathname, networkFile)) {
      headers.set("Access-Control-Allow-Origin", "*");
    } else {
      headers.delete("Access-Control-Allow-Origin");
    }

    if (pathname === "/runtime/sandbox-worker.js") {
      headers.set("Content-Security-Policy", SANDBOX_WORKER_CSP);
    }

    if (pathname.startsWith("/bridge/")) {
      headers.delete("X-Frame-Options");
    }

    return new Response(assetResp.body, {
      status: assetResp.status,
      statusText: assetResp.statusText,
      headers,
    });
  },
};
