// Pure deterministic data and calculation engine for ClearPort Customs Desk.
// Safe to import in browser modules, hidden bridge frames, and Node unit tests
// (performs zero top-level DOM access).

export class ClearPortData {
  static PEER_SITE_URL = "https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev/";
  static PEER_NETWORK_URL = "https://tariffbeacon-rules-peer.pinnaclefi-app.workers.dev/tariff_beacon";

  static CORRIDORS = {
    "MX-US-USMCA": {
      id: "MX-US-USMCA",
      label: "Mexico → United States (USMCA)",
      exportCountry: "MX",
      importCountry: "US",
      agreement: "USMCA",
      originCountries: ["MX", "US", "CA"],
      rvcBuildDownMinPct: 60,
      rvcNetCostMinPct: 50,
      deMinimisMaxNonOrigPct: 10,
      mpfRate: 0.003464,
      mpfMinUsd: 31.67,
      mpfMaxUsd: 614.35,
      hmfRate: 0.00125,
      importVatPct: 0,
    },
    "GB-EU-TCA": {
      id: "GB-EU-TCA",
      label: "United Kingdom → European Union (EU-UK TCA)",
      exportCountry: "GB",
      importCountry: "DE",
      agreement: "EU-UK-TCA",
      originCountries: ["GB", "DE", "FR", "IT", "NL", "ES"],
      rvcBuildDownMinPct: 55,
      rvcNetCostMinPct: 45,
      deMinimisMaxNonOrigPct: 10,
      mpfRate: 0,
      mpfMinUsd: 45,
      mpfMaxUsd: 45,
      hmfRate: 0,
      importVatPct: 19,
    },
    "JP-GB-CPTPP": {
      id: "JP-GB-CPTPP",
      label: "Japan → United Kingdom (CPTPP)",
      exportCountry: "JP",
      importCountry: "GB",
      agreement: "CPTPP",
      originCountries: ["JP", "GB", "CA", "MX", "AU", "SG", "VN", "MY"],
      rvcBuildDownMinPct: 45,
      rvcNetCostMinPct: 35,
      deMinimisMaxNonOrigPct: 10,
      mpfRate: 0,
      mpfMinUsd: 38,
      mpfMaxUsd: 38,
      hmfRate: 0,
      importVatPct: 20,
    },
    "QA-EU-MFN": {
      id: "QA-EU-MFN",
      label: "Qatar → European Union (WTO MFN — No Bilateral FTA)",
      exportCountry: "QA",
      importCountry: "NL",
      agreement: "WTO-MFN",
      originCountries: ["QA"],
      rvcBuildDownMinPct: 100,
      rvcNetCostMinPct: 100,
      deMinimisMaxNonOrigPct: 0,
      mpfRate: 0,
      mpfMinUsd: 52,
      mpfMaxUsd: 52,
      hmfRate: 0,
      importVatPct: 21,
    },
  };

