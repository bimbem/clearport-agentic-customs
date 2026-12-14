# ClearPort Customs Desk & TariffBeacon Rules Authority

**Two-Origin Privacy-Preserving Cross-Border Tariff, FTA Rules-of-Origin (RVC) & Landed-Cost Mesh on the Open Agentic Web (MVP Profile 0.3)**

Built for the **Cognizant Open Agentic Web Challenge** (`Apache-2.0`).

---

## Why This Needs the Open Agentic Web

Proving that an assembled product qualifies for **0% Free Trade Agreement preferential tariff** (under **USMCA**, **EU-UK TCA**, or **CPTPP**) instead of an **8.7%–28.4% unmitigated MFN + Section 301 tariff** requires joining two datasets owned by two separate parties:

1. **Private Importer / Manufacturer Data (Trade Secret):** Your priced Bill of Materials — exact tier-1 supplier factory names, commercial invoice numbers, wholesale unit prices, and unit margins. Uploading a priced Bill of Materials to a centralized customs SaaS exposes your supplier network and margins.
2. **Public Statutory Tariff & Origin Rules (External Authority):** Harmonized System (HS) 6-digit MFN rates, Section 301 / EU Battery Regulation surcharges, Product-Specific Regional Value Content (`Build-Down` and `Net-Cost` RVC %) thresholds, de-minimis caps, and port demurrage clocks.

With the **Worldwide Agentic Web MVP Profile 0.3**, **ClearPort Customs Desk** and **TariffBeacon Rules Authority** run on **two independent HTTPS origins**, while all multi-agent reasoning executes **100% inside the visitor's browser tab**:

- **Origin 1 — ClearPort Customs Desk** (`https://clearport-customs-desk.pinnaclefi-app.workers.dev`, network URL: `https://clearport-customs-desk.pinnaclefi-app.workers.dev/clearport_desk`):
  - Runs a **3-agent Neuro SAN network** (`clearport_concierge` front agent, `origin_rvc_specialist`, and `origin_docket_sealer`) directly in the browser.
  - Keeps supplier factory names, invoice numbers, and unit margins inside a browser-only vault, and delivers your confidential `broker_release_pin` exclusively through `sly_data` (`"Private to you"`, stripped before any LLM sees the tool receipt and deny-by-default across peer calls).
  - Enforces an **active PII & Supplier Egress Guard** before displaying the `<140`-character **Consent Card** to contact **TariffBeacon Rules Authority**, guaranteeing only the 6-digit HS subheading and trade corridor leave the tab.
  - Signs immutable **Web Crypto ECDSA P-256 + SHA-256 hash-chained Certificate-of-Origin dossiers** behind an explicit human confirmation dialog with optimistic `expectedVersion` locking and 1-byte tamper detection.
- **Origin 2 — TariffBeacon Rules Authority** (`https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev`, network URL: `https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev/tariff_beacon`):
  - Independent statutory verification peer publishing a **2-agent Neuro SAN network** (`tariff_beacon_desk` + `ruling_intake_clerk`).
  - Shares **3 public read-only actions** (`get_schedule_state`, `lookup_hs_schedule`, `check_fta_rule`, `callerOrigins: ["*"]`) with every site on the Open Agentic Web via its hidden iframe `ActionBridge`, plus **1 origin-restricted `WriteWindow` action** (`book_advance_ruling`) where visitors enter organization contact details directly on TariffBeacon's own origin window so ClearPort's LLM never sees them.
  - Calls **ClearPort Customs Desk** bidirectionally across origins after a Consent Card to simulate CIF landed-cost duty waterfalls.
  - Both origins also expose CORS-enabled public read-only **Streamable HTTP MCP (`2025-06-18` / JSON-RPC 2.0)** endpoints at `/mcp` and A2A discovery cards at `/.well-known/agent-card.json`.

---

## Quick Start (< 1 Second Clean-Clone Boot, Zero Dependencies, Zero Keys Needed)

Requires **Node.js 22.6+** (or Node 24+). No `npm install` build chain or API key is required:

```bash
cp .env.example .env
npm start
```

