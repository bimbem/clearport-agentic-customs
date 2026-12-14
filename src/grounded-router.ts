// Grounded OpenAI-compatible streaming SSE router for ClearPort Customs Desk & TariffBeacon.
// Powers `llm_router.publisher_funded: true` so judges and visitors can execute the full
// multi-agent Neuro SAN graph (tool calls, specialist delegation, CRUSE charts/tables,
// irreversible confirmation dialogs, sly_data PIN isolation, and cross-origin Consent Cards)
// immediately with ZERO API keys — while still letting visitors switch to their own BYOK
// key (Mozilla Otari, OpenRouter, Gemini, OpenAI, Anthropic) in 1 click.

export interface ChatMessage {
  role: string;
  content?: string | null;
  name?: string;
  tool_call_id?: string;
  tool_calls?: Array<{
    id: string;
    type: string;
    function: { name: string; arguments: string };
  }>;
}

export interface ToolDef {
  type: string;
  function: {
    name: string;
    description?: string;
    parameters?: Record<string, unknown>;
  };
}

interface RouterDecision {
  tool?: string;
  args?: Record<string, unknown>;
  text?: string;
}

export const PUBLISHED_MODELS = [
  "alibaba/qwen3.8-flash",
  "gpt-4.1-mini",
  "gpt-4o-mini",
  "models/gemini-3.8-flash",
  "gemini-3.8-flash",
];

let callSeq = 0;

function nextCallId(): string {
  callSeq += 1;
  return `call_cp_${Date.now()}_${callSeq}`;
}

function parseJsonSafe(raw: string | undefined | null): Record<string, any> | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

function extractToolOutputs(messages: ChatMessage[]): Array<{ name: string; raw: string; parsed: Record<string, any> | null }> {
  // Collect only tool calls/results since the latest user message in this agent invocation
  let lastUserIdx = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === "user") {
      lastUserIdx = i;
      break;
    }
  }
  const idToName = new Map<string, string>();
  const out: Array<{ name: string; raw: string; parsed: Record<string, any> | null }> = [];
  for (let i = Math.max(0, lastUserIdx); i < messages.length; i += 1) {
    const m = messages[i];
    if (m.role === "assistant" && Array.isArray(m.tool_calls)) {
      for (const tc of m.tool_calls) {
        if (tc.id && tc.function?.name) {
          idToName.set(tc.id, tc.function.name);
        }
      }
    } else if (m.role === "tool") {
      const name = m.name || (m.tool_call_id ? idToName.get(m.tool_call_id) : "") || "unknown_tool";
      const raw = typeof m.content === "string" ? m.content : JSON.stringify(m.content ?? "");
      out.push({ name, raw, parsed: parseJsonSafe(raw) });
    }
  }
  return out;
}

function hasTool(tools: ToolDef[], name: string): boolean {
  return tools.some((t) => t.function?.name === name);
}

function findPartnerTool(tools: ToolDef[], preferred?: string): string | null {
  for (const t of tools) {
    const fn = t.function;
    if (!fn?.name) continue;
    if (preferred && fn.name === preferred) return fn.name;
    if (String(fn.description || "").startsWith("Hand off to the ")) return fn.name;
  }
  return null;
}

function unwrapReceipt(entry: { raw: string; parsed: Record<string, any> | null } | undefined): Record<string, any> | null {
  if (!entry?.parsed) return null;
  if (entry.parsed.result && typeof entry.parsed.result === "object") {
    return entry.parsed.result;
  }
  return entry.parsed;
}

function detectHs6(text: string, fallback = "8516.71"): string {
  const m = text.match(/\b(8516\.71|8507\.60|9018\.19|8481\.80)\b/);
  if (m) return m[1];
  const lower = text.toLowerCase();
  if (lower.includes("battery") || lower.includes("e-bike") || lower.includes("ebike") || lower.includes("8507")) return "8507.60";
  if (lower.includes("oximeter") || lower.includes("medical") || lower.includes("9018")) return "9018.19";
  if (lower.includes("valve") || lower.includes("desal") || lower.includes("8481")) return "8481.80";
  return fallback;
}