  static PRESETS = [
    {
      id: "espresso-pro-mx-us",
      title: "Monterrey Dual-Boiler Espresso Machine",
      sku: "CP-ESP-8516",
      hs6: "8516.71",
      corridorId: "MX-US-USMCA",
      unitFobUsd: 680,
      unitNetCostUsd: 560,
      shipmentUnits: 50,
      freightInsuranceUsd: 1150,
      mfnEffectiveRatePct: 18.7,
      preferentialRatePct: 0,
      requiresHeadingShift: false,
      confidentialVault: {
        exporterLegalNote: "Confidential FOB Margin $120/unit — Browser Vault Only",
        supplierContacts: [
          "Fundicion Regia S.A. (Monterrey, INV-8841)",
          "Shenzhen FlowTech Pumps Ltd. (INV-2094)",
          "Officine Brera Milano S.r.l. (INV-5510)",
        ],
      },
      components: [
        {
          id: "mx-boiler-chassis",
          name: "316L Stainless Dual-Boiler Chassis",
          originCountry: "MX",
          hs6: "7326.90",
          unitCostUsd: 175,
          quantity: 1,
        },
        {
          id: "us-pid-controller",
          name: "PID Thermal Control PCB Assembly",
          originCountry: "US",
          hs6: "8537.10",
          unitCostUsd: 115,
          quantity: 1,
        },
        {
          id: "mx-assembly-labor",
          name: "Monterrey Final Assembly & Pressure Calibration",
          originCountry: "MX",
          hs6: "8516.90",
          unitCostUsd: 94,
          quantity: 1,
        },
        {
          id: "cn-rotary-pump",
          name: "Brass Vane Rotary Espresso Pump",
          originCountry: "CN",
          hs6: "8413.70",
          unitCostUsd: 92,
          quantity: 1,
        },
        {
          id: "it-grouphead-casting",
          name: "E61 Chrome-Plated Brass Grouphead",
          originCountry: "IT",
          hs6: "8516.90",
          unitCostUsd: 84,
          quantity: 1,
        },
      ],
    },
    {
      id: "ebike-pack-uk-eu",
      title: "Bristol 48V Carbon E-Bike Battery Pack",
      sku: "CP-BAT-8507",
      hs6: "8507.60",
      corridorId: "GB-EU-TCA",
      unitFobUsd: 420,
      unitNetCostUsd: 355,
      shipmentUnits: 80,
      freightInsuranceUsd: 980,
      mfnEffectiveRatePct: 8.7,
      preferentialRatePct: 0,
      requiresHeadingShift: false,
      confidentialVault: {
        exporterLegalNote: "Confidential OEM Tier-1 Cell Contract — Browser Vault Only",
        supplierContacts: [
          "Severn Composite Enclosures Ltd. (Bristol, INV-3190)",
          "Ningbo VoltCore Cells Co. (INV-7732)",
        ],
      },
      components: [
        {
          id: "gb-carbon-housing",
          name: "Molded Carbon-Kevlar IP67 Battery Case",
          originCountry: "GB",
          hs6: "3926.90",
          unitCostUsd: 88,
          quantity: 1,
        },
        {
          id: "de-canbus-harness",
          name: "Waterproof CAN-Bus Telemetry Harness",
          originCountry: "DE",
          hs6: "8544.42",
          unitCostUsd: 44,
          quantity: 1,
        },
        {
          id: "gb-pack-welding",
          name: "Bristol Laser Tab Welding & Cycle QC",
          originCountry: "GB",
          hs6: "8507.90",
          unitCostUsd: 56,
          quantity: 1,
        },
        {
          id: "cn-nmc-cell-array",
          name: "21700 NMC Lithium-Ion Cell Array",
          originCountry: "CN",
          hs6: "8507.60",
          unitCostUsd: 202,
          quantity: 1,
        },
      ],
    },
    {
      id: "oximeter-jp-uk",
      title: "Osaka Clinical Optical Pulse Oximeter",
      sku: "CP-MED-9018",
      hs6: "9018.19",
      corridorId: "JP-GB-CPTPP",
      unitFobUsd: 240,
      unitNetCostUsd: 195,
      shipmentUnits: 120,
      freightInsuranceUsd: 640,
      mfnEffectiveRatePct: 4.5,
      preferentialRatePct: 0,
      requiresHeadingShift: false,
      confidentialVault: {
        exporterLegalNote: "Confidential Hospital Distributor Pricing — Browser Vault Only",
        supplierContacts: ["Kansai OptoSensors KK (Osaka, INV-1102)"],
      },
      components: [
        {
          id: "jp-dsp-module",
          name: "Osaka Low-Noise Optical DSP Board",
          originCountry: "JP",
          hs6: "8542.31",
          unitCostUsd: 86,
          quantity: 1,
        },
        {
          id: "sg-oled-display",
          name: "High-Contrast Medical OLED Display",
          originCountry: "SG",
          hs6: "8524.12",
          unitCostUsd: 38,
          quantity: 1,
        },
        {
          id: "tw-silicone-probe",
          name: "Biocompatible Finger Clip & Cable",
          originCountry: "TW",
          hs6: "9018.90",
          unitCostUsd: 46,
          quantity: 1,
        },
      ],
    },
    {
      id: "desal-valve-qa-eu",
      title: "Doha Duplex-Steel Desalination Valve",
      sku: "CP-VAL-8481",
      hs6: "8481.80",
      corridorId: "QA-EU-MFN",
      unitFobUsd: 1150,
      unitNetCostUsd: 940,
      shipmentUnits: 24,
      freightInsuranceUsd: 1420,
      mfnEffectiveRatePct: 2.2,
      preferentialRatePct: 2.2,
      requiresHeadingShift: false,
      confidentialVault: {
        exporterLegalNote: "Ras Laffan Industrial Alloy Lot — Browser Vault Only",
        supplierContacts: ["Gulf Duplex Precision W.L.L. (Doha, INV-6044)"],
      },
      components: [
        {
          id: "qa-duplex-body",
          name: "Super-Duplex UNS S32750 Machined Valve Body",
          originCountry: "QA",
          hs6: "8481.90",
          unitCostUsd: 640,
          quantity: 1,
        },
        {
          id: "de-ptfe-seat-kit",
          name: "High-Pressure PTFE Stem Seal Kit",
          originCountry: "DE",
          hs6: "3926.90",
          unitCostUsd: 145,
          quantity: 1,
        },
      ],
    },
  ];