This boots both independent origins locally on distinct loopback hostnames (isolating cookies, `localStorage`, and cross-origin Consent Cards per Cognizant's `linking.md`):

- **Origin 1 (`ClearPort Customs Desk`):** `http://127.0.0.1:8788/`
- **Origin 2 (`TariffBeacon Rules Authority`):** `http://localhost:8789/`

Run the full 23-test suite (official Cognizant `AgentifiedSiteTest` harnesses for both sites + live dual-origin HTTP/CORS/CSP/MCP/SSE integration checks):

```bash
npm test
```

---

## Pluggable Inference: Zero-Key Site-Funded Default + 1-Click BYOK

Both sites declare `llm_router.publisher_funded: true` (`base_url: "/api/router/v1"`, `byok_router: "https://api.otari.ai/api/v1"`):

1. **Instant Zero-Key Mode:** Open either site and click any sample prompt or ask a question immediately — the site-funded OpenAI-SSE router executes real multi-turn `website_*` tool calls, specialist delegation, CRUSE charts, confirmation dialogs, and cross-origin Consent Cards with no API key required.
2. **Visitor BYOK Mode (`⚙ AI model settings`):** Click **Connect with Otari** (OAuth PKCE for `otari.ai`), **Connect with OpenRouter**, or paste your own key for **Mozilla Otari**, **Google AI Studio (`models/gemini-3.8-flash`)**, **OpenAI**, or **Anthropic**.
   - Your BYOK key stays in origin-scoped browser storage, is never sent to `/api/router/v1` (which rejects `Authorization` headers with `HTTP 400`), and is never sent to peer sites (loaded peer networks execute locally in your tab on your active caller router).
   - When testing with a real key on `localhost` or `127.0.0.1`, use a low-limit key, then click **Delete setup** under **Advanced settings** and close the tab when finished.

---

## Repository Layout & Published Open Agentic Web Artifacts

```text
clearport-agentic-customs/
├── public/                                 # Origin 1: ClearPort Customs Desk
│   ├── index.html                          # Interactive BOM & RVC workbench + assistant mount
│   ├── styles.css                          # Workbench + scoped --ns-* runtime styles
│   ├── js/clearport-data.js                # Deterministic RVC, CTH, and CIF waterfall math
│   ├── js/clearport-app.js                 # Shared page controller + Web Crypto ECDSA P-256
│   ├── site-actions.js                     # Local website_* action definitions
│   ├── site.js                             # Runtime boot, confirmation dialog & egress guard
│   ├── clearport_desk.hocon                # Authoritative 3-agent Neuro SAN HOCON
│   ├── clearport_desk.network.json         # Resolved network built by build_network.mjs
│   ├── agent-manifest.json                 # Public manifest (closed peer_policy, BYOK + funded)
│   ├── links.json                          # Default peer-network link map
│   ├── agent-mcp.json                      # Generated MCP facade discovery descriptor
│   ├── .well-known/                        # nsdeploy.json, nsdeploy-agent.json, agent-card.json
│   ├── bridge/                             # action-bridge.html, agent-manifest.json, bridge-actions.js
│   ├── runtime/                            # Unmodified official Cognizant browser runtime
│   └── tests/                              # 18 official AgentifiedSiteTest + sly_data/ECDSA tests
├── peer-public/                            # Origin 2: TariffBeacon Rules Authority
│   ├── index.html                          # Statutory HS schedule explorer + ruling docket UI
│   ├── js/tariffbeacon-data.js             # SHA-256-pinned HS schedules & FTA origin rules
│   ├── js/tariffbeacon-app.js              # Shared schedule explorer & ruling docket controller
│   ├── site-actions.js                     # Local website_* actions
│   ├── site.js                             # Runtime boot & ruling confirmation dialog
│   ├── tariff_beacon.hocon                 # Authoritative 2-agent Neuro SAN HOCON
│   ├── tariff_beacon.network.json          # Resolved network built by build_network.mjs
│   ├── agent-manifest.json                 # Public manifest linking back to ClearPort Desk
│   ├── bridge/                             # Public read bridge + exact-origin WriteWindow
│   ├── runtime/                            # Unmodified official Cognizant browser runtime
│   └── tests/                              # Official AgentifiedSiteTest + WriteWindow checks
├── src/
│   ├── worker.ts                           # Cloudflare Worker (CORS, CSP, /mcp, /api/router/v1)
│   ├── grounded-router.ts                  # Grounded OpenAI-SSE multi-agent tool-calling router
│   ├── mcp-handler.ts                      # Streamable HTTP MCP 2025-06-18 JSON-RPC 2.0 server
│   └── dev-server.ts                       # Dual-origin (<200ms) local Node server
├── tests/
│   └── multi-origin-integration.test.ts    # End-to-end dual-origin HTTP, CORS, CSP & MCP tests
├── wrangler.jsonc                          # Worker config -> clearport-customs-desk
├── wrangler.peer.jsonc                     # Worker config -> tariffbeacon-rules-peer
└── LICENSE                                 # Apache-2.0
```

---

## Linked Sites, Headers & Known Boundaries

- **Cross-Origin Headers Enforced by `src/worker.ts`:**
  - `Access-Control-Allow-Origin: *` is served **only** on `/agent-manifest.json`, `/<network>.network.json`, `/links.json`, `/agent-mcp.json`, `/.well-known/*`, and `/mcp` — never on HTML or local business modules.
  - `/runtime/sandbox-worker.js` is served with `Content-Security-Policy: default-src 'none'; script-src blob:; connect-src 'none'; worker-src 'none'`.
  - `/bridge/action-bridge.html` omits `X-Frame-Options` so callers can mount the read-only `MessageChannel` bridge in a hidden frame.
- **Consent & Execution Boundaries:**
  - Every cross-origin call displays a Consent Card showing the peer host and the first 140 characters of the outgoing query (`Always allow` remembers approval for that host until tab reload).
  - Each visitor message is bounded to at most 4 partner calls (1 per partner network), 24 agent invocations, depth 5, and 90 seconds of active agent runtime.
  - Reversible `write` actions update the workbench immediately so visitors can iterate quickly, while `irreversible` actions (`seal_origin_dossier`, `register_ruling_request`, and `book_advance_ruling`) require explicit visitor confirmation.
  - All figures and schedules are educational trade-compliance benchmarks, not legal customs brokerage advice.
