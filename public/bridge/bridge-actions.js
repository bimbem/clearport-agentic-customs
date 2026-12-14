// Public read-only actions ClearPort Customs Desk shares with other Open Agentic Websites
// through its hidden iframe action bridge (bridge/action-bridge.html).
// Exposes zero visitor BOM state or supplier vault data.

import { ClearPortData } from "../js/clearport-data.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getDeskStateAction());
    actions.register(BridgeActions.simulateLandedDutyAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read ClearPort Customs Desk's public trade corridors, Regional Value Content (RVC) formula capabilities, and anonymized benchmark product templates. Returns no visitor Bill of Materials or confidential supplier vault fields.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.getPublicDeskState,
    };
  }

  static getPublicDeskState() {
    return {
      ok: true,
      service: "ClearPort Customs Desk (Public Bridge)",
      availableCorridors: Object.values(ClearPortData.CORRIDORS).map((c) => ({
        id: c.id,
        label: c.label,
        agreement: c.agreement,
        rvcBuildDownMinPct: c.rvcBuildDownMinPct,
        rvcNetCostMinPct: c.rvcNetCostMinPct,
      })),
      benchmarkTemplates: ClearPortData.PRESETS.map((p) => ({
        id: p.id,
        title: p.title,
        hs6: p.hs6,
        corridorId: p.corridorId,
        mfnEffectiveRatePct: p.mfnEffectiveRatePct,
      })),
      partnerLinks: {
        clearPortPage: "https://clearport-customs-desk.pinnaclefi-app.workers.dev/",
        tariffBeaconPage: ClearPortData.PEER_SITE_URL,
      },
    };
  }

  static simulateLandedDutyAction() {
    return {
      name: "simulate_landed_duty",
      description:
        "Compute a deterministic CIF landed-cost duty waterfall (MFN duty vs FTA preferential waiver, MPF/HMF customs fees, and total landed cost) for any 6-digit HS code, corridor, CIF USD value, MFN rate %, and Build-Down RVC %.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6", "corridorId", "cifValueUsd", "mfnRatePct", "buildDownRvcPct"],
        properties: {
          hs6: {
            type: "string",
            description: "6-digit Harmonized System subheading, such as 8516.71 or 8507.60.",
          },
          corridorId: {
            type: "string",
            enum: ClearPortData.corridorIds(),
            description: "Trade corridor ID from website_get_desk_state.",
          },
          cifValueUsd: {
            type: "number",
            minimum: 100,
            maximum: 10000000,
            description: "Shipment CIF customs value in USD.",
          },
          mfnRatePct: {
            type: "number",
            minimum: 0,
            maximum: 100,
            description: "Unmitigated MFN + surcharge duty rate percentage.",
          },
          buildDownRvcPct: {
            type: "number",
            minimum: 0,
            maximum: 100,
            description: "Calculated Build-Down Regional Value Content percentage.",
          },
        },
      },
      execute: BridgeActions.simulateLandedDuty,
    };
  }

  static simulateLandedDuty(args) {
    return ClearPortData.simulatePublicWaterfall(args);
  }
}

export const registerActions = BridgeActions.registerActions;