  static ADDABLE_COMPONENTS = [
    {
      id: "mx-copper-manifold",
      name: "Monterrey Braided Copper Steam Manifold",
      originCountry: "MX",
      hs6: "7419.80",
      unitCostUsd: 48,
    },
    {
      id: "uk-smart-bms-board",
      name: "Bristol ISO-13849 Smart BMS & Localization Kit",
      originCountry: "GB",
      hs6: "8537.10",
      unitCostUsd: 54,
    },
    {
      id: "cn-lithium-cell-brick",
      name: "Imported Auxiliary Cell Sub-Module (Non-Originating)",
      originCountry: "CN",
      hs6: "8507.60",
      unitCostUsd: 76,
    },
    {
      id: "it-precision-grinder-burr",
      name: "Milan Hardened Steel Conical Burr Set",
      originCountry: "IT",
      hs6: "8516.90",
      unitCostUsd: 68,
    },
    {
      id: "jp-photodiode-array",
      name: "Kyoto Dual-Wavelength Photodiode Sensor",
      originCountry: "JP",
      hs6: "8541.49",
      unitCostUsd: 42,
    },
    {
      id: "us-forged-actuator",
      name: "Houston Pneumatic Valve Actuator",
      originCountry: "US",
      hs6: "8481.90",
      unitCostUsd: 95,
    },
  ];

  static presetIds() {
    return ClearPortData.PRESETS.map((p) => p.id);
  }

  static corridorIds() {
    return Object.keys(ClearPortData.CORRIDORS);
  }

  static addableComponentIds() {
    return ClearPortData.ADDABLE_COMPONENTS.map((c) => c.id);
  }

  static findPreset(id) {
    return ClearPortData.PRESETS.find((p) => p.id === id) || null;
  }

  static findAddableComponent(id) {
    return ClearPortData.ADDABLE_COMPONENTS.find((c) => c.id === id) || null;
  }

