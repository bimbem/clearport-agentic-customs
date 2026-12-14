// End-to-end multi-origin verification test across BOTH independent Open Agentic Web origins
// (`https://clearport-customs-desk.pinnaclefi-app.workers.dev` and
//  `https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev`).
// Uses in-process Web Fetch routing into `src/worker.ts` so `npm test` runs in <150ms
// even inside zero-network / container sandboxes, AND validates CORS, CSP, ActionBridge
// framing, Streamable HTTP /mcp, and publisher-funded /api/router/v1 SSE inference!

import assert from "node:assert/strict";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { decideGroundedTurn, parseDeclarant } from "../src/grounded-router.ts";
import worker, { type WorkerEnv } from "../src/worker.ts";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PRIMARY_ORIGIN = "https://clearport-customs-desk.pinnaclefi-app.workers.dev";
const PEER_ORIGIN = "https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev";

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
};

function makeAssets(folder: string): WorkerEnv["ASSETS"] {
  return {
    async fetch(req: Request): Promise<Response> {
      const root = await realpath(folder);
      const url = new URL(req.url);
      let candidate = path.resolve(root, `.${path.sep}${decodeURIComponent(url.pathname)}`);
      try {
        const info = await stat(candidate);
        if (info.isDirectory()) candidate = path.join(candidate, "index.html");
        const bytes = await readFile(candidate);
        const ext = path.extname(candidate).toLowerCase();
        return new Response(bytes, {
          status: 200,
          headers: { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" },
        });
      } catch {
        return new Response("Not Found", { status: 404 });
      }
    },
  };
}

const primaryEnv: WorkerEnv = {
  ASSETS: makeAssets(path.join(ROOT_DIR, "public")),
  SITE_ROLE: "primary",
  NETWORK_FILE: "/clearport_desk.network.json",
};

const peerEnv: WorkerEnv = {
  ASSETS: makeAssets(path.join(ROOT_DIR, "peer-public")),
  SITE_ROLE: "peer",
  NETWORK_FILE: "/tariff_beacon.network.json",
};

async function virtualFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const req = input instanceof Request ? input : new Request(String(input), init);
  const origin = new URL(req.url).origin;
  if (origin === PRIMARY_ORIGIN) {
    return worker.fetch(req, primaryEnv);
  }
  if (origin === PEER_ORIGIN) {
    return worker.fetch(req, peerEnv);
  }
  throw new Error(`Unexpected test origin: ${origin}`);
}

