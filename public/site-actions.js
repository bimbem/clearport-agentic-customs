// Registers ClearPort Customs Desk's local website_* operations with the browser runtime.
// Loaded via agent-manifest.json -> actions.module.

import { ClearPortApp } from "./js/clearport-app.js";
import { ClearPortData } from "./js/clearport-data.js";

class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.getDeskStateAction());
    actions.register(SiteActions.evaluateOriginRvcAction());
    actions.register(SiteActions.selectProductPresetAction());
    actions.register(SiteActions.setImportCorridorAction());
    actions.register(SiteActions.addBomComponentAction());
    actions.register(SiteActions.sealOriginDossierAction());
  }

  static getDeskStateAction() {
    return {
      name: "get_desk_state",
      description:
        "Read the active cross-border shipment, Bill of Materials lines (with confidential supplier names redacted), Regional Value Content (Build-Down and Net-Cost RVC %), landed-cost duty waterfall, current workbench version, addable component catalog, latest sealed Certificate-of-Origin dossier, and partner links. Call it before answering about the shipment or BOM, and again in any turn before sealing a dossier.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.getDeskState,
    };
  }

  static getDeskState() {
    return ClearPortApp.page.getState();
  }

  static evaluateOriginRvcAction() {
    return {
      name: "evaluate_origin_rvc",
      description:
        "Run deterministic FTA Regional Value Content (Build-Down and Net-Cost), 4-digit Tariff-Shift (CTH), De-Minimis tolerance, and MFN-vs-Preferential duty savings math on the current Bill of Materials without changing page state.",
      effect: "read",
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      execute: SiteActions.evaluateOriginRvc,
    };
  }

  static evaluateOriginRvc() {
    return ClearPortApp.page.evaluateCurrentOrigin();
  }

  static selectProductPresetAction() {
    return {
      name: "select_product_preset",
      description:
        "Call it only when the visitor asks to load or switch to another sample product preset on the workbench. Replaces the active Bill of Materials with the chosen preset and returns the new state and version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["presetId"],
        properties: {
          presetId: {
            type: "string",
            enum: ClearPortData.presetIds(),
            description: "Preset ID from website_get_desk_state.availablePresets.",
          },
        },
      },
      execute: SiteActions.selectProductPreset,
    };
  }

  static selectProductPreset(args) {
    return ClearPortApp.page.selectPreset(args.presetId);
  }

  static setImportCorridorAction() {
    return {
      name: "set_import_corridor",
      description:
        "Call it only when the visitor asks to change the trade corridor or shipment unit count on the workbench. Updates the active corridor and recalculates RVC qualification and landed duties.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["corridorId"],
        properties: {
          corridorId: {
            type: "string",
            enum: ClearPortData.corridorIds(),
            description: "Corridor ID from website_get_desk_state.availableCorridors.",
          },
          shipmentUnits: {
            type: "integer",
            minimum: 1,
            maximum: 5000,
            description: "Optional shipment unit quantity (1–5000).",
          },
        },
      },
      execute: SiteActions.setImportCorridor,
    };
  }

  static setImportCorridor(args) {
    return ClearPortApp.page.setCorridor(args.corridorId, args.shipmentUnits);
  }

  static addBomComponentAction() {
    return {
      name: "add_bom_component",
      description:
        "Call it only when the visitor asks to add a component from the verified BOM catalog to the active product assembly. Updates the live RVC gauge and landed-cost duty waterfall and returns the new workbench version.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["componentId", "quantity"],
        properties: {
          componentId: {
            type: "string",
            enum: ClearPortData.addableComponentIds(),
            description: "Component ID from website_get_desk_state.addableCatalog.",
          },
          quantity: {
            type: "integer",
            minimum: 1,
            maximum: 25,
            description: "Whole number of units of this component per product assembly (1–25).",
          },
        },
      },
      execute: SiteActions.addBomComponent,
    };
  }

  static addBomComponent(args) {
    return ClearPortApp.page.addBomComponent(args.componentId, args.quantity);
  }

  static sealOriginDossierAction() {
    return {
      name: "seal_origin_dossier",
      description:
        "Cryptographically sign and hash-chain a Certificate-of-Origin & Landed-Cost Dossier (ECDSA P-256 + SHA-256) for the active Bill of Materials. First ask for declarantName and declarantRole if missing. In the turn you call it, first call website_get_desk_state and wait for its result so expectedVersion matches the current page state. The browser asks the visitor to confirm, and writes the private broker_release_pin exclusively to browser-local sly_data.",
      effect: "irreversible",
      slyData: {
        reads: [],
        writes: ["broker_release_pin"],
      },
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["declarantName", "declarantRole", "expectedVersion"],
        properties: {
          declarantName: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Full name of the declarant certifying the origin calculation.",
          },
          declarantRole: {
            type: "string",
            minLength: 1,
            maxLength: 80,
            description: "Compliance title or role given by the visitor (for example Trade Compliance Lead).",
          },
          expectedVersion: {
            type: "integer",
            minimum: 1,
            description: "Latest workbench version read in this turn from website_get_desk_state.",
          },
        },
      },
      execute: SiteActions.sealOriginDossier,
    };
  }

  static sealOriginDossier(args) {
    return ClearPortApp.page.sealOriginDossier(args);
  }
}

export const registerActions = SiteActions.registerActions;
