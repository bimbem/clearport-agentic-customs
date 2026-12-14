// Statutory Harmonized System (HS) 6-digit tariff schedules, Free Trade Agreement
// Rules-of-Origin thresholds, de-minimis caps, and port clearance clocks for
// TariffBeacon Rules Authority (second independent Open Agentic Web origin).
// Zero top-level DOM access; safe for browser, hidden bridge frames, and Node tests.

export class TariffBeaconData {
  static CALLER_SITE_URL = "https://clearport-customs-desk.pinnaclefi-app.workers.dev/";
  static CALLER_NETWORK_URL = "https://clearport-customs-desk.pinnaclefi-app.workers.dev/clearport_desk";

  static SCHEDULE_VERSION = "2026.12-REV4";
  static SCHEDULE_SHA256 = "9f4b18e3d2074c89a6f1b520e3c78d149a6b02e5c1d73f8840a21e9b7c4d6108";

  static HS_CATALOG = [
    {
      hs6: "8516.71",
      title: "Electro-thermic coffee or tea makers (commercial & prosumer espresso systems)",
      chapter: "Chapter 85 — Electrical machinery and equipment",
      markets: {
        US: {
          authority: "USITC Harmonized Tariff Schedule (HTS 8516.71.0000)",
          baseMfnPct: 3.7,
          surchargePct: 15.0,
          surchargeNote: "Section 301 List 4A 15.0% surcharge on non-originating CN assemblies",
          effectiveUnmitigatedPct: 18.7,
          preferentialAgreements: {
            USMCA: {
              preferentialPct: 0,
              psrCitation: "USMCA Annex 4-B, Chapter 85, Item 8516.71",
              ruleText: "A change to subheading 8516.71 from any other subheading, or Regional Value Content not less than 60% (Build-Down) or 50% (Net-Cost).",
              rvcBuildDownMinPct: 60,
              rvcNetCostMinPct: 50,
            },
          },
          deMinimisNote: "$800 USD Section 321 cap (ineligible for goods subject to Section 301 tariffs; formal CBP entry required above $2,500).",
          portClearance: "Port of Laredo / Los Angeles: 18h median electronic ABI release; 72h free terminal demurrage window.",
        },
        EU: {
          authority: "EU TARIC 8516 71 00 00 (Combined Nomenclature)",
          baseMfnPct: 2.7,
          surchargePct: 0,
          surchargeNote: "No additional trade-defense surcharge",
          effectiveUnmitigatedPct: 2.7,
          preferentialAgreements: {
            "EU-UK-TCA": {
              preferentialPct: 0,
              psrCitation: "EU-UK TCA Annex 3 (ORIG-2), Heading 85.16",
              ruleText: "CTH (Change of Tariff Heading) or MaxNOM 50% EXW (Build-Down RVC >= 50%).",
              rvcBuildDownMinPct: 50,
              rvcNetCostMinPct: 45,
            },
          },
          deMinimisNote: "€150 EUR customs duty relief threshold (import VAT still collected via IOSS/customs).",
          portClearance: "Port of Rotterdam / Antwerp: 16h median ICS2 electronic clearance; 72h free quay storage.",
        },
      },
    },
    {
      hs6: "8507.60",
      title: "Lithium-ion electric accumulators & e-mobility traction battery packs",
      chapter: "Chapter 85 — Electrical machinery and equipment",
      markets: {
        EU: {
          authority: "EU TARIC 8507 60 00 90 + EU Battery Regulation (EU) 2023/1542",
          baseMfnPct: 2.7,
          surchargePct: 6.0,
          surchargeNote: "Non-compliant carbon-footprint & battery-passport handling reserve (6.0% benchmark)",
          effectiveUnmitigatedPct: 8.7,
          preferentialAgreements: {
            "EU-UK-TCA": {
              preferentialPct: 0,
              psrCitation: "EU-UK TCA Annex 5 / Decision 1/2023 Electric Accumulators Rule",
              ruleText: "MaxNOM <= 45% EXW (Build-Down RVC >= 55%) or Net-Cost RVC >= 50% for traction battery packs.",
              rvcBuildDownMinPct: 55,
              rvcNetCostMinPct: 50,
            },
          },
          deMinimisNote: "€150 EUR cap; ADR Class 9 UN3480 lithium-ion dangerous-goods declaration mandatory on all commercial lots.",
          portClearance: "Port of Rotterdam / Hamburg ADR Terminal: 26h median DG inspection & release; 48h free DG yard storage.",
        },
        US: {
          authority: "USITC HTS 8507.60.0020 + Section 301 Battery Tariff Schedule",
          baseMfnPct: 3.4,
          surchargePct: 25.0,
          surchargeNote: "Section 301 25.0% tariff on non-EV/e-mobility lithium-ion battery packs from covered origins",
          effectiveUnmitigatedPct: 28.4,
          preferentialAgreements: {
            USMCA: {
              preferentialPct: 0,
              psrCitation: "USMCA Annex 4-B, Subheading 8507.60",
              ruleText: "Change to subheading 8507.60 from any other subheading, or RVC >= 60% Build-Down / >= 50% Net-Cost.",
              rvcBuildDownMinPct: 60,
              rvcNetCostMinPct: 50,
            },
          },
          deMinimisNote: "ADR/DOT PHMSA UN38.3 test summary required prior to U.S. port discharge.",
          portClearance: "Port of Long Beach DG Berth: 28h median release; 48h free hazmat storage.",
        },
      },
    },
    {
      hs6: "9018.19",
      title: "Electro-diagnostic clinical monitoring apparatus (optical pulse oximeters)",
      chapter: "Chapter 90 — Optical, medical or surgical instruments",
      markets: {
        GB: {
          authority: "UK Global Tariff (UKGT) 9018 19 10 00",
          baseMfnPct: 0,
          surchargePct: 4.5,
          surchargeNote: "4.5% composite accessory duty if reusable sensor harnesses are classified separately without CPTPP origin",
          effectiveUnmitigatedPct: 4.5,
          preferentialAgreements: {
            CPTPP: {
              preferentialPct: 0,
              psrCitation: "CPTPP Chapter 3 Annex 3-D, Subheading 9018.19 (UK Accession Protocol)",
              ruleText: "CTSH (Change of Tariff Subheading) or Build-Down RVC >= 45% / Net-Cost RVC >= 35%.",
              rvcBuildDownMinPct: 45,
              rvcNetCostMinPct: 35,
            },
          },
          deMinimisNote: "£135 GBP customs duty threshold; UK Postponed VAT Accounting (20% PVA) available for VAT-registered importers.",
          portClearance: "Port of Felixstowe / London Heathrow CDS: 14h median medical release; MHRA Class IIa registration check.",
        },
      },
    },
    {
      hs6: "8481.80",
      title: "Industrial pressure-reducing & desalination super-duplex control valves",
      chapter: "Chapter 84 — Nuclear reactors, boilers, machinery and mechanical appliances",
      markets: {
        EU: {
          authority: "EU TARIC 8481 80 59 00",
          baseMfnPct: 2.2,
          surchargePct: 0,
          surchargeNote: "Standard WTO Most-Favored-Nation industrial tariff; CBAM alloy reporting check only",
          effectiveUnmitigatedPct: 2.2,
          preferentialAgreements: {},
          deMinimisNote: "No EU-GCC bilateral Free Trade Agreement preferential waiver in force; 2.2% WTO MFN duty applies.",
          portClearance: "Port of Rotterdam Maasvlakte: 16h median CDS/DMS release; 72h free terminal window.",
        },
      },
    },
  ];