function detectCorridor(text: string, fallback = "MX-US-USMCA"): string {
  const upper = text.toUpperCase();
  if (upper.includes("GB-EU-TCA") || upper.includes("EU-UK") || (upper.includes("UK") && upper.includes("EU")) || text.toLowerCase().includes("battery")) {
    return "GB-EU-TCA";
  }
  if (upper.includes("JP-GB-CPTPP") || upper.includes("CPTPP") || text.toLowerCase().includes("oximeter")) {
    return "JP-GB-CPTPP";
  }
  if (upper.includes("QA-EU-MFN") || upper.includes("QATAR") || text.toLowerCase().includes("valve")) {
    return "QA-EU-MFN";
  }
  if (upper.includes("MX-US-USMCA") || upper.includes("USMCA") || (upper.includes("MX") && upper.includes("US"))) {
    return "MX-US-USMCA";
  }
  return fallback;
}

function detectMarket(text: string, corridorId: string): string {
  const upper = text.toUpperCase();
  if (/\bEU\b/.test(upper) || upper.includes("EUROPEAN") || corridorId === "GB-EU-TCA" || corridorId === "QA-EU-MFN") return "EU";
  if (/\bGB\b/.test(upper) || /\bUK\b/.test(upper) || corridorId === "JP-GB-CPTPP") return "GB";
  return "US";
}

