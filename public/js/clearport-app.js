// Interactive page application for ClearPort Customs Desk.
// Exports ClearPortApp (with static ClearPortApp.page) so site-actions.js, site.js,
// and manual UI controls share one single source of truth and business rules.

import { ClearPortData } from "./clearport-data.js";

export class ClearPortApp {
  static page = null;

  constructor(doc = globalThis.document) {
    this.doc = doc;
    this.version = 1;
    this.activePresetId = ClearPortData.PRESETS[0].id;
    this.product = ClearPortApp.clonePreset(ClearPortData.PRESETS[0]);
    this.sealedDossiers = [];
    this.signingKeyPair = null;
    this.tamperedDossierId = null;
    this.egressAuditLog = [];
  }

  static clonePreset(preset) {
    return {
      presetId: preset.id,
      title: preset.title,
      sku: preset.sku,
      hs6: preset.hs6,
      corridorId: preset.corridorId,
      unitFobUsd: preset.unitFobUsd,
      unitNetCostUsd: preset.unitNetCostUsd,
      shipmentUnits: preset.shipmentUnits,
      freightInsuranceUsd: preset.freightInsuranceUsd,
      mfnEffectiveRatePct: preset.mfnEffectiveRatePct,
      preferentialRatePct: preset.preferentialRatePct,
      requiresHeadingShift: preset.requiresHeadingShift,
      confidentialVault: structuredClone(preset.confidentialVault),
      components: structuredClone(preset.components),
    };
  }

  currentCorridor() {
    return ClearPortData.CORRIDORS[this.product.corridorId] || ClearPortData.CORRIDORS["MX-US-USMCA"];
  }

  /**
   * Read the current workbench state without exposing browser-vault supplier secrets
   * or broker release PINs to any LLM prompt.
   */
  getState() {
    const corridor = this.currentCorridor();
    const originEval = ClearPortData.evaluateOrigin(this.product, corridor);
    const waterfall = ClearPortData.calculateWaterfall(this.product, corridor, originEval);
    const partnerHref = this.doc?.getElementById
      ? (this.doc.getElementById("partner-tariffbeacon-link")?.getAttribute("href") || ClearPortData.PEER_SITE_URL)
      : ClearPortData.PEER_SITE_URL;

    return {
      version: this.version,
      activePresetId: this.activePresetId,
      availablePresets: ClearPortData.PRESETS.map((p) => ({
        id: p.id,
        title: p.title,
        hs6: p.hs6,
        corridorId: p.corridorId,
      })),
      availableCorridors: Object.values(ClearPortData.CORRIDORS).map((c) => ({
        id: c.id,
        label: c.label,
        agreement: c.agreement,
        rvcBuildDownMinPct: c.rvcBuildDownMinPct,
      })),
      addableCatalog: ClearPortData.ADDABLE_COMPONENTS.map((c) => ({
        id: c.id,
        name: c.name,
        originCountry: c.originCountry,
        hs6: c.hs6,
        unitCostUsd: c.unitCostUsd,
      })),
      shipment: {
        title: this.product.title,
        sku: this.product.sku,
        hs6: this.product.hs6,
        corridorId: corridor.id,
        corridorLabel: corridor.label,
        agreement: corridor.agreement,
        shipmentUnits: this.product.shipmentUnits,
        components: this.product.components.map((c) => ({
          id: c.id,
          name: c.name,
          originCountry: c.originCountry,
          hs6: c.hs6,
          unitCostUsd: c.unitCostUsd,
          quantity: c.quantity,
          isOriginating: corridor.originCountries.includes(c.originCountry),
        })),
      },
      originEvaluation: originEval,
      landedWaterfall: waterfall,
      privacyVaultSummary: {
        supplierNamesRedactedCount: this.product.confidentialVault.supplierContacts.length,
        marginVaultIsolated: true,
        slyDataPolicy: "deny-by-default across peer origins; broker_release_pin stays browser-local",
      },
      latestSealedDossier: this.sealedDossiers.length
        ? this.publicDossierSummary(this.sealedDossiers[this.sealedDossiers.length - 1])
        : null,
      sealedCount: this.sealedDossiers.length,
      supportedCapabilities: {
        cannotDo: [
          "submit live government customs declarations or CBP ACE / EU ICS2 filings",
          "pay customs duties, wire funds, or collect credit card details",
          "issue legally binding government customs rulings on this page",
          "book ocean or air freight containers",
          "modify or revoke a sealed Certificate-of-Origin dossier once signed",
        ],
        partnerLinks: {
          tariffBeaconPage: partnerHref,
          tariffBeaconNetwork: ClearPortData.PEER_NETWORK_URL,
          customsHelpline: "+1-800-555-0194 (Demo Trade Compliance Desk)",
        },
      },
    };
  }