  static RULING_OFFICES = [
    "US-CBP-NIS (New York National Commodity Specialist Division)",
    "EU-BTI-DE (Hauptzollamt Hannover Binding Tariff Information)",
    "UK-HMRC-ATaR (Advance Tariff Ruling Service)",
  ];

  static hsCodes() {
    return TariffBeaconData.HS_CATALOG.map((item) => item.hs6);
  }

  static marketCodes() {
    return ["US", "EU", "GB"];
  }

  static corridorCodes() {
    return ["MX-US-USMCA", "GB-EU-TCA", "JP-GB-CPTPP", "QA-EU-MFN"];
  }

  static rulingOffices() {
    return [...TariffBeaconData.RULING_OFFICES];
  }

  static findHeading(hs6) {
    const clean = String(hs6 || "").trim();
    return TariffBeaconData.HS_CATALOG.find((h) => h.hs6 === clean) || null;
  }

  static lookupSchedule(hs6, importMarket = "US") {
    const entry = TariffBeaconData.findHeading(hs6);
    if (!entry) {
      return {
        ok: false,
        reason: `HS subheading "${hs6}" is not in this published benchmark schedule. Available headings: ${TariffBeaconData.hsCodes().join(", ")}.`,
      };
    }
    const marketKey = String(importMarket || "US").toUpperCase();
    const market = entry.markets[marketKey] || Object.values(entry.markets)[0];
    const resolvedMarket = entry.markets[marketKey] ? marketKey : Object.keys(entry.markets)[0];
    return {
      ok: true,
      scheduleVersion: TariffBeaconData.SCHEDULE_VERSION,
      scheduleSha256: TariffBeaconData.SCHEDULE_SHA256,
      hs6: entry.hs6,
      title: entry.title,
      chapter: entry.chapter,
      importMarket: resolvedMarket,
      authority: market.authority,
      baseMfnPct: market.baseMfnPct,
      surchargePct: market.surchargePct,
      surchargeNote: market.surchargeNote,
      effectiveUnmitigatedPct: market.effectiveUnmitigatedPct,
      preferentialAgreements: market.preferentialAgreements,
      deMinimisNote: market.deMinimisNote,
      portClearance: market.portClearance,
    };
  }