test("Both Open Agentic Web origins serve compliant CORS, CSP, ActionBridge, /mcp, and grounded SSE inference", async () => {
  // 1. Verify CORS headers on public artifacts vs non-CORS on HTML/site-actions
  for (const [origin, netFile] of [
    [PRIMARY_ORIGIN, "/clearport_desk.network.json"],
    [PEER_ORIGIN, "/tariff_beacon.network.json"],
  ] as const) {
    for (const pubPath of [
      "/agent-manifest.json",
      netFile,
      "/links.json",
      "/agent-mcp.json",
      "/.well-known/nsdeploy.json",
      "/.well-known/nsdeploy-agent.json",
      "/.well-known/agent-card.json",
    ]) {
      const resp = await virtualFetch(`${origin}${pubPath}`, {
        headers: { Origin: "https://external-caller.example" },
      });
      assert.equal(resp.status, 200, `${origin}${pubPath} did not answer 200`);
      assert.equal(
        resp.headers.get("access-control-allow-origin"),
        "*",
        `${origin}${pubPath} missing Access-Control-Allow-Origin: *`
      );
    }

    // index.html and site-actions.js MUST NOT expose wildcard CORS
    const pageResp = await virtualFetch(`${origin}/index.html`, {
      headers: { Origin: "https://external-caller.example" },
    });
    assert.equal(pageResp.status, 200);
    assert.equal(pageResp.headers.get("access-control-allow-origin"), null);

    const actionsResp = await virtualFetch(`${origin}/site-actions.js`, {
      headers: { Origin: "https://external-caller.example" },
    });
    assert.equal(actionsResp.status, 200);
    assert.equal(actionsResp.headers.get("access-control-allow-origin"), null);

    // sandbox-worker.js MUST carry strict isolated Web Worker CSP
    const workerResp = await virtualFetch(`${origin}/runtime/sandbox-worker.js`);
    assert.equal(workerResp.status, 200);
    assert.equal(
      workerResp.headers.get("content-security-policy"),
      "default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'"
    );

    // bridge/action-bridge.html + bridge/agent-manifest.json + bridge/bridge-actions.js MUST load cleanly with no X-Frame-Options
    const bridgeResp = await virtualFetch(`${origin}/bridge/action-bridge.html`);
    assert.equal(bridgeResp.status, 200);
    assert.equal(bridgeResp.headers.get("x-frame-options"), null);

    const bridgeManifestResp = await virtualFetch(`${origin}/bridge/agent-manifest.json`);
    assert.equal(bridgeManifestResp.status, 200);
    const bridgeManifest: any = await bridgeManifestResp.json();
    assert.equal(bridgeManifest.actions.module, "./bridge-actions.js");

    const bridgeModResp = await virtualFetch(`${origin}/bridge/bridge-actions.js`);
    assert.equal(bridgeModResp.status, 200);
    assert.match(bridgeModResp.headers.get("content-type") || "", /javascript/);
  }

  // 2. Verify bidirectional peer references match published manifests and networks
  const primaryManifest: any = await (await virtualFetch(`${PRIMARY_ORIGIN}/agent-manifest.json`)).json();
  const peerManifest: any = await (await virtualFetch(`${PEER_ORIGIN}/agent-manifest.json`)).json();
  assert.deepEqual(primaryManifest.allowed_peers, [PEER_ORIGIN]);
  assert.deepEqual(peerManifest.allowed_peers, [PRIMARY_ORIGIN]);

  // 3. Verify Streamable HTTP MCP 2025-06-18 (JSON-RPC 2.0) on both origins
  const mcpInit = await virtualFetch(`${PEER_ORIGIN}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} }),
  });
  assert.equal(mcpInit.status, 200);
  const initJson: any = await mcpInit.json();
  assert.equal(initJson.result.serverInfo.name, "tariffbeacon-rules-mcp");

  const mcpCall = await virtualFetch(`${PEER_ORIGIN}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 2,
      method: "tools/call",
      params: {
        name: "check_fta_rule",
        arguments: { hs6: "8516.71", corridorId: "MX-US-USMCA" },
      },
    }),
  });
  const callJson: any = await mcpCall.json();
  assert.equal(callJson.result.structuredContent.ok, true);
  assert.equal(callJson.result.structuredContent.rvcBuildDownMinPct, 60);

  const primaryMcpCall = await virtualFetch(`${PRIMARY_ORIGIN}/mcp`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 3,
      method: "tools/call",
      params: {
        name: "simulate_landed_duty",
        arguments: {
          hs6: "8516.71",
          corridorId: "MX-US-USMCA",
          cifValueUsd: 35150,
          mfnRatePct: 18.7,
          buildDownRvcPct: 74.12,
        },
      },
    }),
  });
  const primaryMcpJson: any = await primaryMcpCall.json();
  assert.equal(primaryMcpJson.result.structuredContent.qualifiesPreferential, true);
  assert.equal(primaryMcpJson.result.structuredContent.dutySavingsUsd, 6573.05);

  // 4. Verify publisher-funded router refuses visitor Authorization header (Spec §4)
  const badAuthResp = await virtualFetch(`${PRIMARY_ORIGIN}/api/router/v1/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer test_visitor_credential_rejected",
    },
    body: JSON.stringify({ model: "alibaba/qwen3.8-flash", messages: [] }),
  });
  assert.equal(badAuthResp.status, 400);

  // 5. Verify publisher-funded router emits OpenAI-compatible SSE tool_calls without any key
  const sseResp = await virtualFetch(`${PRIMARY_ORIGIN}/api/router/v1/chat/completions`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "alibaba/qwen3.8-flash",
      stream: true,
      messages: [
        { role: "system", content: "You are the assistant on the ClearPort Customs Desk website." },
        { role: "user", content: "Does the active Monterrey Dual-Boiler Espresso Machine qualify?" },
      ],
      tools: [
        {
          type: "function",
          function: {
            name: "website_get_desk_state",
            description: "Read workbench state",
            parameters: { type: "object", properties: {} },
          },
        },
      ],
    }),
  });
  assert.equal(sseResp.status, 200);
  const sseText = await sseResp.text();
  assert.ok(sseText.includes("website_get_desk_state"));
  assert.ok(sseText.includes("data: [DONE]"));

  // 6. Verify conversational greetings, test pings, random off-topic inputs, and clean declarant parsing
  const stateReceiptMsg = JSON.stringify({
    status: "succeeded",
    result: {
      version: 1,
      shipment: { title: "Monterrey Dual-Boiler Espresso Machine", hs6: "8516.71", corridorLabel: "Mexico → United States (USMCA)", shipmentUnits: 50 },
      originEvaluation: { buildDownRvcPct: 74.12, qualifiesPreferential: true, agreement: "USMCA" },
      landedWaterfall: { dutySavingsUsd: 6573.05, mfnEffectiveRatePct: 18.7, appliedDutyUsd: 0 },
      privacyVaultSummary: { supplierNamesRedactedCount: 3 },
    },
  });
  const baseHistory = (userMsg: string) => [
    { role: "system", content: "You are the assistant on the ClearPort Customs Desk website." },
    { role: "user", content: userMsg },
    {
      role: "assistant",
      tool_calls: [{ id: "c1", type: "function", function: { name: "website_get_desk_state", arguments: "{}" } }],
    },
    { role: "tool", tool_call_id: "c1", name: "website_get_desk_state", content: stateReceiptMsg },
  ];

  const helloReply = decideGroundedTurn(baseHistory("hello"), []);
  assert.match(String(helloReply.text), /Welcome to \*\*ClearPort Customs Desk\*\*/);

  const testReply = decideGroundedTurn(baseHistory("test"), []);
  assert.match(String(testReply.text), /Runtime Check Passed/);

  const randomReply = decideGroundedTurn(baseHistory("what is the weather on Mars"), []);
  assert.match(String(randomReply.text), /don't have grounded data for/);

  const decl = parseDeclarant("Seal the Certificate-of-Origin dossier under declarant Nadia Mansour, Trade Compliance Lead.");
  assert.deepEqual(decl, { declarantName: "Nadia Mansour", declarantRole: "Trade Compliance Lead" });
});