  static round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  /**
   * Compute Regional Value Content (Build-Down & Net-Cost), Tariff Shift (CTH),
   * and FTA preferential duty qualification deterministically in plain JS.
   */
  static evaluateOrigin(product, corridor) {
    const originSet = new Set(corridor.originCountries);
    const productHeading4 = String(product.hs6).replace(".", "").slice(0, 4);

    let vomPerUnit = 0;
    let vnmPerUnit = 0;
    const nonOrigSameHeading = [];

    for (const comp of product.components) {
      const lineTotal = ClearPortData.round2(comp.unitCostUsd * comp.quantity);
      const isOriginating = originSet.has(comp.originCountry);
      if (isOriginating) {
        vomPerUnit = ClearPortData.round2(vomPerUnit + lineTotal);
      } else {
        vnmPerUnit = ClearPortData.round2(vnmPerUnit + lineTotal);
        const compHeading4 = String(comp.hs6).replace(".", "").slice(0, 4);
        if (compHeading4 === productHeading4) {
          nonOrigSameHeading.push(`${comp.name} (${comp.originCountry}, HS ${comp.hs6})`);
        }
      }
    }

    const addedOrigValue = ClearPortData.round2(vomPerUnit - ClearPortData.baselineVom(product, originSet));
    const adjustedUnitFob = ClearPortData.round2(Math.max(product.unitFobUsd + Math.max(0, addedOrigValue), vomPerUnit + vnmPerUnit));
    const adjustedNetCost = ClearPortData.round2(Math.max(product.unitNetCostUsd + Math.max(0, addedOrigValue), vomPerUnit + vnmPerUnit));

    const buildDownRvcPct = adjustedUnitFob > 0
      ? ClearPortData.round2(((adjustedUnitFob - vnmPerUnit) / adjustedUnitFob) * 100)
      : 0;
    const netCostRvcPct = adjustedNetCost > 0
      ? ClearPortData.round2(((adjustedNetCost - vnmPerUnit) / adjustedNetCost) * 100)
      : 0;
    const nonOrigSharePct = adjustedUnitFob > 0
      ? ClearPortData.round2((vnmPerUnit / adjustedUnitFob) * 100)
      : 0;

    const cthHeadingShiftPass = nonOrigSameHeading.length === 0;
    const deMinimisPass = corridor.deMinimisMaxNonOrigPct > 0 && nonOrigSharePct <= corridor.deMinimisMaxNonOrigPct;
    const hasPreferentialFta = corridor.agreement !== "WTO-MFN";

    const buildDownPass = hasPreferentialFta && buildDownRvcPct >= corridor.rvcBuildDownMinPct;
    const netCostPass = hasPreferentialFta && netCostRvcPct >= corridor.rvcNetCostMinPct;
    const headingGateOk = !product.requiresHeadingShift || cthHeadingShiftPass || deMinimisPass;

    const qualifiesPreferential = hasPreferentialFta && headingGateOk && (buildDownPass || netCostPass || deMinimisPass);

    let qualificationBasis = "WTO MFN Tariff Applies (No active bilateral FTA on this corridor)";
    if (hasPreferentialFta) {
      if (qualifiesPreferential) {
        if (buildDownPass) {
          qualificationBasis = `Qualifies under ${corridor.agreement} Build-Down RVC (${buildDownRvcPct}% >= ${corridor.rvcBuildDownMinPct}% threshold)`;
        } else if (netCostPass) {
          qualificationBasis = `Qualifies under ${corridor.agreement} Net-Cost RVC (${netCostRvcPct}% >= ${corridor.rvcNetCostMinPct}% threshold)`;
        } else {
          qualificationBasis = `Qualifies under ${corridor.agreement} De-Minimis Tolerance (${nonOrigSharePct}% <= ${corridor.deMinimisMaxNonOrigPct}%)`;
        }
      } else {
        const neededUnitOrigUsd = ClearPortData.round2(
          Math.max(0, (vnmPerUnit / (1 - corridor.rvcBuildDownMinPct / 100)) - adjustedUnitFob)
        );
        qualificationBasis = `Does NOT qualify under ${corridor.agreement}: Build-Down RVC is ${buildDownRvcPct}% (needs ${corridor.rvcBuildDownMinPct}%) and Net-Cost RVC is ${netCostRvcPct}% (needs ${corridor.rvcNetCostMinPct}%). Add ~$${neededUnitOrigUsd}/unit of ${corridor.originCountries.slice(0, 2).join("/")} originating content or replace non-originating inputs.`;
      }
    }

    return {
      agreement: corridor.agreement,
      adjustedUnitFobUsd: adjustedUnitFob,
      adjustedUnitNetCostUsd: adjustedNetCost,
      vomPerUnitUsd: vomPerUnit,
      vnmPerUnitUsd: vnmPerUnit,
      buildDownRvcPct,
      netCostRvcPct,
      requiredBuildDownPct: corridor.rvcBuildDownMinPct,
      requiredNetCostPct: corridor.rvcNetCostMinPct,
      cthHeadingShiftPass,
      nonOrigSameHeading,
      deMinimisPass,
      qualifiesPreferential,
      qualificationBasis,
    };
  }

  static baselineVom(product, originSet) {
    const preset = ClearPortData.findPreset(product.presetId);
    if (!preset) return 0;
    let sum = 0;
    for (const c of preset.components) {
      if (originSet.has(c.originCountry)) {
        sum = ClearPortData.round2(sum + c.unitCostUsd * c.quantity);
      }
    }
    return sum;
  }