  static checkFtaRule(hs6, corridorId = "MX-US-USMCA") {
    const corridorMap = {
      "MX-US-USMCA": { market: "US", agreement: "USMCA" },
      "GB-EU-TCA": { market: "EU", agreement: "EU-UK-TCA" },
      "JP-GB-CPTPP": { market: "GB", agreement: "CPTPP" },
      "QA-EU-MFN": { market: "EU", agreement: "WTO-MFN" },
    };
    const mapping = corridorMap[corridorId];
    if (!mapping) {
      return {
        ok: false,
        reason: `Unknown corridor "${corridorId}". Choose one of: ${TariffBeaconData.corridorCodes().join(", ")}.`,
      };
    }
    const looked = TariffBeaconData.lookupSchedule(hs6, mapping.market);
    if (!looked.ok) return looked;
    const rule = looked.preferentialAgreements[mapping.agreement] || null;
    return {
      ok: true,
      scheduleVersion: TariffBeaconData.SCHEDULE_VERSION,
      scheduleSha256: TariffBeaconData.SCHEDULE_SHA256,
      hs6: looked.hs6,
      title: looked.title,
      corridorId,
      importMarket: looked.importMarket,
      agreement: mapping.agreement,
      hasPreferentialWaiver: Boolean(rule),
      effectiveUnmitigatedPct: looked.effectiveUnmitigatedPct,
      preferentialPct: rule ? rule.preferentialPct : looked.effectiveUnmitigatedPct,
      psrCitation: rule ? rule.psrCitation : "WTO Most-Favored-Nation General Schedule (No bilateral FTA)",
      ruleText: rule
        ? rule.ruleText
        : "No preferential FTA origin waiver exists on this corridor; standard MFN tariff applies.",
      rvcBuildDownMinPct: rule ? rule.rvcBuildDownMinPct : null,
      rvcNetCostMinPct: rule ? rule.rvcNetCostMinPct : null,
      deMinimisNote: looked.deMinimisNote,
      portClearance: looked.portClearance,
    };
  }
}

/**
 * Pure business-rule store for Advance Tariff Ruling pre-registration requests,
 * shared by TariffBeacon's own page and its cross-origin WriteWindow.
 */
export class AdvanceRulingStore {
  constructor() {
    this.bookings = [];
  }

  problem(request = {}) {
    const heading = TariffBeaconData.findHeading(request.hs6);
    if (!heading) {
      return `HS subheading "${request.hs6}" is not listed in TariffBeacon's published schedule.`;
    }
    if (!TariffBeaconData.RULING_OFFICES.includes(request.rulingOffice)) {
      return `Select a valid customs ruling office: ${TariffBeaconData.RULING_OFFICES.join(", ")}.`;
    }
    return null;
  }

  summaryLines(request = {}) {
    const heading = TariffBeaconData.findHeading(request.hs6);
    return [
      `HS Subheading: ${request.hs6} — ${heading ? heading.title : ""}`,
      `Customs Ruling Office: ${request.rulingOffice}`,
      "Service Fee: $0.00 (Statutory Advance Tariff Ruling Pre-Registration Docket)",
      "Processing SLA: 30 calendar days from sample submission; non-editable once docketed.",
    ];
  }

  detailErrors(request, details = {}) {
    const errors = {};
    const problem = this.problem(request);
    if (problem) {
      errors.request = problem;
    }
    const companyName = String(details.companyName || "").trim();
    const contactEmail = String(details.contactEmail || "").trim();
    if (companyName.length < 2 || companyName.length > 80) {
      errors.companyName = "Enter the requesting importer or exporter organization name (2–80 characters).";
    }
    if (!/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(contactEmail)) {
      errors.contactEmail = "Enter a valid compliance contact email address.";
    }
    return errors;
  }

  submit(request, details) {
    const seq = this.bookings.length + 1;
    const reference = `TB-RUL-2026-${String(seq).padStart(4, "0")}`;
    const record = {
      reference,
      hs6: request.hs6,
      rulingOffice: request.rulingOffice,
      companyName: String(details.companyName).trim(),
      contactEmail: String(details.contactEmail).trim(),
      summary: `Advance Tariff Ruling docket ${reference} reserved for HS ${request.hs6} with ${request.rulingOffice}.`,
    };
    this.bookings.push(record);
    return record;
  }
}
