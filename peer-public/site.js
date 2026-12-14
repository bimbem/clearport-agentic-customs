// Mounts the Neuro SAN browser runtime inside TariffBeacon Rules Authority (second origin).

import { TariffBeaconApp } from "./js/tariffbeacon-app.js";

export class AssistantMount {
  static GREETING =
    "I can look up statutory HS 6-digit MFN and Section 301 tariffs, quote verbatim USMCA, EU-UK TCA, and CPTPP Rules-of-Origin thresholds, ask ClearPort Customs Desk across origins to simulate a CIF landed-duty waterfall after your consent, or reserve an Advance Tariff Ruling docket.";

  static DIALOGS = {
    register_ruling_request: {
      title: "Reserve this Advance Tariff Ruling docket?",
      sentence:
        "We will record an official Advance Tariff Ruling pre-registration docket on TariffBeacon for the heading and ruling office below.",
      confirm: "Reserve ruling docket",
      decline: "Do not reserve",
    },
  };

  static async start() {
    const status = document.querySelector("#assistant-status");
    const siteBase = new URL("./", import.meta.url).href;
    try {
      const { boot } = await import("./runtime-bundle.js").catch(() => import("./runtime/index.js"));
      const booted = await boot("#agent-app", {
        originUrl: siteBase,
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", siteBase).href,
      });
      AssistantMount.engine = booted.engine;
      AssistantMount.defaultReview = booted.engine.onActionConfirm;
      booted.engine.onActionConfirm = AssistantMount.review;
      AssistantMount.defaultConsent = booted.engine.onConsent;
      booted.engine.onConsent = AssistantMount.consent;
      const needsKey = AssistantMount.needsKey(booted.engine);
      status.textContent = needsKey
        ? "Assistant needs your AI provider key. Add it in AI model settings below."
        : "Assistant ready · zero-key site-funded router active (or switch to your own BYOK key below).";
      if (!needsKey) {
        AssistantMount.greet();
      }
      AssistantMount.bindQuickPrompts();
      return booted.engine;
    } catch (error) {
      status.textContent = "The assistant could not load. You can still use the schedule explorer directly.";
      console.error("Assistant startup failed", error);
      return null;
    }
  }

  static bindQuickPrompts() {
    if (typeof document.querySelectorAll !== "function") return;
    let buttons = [];
    try {
      buttons = document.querySelectorAll("[data-sample-query]");
    } catch {
      return;
    }
    for (const btn of buttons) {
      btn.addEventListener("click", () => {
        const q = btn.getAttribute("data-sample-query") || "";
        const input = document.querySelector("#ns-input");
        const sendBtn = document.querySelector("#ns-send");
        if (input && q) {
          input.value = q;
          input.dispatchEvent(new Event("input", { bubbles: true }));
          if (sendBtn && !sendBtn.disabled) {
            sendBtn.click();
          } else {
            input.focus();
          }
        }
      });
    }
  }

  static needsKey(engine) {
    return !engine.mockLLM
      && !engine.publisherFundedLLM
      && (!engine.byokKey || engine.byokKey === "demo");
  }

  static greet() {
    const first = document.querySelector("#ns-msgs .ns-msg.bot");
    if (first) {
      first.textContent = AssistantMount.GREETING;
    }
  }

  static async review(items) {
    let confirmed = false;
    const pageOrigin = new URL(document.URL).origin;
    if (items.length > 1) {
      for (const item of items) {
        if (item.origin === pageOrigin && Object.hasOwn(AssistantMount.DIALOGS, item.action)) {
          throw new Error(
            `Nothing ran. "${AssistantMount.DIALOGS[item.action].confirm}" needs its own confirmation, so ask the assistant to do that on its own.`
          );
        }
      }
    }
    const own = items.length === 1 && items[0].origin === pageOrigin;
    if (own && Object.hasOwn(AssistantMount.DIALOGS, items[0].action)) {
      const content = AssistantMount.dialogContent(items[0]);
      if (content.refusal) {
        throw new Error(content.refusal);
      }
      confirmed = await new Promise(AssistantMount.openDialog.bind(null, content));
    } else {
      confirmed = await AssistantMount.defaultReview(items);
    }
    AssistantMount.keepFocusInChat();
    return confirmed;
  }

