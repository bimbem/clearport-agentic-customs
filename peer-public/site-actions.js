// Registers TariffBeacon Rules Authority's local website_* actions with the browser runtime.

import { TariffBeaconApp } from "./js/tariffbeacon-app.js";
import { TariffBeaconData } from "./js/tariffbeacon-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getScheduleStateAction());
    actions.register(SiteActions.lookupHsScheduleAction());
    actions.register(SiteActions.checkFtaRuleAction());
    actions.register(SiteActions.selectHsHeadingAction());
    actions.register(SiteActions.registerRulingRequestAction());
  }

  static getScheduleStateAction() {
    return {
      name: "get_schedule_state",
      description:
        "Read the currently displayed HS 6-digit tariff schedule, SHA-256 statutory digest, active FTA Rule-of-Origin annex citation, port clearance clock, current page version, ruling offices, and partner links. Call it before answering about the active heading and in the same turn before registering an advance ruling docket.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.getScheduleState,
    };
  }

  static getScheduleState() {
    return TariffBeaconApp.page.getState();
  }

  static lookupHsScheduleAction() {
    return {
      name: "lookup_hs_schedule",
      description:
        "Look up statutory MFN duty rate, Section 301 / battery regulatory surcharge, de-minimis customs cap, and port clearance clock for a 6-digit HS subheading and import market (US, EU, or GB). Changes nothing.",
      effect: "read",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6"],
        properties: {
          hs6: {
            type: "string",
            enum: TariffBeaconData.hsCodes(),
            description: "6-digit HS subheading from website_get_schedule_state.availableHsHeadings.",
          },
          importMarket: {
            type: "string",
            enum: TariffBeaconData.marketCodes(),
            description: "Target customs import market (US, EU, or GB).",
          },
        },
      },
      execute: SiteActions.lookupHsSchedule,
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
            description: "Trade corridor ID from website_get_schedule_state.availableCorridors.",
          },
        },
      },
      execute: SiteActions.checkFtaRule,
    };
  }

  static checkFtaRule(args) {
    return TariffBeaconData.checkFtaRule(args.hs6, args.corridorId);
  }

  static selectHsHeadingAction() {
    return {
      name: "select_hs_heading",
      description:
        "Call it only when the visitor asks to switch the displayed HS 6-digit subheading, import market, or trade corridor on the TariffBeacon schedule explorer. Updates the visible schedule and increments the page version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6"],
        properties: {
          hs6: {
            type: "string",
            enum: TariffBeaconData.hsCodes(),
            description: "6-digit HS subheading from website_get_schedule_state.",
          },
          importMarket: {
            type: "string",
            enum: TariffBeaconData.marketCodes(),
            description: "Optional target customs market (US, EU, or GB).",
          },
          corridorId: {
            type: "string",
            enum: TariffBeaconData.corridorCodes(),
            description: "Optional trade corridor ID.",
          },
        },
      },
      execute: SiteActions.selectHsHeading,
    };
  }

  static selectHsHeading(args) {
    return TariffBeaconApp.page.selectHeading(args.hs6, args.importMarket, args.corridorId);
  }

  static registerRulingRequestAction() {
    return {
      name: "register_ruling_request",
      description:
        "Reserve an official Advance Tariff Ruling pre-registration docket on this page. First ask the visitor for companyName, contactEmail, and rulingOffice if missing. In the turn you call it, first call website_get_schedule_state and wait for its result to pass expectedVersion. The browser asks the visitor to confirm.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6", "rulingOffice", "companyName", "contactEmail", "expectedVersion"],
        properties: {
          hs6: {
            type: "string",
            enum: TariffBeaconData.hsCodes(),
            description: "6-digit HS subheading for the ruling docket.",
          },
          rulingOffice: {
            type: "string",
            enum: TariffBeaconData.rulingOffices(),
            description: "Customs ruling authority office.",
          },
          companyName: {
            type: "string",
            minLength: 2,
            maxLength: 80,
            description: "Organization name provided by the visitor.",
          },
          contactEmail: {
            type: "string",
            minLength: 5,
            maxLength: 120,
            description: "Compliance contact email provided by the visitor.",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Current schedule state version read in this turn from website_get_schedule_state.",
          },
        },
      },
      execute: SiteActions.registerRulingRequest,
    };
  }

  static registerRulingRequest(args) {
    return TariffBeaconApp.page.registerRulingRequest(args);
  }
}

export const registerActions = SiteActions.registerActions;