  publicDossierSummary(dossier) {
    return {
      dossierId: dossier.dossierId,
      sku: dossier.sku,
      hs6: dossier.hs6,
      corridorId: dossier.corridorId,
      agreement: dossier.agreement,
      declarantName: dossier.declarantName,
      declarantRole: dossier.declarantRole,
      qualifiesPreferential: dossier.qualifiesPreferential,
      buildDownRvcPct: dossier.buildDownRvcPct,
      appliedDutyUsd: dossier.appliedDutyUsd,
      dutySavingsUsd: dossier.dutySavingsUsd,
      totalLandedExVatUsd: dossier.totalLandedExVatUsd,
      payloadSha256: dossier.payloadSha256,
      prevChainSha256: dossier.prevChainSha256,
      ecdsaSignatureHexShort: `${dossier.ecdsaSignatureHex.slice(0, 24)}…`,
      sealedAtIso: dossier.sealedAtIso,
      integrityStatus: this.tamperedDossierId === dossier.dossierId ? "TAMPER_DETECTED" : "VERIFIED_ECDSA_P256",
    };
  }

  /**
   * Switch to one of the four realistic cross-border product presets (reversible write).
   */
  selectPreset(presetId) {
    const cleanId = String(presetId || "").trim();
    const preset = ClearPortData.findPreset(cleanId);
    if (!preset) {
      return {
        ok: false,
        field: "presetId",
        reason: `Unknown product preset "${cleanId}". Choose one of: ${ClearPortData.presetIds().join(", ")}.`,
      };
    }
    this.activePresetId = preset.id;
    this.product = ClearPortApp.clonePreset(preset);
    this.version += 1;
    this.render();
    return {
      ok: true,
      version: this.version,
      state: this.getState(),
    };
  }

  /**
   * Switch the import trade corridor or shipment unit count (reversible write).
   */
  setCorridor(corridorId, shipmentUnits) {
    const cleanCorridor = String(corridorId || "").trim();
    if (!Object.hasOwn(ClearPortData.CORRIDORS, cleanCorridor)) {
      return {
        ok: false,
        field: "corridorId",
        reason: `Unsupported trade corridor "${cleanCorridor}". Supported corridors: ${ClearPortData.corridorIds().join(", ")}.`,
      };
    }
    const units = shipmentUnits === undefined ? this.product.shipmentUnits : Number(shipmentUnits);
    if (!Number.isInteger(units) || units < 1 || units > 5000) {
      return {
        ok: false,
        field: "shipmentUnits",
        reason: "Shipment units must be a whole number between 1 and 5,000.",
      };
    }
    this.product.corridorId = cleanCorridor;
    this.product.shipmentUnits = units;
    if (cleanCorridor === "QA-EU-MFN") {
      this.product.preferentialRatePct = this.product.mfnEffectiveRatePct;
    } else {
      this.product.preferentialRatePct = 0;
    }
    this.version += 1;
    this.render();
    return {
      ok: true,
      version: this.version,
      state: this.getState(),
    };
  }

  /**
   * Add a verified BOM component from the catalog to test how RVC % and tariff
   * qualification shift (reversible write).
   */
  addBomComponent(componentId, quantity = 1) {
    const cleanId = String(componentId || "").trim();
    const item = ClearPortData.findAddableComponent(cleanId);
    if (!item) {
      return {
        ok: false,
        field: "componentId",
        reason: `Component "${cleanId}" is not in the verified BOM catalog.`,
      };
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 25) {
      return {
        ok: false,
        field: "quantity",
        reason: "Component quantity must be a whole number between 1 and 25.",
      };
    }
    const existing = this.product.components.find((c) => c.id === item.id);
    if (existing) {
      if (existing.quantity + qty > 25) {
        return {
          ok: false,
          field: "quantity",
          reason: `Adding ${qty} would exceed the 25-unit per-assembly limit for ${item.name}.`,
        };
      }
      existing.quantity += qty;
    } else {
      this.product.components.push({
        id: item.id,
        name: item.name,
        originCountry: item.originCountry,
        hs6: item.hs6,
        unitCostUsd: item.unitCostUsd,
        quantity: qty,
      });
    }
    this.version += 1;
    this.render();
    return {
      ok: true,
      addedComponent: item.name,
      quantityAdded: qty,
      version: this.version,
      originEvaluation: ClearPortData.evaluateOrigin(this.product, this.currentCorridor()),
      landedWaterfall: ClearPortData.calculateWaterfall(
        this.product,
        this.currentCorridor(),
        ClearPortData.evaluateOrigin(this.product, this.currentCorridor())
      ),
    };
  }