  /**
   * Compute full shipment landed-cost duty waterfall (MFN vs Preferential FTA).
   */
  static calculateWaterfall(product, corridor, originEval) {
    const fobShipmentUsd = ClearPortData.round2(originEval.adjustedUnitFobUsd * product.shipmentUnits);
    const cifCustomsValueUsd = ClearPortData.round2(fobShipmentUsd + product.freightInsuranceUsd);

    const mfnDutyUsd = ClearPortData.round2(cifCustomsValueUsd * (product.mfnEffectiveRatePct / 100));
    const prefDutyUsd = ClearPortData.round2(cifCustomsValueUsd * (product.preferentialRatePct / 100));
    const appliedRatePct = originEval.qualifiesPreferential ? product.preferentialRatePct : product.mfnEffectiveRatePct;
    const appliedDutyUsd = originEval.qualifiesPreferential ? prefDutyUsd : mfnDutyUsd;
    const dutySavingsUsd = ClearPortData.round2(Math.max(0, mfnDutyUsd - appliedDutyUsd));

    let customsFeesUsd = 0;
    if (corridor.mpfRate > 0) {
      const rawMpf = cifCustomsValueUsd * corridor.mpfRate;
      const clampedMpf = Math.min(corridor.mpfMaxUsd, Math.max(corridor.mpfMinUsd, rawMpf));
      const hmf = cifCustomsValueUsd * corridor.hmfRate;
      customsFeesUsd = ClearPortData.round2(clampedMpf + hmf);
    } else {
      customsFeesUsd = ClearPortData.round2(corridor.mpfMinUsd);
    }

    const importVatDeferrableUsd = ClearPortData.round2(
      (cifCustomsValueUsd + appliedDutyUsd + customsFeesUsd) * (corridor.importVatPct / 100)
    );
    const totalLandedExVatUsd = ClearPortData.round2(cifCustomsValueUsd + appliedDutyUsd + customsFeesUsd);

    return {
      shipmentUnits: product.shipmentUnits,
      fobShipmentUsd,
      freightInsuranceUsd: product.freightInsuranceUsd,
      cifCustomsValueUsd,
      mfnEffectiveRatePct: product.mfnEffectiveRatePct,
      preferentialRatePct: product.preferentialRatePct,
      appliedRatePct,
      mfnDutyUsd,
      appliedDutyUsd,
      dutySavingsUsd,
      customsFeesUsd,
      importVatDeferrableUsd,
      totalLandedExVatUsd,
    };
  }

  /**
   * Pure public simulation helper exposed via ClearPort's cross-origin read bridge and /mcp.
   */
  static simulatePublicWaterfall({ hs6 = "8516.71", corridorId = "MX-US-USMCA", cifValueUsd = 35150, mfnRatePct = 18.7, buildDownRvcPct = 74.12 } = {}) {
    const corridor = ClearPortData.CORRIDORS[corridorId] || ClearPortData.CORRIDORS["MX-US-USMCA"];
    const hasFta = corridor.agreement !== "WTO-MFN";
    const qualifies = hasFta && Number(buildDownRvcPct) >= corridor.rvcBuildDownMinPct;
    const mfnDutyUsd = ClearPortData.round2(Number(cifValueUsd) * (Number(mfnRatePct) / 100));
    const appliedDutyUsd = qualifies ? 0 : mfnDutyUsd;
    const customsFeesUsd = corridor.mpfRate > 0
      ? ClearPortData.round2(
          Math.min(corridor.mpfMaxUsd, Math.max(corridor.mpfMinUsd, Number(cifValueUsd) * corridor.mpfRate))
          + Number(cifValueUsd) * corridor.hmfRate
        )
      : corridor.mpfMinUsd;
    return {
      ok: true,
      hs6: String(hs6),
      corridorId: corridor.id,
      agreement: corridor.agreement,
      cifValueUsd: ClearPortData.round2(cifValueUsd),
      buildDownRvcPct: ClearPortData.round2(buildDownRvcPct),
      requiredBuildDownPct: corridor.rvcBuildDownMinPct,
      qualifiesPreferential: qualifies,
      mfnDutyUsd,
      appliedDutyUsd,
      dutySavingsUsd: ClearPortData.round2(mfnDutyUsd - appliedDutyUsd),
      customsFeesUsd,
      totalLandedExVatUsd: ClearPortData.round2(Number(cifValueUsd) + appliedDutyUsd + customsFeesUsd),
    };
  }

  /**
   * Scan outgoing peer-network query strings to ensure confidential BOM supplier names,
   * commercial invoice IDs, emails, phone numbers, and PINs never leave the browser.
   */
  static inspectPeerEgress(requestText, confidentialSuppliers = []) {
    const text = String(requestText || "");
    const blockedReasons = [];
    if (/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.test(text)) {
      blockedReasons.push("email address detected in outgoing peer request");
    }
    if (/\bINV-\d{3,6}\b/i.test(text) || /\bPIN-\d{4}\b/i.test(text)) {
      blockedReasons.push("confidential invoice or release PIN detected in outgoing peer request");
    }
    for (const supplier of confidentialSuppliers) {
      const token = String(supplier).split("(")[0].trim();
      if (token.length >= 6 && text.toLowerCase().includes(token.toLowerCase())) {
        blockedReasons.push(`confidential supplier name "${token}" detected in outgoing peer request`);
      }
    }
    return {
      allowed: blockedReasons.length === 0,
      blockedReasons,
      charLength: text.length,
      withinConsentPreviewLimit: text.length <= 140,
    };
  }
}