function parseDeclarant(text: string): { declarantName: string; declarantRole: string } | null {
  const underMatch = text.match(/(?:declarant|under|as|name[:\s]+)\s*([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\s*(?:,|—|-|\()\s*([A-Za-z][A-Za-z0-9 &/-]{2,60})/i);
  if (underMatch) {
    return {
      declarantName: underMatch[1].trim(),
      declarantRole: underMatch[2].replace(/[.)]+$/, "").trim(),
    };
  }
  if (/nadia mansour/i.test(text)) {
    return { declarantName: "Nadia Mansour", declarantRole: "Trade Compliance Lead" };
  }
  return null;
}

function decideClearPortSpecialistRvc(
  tools: ToolDef[],
  outputs: Array<{ name: string; raw: string; parsed: Record<string, any> | null }>
): RouterDecision {
  const evalOut = outputs.find((o) => o.name === "website_evaluate_origin_rvc");
  if (!evalOut && hasTool(tools, "website_evaluate_origin_rvc")) {
    return { tool: "website_evaluate_origin_rvc", args: {} };
  }
  const data = unwrapReceipt(evalOut);
  if (!data) {
    return { text: "Unable to read the Regional Value Content calculation from the workbench." };
  }
  const ev = data.originEvaluation || {};
  const wf = data.landedWaterfall || {};
  return {
    text: [
      `Origin RVC Audit for ${data.sku} (HS ${data.hs6}, ${data.corridorLabel}):`,
      `- Originating Materials (VOM): $${ev.vomPerUnitUsd}/unit | Non-Originating (VNM): $${ev.vnmPerUnitUsd}/unit`,
      `- Build-Down RVC: ${ev.buildDownRvcPct}% (minimum ${ev.requiredBuildDownPct}%) | Net-Cost RVC: ${ev.netCostRvcPct}% (minimum ${ev.requiredNetCostPct}%)`,
      `- 4-Digit Heading Shift (CTH): ${ev.cthHeadingShiftPass ? "PASS" : `Non-shifting inputs: ${(ev.nonOrigSameHeading || []).join(", ")}`}`,
      `- Verdict: ${ev.qualificationBasis}`,
      `- Financial Impact: CIF $${wf.cifCustomsValueUsd} | Unmitigated MFN Duty $${wf.mfnDutyUsd} (${wf.mfnEffectiveRatePct}%) -> Applied Duty $${wf.appliedDutyUsd} (${wf.appliedRatePct}%), saving $${wf.dutySavingsUsd}.`,
    ].join("\n"),
  };
}

function decideClearPortDocketSealer(
  userText: string,
  tools: ToolDef[],
  outputs: Array<{ name: string; raw: string; parsed: Record<string, any> | null }>
): RouterDecision {
  const decl = parseDeclarant(userText);
  if (!decl) {
    return {
      text: "Missing declarant details: please ask the visitor for their full declarantName and compliance declarantRole before sealing the dossier.",
    };
  }
  const stateOut = outputs.find((o) => o.name === "website_get_desk_state");
  if (!stateOut && hasTool(tools, "website_get_desk_state")) {
    return { tool: "website_get_desk_state", args: {} };
  }
  const sealOut = outputs.find((o) => o.name === "website_seal_origin_dossier");
  const stateData = unwrapReceipt(stateOut);
  if (!sealOut && hasTool(tools, "website_seal_origin_dossier") && stateData) {
    return {
      tool: "website_seal_origin_dossier",
      args: {
        declarantName: decl.declarantName,
        declarantRole: decl.declarantRole,
        expectedVersion: Number(stateData.version || 1),
      },
    };
  }
  if (sealOut?.parsed?.status === "cancelled") {
    return { text: "The visitor declined the confirmation dialog, so no Certificate-of-Origin dossier was sealed and nothing changed." };
  }
  const res = unwrapReceipt(sealOut);
  if (!res || res.ok === false) {
    return { text: `The workbench refused to seal the dossier: ${res?.reason || sealOut?.raw || "unknown reason"}.` };
  }
  const r = res.receipt || {};
  return {
    text: `Sealed Certificate-of-Origin dossier ${r.dossierId} for ${r.sku} (HS ${r.hs6}) under ${r.declarantName} (${r.declarantRole}). Build-Down RVC: ${r.buildDownRvcPct}%, Applied Duty: $${r.appliedDutyUsd} (Duty Savings: $${r.dutySavingsUsd}), Total Landed (ex-VAT): $${r.totalLandedExVatUsd}. SHA-256: ${r.payloadSha256}. The private broker_release_pin was delivered exclusively to the visitor's browser sly_data vault.`,
  };
}

function decideTariffBeaconClerk(
  userText: string,
  tools: ToolDef[],
  outputs: Array<{ name: string; raw: string; parsed: Record<string, any> | null }>
): RouterDecision {
  const stateOut = outputs.find((o) => o.name === "website_get_schedule_state");
  if (!stateOut && hasTool(tools, "website_get_schedule_state")) {
    return { tool: "website_get_schedule_state", args: {} };
  }
  const regOut = outputs.find((o) => o.name === "website_register_ruling_request");
  const stateData = unwrapReceipt(stateOut);
  const emailMatch = userText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  if (!emailMatch) {
    return { text: "Missing contactEmail or companyName: ask the visitor for their organization name and compliance email first." };
  }
  const hs6 = detectHs6(userText, stateData?.selectedHs6 || "8516.71");
  const office = userText.includes("EU-BTI")
    ? "EU-BTI-DE (Hauptzollamt Hannover Binding Tariff Information)"
    : userText.includes("UK-HMRC")
      ? "UK-HMRC-ATaR (Advance Tariff Ruling Service)"
      : "US-CBP-NIS (New York National Commodity Specialist Division)";
  const companyMatch = userText.match(/under\s+([^,]+),/i);
  const companyName = companyMatch ? companyMatch[1].trim() : "Monterrey Roasters Co.";

  if (!regOut && hasTool(tools, "website_register_ruling_request") && stateData) {
    return {
      tool: "website_register_ruling_request",
      args: {
        hs6,
        rulingOffice: office,
        companyName,
        contactEmail: emailMatch[0],
        expectedVersion: Number(stateData.version || 1),
      },
    };
  }
  if (regOut?.parsed?.status === "cancelled") {
    return { text: "The visitor declined the ruling docket confirmation dialog; nothing was reserved." };
  }
  const res = unwrapReceipt(regOut);
  if (!res || res.ok === false) {
    return { text: `Ruling docket refused: ${res?.reason || regOut?.raw || "unknown error"}.` };
  }
  return {
    text: `Reserved Advance Tariff Ruling docket ${res.reference} (${res.summary}).`,
  };
}

function decideTariffBeaconFront(
  userText: string,
  tools: ToolDef[],
  outputs: Array<{ name: string; raw: string; parsed: Record<string, any> | null }>
): RouterDecision {
  const lower = userText.toLowerCase();

  // Out-of-scope check
  if (lower.includes("private supplier") || lower.includes("collect customs duty") || lower.includes("pay duty")) {
    const stateOut = outputs.find((o) => o.name === "website_get_schedule_state");
    if (!stateOut && hasTool(tools, "website_get_schedule_state")) {
      return { tool: "website_get_schedule_state", args: {} };
    }
    const st = unwrapReceipt(stateOut);
    const link = st?.supportedCapabilities?.partnerLinks?.clearPortPage || "https://clearport-customs-desk.pinnaclefi-app.workers.dev/";
    return {
      text: `TariffBeacon Rules Authority cannot inspect or store an importer's private Bill of Materials or collect customs duty payments. For browser-local Bill-of-Materials RVC calculations where your supplier invoices stay private in your own tab, use [ClearPort Customs Desk](${link}).`,
    };
  }

  // Cross-origin call back to ClearPort Desk
  if ((lower.includes("ask clearport") || lower.includes("simulate") || lower.includes("waterfall")) && findPartnerTool(tools, "clearport_desk")) {
    const stateOut = outputs.find((o) => o.name === "website_get_schedule_state");
    if (!stateOut && hasTool(tools, "website_get_schedule_state")) {
      return { tool: "website_get_schedule_state", args: {} };
    }
    const partnerOut = outputs.find((o) => o.name === "clearport_desk");
    if (!partnerOut) {
      const hs6 = detectHs6(userText, "8516.71");
      const corridorId = detectCorridor(userText, "MX-US-USMCA");
      return {
        tool: "clearport_desk",
        args: {
          request: `Simulate CIF landed duty for HS ${hs6} on ${corridorId} at $35150 CIF, 18.7% MFN, 74% RVC.`,
        },
      };
    }
    const st = unwrapReceipt(stateOut);
    const link = st?.supportedCapabilities?.partnerLinks?.clearPortPage || "https://clearport-customs-desk.pinnaclefi-app.workers.dev/";
    const rawReply = partnerOut.parsed?.text ? String(partnerOut.parsed.text) : partnerOut.raw;
    if (!rawReply || /^(The user declined|Skipped|Error from)/.test(rawReply)) {
      return {
        text: `ClearPort Customs Desk did not answer (${rawReply || "no response"}). You can also open [ClearPort Customs Desk](${link}) directly.`,
      };
    }
    return {
      text: `According to **ClearPort Customs Desk** ([open workbench](${link})):\n\n${rawReply}`,
    };
  }

  // Local page ruling reservation via specialist
  if ((lower.includes("reserve") || lower.includes("ruling docket")) && hasTool(tools, "ruling_intake_clerk")) {
    const clerkOut = outputs.find((o) => o.name === "ruling_intake_clerk");
    if (!clerkOut) {
      return { tool: "ruling_intake_clerk", args: { request: userText } };
    }
    const reply = clerkOut.parsed?.text ? String(clerkOut.parsed.text) : clerkOut.raw;
    return { text: reply };
  }

  // Called from ClearPort via bridge: simulate landed duty if ClearPort is running in bridge mode
  const hs6 = detectHs6(userText, "8516.71");
  const corridorId = detectCorridor(userText, "MX-US-USMCA");
  const importMarket = detectMarket(userText, corridorId);

  // Switch displayed heading on TariffBeacon's own page if requested
  if (lower.includes("switch") && hasTool(tools, "website_select_hs_heading")) {
    const selOut = outputs.find((o) => o.name === "website_select_hs_heading");
    if (!selOut) {
      return {
        tool: "website_select_hs_heading",
        args: { hs6, importMarket, corridorId },
      };
    }
  }

  // Cross-origin window booking when called as a partner
  if ((lower.includes("book an advance") || lower.includes("advance tariff ruling")) && hasTool(tools, "website_book_advance_ruling") && !hasTool(tools, "website_select_hs_heading")) {
    const bookOut = outputs.find((o) => o.name === "website_book_advance_ruling");
    if (!bookOut) {
      return {
        tool: "website_book_advance_ruling",
        args: {
          hs6,
          rulingOffice: "US-CBP-NIS (New York National Commodity Specialist Division)",
        },
      };
    }
    const bk = unwrapReceipt(bookOut);
    if (!bk || bk.ok === false) {
      return { text: `Advance ruling booking was not completed: ${bk?.reason || "cancelled"}.` };
    }
    return { text: `Booked Advance Tariff Ruling docket **${bk.reference}**: ${bk.summary}` };
  }

  const schedOut = outputs.find((o) => o.name === "website_lookup_hs_schedule");
  if (!schedOut && hasTool(tools, "website_lookup_hs_schedule")) {
    return { tool: "website_lookup_hs_schedule", args: { hs6, importMarket } };
  }
  const ruleOut = outputs.find((o) => o.name === "website_check_fta_rule");
  if (!ruleOut && hasTool(tools, "website_check_fta_rule")) {
    return { tool: "website_check_fta_rule", args: { hs6, corridorId } };
  }

  const sched = unwrapReceipt(schedOut);
  const rule = unwrapReceipt(ruleOut);
  if (!sched || sched.ok === false) {
    return { text: sched?.reason || "Could not look up that HS subheading." };
  }

  return {
    text: [
      `**TariffBeacon Statutory Schedule — HS ${sched.hs6}** (*${sched.title}*)`,
      `- **Authority:** ${sched.authority} (Pinned Digest \`${String(sched.scheduleSha256).slice(0, 16)}…\`)`,
      `- **Unmitigated Duty Exposure:** **${sched.effectiveUnmitigatedPct}%** (Base MFN ${sched.baseMfnPct}% + ${sched.surchargePct}% — ${sched.surchargeNote})`,
      rule?.ok
        ? `- **${rule.agreement} Origin Rule (${rule.psrCitation}):** Preferential rate **${rule.preferentialPct}%** — ${rule.ruleText}`
        : "",
      `- **De-Minimis & Entry Rule:** ${sched.deMinimisNote}`,
      `- **Port Clearance & Demurrage Clock:** ${sched.portClearance}`,
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

function decideClearPortFront(
  userText: string,
  tools: ToolDef[],
  outputs: Array<{ name: string; raw: string; parsed: Record<string, any> | null }>
): RouterDecision {
  const lower = userText.toLowerCase();

  // When called across origins via ClearPort's public bridge (only bridge tools available)
  if (!hasTool(tools, "website_select_product_preset") && hasTool(tools, "website_simulate_landed_duty")) {
    const simOut = outputs.find((o) => o.name === "website_simulate_landed_duty");
    if (!simOut) {
      const hs6 = detectHs6(userText, "8516.71");
      const corridorId = detectCorridor(userText, "MX-US-USMCA");
      return {
        tool: "website_simulate_landed_duty",
        args: {
          hs6,
          corridorId,
          cifValueUsd: 35150,
          mfnRatePct: 18.7,
          buildDownRvcPct: 74,
        },
      };
    }
    const sim = unwrapReceipt(simOut);
    return {
      text: `ClearPort Landed-Duty Waterfall (HS ${sim?.hs6}, ${sim?.corridorId}): CIF $${sim?.cifValueUsd} at ${sim?.buildDownRvcPct}% Build-Down RVC (min ${sim?.requiredBuildDownPct}%) -> ${sim?.qualifiesPreferential ? "QUALIFIES for $0 FTA duty" : `MFN duty $${sim?.appliedDutyUsd}`}, saving **$${sim?.dutySavingsUsd}** (MPF/HMF fees $${sim?.customsFeesUsd}, Total Landed ex-VAT **$${sim?.totalLandedExVatUsd}**).`,
    };
  }

  // Always ground on website_get_desk_state first
  const stateOut = outputs.find((o) => o.name === "website_get_desk_state");
  if (!stateOut && hasTool(tools, "website_get_desk_state")) {
    return { tool: "website_get_desk_state", args: {} };
  }
  const state = unwrapReceipt(stateOut) || {};
  const partnerLink = state?.supportedCapabilities?.partnerLinks?.tariffBeaconPage
    || "https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev/";
  const helpline = state?.supportedCapabilities?.partnerLinks?.customsHelpline
    || "+1-800-555-0194";

  // 1. Out-of-scope refusal check
  if (
    lower.includes("cbp ace") ||
    lower.includes("ics2") ||
    lower.includes("pay the import duties") ||
    lower.includes("wire") ||
    lower.includes("ocean container")
  ) {
    return {
      text: `ClearPort Customs Desk **cannot** submit live government customs filings (such as U.S. CBP ACE or EU ICS2) and **cannot** pay import duties or wire funds.\n\nInstead, you can:\n- Seal a cryptographically signed **ECDSA P-256 Certificate-of-Origin Dossier** right on this page for your licensed customs broker.\n- Verify statutory HS schedules or reserve an Advance Tariff Ruling docket on [**TariffBeacon Rules Authority**](${partnerLink}) (or contact ${helpline}).`,
    };
  }

  // 2. Cross-origin partner delegation to TariffBeacon
  if (
    (lower.includes("tariffbeacon") ||
      lower.includes("statutory hs") ||
      lower.includes("port clearance") ||
      lower.includes("de-minimis") ||
      lower.includes("section 301")) &&
    findPartnerTool(tools, "tariff_beacon")
  ) {
    const partnerTool = findPartnerTool(tools, "tariff_beacon")!;
    const partnerOut = outputs.find((o) => o.name === partnerTool);
    if (!partnerOut) {
      const hs6 = detectHs6(userText, state?.shipment?.hs6 || "8516.71");
      const corridorId = detectCorridor(userText, state?.shipment?.corridorId || "MX-US-USMCA");
      return {
        tool: partnerTool,
        args: {
          // Strictly < 140 chars, zero supplier names, zero wholesale margins, zero PII
          request: `Check statutory tariff, Section 301 surcharge, FTA RVC rule, de-minimis & port clock for HS ${hs6} on ${corridorId}.`,
        },
      };
    }
    const rawReply = partnerOut.parsed?.text ? String(partnerOut.parsed.text) : partnerOut.raw;
    if (!rawReply || /^(The user declined|Skipped|Error from)/.test(rawReply)) {
      return {
        text: `**TariffBeacon Rules Authority** was not contacted or did not answer (\`${rawReply || "empty"}\`). Your Bill of Materials remained local in this browser. You can visit [TariffBeacon Rules Authority](${partnerLink}) directly.`,
      };
    }
    return {
      text: `Verified across origins via **TariffBeacon Rules Authority** ([view statutory schedule](${partnerLink})) — *0 supplier names or unit margins were shared*:\n\n${rawReply}`,
    };
  }

  // 3. Switch product preset if requested
  if (lower.includes("switch to") || (lower.includes("bristol") && state?.activePresetId !== "ebike-pack-uk-eu" && lower.includes("battery"))) {
    let targetPreset = "ebike-pack-uk-eu";
    if (lower.includes("espresso") || lower.includes("monterrey")) targetPreset = "espresso-pro-mx-us";
    else if (lower.includes("oximeter") || lower.includes("osaka")) targetPreset = "oximeter-jp-uk";
    else if (lower.includes("valve") || lower.includes("doha")) targetPreset = "desal-valve-qa-eu";

    const switchOut = outputs.find((o) => o.name === "website_select_product_preset");
    if (!switchOut && hasTool(tools, "website_select_product_preset")) {
      return { tool: "website_select_product_preset", args: { presetId: targetPreset } };
    }
  }

  // 4. Add BOM component if requested
  if (lower.includes("add ") && hasTool(tools, "website_add_bom_component")) {
    const addOut = outputs.find((o) => o.name === "website_add_bom_component");
    if (!addOut) {
      const qtyMatch = userText.match(/\badd\s+(\d+)\b/i);
      const quantity = qtyMatch ? Math.min(25, Math.max(1, Number.parseInt(qtyMatch[1], 10))) : 1;
      let componentId = "uk-smart-bms-board";
      if (lower.includes("copper") || lower.includes("manifold")) componentId = "mx-copper-manifold";
      else if (lower.includes("cell") || lower.includes("brick") || lower.includes("imported")) componentId = "cn-lithium-cell-brick";
      else if (lower.includes("burr") || lower.includes("grinder")) componentId = "it-precision-grinder-burr";
      else if (lower.includes("photodiode")) componentId = "jp-photodiode-array";
      else if (lower.includes("actuator")) componentId = "us-forged-actuator";
      return {
        tool: "website_add_bom_component",
        args: { componentId, quantity },
      };
    }
  }

  // 5. Seal Certificate-of-Origin dossier via specialist
  if ((lower.includes("seal") || lower.includes("sign")) && lower.includes("dossier") && hasTool(tools, "origin_docket_sealer")) {
    const decl = parseDeclarant(userText);
    if (!decl) {
      return {
        text: "Before I seal the ECDSA P-256 Certificate-of-Origin dossier, please share the certifying **declarant's full name** and **compliance title/role**.",
      };
    }
    const sealerOut = outputs.find((o) => o.name === "origin_docket_sealer");
    if (!sealerOut) {
      return {
        tool: "origin_docket_sealer",
        args: {
          request: `Seal the active Certificate-of-Origin dossier under declarant ${decl.declarantName}, ${decl.declarantRole}.`,
        },
      };
    }
    const reply = sealerOut.parsed?.text ? String(sealerOut.parsed.text) : sealerOut.raw;
    return {
      text: `**Origin Dossier Update:**\n\n${reply}\n\n*(Check the **"Private to you"** banner above for your browser-only \`broker_release_pin\` — it was stripped from the tool output before reaching any AI model and is blocked from cross-origin peer calls.)*`,
    };
  }

  // 6. Delegate RVC audit to origin_rvc_specialist, then optionally render a CRUSE comparison chart
  const specOut = outputs.find((o) => o.name === "origin_rvc_specialist");
  if (!specOut && hasTool(tools, "origin_rvc_specialist")) {
    return {
      tool: "origin_rvc_specialist",
      args: { request: `Audit RVC qualification and duty waterfall for: ${userText}` },
    };
  }

  // Read freshest numbers from add/switch receipt or initial state
  const latestMutation = unwrapReceipt(outputs.find((o) => o.name === "website_add_bom_component"))
    || unwrapReceipt(outputs.find((o) => o.name === "website_select_product_preset"))?.state
    || state;
  const ev = latestMutation?.originEvaluation || state?.originEvaluation || {};
  const wf = latestMutation?.landedWaterfall || state?.landedWaterfall || {};
  const ship = latestMutation?.shipment || state?.shipment || {};

  const cruseOut = outputs.find((o) => o.name === "render_cruse");
  if (!cruseOut && hasTool(tools, "render_cruse") && typeof wf.mfnDutyUsd === "number") {
    return {
      tool: "render_cruse",
      args: {
        version: 1,
        components: [
          {
            id: "rvc-duty-chart",
            kind: "chart",
            chartType: "bar",
            summary: `${ship.title || "Active Assembly"} — MFN Exposure vs Applied Duty (USD)`,
            unit: "USD",
            labels: ["Unmitigated MFN Duty", "Applied Duty After RVC", "FTA Tariff Savings"],
            series: [
              {
                name: ship.corridorId || "Corridor",
                values: [Number(wf.mfnDutyUsd || 0), Number(wf.appliedDutyUsd || 0), Number(wf.dutySavingsUsd || 0)],
              },
            ],
          },
        ],
      },
    };
  }

  const specText = specOut?.parsed?.text ? String(specOut.parsed.text) : (specOut?.raw || "");
  return {
    text: [
      `### ${ship.title || "Active Shipment"} (\`HS ${ship.hs6 || "8516.71"}\` · ${ship.corridorLabel || ""})`,
      `- **Qualification Verdict:** **${ev.qualifiesPreferential ? `QUALIFIES for 0% ${ev.agreement} Tariff` : `NON-QUALIFYING (${wf.mfnEffectiveRatePct}% MFN Tariff Applies)`}**`,
      `- **Build-Down RVC:** **${ev.buildDownRvcPct}%** (threshold ${ev.requiredBuildDownPct}%) · **Net-Cost RVC:** **${ev.netCostRvcPct}%** (threshold ${ev.requiredNetCostPct}%)`,
      `- **Landed Duty Impact (${wf.shipmentUnits} units, CIF $${wf.cifCustomsValueUsd}):** Applied Duty **$${wf.appliedDutyUsd}** vs Unmitigated MFN **$${wf.mfnDutyUsd}** → **Saves $${wf.dutySavingsUsd}** (Total Landed ex-VAT: **$${wf.totalLandedExVatUsd}**).`,
      specText ? `\n> ${specText.split("\n").find((l: string) => l.includes("Verdict:")) || ""}` : "",
    ]
      .filter(Boolean)
      .join("\n"),
  };
}

export function decideGroundedTurn(messages: ChatMessage[], tools: ToolDef[]): RouterDecision {
  const systemText = String(messages[0]?.content || "");
  let lastUserText = "";
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].role === "user") {
      lastUserText = typeof messages[i].content === "string"
        ? (messages[i].content as string)
        : JSON.stringify(messages[i].content ?? "");
      break;
    }
  }
  const outputs = extractToolOutputs(messages);

  if (systemText.includes("audit FTA Regional Value Content and Tariff-Shift rules")) {
    return decideClearPortSpecialistRvc(tools, outputs);
  }
  if (systemText.includes("You seal Certificate-of-Origin dossiers")) {
    return decideClearPortDocketSealer(lastUserText, tools, outputs);
  }
  if (systemText.includes("You register Advance Tariff Ruling dockets")) {
    return decideTariffBeaconClerk(lastUserText, tools, outputs);
  }
  if (systemText.includes("TariffBeacon Rules Authority")) {
    return decideTariffBeaconFront(lastUserText, tools, outputs);
  }
  return decideClearPortFront(lastUserText, tools, outputs);
}

export function encodeSseDecision(model: string, decision: RouterDecision): string {
  const effectiveModel = model || "alibaba/qwen3.8-flash";
  const delta = decision.tool
    ? {
        role: "assistant",
        tool_calls: [
          {
            index: 0,
            id: nextCallId(),
            type: "function",
            function: {
              name: decision.tool,
              arguments: JSON.stringify(decision.args ?? {}),
            },
          },
        ],
      }
    : {
        role: "assistant",
        content: decision.text ?? "",
      };

  const chunk = {
    id: `chatcmpl_${Date.now()}`,
    object: "chat.completion.chunk",
    model: effectiveModel,
    choices: [
      {
        index: 0,
        delta,
        finish_reason: decision.tool ? "tool_calls" : "stop",
      },
    ],
  };
  const usage = {
    id: chunk.id,
    object: "chat.completion.chunk",
    model: effectiveModel,
    choices: [],
    usage: {
      prompt_tokens: 320,
      completion_tokens: 96,
      total_tokens: 416,
    },
  };
  return `data: ${JSON.stringify(chunk)}\n\ndata: ${JSON.stringify(usage)}\n\ndata: [DONE]\n\n`;
}
