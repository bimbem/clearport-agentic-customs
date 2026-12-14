// Public read-only actions (shared with every site on the Open Agentic Web) plus one
// origin-scoped WriteWindow action (shared exclusively with ClearPort Customs Desk)
// exposed through TariffBeacon Rules Authority's hidden iframe action bridge.

import { TariffBeaconData } from "../js/tariffbeacon-data.js";
import { WriteWindow } from "./write-window.js";

class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register(BridgeActions.getScheduleStateAction());
    actions.register(BridgeActions.lookupHsScheduleAction());
    actions.register(BridgeActions.checkFtaRuleAction());
    actions.register(WriteWindow.definition());
  }

  static getScheduleStateAction() {
    return {
      name: "get_schedule_state",
      description:
        "Read TariffBeacon Rules Authority's published HS 6-digit catalog, SHA-256 statutory schedule digest, supported trade corridors, ruling offices, and partner links. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: BridgeActions.getPublicScheduleState,
    };
  }

  static getPublicScheduleState() {
    return {
      ok: true,
      service: "TariffBeacon Rules Authority (Public Bridge)",
      scheduleVersion: TariffBeaconData.SCHEDULE_VERSION,
      scheduleSha256: TariffBeaconData.SCHEDULE_SHA256,
      availableHsHeadings: TariffBeaconData.HS_CATALOG.map((h) => ({
        hs6: h.hs6,
        title: h.title,
        markets: Object.keys(h.markets),
      })),
      availableCorridors: TariffBeaconData.corridorCodes(),
      rulingOffices: TariffBeaconData.rulingOffices(),
      partnerLinks: {
        tariffBeaconPage: "https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev/",
        clearPortPage: TariffBeaconData.CALLER_SITE_URL,
      },
    };
  }

  static lookupHsScheduleAction() {
    return {
      name: "lookup_hs_schedule",
      description:
        "Look up statutory MFN duty rate, Section 301 / battery regulatory surcharge, de-minimis customs cap, and port clearance clock for a 6-digit HS subheading and import market (US, EU, or GB). Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6"],
        properties: {
          hs6: {
            type: "string",
            enum: TariffBeaconData.hsCodes(),
            description: "6-digit HS subheading.",
          },
          importMarket: {
            type: "string",
            enum: TariffBeaconData.marketCodes(),
            description: "Target customs import market (US, EU, or GB).",
          },
        },
      },
      execute: BridgeActions.lookupHsSchedule,
    };
  }

  static lookupHsSchedule(args) {
    return TariffBeaconData.lookupSchedule(args.hs6, args.importMarket || "US");
  }

  static checkFtaRuleAction() {
    return {
      name: "check_fta_rule",
      description:
        "Look up the verbatim Free Trade Agreement Product-Specific Rule (USMCA, EU-UK TCA, CPTPP, or WTO-MFN), Build-Down and Net-Cost RVC thresholds, and preferential tariff rate for an HS 6-digit subheading and trade corridor. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6", "corridorId"],
        properties: {
          hs6: {
            type: "string",
            enum: TariffBeaconData.hsCodes(),
            description: "6-digit HS subheading.",
          },
          corridorId: {
            type: "string",
            enum: TariffBeaconData.corridorCodes(),
            description: "Trade corridor ID.",
          },
        },
      },
      execute: BridgeActions.checkFtaRule,
    };
  }

  static checkFtaRule(args) {
    return TariffBeaconData.checkFtaRule(args.hs6, args.corridorId);
  }
}

export const registerActions = BridgeActions.registerActions;
