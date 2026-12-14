// Cross-origin Advance Tariff Ruling booking window shared with ClearPort Customs Desk.
// Opens on TariffBeacon's own origin so the visitor enters companyName & contactEmail
// directly on TariffBeacon without passing PII through ClearPort's LLM!

import { AdvanceRulingStore, TariffBeaconData } from "../js/tariffbeacon-data.js";

export class WriteWindow {
  static CALLERS = [
    "https://clearport-customs-desk.pinnaclefi-app.workers.dev",
    "http://127.0.0.1:8788",
  ];

  static FIELDS = [
    {
      name: "companyName",
      label: "Importer / Exporter Organization Name",
      type: "text",
      autocomplete: "organization",
      maxLength: 80,
    },
    {
      name: "contactEmail",
      label: "Compliance Contact Email",
      type: "email",
      autocomplete: "email",
      maxLength: 120,
    },
  ];

  static SITE_NAME = "TariffBeacon Rules Authority";
  static CONFIRM_LABEL = "Reserve advance ruling docket";

  static definition() {
    return {
      name: "book_advance_ruling",
      description:
        "Reserve an Advance Tariff Ruling pre-registration docket in one call from an approved partner site. Call website_lookup_hs_schedule first and pass a valid hs6 and rulingOffice. A window opens on TariffBeacon's own origin where the visitor checks the terms and types their own organization name and email, so never ask for companyName or contactEmail in chat. Returns only the docket reference and summary.",
      effect: "irreversible",
      availability: "bridge",
      callerOrigins: WriteWindow.CALLERS,
      confirmsInWindow: true,
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["hs6", "rulingOffice"],
        properties: {
          hs6: {
            type: "string",
            enum: TariffBeaconData.hsCodes(),
            description: "6-digit HS subheading from website_lookup_hs_schedule.",
          },
          rulingOffice: {
            type: "string",
            enum: TariffBeaconData.rulingOffices(),
            description: "Customs ruling authority office.",
          },
        },
      },
      execute: WriteWindow.start,
    };
  }

  static start(args, context) {
    const store = new AdvanceRulingStore();
    const problem = store.problem(args);
    if (problem) {
      return {
        ok: false,
        reason: problem,
      };
    }
    const state = {
      store,
      request: args,
      caller: WriteWindow.hostOf(context?.callerOrigin),
      done: false,
    };
    return new Promise(WriteWindow.showForm.bind(null, state));
  }

  static showForm(state, resolve) {
    state.resolve = resolve;
    document.title = WriteWindow.SITE_NAME;
    WriteWindow.addStyles();
    const box = WriteWindow.element("main", "", "container");
    box.append(
      WriteWindow.intro(state),
      WriteWindow.summaryCard(state),
      WriteWindow.form(state, box)
    );
    document.body.append(WriteWindow.header(), box);
    state.form.elements[WriteWindow.FIELDS[0].name].focus();
  }

  static addStyles() {
    const sheet = document.createElement("link");
    sheet.rel = "stylesheet";
    sheet.href = new URL("../styles.css", import.meta.url).href;
    document.head.append(sheet);
  }

  static header() {
    const header = document.createElement("header");
    header.className = "topbar";
    header.append(WriteWindow.element("strong", WriteWindow.SITE_NAME));
    return header;
  }

  static intro(state) {
    const intro = WriteWindow.element("section", "", "card");
    intro.append(
      WriteWindow.element("h1", "Reserve Advance Tariff Ruling Docket"),
      WriteWindow.element(
        "p",
        `The assistant on ${state.caller} requested this statutory ruling slot. Enter your organization details directly on TariffBeacon. Only the docket reference returns to ${state.caller}'s chat — never your contact details.`
      )
    );
    return intro;
  }

  static summaryCard(state) {
    const card = WriteWindow.element("section", "", "card");
    card.setAttribute("aria-label", "What you are confirming");
    for (const line of state.store.summaryLines(state.request)) {
      card.append(WriteWindow.element("p", line));
    }
    return card;
  }

  static form(state, box) {
    const form = WriteWindow.element("form", "", "card");
    form.noValidate = true;
    state.form = form;
    state.messages = {};
    state.messages.request = WriteWindow.message("request");
    state.messages.request.setAttribute("role", "alert");
    const fieldset = document.createElement("fieldset");
    fieldset.append(WriteWindow.element("legend", "Applicant compliance contact"));
    for (const field of WriteWindow.FIELDS) {
      fieldset.append(WriteWindow.field(state, field));
    }
    const confirmButton = WriteWindow.element("button", WriteWindow.CONFIRM_LABEL, "btn-primary");
    confirmButton.type = "submit";
    const cancelButton = WriteWindow.element("button", "Cancel", "btn-outline");
    cancelButton.type = "button";
    const actions = WriteWindow.element("div", "", "inline-form");
    actions.append(confirmButton, cancelButton);
    form.append(state.messages.request, fieldset, actions);
    form.addEventListener("submit", WriteWindow.submit.bind(null, state, box));
    cancelButton.addEventListener("click", WriteWindow.cancel.bind(null, state, box));
    return form;
  }

  static field(state, field) {
    const id = `write-${field.name}`;
    const wrap = WriteWindow.element("div", "", "field-group");
    const label = WriteWindow.element("label", field.label);
    label.htmlFor = id;
    const input = document.createElement("input");
    input.id = id;
    input.name = field.name;
    input.type = field.type;
    input.autocomplete = field.autocomplete;
    input.maxLength = field.maxLength;
    input.required = true;
    state.messages[field.name] = WriteWindow.message(field.name);
    input.setAttribute("aria-describedby", state.messages[field.name].id);
    wrap.append(label, input, state.messages[field.name]);
    return wrap;
  }

  static submit(state, box, event) {
    event.preventDefault();
    if (state.done) return;
    const details = {};
    for (const field of WriteWindow.FIELDS) {
      details[field.name] = state.form.elements[field.name].value;
    }
    const errors = state.store.detailErrors(state.request, details);
    WriteWindow.showErrors(state, errors);
    if (Object.keys(errors).length > 0) return;
    const done = state.store.submit(state.request, details);
    state.done = true;
    box.replaceChildren(WriteWindow.confirmation(state, done));
    state.resolve(WriteWindow.result(done));
  }

  static showErrors(state, errors) {
    let first = null;
    for (const name of Object.keys(state.messages)) {
      const text = errors[name] || "";
      state.messages[name].textContent = text;
      state.messages[name].hidden = !text;
      const input = state.form.elements[name];
      if (input) {
        input.setAttribute("aria-invalid", text ? "true" : "false");
        if (text && !first) first = input;
      }
    }
    first?.focus();
  }

  static confirmation(state, done) {
    const box = WriteWindow.element("section", "", "card");
    box.append(
      WriteWindow.element("h2", "Advance Ruling Docket Reserved"),
      WriteWindow.element("p", `Docket Reference: ${done.reference}`),
      WriteWindow.element("p", `This window closes automatically. Only ${done.reference} returns to ${state.caller}.`)
    );
    return box;
  }

  static cancel(state, box) {
    if (state.done) return;
    state.done = true;
    const notice = WriteWindow.element("section", "", "card");
    notice.append(
      WriteWindow.element("h2", "Cancelled"),
      WriteWindow.element("p", `Nothing was docketed. Returning to ${state.caller}.`)
    );
    box.replaceChildren(notice);
    state.resolve({
      ok: false,
      reason: "The visitor cancelled in TariffBeacon's window. Nothing was docketed.",
    });
  }

  static result(done) {
    return {
      ok: true,
      reference: done.reference,
      summary: done.summary,
      note: "Done. The visitor entered contact details directly in TariffBeacon's window, which has closed.",
    };
  }

  static hostOf(origin) {
    try {
      return new URL(origin).host;
    } catch {
      return "partner site";
    }
  }

  static element(tag, text, className = "") {
    const el = document.createElement(tag);
    el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  static message(name) {
    const line = WriteWindow.element("p", "", "muted-line");
    line.id = `write-${name}-error`;
    line.hidden = true;
    return line;
  }
}
