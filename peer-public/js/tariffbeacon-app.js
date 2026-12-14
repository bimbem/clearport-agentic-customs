// Interactive page application for TariffBeacon Rules Authority (second origin).
// Shares exact business rules between manual UI controls, site-actions.js, and site.js.

import { AdvanceRulingStore, TariffBeaconData } from "./tariffbeacon-data.js";

export class TariffBeaconApp {
  static page = null;

  constructor(doc = globalThis.document) {
    this.doc = doc;
    this.version = 1;
    this.selectedHs6 = "8516.71";
    this.selectedMarket = "US";
    this.selectedCorridor = "MX-US-USMCA";
    this.rulingStore = new AdvanceRulingStore();
  }

  getState() {
    const activeSchedule = TariffBeaconData.lookupSchedule(this.selectedHs6, this.selectedMarket);
    const activeRule = TariffBeaconData.checkFtaRule(this.selectedHs6, this.selectedCorridor);
    const partnerHref = this.doc?.getElementById
      ? (this.doc.getElementById("partner-clearport-link")?.getAttribute("href") || TariffBeaconData.CALLER_SITE_URL)
      : TariffBeaconData.CALLER_SITE_URL;

    return {
      version: this.version,
      scheduleVersion: TariffBeaconData.SCHEDULE_VERSION,
      scheduleSha256: TariffBeaconData.SCHEDULE_SHA256,
      selectedHs6: this.selectedHs6,
      selectedMarket: this.selectedMarket,
      selectedCorridor: this.selectedCorridor,
      availableHsHeadings: TariffBeaconData.HS_CATALOG.map((h) => ({
        hs6: h.hs6,
        title: h.title,
        markets: Object.keys(h.markets),
      })),
      availableCorridors: TariffBeaconData.corridorCodes(),
      rulingOffices: TariffBeaconData.rulingOffices(),
      activeSchedule,
      activeRule,
      docketCount: this.rulingStore.bookings.length,
      latestRulingDocket: this.rulingStore.bookings.length
        ? {
            reference: this.rulingStore.bookings[this.rulingStore.bookings.length - 1].reference,
            hs6: this.rulingStore.bookings[this.rulingStore.bookings.length - 1].hs6,
            rulingOffice: this.rulingStore.bookings[this.rulingStore.bookings.length - 1].rulingOffice,
            summary: this.rulingStore.bookings[this.rulingStore.bookings.length - 1].summary,
          }
        : null,
      supportedCapabilities: {
        cannotDo: [
          "inspect or store an importer's private Bill of Materials or wholesale supplier margins",
          "collect customs duty payments or issue live CBP/TARIC entry numbers",
          "cancel or edit an Advance Tariff Ruling pre-registration once docketed",
        ],
        partnerLinks: {
          clearPortPage: partnerHref,
          clearPortNetwork: TariffBeaconData.CALLER_NETWORK_URL,
          tariffDeskPhone: "+1-800-555-0148 (Demo Tariff Classification Registry)",
        },
      },
    };
  }

  selectHeading(hs6, importMarket = this.selectedMarket, corridorId = this.selectedCorridor) {
    const cleanHs = String(hs6 || "").trim();
    const entry = TariffBeaconData.findHeading(cleanHs);
    if (!entry) {
      return {
        ok: false,
        field: "hs6",
        reason: `HS subheading "${cleanHs}" is not in the published schedule.`,
      };
    }
    const cleanMarket = String(importMarket || "US").toUpperCase();
    if (!TariffBeaconData.marketCodes().includes(cleanMarket)) {
      return {
        ok: false,
        field: "importMarket",
        reason: `Unsupported market "${cleanMarket}". Supported markets: ${TariffBeaconData.marketCodes().join(", ")}.`,
      };
    }
    const cleanCorridor = String(corridorId || this.selectedCorridor);
    if (!TariffBeaconData.corridorCodes().includes(cleanCorridor)) {
      return {
        ok: false,
        field: "corridorId",
        reason: `Unsupported corridor "${cleanCorridor}".`,
      };
    }
    this.selectedHs6 = cleanHs;
    this.selectedMarket = cleanMarket;
    this.selectedCorridor = cleanCorridor;
    this.version += 1;
    this.render();
    return {
      ok: true,
      version: this.version,
      activeSchedule: TariffBeaconData.lookupSchedule(this.selectedHs6, this.selectedMarket),
      activeRule: TariffBeaconData.checkFtaRule(this.selectedHs6, this.selectedCorridor),
    };
  }

  checkRulingRegistration(args = {}) {
    const expectedVersion = args.expectedVersion;
    if (!Number.isInteger(expectedVersion) || expectedVersion !== this.version) {
      return {
        ok: false,
        field: "expectedVersion",
        reason: `Stale schedule state version (${expectedVersion} vs current ${this.version}). Read website_get_schedule_state in this turn first.`,
      };
    }
    const request = {
      hs6: String(args.hs6 || "").trim(),
      rulingOffice: String(args.rulingOffice || "").trim(),
    };
    const details = {
      companyName: String(args.companyName || "").trim(),
      contactEmail: String(args.contactEmail || "").trim(),
    };
    const errors = this.rulingStore.detailErrors(request, details);
    const firstKey = Object.keys(errors)[0];
    if (firstKey) {
      return {
        ok: false,
        field: firstKey,
        reason: errors[firstKey],
      };
    }
    return {
      ok: true,
      request,
      details,
      heading: TariffBeaconData.findHeading(request.hs6),
    };
  }

