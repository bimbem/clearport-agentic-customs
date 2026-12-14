// Zero-dependency dual-origin local Node v22.6+/v24+ server.
// Boots BOTH independent Open Agentic Web origins in < 200ms (`cp .env.example .env && npm start`):
//   - Origin 1 (ClearPort Customs Desk):    http://127.0.0.1:8788/
//   - Origin 2 (TariffBeacon Rules Peer):   http://localhost:8789/
// Uses distinct loopback hostnames (`127.0.0.1` vs `localhost`) as required by
// Cognizant's linking.md so browser storage, cookies, and Consent Cards isolate across origins!

import { once } from "node:events";
import { readFile, realpath, stat } from "node:fs/promises";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import worker, { type WorkerEnv } from "./worker.ts";

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
};

const PROD_PRIMARY = "https://clearport-customs-desk.pinnaclefi-app.workers.dev";
const PROD_PEER = "https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev";

export interface DualServerHandle {
  primaryPort: number;
  peerPort: number;
  primaryOrigin: string;
  peerOrigin: string;
  close: () => Promise<void>;
}

function createStaticAssetsBinding(
  folderPath: string,
  rewireMap: Array<[string, string]>
): WorkerEnv["ASSETS"] {
  return {
    async fetch(req: Request): Promise<Response> {
      const root = await realpath(folderPath);
      const url = new URL(req.url);
      let decoded = "/";
      try {
        decoded = decodeURIComponent(url.pathname);
      } catch {
        return new Response("Bad Request", { status: 400 });
      }
      if (decoded.includes("\0")) {
        return new Response("Forbidden", { status: 403 });
      }
      let candidate = path.resolve(root, `.${path.sep}${decoded}`);
      if (candidate !== root && !candidate.startsWith(`${root}${path.sep}`)) {
        return new Response("Forbidden", { status: 403 });
      }
      try {
        const info = await stat(candidate);
        if (info.isDirectory()) {
          candidate = path.join(candidate, "index.html");
        }
      } catch {
        return new Response("Not Found", { status: 404 });
      }

      let bytes: Buffer;
      try {
        bytes = await readFile(candidate);
      } catch {
        return new Response("Not Found", { status: 404 });
      }
      const ext = path.extname(candidate).toLowerCase();
      const contentType = MIME_TYPES[ext] || "application/octet-stream";

      if (rewireMap.length > 0 && [".json", ".html", ".js", ".mjs"].includes(ext) && !url.pathname.startsWith("/runtime/")) {
        let text = bytes.toString("utf8");
        for (const [from, to] of rewireMap) {
          text = text.split(from).join(to);
        }
        return new Response(text, {
          status: 200,
          headers: { "Content-Type": contentType },
        });
      }

      return new Response(bytes, {
        status: 200,
        headers: { "Content-Type": contentType },
      });
    },
  };
}

async function startNodeOrigin(
  folder: string,
  role: "primary" | "peer",
  networkFile: string,
  port: number,
  getRewireMap: () => Array<[string, string]>
): Promise<http.Server> {
  const server = http.createServer(async (req, res) => {
    try {
      const host = req.headers.host || `127.0.0.1:${port}`;
      const fullUrl = `http://${host}${req.url || "/"}`;
      const chunks: Buffer[] = [];
      if (req.method !== "GET" && req.method !== "HEAD") {
        for await (const c of req) chunks.push(Buffer.from(c));
      }
      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (Array.isArray(v)) headers.set(k, v.join(", "));
        else if (typeof v === "string") headers.set(k, v);
      }
      const webReq = new Request(fullUrl, {
        method: req.method || "GET",
        headers,
        body: chunks.length ? Buffer.concat(chunks) : undefined,
      });
      const env: WorkerEnv = {
        ASSETS: createStaticAssetsBinding(folder, getRewireMap()),
        SITE_ROLE: role,
        NETWORK_FILE: networkFile,
        UPSTREAM_OPENAI_BASE_URL: process.env.UPSTREAM_OPENAI_BASE_URL || "",
        UPSTREAM_OPENAI_API_KEY: process.env.UPSTREAM_OPENAI_API_KEY || "",
        UPSTREAM_MODEL: process.env.UPSTREAM_MODEL || "",
      };
      const webResp = await worker.fetch(webReq, env);
      const outHeaders: Record<string, string> = {};
      webResp.headers.forEach((v, k) => {
        outHeaders[k] = v;
      });
      const bodyBuf = Buffer.from(await webResp.arrayBuffer());
      outHeaders["content-length"] = String(bodyBuf.byteLength);
      res.writeHead(webResp.status, outHeaders);
      res.end(req.method === "HEAD" ? undefined : bodyBuf);
    } catch (err: any) {
      res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
      res.end(`Internal error: ${err?.message || err}`);
    }
  });
  server.listen(port, "127.0.0.1");
  await once(server, "listening");
  return server;
}

export async function startDualServers(options?: {
  primaryPort?: number;
  peerPort?: number;
  localRewiring?: boolean;
}): Promise<DualServerHandle> {
  const wantPrimary = options?.primaryPort ?? Number(process.env.PORT_PRIMARY || 8788);
  const wantPeer = options?.peerPort ?? Number(process.env.PORT_PEER || 8789);
  const rewire = options?.localRewiring ?? (process.env.LOCAL_PEER_REWIRING !== "false");

  let rewirePairs: Array<[string, string]> = [];
  const primaryServer = await startNodeOrigin(
    path.join(ROOT_DIR, "public"),
    "primary",
    "/clearport_desk.network.json",
    wantPrimary,
    () => rewirePairs
  );
  const peerServer = await startNodeOrigin(
    path.join(ROOT_DIR, "peer-public"),
    "peer",
    "/tariff_beacon.network.json",
    wantPeer,
    () => rewirePairs
  );

  const primaryPort = (primaryServer.address() as any).port as number;
  const peerPort = (peerServer.address() as any).port as number;
  const primaryOrigin = `http://127.0.0.1:${primaryPort}`;
  const peerOrigin = `http://localhost:${peerPort}`;

  if (rewire) {
    rewirePairs = [
      [PROD_PRIMARY, primaryOrigin],
      [PROD_PEER, peerOrigin],
    ];
  }

  return {
    primaryPort,
    peerPort,
    primaryOrigin,
    peerOrigin,
    async close() {
      await Promise.all([
        new Promise<void>((resolve) => {
          primaryServer.close(() => resolve());
          primaryServer.closeAllConnections();
        }),
        new Promise<void>((resolve) => {
          peerServer.close(() => resolve());
          peerServer.closeAllConnections();
        }),
      ]);
    },
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const started = await startDualServers();
  console.log(`ClearPort Customs Desk (Origin 1):    ${started.primaryOrigin}/`);
  console.log(`TariffBeacon Rules Peer (Origin 2):   ${started.peerOrigin}/`);
  console.log("Both Open Agentic Web origins are live with CORS, ActionBridge framing, /mcp, and zero-key grounded inference.");
}