  /**
   * Read-only specialist evaluation of Regional Value Content and Tariff-Shift rules.
   */
  evaluateCurrentOrigin() {
    const corridor = this.currentCorridor();
    const originEval = ClearPortData.evaluateOrigin(this.product, corridor);
    const waterfall = ClearPortData.calculateWaterfall(this.product, corridor, originEval);
    return {
      ok: true,
      version: this.version,
      sku: this.product.sku,
      hs6: this.product.hs6,
      corridorLabel: corridor.label,
      originEvaluation: originEval,
      landedWaterfall: waterfall,
    };
  }

  /**
   * Read-only pre-check for the irreversible Certificate-of-Origin dossier seal.
   * Called by both reviewDetails() in site.js (before opening the dialog) and
   * sealOriginDossier() itself, guaranteeing zero duplicated business rules.
   */
  checkDossierSeal(args = {}) {
    const declarantName = String(args.declarantName || "").trim();
    const declarantRole = String(args.declarantRole || "").trim();
    const expectedVersion = args.expectedVersion;

    if (!Number.isInteger(expectedVersion) || expectedVersion !== this.version) {
      return {
        ok: false,
        field: "expectedVersion",
        reason: `Stale workbench version (${expectedVersion} vs current ${this.version}). Read website_get_desk_state in this turn before sealing.`,
      };
    }
    if (declarantName.length < 2 || declarantName.length > 80) {
      return {
        ok: false,
        field: "declarantName",
        reason: "Enter the certifying declarant's full name (2–80 characters).",
      };
    }
    if (declarantRole.length < 2 || declarantRole.length > 80) {
      return {
        ok: false,
        field: "declarantRole",
        reason: "Enter the declarant's title or customs compliance role (2–80 characters).",
      };
    }
    if (!this.product.components.length) {
      return {
        ok: false,
        field: "components",
        reason: "Cannot seal an origin dossier with an empty Bill of Materials.",
      };
    }

    const corridor = this.currentCorridor();
    const originEval = ClearPortData.evaluateOrigin(this.product, corridor);
    const waterfall = ClearPortData.calculateWaterfall(this.product, corridor, originEval);

    return {
      ok: true,
      declarantName,
      declarantRole,
      corridor,
      originEval,
      waterfall,
    };
  }

  async ensureSigningKey() {
    if (!this.signingKeyPair) {
      this.signingKeyPair = await globalThis.crypto.subtle.generateKey(
        { name: "ECDSA", namedCurve: "P-256" },
        true,
        ["sign", "verify"]
      );
    }
    return this.signingKeyPair;
  }

  static toHex(buffer) {
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }

  static fromHex(hex) {
    const clean = String(hex || "").trim();
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < out.length; i += 1) {
      out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    }
    return out;
  }

  /**
   * Irreversible operation: cryptographically sign and hash-chain the Certificate-of-Origin
   * & Landed-Cost Dossier with Web Crypto ECDSA P-256 + SHA-256, and emit a private
   * broker_release_pin via sly_data so no LLM or peer site ever sees the PIN.
   */
  async sealOriginDossier(args = {}) {
    const check = this.checkDossierSeal(args);
    if (!check.ok) {
      return {
        ok: false,
        field: check.field,
        reason: check.reason,
      };
    }

    const keys = await this.ensureSigningKey();
    const prevChainSha256 = this.sealedDossiers.length
      ? this.sealedDossiers[this.sealedDossiers.length - 1].payloadSha256
      : "0".repeat(64);
    const seq = this.sealedDossiers.length + 1;
    const dossierId = `CPD-2026-${String(seq).padStart(4, "0")}`;
    const sealedAtIso = "2026-12-14T16:00:00Z";

    const canonicalPayload = JSON.stringify({
      dossierId,
      prevChainSha256,
      sku: this.product.sku,
      title: this.product.title,
      hs6: this.product.hs6,
      corridorId: check.corridor.id,
      agreement: check.corridor.agreement,
      declarantName: check.declarantName,
      declarantRole: check.declarantRole,
      shipmentUnits: this.product.shipmentUnits,
      buildDownRvcPct: check.originEval.buildDownRvcPct,
      netCostRvcPct: check.originEval.netCostRvcPct,
      qualifiesPreferential: check.originEval.qualifiesPreferential,
      appliedRatePct: check.waterfall.appliedRatePct,
      appliedDutyUsd: check.waterfall.appliedDutyUsd,
      dutySavingsUsd: check.waterfall.dutySavingsUsd,
      totalLandedExVatUsd: check.waterfall.totalLandedExVatUsd,
      componentCount: this.product.components.length,
    });

    const encoded = new TextEncoder().encode(canonicalPayload);
    const digestBuf = await globalThis.crypto.subtle.digest("SHA-256", encoded);
    const payloadSha256 = ClearPortApp.toHex(digestBuf);
    const sigBuf = await globalThis.crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      keys.privateKey,
      encoded
    );
    const ecdsaSignatureHex = ClearPortApp.toHex(sigBuf);

    // Deterministic 4-digit + suffix release PIN stored ONLY in browser sly_data
    const pinNum = ((Number.parseInt(payloadSha256.slice(0, 6), 16) % 9000) + 1000);
    const brokerReleasePin = `PIN-${pinNum}-${check.corridor.exportCountry}`;

    const record = {
      dossierId,
      sku: this.product.sku,
      title: this.product.title,
      hs6: this.product.hs6,
      corridorId: check.corridor.id,
      agreement: check.corridor.agreement,
      declarantName: check.declarantName,
      declarantRole: check.declarantRole,
      qualifiesPreferential: check.originEval.qualifiesPreferential,
      buildDownRvcPct: check.originEval.buildDownRvcPct,
      appliedDutyUsd: check.waterfall.appliedDutyUsd,
      dutySavingsUsd: check.waterfall.dutySavingsUsd,
      totalLandedExVatUsd: check.waterfall.totalLandedExVatUsd,
      canonicalPayload,
      payloadSha256,
      prevChainSha256,
      ecdsaSignatureHex,
      sealedAtIso,
    };

    this.sealedDossiers.push(record);
    this.tamperedDossierId = null;
    this.version += 1;
    this.render();

    return {
      ok: true,
      version: this.version,
      receipt: this.publicDossierSummary(record),
      sly_data: {
        broker_release_pin: brokerReleasePin,
      },
    };
  }

  /**
   * Cryptographically re-verify the latest sealed dossier using Web Crypto ECDSA P-256.
   */
  async verifyLatestDossier() {
    if (!this.sealedDossiers.length || !this.signingKeyPair) {
      return { ok: false, verified: false, reason: "No sealed dossier to verify yet." };
    }
    const latest = this.sealedDossiers[this.sealedDossiers.length - 1];
    const payloadToCheck = this.tamperedDossierId === latest.dossierId
      ? latest.canonicalPayload.replace(`"hs6":"${latest.hs6}"`, `"hs6":"9999.99"`)
      : latest.canonicalPayload;
    const encoded = new TextEncoder().encode(payloadToCheck);
    const verified = await globalThis.crypto.subtle.verify(
      { name: "ECDSA", hash: "SHA-256" },
      this.signingKeyPair.publicKey,
      ClearPortApp.fromHex(latest.ecdsaSignatureHex),
      encoded
    );
    this.renderVerificationBanner(verified, latest.dossierId);
    return {
      ok: true,
      dossierId: latest.dossierId,
      verified,
      payloadSha256: latest.payloadSha256,
    };
  }

  async simulateOneByteTamper() {
    if (!this.sealedDossiers.length) {
      return { ok: false, reason: "Seal a dossier first before running the 1-byte tamper check." };
    }
    const latest = this.sealedDossiers[this.sealedDossiers.length - 1];
    this.tamperedDossierId = this.tamperedDossierId === latest.dossierId ? null : latest.dossierId;
    this.render();
    return this.verifyLatestDossier();
  }

  recordEgressCheck(peerOrigin, requestText, inspection) {
    this.egressAuditLog.unshift({
      peerOrigin,
      preview: String(requestText || "").slice(0, 140),
      allowed: inspection.allowed,
      reasons: inspection.blockedReasons,
      charLength: inspection.charLength,
    });
    this.renderEgressLog();
  }

  static money(n) {
    return `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  bindControls() {
    if (!this.doc?.getElementById) return;

    const presetSelect = this.doc.getElementById("preset-select");
    presetSelect.addEventListener("change", () => {
      if (presetSelect.value) this.selectPreset(presetSelect.value);
    });

    const corridorSelect = this.doc.getElementById("corridor-select");
    const unitsInput = this.doc.getElementById("units-input");
    corridorSelect.addEventListener("change", () => {
      const units = Number.parseInt(unitsInput.value || String(this.product.shipmentUnits), 10);
      this.setCorridor(corridorSelect.value, Number.isFinite(units) ? units : this.product.shipmentUnits);
    });
    unitsInput.addEventListener("change", () => {
      const units = Number.parseInt(unitsInput.value || String(this.product.shipmentUnits), 10);
      this.setCorridor(this.product.corridorId, Number.isFinite(units) ? units : this.product.shipmentUnits);
    });

    const addForm = this.doc.getElementById("add-component-form");
    const compSelect = this.doc.getElementById("component-select");
    const compQty = this.doc.getElementById("component-qty");
    addForm.addEventListener("submit", (ev) => {
      ev.preventDefault();
      const qty = Number.parseInt(compQty.value || "1", 10);
      const res = this.addBomComponent(compSelect.value || ClearPortData.ADDABLE_COMPONENTS[0].id, qty);
      const msg = this.doc.getElementById("bom-feedback");
      msg.textContent = res.ok
        ? `Added ${res.quantityAdded} × ${res.addedComponent} (Workbench v${res.version}).`
        : res.reason;
    });

    const sealForm = this.doc.getElementById("manual-seal-form");
    const nameInput = this.doc.getElementById("declarant-name");
    const roleInput = this.doc.getElementById("declarant-role");
    sealForm.addEventListener("submit", async (ev) => {
      ev.preventDefault();
      const res = await this.sealOriginDossier({
        declarantName: nameInput.value,
        declarantRole: roleInput.value,
        expectedVersion: this.version,
      });
      const feedback = this.doc.getElementById("seal-feedback");
      if (!res.ok) {
        feedback.textContent = res.reason;
        return;
      }
      feedback.textContent = `Sealed ${res.receipt.dossierId} (SHA-256 ${res.receipt.payloadSha256.slice(0, 16)}…). Private release PIN kept in browser vault: ${res.sly_data.broker_release_pin}`;
    });

    const verifyBtn = this.doc.getElementById("verify-dossier-btn");
    verifyBtn.addEventListener("click", () => {
      void this.verifyLatestDossier();
    });

    const tamperBtn = this.doc.getElementById("tamper-dossier-btn");
    tamperBtn.addEventListener("click", () => {
      void this.simulateOneByteTamper();
    });
  }

  render() {
    if (!this.doc?.getElementById) return;
    const corridor = this.currentCorridor();
    const originEval = ClearPortData.evaluateOrigin(this.product, corridor);
    const waterfall = ClearPortData.calculateWaterfall(this.product, corridor, originEval);

    this.doc.getElementById("workbench-version").textContent = `v${this.version}`;
    this.doc.getElementById("active-product-title").textContent = `${this.product.title} (${this.product.sku})`;
    this.doc.getElementById("active-hs-badge").textContent = `HS ${this.product.hs6}`;
    this.doc.getElementById("active-corridor-badge").textContent = corridor.label;

    const verdictEl = this.doc.getElementById("origin-verdict-pill");
    verdictEl.textContent = originEval.qualifiesPreferential
      ? `QUALIFIES · 0% ${corridor.agreement} Preferential Tariff`
      : `NON-QUALIFYING · ${waterfall.mfnEffectiveRatePct}% MFN Tariff Applies`;
    verdictEl.setAttribute("data-qualified", originEval.qualifiesPreferential ? "true" : "false");

    this.doc.getElementById("rvc-builddown-value").textContent = `${originEval.buildDownRvcPct}%`;
    this.doc.getElementById("rvc-threshold-note").textContent =
      `Build-Down threshold: ${originEval.requiredBuildDownPct}% | Net-Cost: ${originEval.netCostRvcPct}% (min ${originEval.requiredNetCostPct}%)`;
    this.doc.getElementById("duty-savings-value").textContent = ClearPortApp.money(waterfall.dutySavingsUsd);
    this.doc.getElementById("applied-duty-value").textContent =
      `${ClearPortApp.money(waterfall.appliedDutyUsd)} (${waterfall.appliedRatePct}%)`;
    this.doc.getElementById("landed-total-value").textContent = ClearPortApp.money(waterfall.totalLandedExVatUsd);
    this.doc.getElementById("qualification-basis-text").textContent = originEval.qualificationBasis;

    const presetSelect = this.doc.getElementById("preset-select");
    presetSelect.value = this.activePresetId;
    const corridorSelect = this.doc.getElementById("corridor-select");
    corridorSelect.value = this.product.corridorId;
    const unitsInput = this.doc.getElementById("units-input");
    unitsInput.value = String(this.product.shipmentUnits);

    this.renderBomTable(corridor);
    this.renderVaultList();
    this.renderVisualChart(originEval, waterfall);
    this.renderDossierLedger();
  }

  renderBomTable(corridor) {
    const tbody = this.doc.getElementById("bom-tbody");
    const rows = [];
    for (const comp of this.product.components) {
      const tr = this.doc.createElement("tr");
      const isOrig = corridor.originCountries.includes(comp.originCountry);
      const lineTotal = ClearPortData.round2(comp.unitCostUsd * comp.quantity);
      const cells = [
        comp.name,
        `HS ${comp.hs6}`,
        comp.originCountry,
        String(comp.quantity),
        ClearPortApp.money(lineTotal),
        isOrig ? `Originating (${corridor.agreement})` : "Non-Originating",
      ];
      for (const text of cells) {
        const td = this.doc.createElement("td");
        td.textContent = text;
        tr.append(td);
      }
      rows.push(tr);
    }
    tbody.replaceChildren(...rows);
    this.doc.getElementById("bom-count-badge").textContent = `${this.product.components.length} BOM lines`;
  }

  renderVaultList() {
    const list = this.doc.getElementById("vault-supplier-list");
    const items = [];
    const noteLi = this.doc.createElement("li");
    noteLi.textContent = this.product.confidentialVault.exporterLegalNote;
    items.push(noteLi);
    for (const supplier of this.product.confidentialVault.supplierContacts) {
      const li = this.doc.createElement("li");
      li.textContent = `Redacted from peer calls: ${supplier}`;
      items.push(li);
    }
    list.replaceChildren(...items);
  }

  renderVisualChart(originEval, waterfall) {
    const box = this.doc.getElementById("rvc-waterfall-visual");
    const wrap = this.doc.createElement("div");
    wrap.setAttribute("class", "visual-bars");

    const bars = [
      {
        label: `Build-Down RVC (${originEval.buildDownRvcPct}% vs ${originEval.requiredBuildDownPct}% rule)`,
        pct: Math.min(100, Math.max(4, originEval.buildDownRvcPct)),
        tone: originEval.qualifiesPreferential ? "bar-fill-good" : "bar-fill-warn",
      },
      {
        label: `Shipment CIF Customs Value (${ClearPortApp.money(waterfall.cifCustomsValueUsd)})`,
        pct: 82,
        tone: "bar-fill-neutral",
      },
      {
        label: `Unmitigated MFN Tariff Exposure (${ClearPortApp.money(waterfall.mfnDutyUsd)} @ ${waterfall.mfnEffectiveRatePct}%)`,
        pct: Math.min(100, Math.max(6, waterfall.mfnEffectiveRatePct * 3.5)),
        tone: "bar-fill-danger",
      },
      {
        label: `Applied Duty After Origin Audit (${ClearPortApp.money(waterfall.appliedDutyUsd)} · Saves ${ClearPortApp.money(waterfall.dutySavingsUsd)})`,
        pct: waterfall.appliedDutyUsd === 0 ? 4 : Math.min(100, Math.max(6, waterfall.appliedRatePct * 3.5)),
        tone: originEval.qualifiesPreferential ? "bar-fill-good" : "bar-fill-warn",
      },
    ];

    for (const b of bars) {
      const row = this.doc.createElement("div");
      row.setAttribute("class", "bar-row");
      const caption = this.doc.createElement("div");
      caption.setAttribute("class", "bar-caption");
      caption.textContent = b.label;
      const track = this.doc.createElement("div");
      track.setAttribute("class", "bar-track");
      const fill = this.doc.createElement("div");
      fill.setAttribute("class", `bar-fill ${b.tone}`);
      fill.setAttribute("style", `width: ${b.pct}%`);
      track.append(fill);
      row.append(caption, track);
      wrap.append(row);
    }
    box.replaceChildren(wrap);
  }

  renderDossierLedger() {
    const container = this.doc.getElementById("sealed-dossiers-list");
    if (!this.sealedDossiers.length) {
      const empty = this.doc.createElement("p");
      empty.setAttribute("class", "muted-line");
      empty.textContent = "No Certificate-of-Origin dossiers sealed in this session yet.";
      container.replaceChildren(empty);
      return;
    }
    const cards = [];
    for (const d of [...this.sealedDossiers].reverse()) {
      const summary = this.publicDossierSummary(d);
      const card = this.doc.createElement("div");
      card.setAttribute("class", "dossier-card");
      const title = this.doc.createElement("strong");
      title.textContent = `${summary.dossierId} · ${summary.sku} (HS ${summary.hs6}) · ${summary.integrityStatus}`;
      const meta = this.doc.createElement("p");
      meta.textContent = `Declarant: ${summary.declarantName} (${summary.declarantRole}) · RVC ${summary.buildDownRvcPct}% · Applied Duty ${ClearPortApp.money(summary.appliedDutyUsd)} (Saved ${ClearPortApp.money(summary.dutySavingsUsd)})`;
      const hashLine = this.doc.createElement("code");
      hashLine.textContent = `SHA-256: ${summary.payloadSha256} | Prev: ${summary.prevChainSha256.slice(0, 16)}… | ECDSA-P256: ${summary.ecdsaSignatureHexShort}`;
      card.append(title, meta, hashLine);
      cards.push(card);
    }
    container.replaceChildren(...cards);
  }

  renderVerificationBanner(verified, dossierId) {
    if (!this.doc?.getElementById) return;
    const banner = this.doc.getElementById("crypto-verify-status");
    banner.textContent = verified
      ? `ECDSA P-256 + SHA-256 VERIFIED: ${dossierId} matches exact signed payload (0 bytes altered).`
      : `TAMPER DETECTED: ${dossierId} failed ECDSA P-256 signature verification after 1-byte HS code mutation!`;
    banner.setAttribute("data-verified", verified ? "true" : "false");
  }

  renderEgressLog() {
    if (!this.doc?.getElementById) return;
    const el = this.doc.getElementById("egress-firewall-status");
    if (!this.egressAuditLog.length) return;
    const latest = this.egressAuditLog[0];
    el.textContent = latest.allowed
      ? `Last peer request to ${latest.peerOrigin} (${latest.charLength}/140 chars) passed PII & Supplier Firewall: "${latest.preview}"`
      : `BLOCKED peer request to ${latest.peerOrigin}: ${latest.reasons.join("; ")}`;
  }

  populateSelectOptions() {
    if (!this.doc?.getElementById) return;
    const presetSelect = this.doc.getElementById("preset-select");
    if (presetSelect.children.length === 0) {
      for (const p of ClearPortData.PRESETS) {
        const opt = this.doc.createElement("option");
        opt.value = p.id;
        opt.textContent = `${p.title} (HS ${p.hs6})`;
        presetSelect.append(opt);
      }
    }
    const corridorSelect = this.doc.getElementById("corridor-select");
    if (corridorSelect.children.length === 0) {
      for (const c of Object.values(ClearPortData.CORRIDORS)) {
        const opt = this.doc.createElement("option");
        opt.value = c.id;
        opt.textContent = c.label;
        corridorSelect.append(opt);
      }
    }
    const compSelect = this.doc.getElementById("component-select");
    if (compSelect.children.length === 0) {
      for (const item of ClearPortData.ADDABLE_COMPONENTS) {
        const opt = this.doc.createElement("option");
        opt.value = item.id;
        opt.textContent = `${item.name} (${item.originCountry}, HS ${item.hs6}, $${item.unitCostUsd})`;
        compSelect.append(opt);
      }
    }
  }

  init() {
    this.populateSelectOptions();
    this.bindControls();
    this.render();
    return this;
  }
}

if (typeof document !== "undefined") {
  ClearPortApp.page = new ClearPortApp(document).init();
}