  static async consent(info) {
    const answer = AssistantMount.defaultConsent(info);
    AssistantMount.focusConsentCard();
    const decision = await answer;
    AssistantMount.keepFocusInChat();
    return decision;
  }

  static focusConsentCard() {
    const cards = document.querySelectorAll("#ns-msgs .ns-consent");
    const card = cards[cards.length - 1];
    const title = card ? card.querySelector(".ns-consent-title") : null;
    if (!title) return;
    card.setAttribute("role", "group");
    card.setAttribute("aria-label", title.textContent);
    const active = document.activeElement;
    if (active && active !== document.body && !active.closest("#agent-app")) {
      return;
    }
    title.tabIndex = -1;
    title.focus();
  }

  static dialogContent(item) {
    let details = {};
    try {
      details = AssistantMount.reviewDetails(item.action, item.arguments) || {};
    } catch (error) {
      console.error("Could not add details to the confirmation dialog", error);
    }
    return {
      ...AssistantMount.DIALOGS[item.action],
      details,
      refusal: details.refusal,
      exact: `${item.action} on ${item.origin} (${item.effect})\n${JSON.stringify(item.arguments, null, 2)}`,
    };
  }

  static reviewDetails(action, args) {
    if (action === "register_ruling_request") {
      const check = TariffBeaconApp.page.checkRulingRegistration(args);
      if (!check.ok) {
        return { refusal: check.reason };
      }
      return {
        "HS Subheading": `HS ${check.request.hs6} — ${check.heading ? check.heading.title : ""}`,
        "Ruling Authority": check.request.rulingOffice,
        Applicant: `${check.details.companyName} (${check.details.contactEmail})`,
        "Filing Fee": "$0.00 (Statutory Pre-Registration)",
        Terms: "30-day review SLA; docket reference cannot be edited once issued.",
      };
    }
    return {};
  }

  static openDialog(content, resolve) {
    const dialog = document.createElement("dialog");
    dialog.className = "assistant-review";
    dialog.setAttribute("aria-labelledby", "assistant-review-title");
    const heading = document.createElement("h2");
    heading.id = "assistant-review-title";
    heading.textContent = content.title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const sentence = document.createElement("p");
    sentence.textContent = content.sentence;
    dialog.append(heading, sentence);
    const exact = document.createElement("details");
    const exactLabel = document.createElement("summary");
    exactLabel.textContent = "Technical details";
    const exactText = document.createElement("pre");
    exactText.textContent = content.exact;
    exact.append(exactLabel, exactText);
    const entries = Object.entries(content.details);
    if (entries.length) {
      const list = document.createElement("dl");
      for (const [label, value] of entries) {
        const term = document.createElement("dt");
        term.textContent = label;
        const description = document.createElement("dd");
        description.textContent = String(value);
        list.append(term, description);
      }
      dialog.append(list);
    } else {
      exact.open = true;
    }
    const confirmButton = document.createElement("button");
    confirmButton.textContent = content.confirm;
    confirmButton.addEventListener("click", dialog.close.bind(dialog, "confirm"));
    const declineButton = document.createElement("button");
    declineButton.className = "assistant-decline";
    declineButton.textContent = content.decline;
    declineButton.addEventListener("click", dialog.close.bind(dialog, "decline"));
    dialog.addEventListener("close", AssistantMount.finishDialog.bind(null, dialog, resolve));
    dialog.append(exact, confirmButton, declineButton);
    document.body.append(dialog);
    dialog.showModal();
  }

  static finishDialog(dialog, resolve) {
    dialog.remove();
    resolve(dialog.returnValue === "confirm");
  }

  static keepFocusInChat() {
    if (document.activeElement === document.body || document.activeElement === null) {
      document.querySelector("#ns-input")?.focus();
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
