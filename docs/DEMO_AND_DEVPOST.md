# Demo Video Human Voiceover Script (`1:32` / strictly `< 2:00`) & Devpost Submission Copy

> **Cognizant Official Rules Reminder:** The `< 2 minutes` YouTube video **must use real human narration explaining the project** (no AI-generated TTS voiceover). Every line below is timed to the exact browser walkthrough we will capture at `1920x1080` once the two Cloudflare Workers are deployed.

---

## 1. Plain-English Human Narration Script (~92 Seconds @ Normal Speaking Pace)

- **[0:00 – 0:16] The Problem & Why Two Origins Matter (Show `ClearPort Customs Desk` top workbench & Browser-Only Supplier Vault)**
  > "Hi, I built **ClearPort Customs Desk** and **TariffBeacon** for the Open Agentic Web Challenge. When a small manufacturer ships hardware across borders, proving that a product qualifies for a zero-percent free trade tariff instead of a twenty-percent import duty requires checking their priced Bill of Materials against public tariff laws. Today, uploading that Bill of Materials to a third-party website leaks your supplier factories and unit margins."

- **[0:16 – 0:34] Browser-Local Multi-Agent Execution & Live BOM Fix (Click Chips #2 and #3: Switch to UK→EU E-Bike Battery Pack, Add 2 UK Smart BMS Kits, Show CRUSE Chart)**
  > "On ClearPort, our three-agent Neuro SAN network runs completely inside your browser tab — using a free site-funded router out of the box, or your own Mozilla Otari, Gemini, OpenAI, or Anthropic key. Here, our UK-to-EU battery pack starts at fifty-one percent local content and fails the fifty-five percent trade rule. When I ask the assistant to add two Bristol Smart BMS kits, local `website_*` actions update the Bill of Materials, recalculate Regional Value Content in plain code, and render a live chart showing zero-percent duty."

- **[0:34 – 0:58] Cross-Origin Consent Card & `ActionBridge` Delegation to `TariffBeacon` (Click Chip #4 -> Show `<140`-Char Consent Card -> Click `Allow` -> Show `Agents working for you` panel & `TariffBeacon` second origin)**
  > "Next, I ask the assistant to check statutory HS tariff schedules and port clearance clocks on **TariffBeacon**, an independent website hosted on a second origin. Before a single byte leaves my tab, our egress firewall blocks supplier names and margins, and the browser pops up a Consent Card showing TariffBeacon's domain and the exact short query. After I click Allow, ClearPort fetches TariffBeacon's published manifest and agent network over CORS and runs TariffBeacon's agents locally in my tab through its hidden iframe action bridge."

- **[0:58 – 1:20] Human-Confirmed ECDSA P-256 Origin Dossier & `sly_data` Private PIN (Click Chip #5 -> Show Confirmation Dialog -> Click `Sign and seal dossier` -> Show `"Private to you"` PIN & 1-Byte Tamper Test)**
  > "Finally, I ask the assistant to seal a Certificate-of-Origin dossier. Because sealing is irreversible, the specialist agent triggers a browser confirmation dialog checked against the current workbench version. Once I confirm, Web Crypto signs an ECDSA P-256 and SHA-256 receipt — where even a one-byte tamper fails verification — and delivers my Broker Release PIN exclusively through `sly_data` into the 'Private to you' banner, so no AI model or partner website ever sees it."

- **[1:20 – 1:32] Closing (Show `agent-manifest.json`, `/mcp`, and `TariffBeacon` bidirectional call)**
  > "Both origins are live, open source under Apache 2.0, callable by any peer on the Open Agentic Web, and pass `build_network` and `check_partner` with zero warnings. Thanks for watching."

---

## 2. Quick macOS Voiceover Recording & Mux Commands (After Deployment)

Record your 90-second mic track directly into `voiceover.wav` (press `q` when done), or record in QuickTime Audio Recording:

```zsh
cd /Users/bmbm/.gemini/antigravity/scratch/superteam-earn/hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/videos
/opt/homebrew/bin/ffmpeg -f avfoundation -i ":0" -ac 1 -ar 48000 voiceover.wav
```

Then mux cleanly with the `1920x1080` screen recording (`browser_walkthrough_1080p_silent.mp4`):

```zsh
/opt/homebrew/bin/ffmpeg -y -i browser_walkthrough_1080p_silent.mp4 -i voiceover.wav -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart clearport-open-agentic-web-demo.mp4
```

---

## 3. Devpost Submission Text (Direct Builder Prose)

### Tagline (`<= 140` chars)
Two-origin browser-native FTA Rules-of-Origin, landed-duty & ECDSA P-256 customs mesh keeping supplier BOM margins private in your tab.

### Inspiration
Small hardware makers and importers face shifting MFN tariffs, Section 301 surcharges, and de-minimis rules. Qualifying for a 0% preferential tariff under USMCA, EU-UK TCA, or CPTPP saves thousands of dollars per shipment, but proving Regional Value Content (RVC) requires running build-down and net-cost formulas across a priced Bill of Materials. Handing that priced BOM to an external SaaS leaks exact supplier identities, invoice numbers, and wholesale margins. The Worldwide Agentic Web MVP Profile 0.3 solves this cleanly: the importer's priced BOM stays inside their own browser tab while portable peer networks from independent tariff authorities load over CORS after explicit user consent and run locally on the caller's router.

### What it does
- **ClearPort Customs Desk (Origin 1 — 3-Agent Neuro SAN Network):** Evaluates USMCA, EU-UK TCA, CPTPP, and WTO-MFN Regional Value Content (Build-Down and Net-Cost), 4-digit Tariff-Shift (CTH), and CIF landed-cost duty waterfalls in deterministic JavaScript. Confidential supplier names and invoice references stay redacted inside a browser-only vault, an active egress guard inspects outgoing peer queries before displaying `<140`-char Consent Cards, and irreversible Certificate-of-Origin dossiers are signed locally with Web Crypto ECDSA P-256 + SHA-256 behind an `expectedVersion`-locked confirmation dialog while returning the confidential `broker_release_pin` via `sly_data` (`"Private to you"`).
- **TariffBeacon Rules Authority (Origin 2 — 2-Agent Neuro SAN Peer):** Independent statutory HS 6-digit tariff, Product-Specific Origin Rule, de-minimis, and port-demurrage peer on a second HTTPS origin. Shares three public read-only verification actions (`callerOrigins: ["*"]`) with any website via its hidden iframe `ActionBridge`, shares one origin-restricted `WriteWindow` (`book_advance_ruling`) so applicants enter organization contact details directly on TariffBeacon's own origin window, exposes a CORS-enabled Streamable HTTP `/mcp` server, and calls ClearPort bidirectionally across origins after consent.
- **Zero-Key Default + Pluggable BYOK:** Works immediately out of the box via a rate-limited publisher-funded OpenAI-SSE router (`/api/router/v1`), and switches cleanly in `⚙ AI model settings` to Mozilla Otari (`Connect with Otari` OAuth PKCE), OpenRouter, Google Gemini, OpenAI, or Anthropic without ever leaking visitor credentials to `/api/router/v1` or peer origins.

### How we built it
We built both origins as zero-dependency TypeScript Cloudflare Workers with static asset bundles running the unmodified Cognizant `agentify-website` browser runtime (`nsdeploy` MVP Profile 0.3). Both `.hocon` graphs (`clearport_desk.hocon` and `tariff_beacon.hocon`) compile through `build_network.mjs` into resolved `.network.json` artifacts, `agent-mcp.json`, `.well-known/nsdeploy*.json`, and `bridge/action-bridge.html`, and both pass `check_partner.mjs` bidirectionally plus a 23-test `node:test` verification suite.