  registerRulingRequest(args = {}) {
    const check = this.checkRulingRegistration(args);
    if (!check.ok) {
      return {
        ok: false,
        field: check.field,
        reason: check.reason,
      };
    }
    const done = this.rulingStore.submit(check.request, check.details);
    this.version += 1;
    this.render();
    return {
      ok: true,
      version: this.version,
      reference: done.reference,
      hs6: done.hs6,
      rulingOffice: done.rulingOffice,
      summary: done.summary,
    };
  }

  populateSelects() {
    if (!this.doc?.getElementById) return;
    const hsSelect = this.doc.getElementById("tb-hs-select");
    if (hsSelect.children.length === 0) {
      for (const h of TariffBeaconData.HS_CATALOG) {
        const opt = this.doc.createElement("option");
        opt.value = h.hs6;
        opt.textContent = `HS ${h.hs6} — ${h.title}`;
        hsSelect.append(opt);
      }
    }
    const marketSelect = this.doc.getElementById("tb-market-select");
    if (marketSelect.children.length === 0) {
      for (const m of TariffBeaconData.marketCodes()) {
        const opt = this.doc.createElement("option");
        opt.value = m;
        opt.textContent = m;
        marketSelect.append(opt);
      }
    }
    const corridorSelect = this.doc.getElementById("tb-corridor-select");
    if (corridorSelect.children.length === 0) {
      for (const c of TariffBeaconData.corridorCodes()) {
        const opt = this.doc.createElement("option");
        opt.value = c;
        opt.textContent = c;
        corridorSelect.append(opt);
      }
    }
    const officeSelect = this.doc.getElementById("tb-office-select");
    if (officeSelect.children.length === 0) {
      for (const o of TariffBeaconData.rulingOffices()) {
        const opt = this.doc.createElement("option");
        opt.value = o;
        opt.textContent = o;
        officeSelect.append(opt);
      }
    }
  }

  bindControls() {
    if (!this.doc?.getElementById) return;
    const hsSelect = this.doc.getElementById("tb-hs-select");
    const marketSelect = this.doc.getElementById("tb-market-select");
    const corridorSelect = this.doc.getElementById("tb-corridor-select");

    const syncSelection = () => {
      this.selectHeading(
        hsSelect.value || this.selectedHs6,
        marketSelect.value || this.selectedMarket,
        corridorSelect.value || this.selectedCorridor
      );
    };
    hsSelect.addEventListener("change", syncSelection);
    marketSelect.addEventListener("change", syncSelection);
    corridorSelect.addEventListener("change", syncSelection);

    const form = this.doc.getElementById("tb-ruling-form");
    const officeSelect = this.doc.getElementById("tb-office-select");
    const companyInput = this.doc.getElementById("tb-company-input");
    const emailInput = this.doc.getElementById("tb-email-input");
    form.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const res = this.registerRulingRequest({
        hs6: this.selectedHs6,
        rulingOffice: officeSelect.value || TariffBeaconData.RULING_OFFICES[0],
        companyName: companyInput.value,
        contactEmail: emailInput.value,
        expectedVersion: this.version,
      });
      this.doc.getElementById("tb-ruling-feedback").textContent = res.ok
        ? `Docketed ${res.reference} (${res.summary})`
        : res.reason;
    });
  }

  render() {
    if (!this.doc?.getElementById) return;
    const schedule = TariffBeaconData.lookupSchedule(this.selectedHs6, this.selectedMarket);
    const rule = TariffBeaconData.checkFtaRule(this.selectedHs6, this.selectedCorridor);

    this.doc.getElementById("tb-version-badge").textContent = `v${this.version}`;
    this.doc.getElementById("tb-sha-digest").textContent = `SHA-256: ${TariffBeaconData.SCHEDULE_SHA256.slice(0, 24)}…`;
    this.doc.getElementById("tb-active-heading").textContent = `HS ${schedule.hs6} — ${schedule.title}`;
    this.doc.getElementById("tb-authority-line").textContent = `${schedule.authority} (Market: ${schedule.importMarket})`;
    this.doc.getElementById("tb-mfn-rate").textContent = `${schedule.effectiveUnmitigatedPct}%`;
    this.doc.getElementById("tb-surcharge-note").textContent = schedule.surchargeNote;
    this.doc.getElementById("tb-pref-rate").textContent = `${rule.preferentialPct}% (${rule.agreement})`;
    this.doc.getElementById("tb-psr-citation").textContent = rule.psrCitation;
    this.doc.getElementById("tb-psr-text").textContent = rule.ruleText;
    this.doc.getElementById("tb-deminimis-text").textContent = schedule.deMinimisNote;
    this.doc.getElementById("tb-clearance-text").textContent = schedule.portClearance;

    this.doc.getElementById("tb-hs-select").value = this.selectedHs6;
    this.doc.getElementById("tb-market-select").value = this.selectedMarket;
    this.doc.getElementById("tb-corridor-select").value = this.selectedCorridor;

    const list = this.doc.getElementById("tb-docket-list");
    if (!this.rulingStore.bookings.length) {
      const p = this.doc.createElement("p");
      p.textContent = "No Advance Tariff Ruling dockets registered in this session yet.";
      list.replaceChildren(p);
    } else {
      const items = [];
      for (const b of [...this.rulingStore.bookings].reverse()) {
        const div = this.doc.createElement("div");
        div.setAttribute("class", "docket-row");
        div.textContent = `${b.reference} · HS ${b.hs6} · ${b.rulingOffice} (${b.companyName})`;
        items.push(div);
      }
      list.replaceChildren(...items);
    }
  }

  init() {
    this.populateSelects();
    this.bindControls();
    this.render();
    return this;
  }
}

if (typeof document !== "undefined") {
  TariffBeaconApp.page = new TariffBeaconApp(document).init();
}
