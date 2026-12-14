// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/hocon.js
function parseHocon(text) {
  return new HoconParser(text).parseDocument();
}
var HoconParser = class {
  constructor(text) {
    this.s = text;
    this.i = 0;
    this.n = text.length;
  }
  error(msg) {
    const upto = this.s.slice(0, this.i);
    const line = upto.split("\n").length;
    const col = this.i - upto.lastIndexOf("\n");
    return new Error(`HOCON parse error at line ${line}:${col}: ${msg}`);
  }
  parseDocument() {
    this.skipTrivia();
    let value;
    if (this.peek() === "{") {
      value = this.parseObject();
    } else {
      value = this.parseObjectBody(
        /* braced */
        false
      );
    }
    this.skipTrivia();
    if (this.i < this.n) throw this.error(`unexpected trailing content '${this.peek()}'`);
    return value;
  }
  parseValue() {
    this.skipTrivia();
    const c = this.peek();
    if (c === "{") return this.parseObject();
    if (c === "[") return this.parseArray();
    if (c === '"') return this.parseStringValue();
    return this.parseUnquoted();
  }
  parseObject() {
    this.expect("{");
    const obj = this.parseObjectBody(true);
    return obj;
  }
  parseObjectBody(braced) {
    const obj = {};
    for (; ; ) {
      this.skipTrivia();
      const c = this.peek();
      if (c === null) {
        if (braced) throw this.error("unexpected end of input inside object");
        break;
      }
      if (c === "}") {
        if (!braced) throw this.error("unexpected '}'");
        this.i++;
        break;
      }
      let key;
      if (c === '"') key = this.parseQuotedString();
      else key = this.parseBareKey();
      this.skipTrivia();
      const sep = this.peek();
      let value;
      if (sep === ":" || sep === "=") {
        this.i++;
        value = this.parseValue();
      } else if (sep === "{") {
        value = this.parseObject();
      } else {
        throw this.error(`expected ':' or '=' after key '${key}'`);
      }
      if (Object.prototype.hasOwnProperty.call(obj, key) && isPlainObject(obj[key]) && isPlainObject(value)) {
        obj[key] = deepMerge(obj[key], value);
      } else {
        obj[key] = value;
      }
      this.skipSeparators();
    }
    return obj;
  }
  parseArray() {
    this.expect("[");
    const arr = [];
    for (; ; ) {
      this.skipTrivia();
      const c = this.peek();
      if (c === null) throw this.error("unexpected end of input inside array");
      if (c === "}") throw this.error("unexpected '}' inside array; is a ']' missing?");
      if (c === "]") {
        this.i++;
        break;
      }
      arr.push(this.parseValue());
      this.skipSeparators();
    }
    return arr;
  }
  parseStringValue() {
    if (this.s.startsWith('"""', this.i)) return this.parseTripleQuoted();
    return this.parseQuotedString();
  }
  parseTripleQuoted() {
    this.i += 3;
    const end = this.s.indexOf('"""', this.i);
    if (end < 0) throw this.error("unterminated triple-quoted string");
    const str = this.s.slice(this.i, end);
    this.i = end + 3;
    return str;
  }
  parseQuotedString() {
    if (this.s.startsWith('"""', this.i)) return this.parseTripleQuoted();
    this.expect('"');
    let out = "";
    for (; ; ) {
      const c = this.s[this.i];
      if (c === void 0) throw this.error("unterminated string");
      if (c === '"') {
        this.i++;
        break;
      }
      if (c === "\\") {
        const e = this.s[this.i + 1];
        const map = { n: "\n", t: "	", r: "\r", '"': '"', "\\": "\\", "/": "/" };
        if (e === "u") {
          out += String.fromCharCode(parseInt(this.s.slice(this.i + 2, this.i + 6), 16));
          this.i += 6;
        } else if (e in map) {
          out += map[e];
          this.i += 2;
        } else {
          out += e;
          this.i += 2;
        }
      } else {
        out += c;
        this.i++;
      }
    }
    return out;
  }
  parseBareKey() {
    const start = this.i;
    while (this.i < this.n && !/[\s:={}]/.test(this.s[this.i])) this.i++;
    if (this.i === start) throw this.error("expected a key");
    return this.s.slice(start, this.i);
  }
  parseUnquoted() {
    const start = this.i;
    while (this.i < this.n) {
      const c = this.s[this.i];
      if (c === "\n" || c === "," || c === "}" || c === "]") break;
      if (c === "/" && (this.s[this.i + 1] === "/" || this.s[this.i + 1] === "*")) break;
      if (c === "#") break;
      this.i++;
    }
    const raw = this.s.slice(start, this.i).trim();
    return coerceScalar(raw);
  }
  // --- trivia handling -------------------------------------------------------
  skipTrivia() {
    for (; ; ) {
      const c = this.s[this.i];
      if (c === void 0) return;
      if (c === " " || c === "	" || c === "\r" || c === "\n") {
        this.i++;
        continue;
      }
      if (c === "#" || c === "/" && this.s[this.i + 1] === "/") {
        const nl = this.s.indexOf("\n", this.i);
        this.i = nl < 0 ? this.n : nl;
        continue;
      }
      if (c === "/" && this.s[this.i + 1] === "*") {
        const end = this.s.indexOf("*/", this.i + 2);
        this.i = end < 0 ? this.n : end + 2;
        continue;
      }
      return;
    }
  }
  // separators between members: commas and/or newlines, plus comments
  skipSeparators() {
    for (; ; ) {
      const c = this.s[this.i];
      if (c === " " || c === "	" || c === "\r" || c === "\n" || c === ",") {
        this.i++;
        continue;
      }
      if (c === "#" || c === "/" && (this.s[this.i + 1] === "/" || this.s[this.i + 1] === "*")) {
        this.skipTrivia();
        continue;
      }
      return;
    }
  }
  peek() {
    return this.i < this.n ? this.s[this.i] : null;
  }
  expect(ch) {
    if (this.s[this.i] !== ch) throw this.error(`expected '${ch}'`);
    this.i++;
  }
};
function coerceScalar(raw) {
  if (raw === "true") return true;
  if (raw === "false") return false;
  if (raw === "null") return null;
  if (raw !== "" && !Number.isNaN(Number(raw)) && /^[-+0-9.eE]+$/.test(raw)) {
    return Number(raw);
  }
  return raw;
}
function isPlainObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function deepMerge(a, b) {
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) {
    if (isPlainObject(out[k]) && isPlainObject(v)) out[k] = deepMerge(out[k], v);
    else out[k] = v;
  }
  return out;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/model.js
var MOCK_MODEL_NAME = "mock-1";
var MODELS_PREFIX = /^models\//;
function normalizeModelName(value) {
  let model = String(value ?? "").trim();
  while (model.length >= 2) {
    const first = model[0];
    const last = model[model.length - 1];
    if (!(first === '"' && last === '"' || first === "'" && last === "'")) break;
    model = model.slice(1, -1).trim();
  }
  return model;
}
function isPlaceholderModel(model) {
  const name = normalizeModelName(model);
  return !name || name === MOCK_MODEL_NAME;
}
function isPublishedModel(model, availableModels) {
  const wanted = normalizeModelName(model);
  for (const available of availableModels || []) {
    const name = String(available);
    if (name === wanted || name.replace(MODELS_PREFIX, "") === wanted) return true;
  }
  return false;
}
function fallbackModel(networkModel) {
  return networkModel || MOCK_MODEL_NAME;
}
function effectiveModel(override, agentModel2, networkModel) {
  return override || agentModel2 || fallbackModel(networkModel);
}
function assertModelForRouter(model, mock, routerHost) {
  if (mock || !isPlaceholderModel(model)) return;
  throw new Error(`A model is required for ${routerHost || "the configured provider"}. Open \u2699 AI model settings, enter a model your provider supports in the Model field, then select Save and start.`);
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/generated/graph.gen.mjs
var _get = (o, k, d) => o != null && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : d !== void 0 ? d : null;
var _contains = (needle, hay) => typeof hay === "string" ? hay.includes(needle) : Array.isArray(hay) ? hay.includes(needle) : hay && typeof hay === "object" ? Object.prototype.hasOwnProperty.call(hay, needle) : false;
function is_external_agent(ref) {
  return ref.startsWith("http://") || ref.startsWith("https://") || ref.startsWith("/");
}
function is_mcp_ref(ref) {
  if (!ref.startsWith("http://") && !ref.startsWith("https://")) {
    return false;
  }
  let lowered = ref.toLowerCase();
  return _contains("/mcp/", lowered) || lowered.endsWith("/mcp") || _contains("//mcp.", lowered) || _contains(".mcp.", lowered);
}
function find_front_man(config) {
  let tools = _get(config, "tools");
  if (tools === null) {
    return null;
  }
  for (const agent of tools) {
    let has_instructions = _get(agent, "instructions");
    if (has_instructions && !_get(agent, "class") && !_get(agent, "toolbox")) {
      return _get(agent, "name");
    }
  }
  if (tools.length > 0) {
    return _get(tools[0], "name");
  }
  return null;
}
function agent_names(config) {
  let names = [];
  let tools = _get(config, "tools");
  if (tools === null) {
    return names;
  }
  for (const agent of tools) {
    let name = _get(agent, "name");
    if (name !== null) {
      names.push(name);
    }
  }
  return names;
}
function classify_tool(config, ref) {
  if (!(typeof ref === "string") || is_mcp_ref(ref)) {
    return "mcp";
  }
  let names = agent_names(config);
  if (is_external_agent(ref) && !_contains(ref, names)) {
    return "remote";
  }
  let spec = _spec_for(config, ref);
  if (spec === null) {
    return "missing";
  }
  if (_get(spec, "class")) {
    return "coded";
  }
  if (_get(spec, "toolbox")) {
    return "toolbox";
  }
  return "agent";
}
function _spec_for(config, name) {
  let tools = _get(config, "tools");
  if (tools === null) {
    return null;
  }
  for (const agent of tools) {
    if (_get(agent, "name") === name) {
      return agent;
    }
  }
  return null;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/generated/validation.gen.mjs
var _get2 = (o, k, d) => o != null && Object.prototype.hasOwnProperty.call(o, k) ? o[k] : d !== void 0 ? d : null;
function validate_shape(config) {
  let errors = [];
  let tools = _get2(config, "tools");
  if (tools === null) {
    errors.push("Network must have a 'tools' array.");
    return errors;
  }
  if (tools.length === 0) {
    errors.push("Network 'tools' array must not be empty.");
    return errors;
  }
  for (const agent of tools) {
    let name = _get2(agent, "name");
    if (name === null) {
      errors.push("Every agent must have a 'name'.");
    }
  }
  return errors;
}
function validate_missing_nodes(config) {
  let errors = [];
  let tools = _get2(config, "tools");
  if (tools === null) {
    return errors;
  }
  for (const agent of tools) {
    let refs = _get2(agent, "tools");
    if (refs === null) {
      continue;
    }
    let owner = _get2(agent, "name");
    for (const ref of refs) {
      let kind = classify_tool(config, ref);
      if (kind === "missing") {
        errors.push("Agent '" + String(owner) + "' references missing tool '" + String(ref) + "'.");
      }
    }
  }
  return errors;
}
function validate_front_man(config) {
  let errors = [];
  if (find_front_man(config) === null) {
    errors.push("No front-man agent found.");
  }
  return errors;
}
function validate_network(config) {
  let errors = [];
  for (const e of validate_shape(config)) {
    errors.push(e);
  }
  for (const e of validate_front_man(config)) {
    errors.push(e);
  }
  for (const e of validate_missing_nodes(config)) {
    errors.push(e);
  }
  return errors;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/kernel.js
var ChatMessageType = {
  UNKNOWN: 0,
  SYSTEM: 1,
  HUMAN: 2,
  AI: 4,
  AGENT: 100,
  AGENT_FRAMEWORK: 101,
  AGENT_TOOL_RESULT: 103,
  AGENT_PROGRESS: 104
};
function redactSlyData(slyData) {
  if (!slyData) return slyData;
  const out = {};
  for (const k of Object.keys(slyData)) out[k] = "<redacted>";
  return out;
}
function filterSlyData(slyData, allowedKeys) {
  if (!slyData) return {};
  if (allowedKeys === true) return { ...slyData };
  let rules;
  if (Array.isArray(allowedKeys)) {
    rules = [];
    for (const key of allowedKeys) if (typeof key === "string") rules.push([key, true]);
  } else if (isPlainObject(allowedKeys)) {
    rules = Object.entries(allowedKeys);
  } else {
    return {};
  }
  const fields = [];
  for (const [source, target] of rules) {
    if (!Object.prototype.hasOwnProperty.call(slyData, source)) continue;
    const value = slyData[source];
    if (value === null || value === void 0) continue;
    if (typeof target === "string") fields.push([target, value]);
    else if (target === true) fields.push([source, value]);
  }
  return Object.fromEntries(fields);
}
function allowedDownstreamSly(agentSpec) {
  const allow = agentSpec?.allow;
  if (!isPlainObject(allow)) return null;
  const toDownstream = allow.to_downstream;
  if (isPlainObject(toDownstream) && Object.prototype.hasOwnProperty.call(toDownstream, "sly_data")) {
    return toDownstream.sly_data;
  }
  return allow.sly_data ?? null;
}
function allowedUpstreamSly(agentSpec) {
  return agentSpec?.allow?.to_upstream?.sly_data ?? null;
}
function allowedFromDownstreamSly(agentSpec) {
  return agentSpec?.allow?.from_downstream?.sly_data ?? null;
}
function parseExternalAgent(ref, baseOrigin) {
  if (ref.startsWith("/")) {
    const origin = baseOrigin || (typeof location !== "undefined" ? location.origin : "");
    return { origin, agentName: ref.replace(/^\//, ""), url: origin + ref };
  }
  const u = new URL(ref);
  return { origin: u.origin, agentName: u.pathname.replace(/^\//, ""), url: ref };
}
var DEFAULT_KEYS = [
  "llm_config",
  "verbose",
  "max_steps",
  "max_iterations",
  "max_execution_seconds",
  "max_attempts",
  "error_formatter",
  "error_fragments"
];
function filterConfig(rawConfig) {
  let config = deepClone(rawConfig);
  const commondefs = config.commondefs || {};
  const strs = commondefs.replacement_strings || {};
  const vals = commondefs.replacement_values || {};
  config = walkReplace(config, (v) => {
    if (typeof v === "string") {
      if (Object.prototype.hasOwnProperty.call(vals, v)) return vals[v];
      return v.replace(
        /\{([A-Za-z0-9_]+)\}/g,
        (m, key) => Object.prototype.hasOwnProperty.call(strs, key) ? strs[key] : m
      );
    }
    return v;
  });
  const tools = Array.isArray(config.tools) ? config.tools : [];
  for (const agent of tools) {
    for (const key of DEFAULT_KEYS) {
      if (key in config) {
        if (isPlainObject(config[key]) && isPlainObject(agent[key])) {
          agent[key] = deepMerge(config[key], agent[key]);
        } else if (!(key in agent)) {
          agent[key] = deepClone(config[key]);
        }
      }
    }
    if (typeof agent.name === "string") agent.name = agent.name.trim();
    normalizeConfiguredModel(agent.llm_config);
  }
  normalizeConfiguredModel(config.llm_config);
  return config;
}
function normalizeConfiguredModel(llmConfig) {
  if (isPlainObject(llmConfig) && typeof llmConfig.model_name === "string") {
    llmConfig.model_name = normalizeModelName(llmConfig.model_name);
  }
}
function walkReplace(v, fn) {
  if (Array.isArray(v)) return v.map((x) => walkReplace(x, fn));
  if (isPlainObject(v)) {
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = walkReplace(val, fn);
    return out;
  }
  return fn(v);
}
function deepClone(v) {
  return typeof structuredClone === "function" ? structuredClone(v) : JSON.parse(JSON.stringify(v));
}
var AgentNetwork = class {
  constructor(config, name) {
    this.config = filterConfig(config);
    this.name = name;
    this.linkSlots = new Set(Object.keys(this.config.link_slots || {}));
    this.links = { ...this.config.links || {} };
    this.linkLabels = { ...this.config.link_labels || {} };
    this.specMap = /* @__PURE__ */ new Map();
    for (const agent of this.config.tools || []) {
      if (agent && typeof agent.name === "string") this.specMap.set(agent.name, agent);
    }
  }
  getAgentSpec(name) {
    return this.specMap.get(name) || null;
  }
  // Delegates to the cross-compiled kernel (neuro_san/kernel/graph.py).
  findFrontMan() {
    return find_front_man(this.config);
  }
  // Delegates classification to the cross-compiled kernel, then attaches the
  // local agent spec (needed by the runner) for non-remote/non-mcp kinds.
  classifyTool(ref) {
    let kind = classify_tool(this.config, ref);
    if (kind === "missing" && typeof ref === "string" && this.linkSlots.has(ref)) kind = "link";
    const spec = typeof ref === "string" ? this.specMap.get(ref) : void 0;
    return { kind, ref, spec };
  }
  getLink(ref) {
    return this.links[ref] || null;
  }
  setLink(ref, target) {
    if (this.linkSlots.has(ref)) this.links[ref] = target;
  }
  metadata() {
    return this.config.metadata || {};
  }
};
function validateNetwork(network) {
  const errors = validate_network(network.config).filter(
    (message) => ![...network.linkSlots].some((ref) => message.includes(`references missing tool '${ref}'.`))
  );
  const warnings = [];
  const externals = [];
  const mcps = [];
  for (const agent of network.config.tools || []) {
    for (const ref of agent.tools || []) {
      const c = network.classifyTool(ref);
      if (c.kind === "remote") externals.push(ref);
      else if (c.kind === "mcp") mcps.push(typeof ref === "string" ? ref : ref.url);
    }
  }
  return { errors, warnings, externals, mcps };
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/provider-error.js
var ProviderError = class _ProviderError extends Error {
  /**
   * Creates a provider error while retaining the browser's original exception.
   *
   * @param {string} message - The actionable message shown to the user.
   * @param {unknown} cause - The original exception raised by the browser or SDK.
   */
  constructor(message, cause) {
    super(message);
    this.name = "ProviderError";
    this.code = "LLM_NETWORK_ERROR";
    this.cause = cause;
  }
  /**
   * Replaces opaque browser network errors with router-specific guidance.
   *
   * @param {unknown} error - The exception raised while calling the provider.
   * @param {string} routerUrl - The configured OpenAI-compatible base URL.
   * @param {string} pageUrl - The page URL making the browser request.
   * @return {unknown} The original exception or an actionable provider error.
   */
  static friendly(error, routerUrl, pageUrl = globalThis.location?.href || "") {
    if (!_ProviderError.isNetworkFailure(error) || error?.name === "AbortError") return error;
    const router = _ProviderError.parseUrl(routerUrl);
    const page = _ProviderError.parseUrl(pageUrl);
    const routerLabel = router?.host || routerUrl || "the configured AI router";
    if (!router || !_ProviderError.isLocalAddress(router.hostname)) {
      return new _ProviderError(
        `Couldn\u2019t connect to the AI router at ${routerLabel}. Check that the URL is correct, the service is running, and it allows browser requests from ${page?.origin || "this site"} (CORS).`,
        error
      );
    }
    const origin = page?.origin || "this site";
    let message = `Couldn\u2019t connect to the local AI router at ${routerLabel}. `;
    message += `Check that it is running, that the URL is its OpenAI-compatible base URL, and that it allows browser requests from ${origin} (CORS).`;
    if (router.port === "11434") {
      message += ` For Ollama, the base URL is usually http://localhost:11434/v1. Allow ${origin} in OLLAMA_ORIGINS, then restart Ollama.`;
    }
    if (page?.protocol === "https:" && router.protocol === "http:") {
      message += " This HTTPS page may also be blocked from calling a local HTTP service; if so, expose the router through an HTTPS proxy or tunnel.";
    }
    return new _ProviderError(message, error);
  }
  /**
   * Reports whether an exception is an opaque browser network failure.
   *
   * @param {unknown} error - The exception to inspect.
   * @return {boolean} True when the exception represents a failed fetch.
   */
  static isNetworkFailure(error) {
    if (!error) return false;
    const message = String(error.message || error);
    if (error.name === "APIConnectionError" || error.name === "APIConnectionTimeoutError") return true;
    if (error instanceof TypeError && /failed to fetch|fetch failed|networkerror|load failed/i.test(message)) return true;
    return error.cause && error.cause !== error ? _ProviderError.isNetworkFailure(error.cause) : false;
  }
  /**
   * Parses a URL without allowing malformed user input to mask the original error.
   *
   * @param {string} value - The URL to parse.
   * @return {URL|null} The parsed URL, or null when parsing fails.
   */
  static parseUrl(value) {
    try {
      return new URL(value);
    } catch (error) {
      return null;
    }
  }
  /**
   * Reports whether a router host belongs to the visitor's machine or private network.
   *
   * @param {string} hostname - The router hostname.
   * @return {boolean} True for loopback, local, and private-network addresses.
   */
  static isLocalAddress(hostname) {
    const value = String(hostname || "").toLowerCase().replace(/^\[(.*)\]$/, "$1");
    if (value === "localhost" || value === "::1" || value.endsWith(".localhost") || value.endsWith(".local")) return true;
    if (/^127\./.test(value) || /^10\./.test(value) || /^192\.168\./.test(value)) return true;
    const match = /^172\.(\d+)\./.exec(value);
    return !!match && Number(match[1]) >= 16 && Number(match[1]) <= 31;
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/provider-http-error.js
var ProviderHttpError = class _ProviderHttpError extends Error {
  /**
   * The most characters of the provider's own message that the visitor sees.
   */
  static MAX_DETAIL = 160;
  /**
   * The most characters of the provider's reply that the error keeps for the trace.
   */
  static MAX_BODY = 2e3;
  /**
   * Make the error.
   *
   * :param message: The short message for the visitor.
   * :param status: The HTTP status of the provider's reply.
   * :param body: The provider's reply as text, cut to MAX_BODY characters.
   */
  constructor(message, status, body) {
    super(message);
    this.name = "ProviderHttpError";
    this.code = "LLM_HTTP_ERROR";
    this.status = status;
    this.body = body;
  }
  /**
   * Build the error for a provider's error reply.
   *
   * :param status: The HTTP status of the reply.
   * :param text: The reply's body as text.
   * :param baseUrl: The router's base URL, which names the provider.
   * :param key: The visitor's key, removed from the reply if the provider repeats it.
   * :return: The error, with a message that says what happened and what to do.
   */
  static fromReply(status, text, baseUrl, key = "") {
    text = key ? String(text || "").split(key).join("[key removed]") : String(text || "");
    const host = _ProviderHttpError.hostOf(baseUrl);
    const provider = host ? `The AI provider at ${host}` : "The AI provider";
    let message = `${provider} ${_ProviderHttpError.whatHappened(status)} (HTTP ${status}).`;
    const advice = _ProviderHttpError.whatToDo(status);
    if (advice) {
      message += ` ${advice}`;
    }
    const detail = _ProviderHttpError.shorten(_ProviderHttpError.providerMessage(text));
    if (detail) {
      message += ` It said: "${detail}"`;
    }
    const body = String(text || "").slice(0, _ProviderHttpError.MAX_BODY);
    return new _ProviderHttpError(message, status, body);
  }
  /**
   * Get the host name from a router's base URL.
   *
   * :param baseUrl: The router's base URL.
   * :return: The host, or "" for a relative URL such as a same-site proxy path.
   */
  static hostOf(baseUrl) {
    try {
      return new URL(baseUrl).host;
    } catch {
      return "";
    }
  }
  /**
   * Say what an HTTP error status means for the visitor.
   *
   * :param status: The HTTP status of the reply.
   * :return: The words that follow "The AI provider", such as "has reached its limit".
   */
  static whatHappened(status) {
    if (status === 401) {
      return "did not accept the key";
    }
    if (status === 429) {
      return "has reached its limit";
    }
    if (status >= 500) {
      return "is busy or unavailable";
    }
    return "refused the request";
  }
  /**
   * Say what the visitor can do about an HTTP error status.
   *
   * :param status: The HTTP status of the reply.
   * :return: One sentence of advice, or "" when there is nothing useful to say.
   */
  static whatToDo(status) {
    if (status === 401) {
      return "Check the key in \u2699 AI model settings.";
    }
    if (status === 403) {
      return "Check the key and the model in \u2699 AI model settings.";
    }
    if (status === 429) {
      return "Wait a minute and try again, or choose another provider in \u2699 AI model settings.";
    }
    if (status >= 500) {
      return "Try again in a moment.";
    }
    return "";
  }
  /**
   * Find the provider's own message in its reply.
   *
   * :param text: The reply's body as text.
   * :return: The provider's message, or "" when the reply has none that can be shown.
   */
  static providerMessage(text) {
    const raw = String(text || "").trim();
    if (!raw) {
      return "";
    }
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      return raw.startsWith("<") ? "" : raw;
    }
    if (Array.isArray(data)) {
      data = data[0];
    }
    return _ProviderHttpError.messageIn(data);
  }
  /**
   * Read the message out of a parsed error reply.
   *
   * The reply can be OpenAI's shape ({"error": {"message": ...}}), a bare string error
   * ({"error": "..."}), or a top-level "message" or "detail".
   *
   * :param data: The parsed reply.
   * :return: The message, or "" when there is none.
   */
  static messageIn(data) {
    if (typeof data === "string") {
      return data;
    }
    if (!data || typeof data !== "object") {
      return "";
    }
    const error = data.error;
    if (typeof error === "string") {
      return error;
    }
    if (error && typeof error.message === "string") {
      return error.message;
    }
    if (typeof data.message === "string") {
      return data.message;
    }
    if (typeof data.detail === "string") {
      return data.detail;
    }
    return "";
  }
  /**
   * Shorten the provider's message for the chat.
   *
   * :param text: The provider's message.
   * :return: Its first sentence, cut at a word to MAX_DETAIL characters with "…".
   */
  static shorten(text) {
    let value = String(text || "").replace(/\s+/g, " ").trim();
    const end = value.search(/[.!?] /);
    if (end > 0) {
      value = value.slice(0, end + 1);
    }
    if (value.length <= _ProviderHttpError.MAX_DETAIL) {
      return value;
    }
    const space = value.lastIndexOf(" ", _ProviderHttpError.MAX_DETAIL - 1);
    const cut = space > 0 ? space : _ProviderHttpError.MAX_DETAIL - 1;
    return `${value.slice(0, cut)}\u2026`;
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/llm.js
function hostOf(url2) {
  try {
    return new URL(url2).host;
  } catch {
    return url2 || "?";
  }
}
function isMockResponse(configuredMock, routeKind, model) {
  return !!configuredMock || routeKind === "mock" || /neuro-san-mock/.test(model || "");
}
function browserMockCompletion(messages = [], tools = []) {
  const called = new Set(messages.filter((m) => m?.role === "tool" && m.name).map((m) => m.name));
  const available = (tools || []).map((tool) => tool?.function).filter((fn) => fn?.name);
  const next = available.find((fn) => !called.has(fn.name));
  const lastUser = [...messages].reverse().find((m) => m?.role === "user");
  const request = typeof lastUser?.content === "string" ? lastUser.content : JSON.stringify(lastUser?.content || "");
  if (next) {
    const args = {};
    const schema = next.parameters || {};
    for (const name of schema.required || []) args[name] = request;
    for (const name of ["request", "inquiry", "search_terms", "query", "input"]) {
      if (schema.properties?.[name] || (schema.required || []).includes(name)) args[name] ??= request;
    }
    return {
      content: "",
      toolCalls: [{
        id: `call_${next.name}`,
        type: "function",
        function: { name: next.name, arguments: JSON.stringify(args) }
      }],
      finishReason: "tool_calls",
      usage: null,
      model: "neuro-san-mock-browser"
    };
  }
  const results = messages.filter((m) => m?.role === "tool").map((m) => String(m.content || ""));
  const content = results.length ? `(mock summary) Based on the tools I consulted: ${results.join(" ").slice(0, 1200)}` : "(mock) I have no grounded tool output to summarize for this request.";
  return { content, toolCalls: [], finishReason: "stop", usage: null, model: "neuro-san-mock-browser" };
}
var LlmClient = class _LlmClient {
  constructor({ baseUrl, apiKey, trace, mock, publisherFunded }) {
    this.baseUrl = (baseUrl || "").replace(/\/$/, "");
    this.trace = trace;
    this.mock = !!mock;
    this.publisherFunded = !!publisherFunded;
    this.apiKey = this.publisherFunded ? "" : apiKey || "";
  }
  // messages: [{role, content, tool_calls?, tool_call_id?, name?}]
  // tools: [{type:'function', function:{name, description, parameters}}]
  // onContentDelta: (text) => void  — streamed natural-language tokens
  async chat({ model, messages, tools, origin, parentSpan, onContentDelta, signal }) {
    model = normalizeModelName(model);
    if (!this.mock && !this.publisherFunded && (!this.apiKey || this.apiKey === "demo")) {
      throw new Error(`An AI provider key is required for ${hostOf(this.baseUrl) || "the configured provider"}. Open \u2699 AI model settings, paste your key, then select Save and start. Your key stays in this browser and is sent only to the configured provider.`);
    }
    assertModelForRouter(model, this.mock, hostOf(this.baseUrl));
    const span = this.trace?.start("model_call", {
      parent: parentSpan,
      origin,
      model,
      mock: this.mock,
      routerHost: hostOf(this.baseUrl),
      endpoint: `${this.baseUrl}/chat/completions`,
      keySource: this.publisherFunded ? "none: paid for by this site" : this.apiKey ? "local BYOK (not shown)" : "none",
      toolNames: (tools || []).map((t) => t.function.name)
    });
    const body = {
      model,
      messages,
      stream: true
    };
    if (tools && tools.length) {
      body.tools = tools;
      body.tool_choice = "auto";
    }
    try {
      if (this.baseUrl === "browser://mock") {
        signal?.throwIfAborted?.();
        const result2 = browserMockCompletion(messages, tools);
        if (result2.content) {
          onContentDelta?.(result2.content);
          this.trace?.update(span, { streamChunk: result2.content });
        }
        this.trace?.end(span, {
          finishReason: result2.finishReason,
          contentChars: result2.content.length,
          toolCalls: result2.toolCalls.map((t) => t.function.name),
          usage: null,
          mock: true,
          verifiedReal: false,
          respModel: result2.model,
          routeKind: "browser-mock"
        });
        return result2;
      }
      const headers = {
        "Content-Type": "application/json",
        ...this.apiKey ? { Authorization: `Bearer ${this.apiKey}` } : {}
      };
      if (hostOf(this.baseUrl) === "api.anthropic.com") {
        headers["anthropic-dangerous-direct-browser-access"] = "true";
      }
      const resp = await fetch(`${this.baseUrl}/chat/completions`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal
      });
      if (!resp.ok) {
        const txt = await resp.text().catch(() => "");
        if (this.publisherFunded && txt.trim() && (resp.headers.get("Content-Type") || "").startsWith("text/plain")) {
          this.trace?.update(span, { httpStatus: resp.status });
          throw new Error(txt.slice(0, 300));
        }
        const httpError = ProviderHttpError.fromReply(resp.status, txt, this.baseUrl, this.apiKey);
        this.trace?.update(span, {
          httpStatus: resp.status,
          responseText: httpError.body
        });
        throw httpError;
      }
      const routeKind = resp.headers.get("X-Nsdeploy-LLM-Route") || "";
      const result = await this._readSse(resp, onContentDelta, span, signal);
      const respMock = isMockResponse(this.mock, routeKind, result.model);
      this.trace?.end(span, {
        finishReason: result.finishReason,
        contentChars: result.content.length,
        toolCalls: result.toolCalls.map((t) => t.function.name),
        usage: result.usage,
        mock: respMock,
        verifiedReal: !respMock && !!result.model,
        respModel: result.model,
        routeKind
      });
      return result;
    } catch (err) {
      const friendlyError = ProviderError.friendly(err, this.baseUrl);
      if (err?.name === "AbortError" && signal?.aborted) {
        this.trace?.end(span, { status: "steered", interrupted: true });
      } else {
        this.trace?.fail(span, friendlyError);
      }
      throw friendlyError;
    }
  }
  async _readSse(resp, onContentDelta, span, signal) {
    const reader = resp.body.getReader();
    const cancel = () => reader.cancel(signal?.reason).catch(() => {
    });
    signal?.addEventListener("abort", cancel, { once: true });
    if (signal?.aborted) {
      await cancel();
      signal.throwIfAborted();
    }
    const dec = new TextDecoder();
    let buf = "";
    let content = "";
    const toolCalls = [];
    const slots = { byIndex: /* @__PURE__ */ new Map(), byId: /* @__PURE__ */ new Map() };
    let finishReason = null;
    let usage = null;
    let model = null;
    const handleChunk = (json) => {
      if (json.model) model = json.model;
      if (json.usage) usage = json.usage;
      const choice = json.choices?.[0];
      if (!choice) return;
      const delta = choice.delta || {};
      if (delta.content) {
        content += delta.content;
        if (!signal?.aborted) {
          onContentDelta?.(delta.content);
          this.trace?.update(span, { streamChunk: delta.content });
        }
      }
      if (delta.tool_calls) {
        for (const tc of delta.tool_calls) {
          const idx = _LlmClient.toolCallSlot(toolCalls, tc, slots);
          if (!toolCalls[idx]) toolCalls[idx] = { id: tc.id, type: "function", function: { name: "", arguments: "" } };
          if (tc.id) toolCalls[idx].id = tc.id;
          if (tc.function?.name) toolCalls[idx].function.name += tc.function.name;
          if (tc.function?.arguments) toolCalls[idx].function.arguments += tc.function.arguments;
          if (tc.extra_content) toolCalls[idx].extra_content = tc.extra_content;
        }
      }
      if (choice.finish_reason) finishReason = choice.finish_reason;
    };
    try {
      for (; ; ) {
        const { value, done } = await reader.read();
        signal?.throwIfAborted();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl).trim();
          buf = buf.slice(nl + 1);
          if (!line || !line.startsWith("data:")) continue;
          const payload = line.slice(5).trim();
          if (payload === "[DONE]") continue;
          try {
            handleChunk(JSON.parse(payload));
          } catch {
          }
        }
      }
    } finally {
      signal?.removeEventListener("abort", cancel);
    }
    for (const t of toolCalls) if (t && !t.function.arguments.trim()) t.function.arguments = "{}";
    return { content, toolCalls: toolCalls.filter(Boolean), finishReason, usage, model };
  }
  /**
   * Return the slot in toolCalls that one streamed tool-call piece belongs to.
   *
   * A piece with the id of a call already started continues that call, even when pieces
   * of two calls interleave. Otherwise the piece goes to the current call at its index.
   * Most routers number each call and send its id on the first piece. Some routers
   * (LiteLLM, MLflow, older Ollama) number every call 0, so a new id starts a new call.
   * Gemini sends no index (or index null), sometimes with an empty id, so with no index a
   * second function name starts a new call too. A new call takes the slot its index names
   * when that slot is free, so calls keep the router's order even if they start out of order.
   *
   * :param toolCalls: The calls put together so far, one per slot.
   * :param piece: One entry of a chunk's delta.tool_calls.
   * :param slots: This stream's lookups, updated here. byIndex maps each index (null for
   *     pieces with no index) to the slot its latest piece went to, and byId maps each call
   *     id to its slot, so no lookup scans toolCalls.
   * :return: The slot number.
   */
  static toolCallSlot(toolCalls, piece, slots) {
    const index = Number.isInteger(piece.index) ? piece.index : null;
    let slot = piece.id ? slots.byId.get(piece.id) : void 0;
    if (slot === void 0) {
      slot = slots.byIndex.get(index);
      const call = slot === void 0 ? void 0 : toolCalls[slot];
      const secondName = index === null && piece.function?.name && call?.function?.name;
      if (!call || piece.id && call.id || secondName) {
        slot = index !== null && !toolCalls[index] ? index : toolCalls.length;
      }
    }
    slots.byIndex.set(index, slot);
    if (piece.id) slots.byId.set(piece.id, slot);
    return slot;
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/trusted-types.js
var policy;
function trustedPolicy() {
  if (policy !== void 0) return policy;
  policy = null;
  try {
    policy = globalThis.trustedTypes?.createPolicy("agentify-website", { createHTML: (html) => html, createScriptURL: (url2) => url2 }) ?? null;
  } catch {
  }
  return policy;
}
function trustedHtml(html) {
  const p = trustedPolicy();
  return p ? p.createHTML(String(html)) : html;
}
function trustedScriptUrl(url2) {
  const p = trustedPolicy();
  return p ? p.createScriptURL(String(url2)) : url2;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/sandbox.js
var ToolSandbox = class {
  constructor({ workerUrl, trace }) {
    this.workerUrl = workerUrl;
    this.trace = trace;
    this.worker = null;
    this.seq = 0;
    this.pending = /* @__PURE__ */ new Map();
    this.bundles = /* @__PURE__ */ new Map();
  }
  // Fetch the coded-tool bundle source on the trusted host side (the worker has no
  // network). If the publishing manifest declares a Subresource-Integrity digest
  // (`coded_tools.integrity`, e.g. "sha384-…"), verify it and fail closed on
  // mismatch — so a tampered or swapped peer bundle never runs.
  async _bundleSource(url2, integrity) {
    if (!url2) throw new Error("coded tool requested but no bundle URL is configured");
    const cacheKey = integrity ? `${url2}#${integrity}` : url2;
    if (this.bundles.has(cacheKey)) return this.bundles.get(cacheKey);
    const resp = await fetch(url2);
    if (!resp.ok) throw new Error(`failed to fetch coded-tool bundle ${url2}: ${resp.status}`);
    const code = await resp.text();
    assertNoExternalImports(code, url2);
    if (integrity) await verifyIntegrity(code, integrity, url2);
    this.bundles.set(cacheKey, code);
    return code;
  }
  _ensure() {
    if (this.worker) return;
    this.worker = new Worker(trustedScriptUrl(this.workerUrl), { type: "module" });
    this.worker.onmessage = (e) => {
      const { id, kind, ok, result, slyData, error, progress, message } = e.data;
      const p = this.pending.get(id);
      if (!p) return;
      if (kind === "progress") {
        this.trace?.note("tool_progress", {
          parent: p.span,
          origin: p.origin,
          tool: p.className,
          toolKind: "coded (sandbox)",
          progress,
          message: message || ""
        });
        p.onProgress?.({ progress, message: message || "" });
        return;
      }
      this.pending.delete(id);
      if (ok) p.resolve({ result, slyData });
      else p.reject(new Error(error));
    };
    this.worker.onerror = (e) => {
      for (const p of this.pending.values()) p.reject(new Error(e.message || "sandbox worker error"));
      this.pending.clear();
    };
  }
  // Runs a coded tool. `permittedSly` is the allow-filtered sly_data slice.
  async invoke({ bundleUrl, integrity, className, args, permittedSly, origin, parentSpan, timeoutMs = 15e3, onProgress }) {
    this._ensure();
    const id = ++this.seq;
    const span = this.trace?.start("tool_call", {
      parent: parentSpan,
      origin,
      tool: className,
      toolKind: "coded (sandbox)",
      args
    });
    try {
      const bundleCode = await this._bundleSource(bundleUrl, integrity);
      const result = await new Promise((resolve, reject) => {
        this.pending.set(id, { resolve, reject, span, origin, className, onProgress });
        this.worker.postMessage({ id, bundleCode, cacheKey: bundleUrl, className, args, slyData: permittedSly });
        setTimeout(() => {
          if (this.pending.has(id)) {
            this.pending.delete(id);
            reject(new Error(`coded tool '${className}' timed out after ${timeoutMs}ms`));
          }
        }, timeoutMs);
      });
      this.trace?.end(span, { result: result.result });
      return result;
    } catch (err) {
      this.trace?.fail(span, err);
      throw err;
    }
  }
  dispose() {
    this.worker?.terminate();
    this.worker = null;
  }
};
function assertNoExternalImports(code, url2) {
  const dynamicImport = /\bimport\s*[(.]/;
  const staticImport = /(^|[\n;])\s*import\b[\s"'{*]/;
  if (dynamicImport.test(code) || staticImport.test(code)) {
    throw new Error(`coded-tool bundle ${url2} must be self-contained: imports are not allowed in the sandbox.`);
  }
}
async function verifyIntegrity(code, integrity, url2) {
  const m = /^(sha(?:256|384|512))-(.+)$/.exec(String(integrity).trim());
  if (!m) throw new Error(`unsupported integrity '${integrity}' for ${url2}`);
  const algo = { sha256: "SHA-256", sha384: "SHA-384", sha512: "SHA-512" }[m[1]];
  const digest = await crypto.subtle.digest(algo, new TextEncoder().encode(code));
  const b64 = btoa(String.fromCharCode(...new Uint8Array(digest)));
  if (b64 !== m[2]) {
    throw new Error(`integrity check failed for coded-tool bundle ${url2} (expected ${integrity}, got ${m[1]}-${b64})`);
  }
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/trace.js
var SEQ = 0;
var TraceBus = class extends EventTarget {
  constructor() {
    super();
    this.events = [];
    this.spans = /* @__PURE__ */ new Map();
  }
  _emit(ev) {
    ev.seq = SEQ++;
    ev.t = performance.now();
    ev.wall = Date.now();
    this.events.push(ev);
    this.dispatchEvent(new CustomEvent("event", { detail: ev }));
  }
  // Open a span; returns an id used to close it.
  start(kind, fields = {}) {
    const id = `s${SEQ}`;
    const span = { id, kind, parent: fields.parent ?? null, status: "running", ...fields };
    span.startedAt = performance.now();
    this.spans.set(id, span);
    this._emit({ phase: "start", ...span });
    return id;
  }
  // Attach incremental info to a running span (e.g. a stream chunk).
  // Emits the full merged span so each event is self-contained for the UI.
  update(id, fields = {}) {
    const span = this.spans.get(id);
    if (!span) return;
    Object.assign(span, fields);
    this._emit({ phase: "update", ...span, ...fields });
  }
  end(id, fields = {}) {
    const span = this.spans.get(id);
    if (!span) return;
    Object.assign(span, fields, { status: fields.status || "ok" });
    span.durationMs = performance.now() - (span.startedAt ?? performance.now());
    this._emit({ phase: "end", ...span });
  }
  fail(id, error) {
    this.end(id, { status: "error", error: String(error && error.message ? error.message : error) });
  }
  // A point-in-time event with no duration (e.g. progress, info).
  note(kind, fields = {}) {
    this._emit({ phase: "note", kind, ...fields });
  }
  export() {
    return {
      version: 1,
      generatedAt: (/* @__PURE__ */ new Date()).toISOString(),
      events: this.events
    };
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/remote.js
async function fetchManifest(originUrl) {
  const base = originUrl.replace(/\/$/, "");
  const url2 = `${base}/agent-manifest.json`;
  const resp = await fetch(url2);
  if (!resp.ok) throw new Error(`manifest fetch ${resp.status} for ${url2}`);
  const manifest = await resp.json();
  return { manifest, base, url: url2 };
}
async function fetchText(url2) {
  const resp = await fetch(url2);
  if (!resp.ok) throw new Error(`fetch ${resp.status} for ${url2}`);
  return resp.text();
}
function resolveUrl(base, path) {
  if (/^https?:\/\//i.test(path)) return path;
  return base.replace(/\/$/, "") + (path.startsWith("/") ? path : "/" + path);
}
var RemoteRegistry = class _RemoteRegistry {
  constructor({ maxDepth = 5, trace } = {}) {
    this.maxDepth = maxDepth;
    this.trace = trace;
    this.cache = /* @__PURE__ */ new Map();
  }
  /**
   * Build the key for one network: the folder it is served from, then its name. The
   * cache, the cycle check and the engine's call chain all use this key.
   *
   * :param folder: The folder that holds the network's agent-manifest.json, with no "/"
   *     at the end.
   * :param name: The network name.
   * :return: The key.
   */
  static keyOf(folder, name) {
    return `${folder}::${name}`;
  }
  /**
   * Find the network that a partner address points to. A relative address, such as
   * "/other_network", is read the way a browser reads a link on the site of the network
   * that lists it. So in a partner network, it points to the partner's site.
   *
   * :param ref: The address, such as https://partner.example/tours/tours_network.
   * :param base: The folder of the network that lists ref, with no "/" at the end.
   * :return: The network's folder, its name (the last path segment, decoded) and its key.
   * :raises TypeError: When ref and base do not make a valid URL.
   */
  static peerOf(ref, base) {
    const target = new URL(ref, `${base}/`);
    const folder = new URL("./", target).href.replace(/\/$/, "");
    const name = _RemoteRegistry.decodedSegment(target.pathname.split("/").filter(Boolean).pop());
    return {
      folder,
      name,
      key: _RemoteRegistry.keyOf(folder, name)
    };
  }
  /**
   * Undo the URL's percent-encoding of a path segment. The URL parser turns "my net" into
   * "my%20net", but the manifest lists the network as "my net".
   *
   * :param segment: The path segment, or undefined when the path has none.
   * :return: The decoded segment. A segment that is not valid encoding, such as "100%",
   *     and undefined come back unchanged.
   */
  static decodedSegment(segment) {
    if (segment === void 0) return segment;
    try {
      return decodeURIComponent(segment);
    } catch {
      return segment;
    }
  }
  cacheKey(origin, agentName) {
    return _RemoteRegistry.keyOf(origin, agentName);
  }
  get(origin, agentName) {
    return this.cache.get(this.cacheKey(origin, agentName));
  }
  set(origin, agentName, session) {
    this.cache.set(this.cacheKey(origin, agentName), session);
  }
  checkCycle(chain, origin, agentName) {
    const key = this.cacheKey(origin, agentName);
    if (chain.includes(key)) {
      const error = new Error(`composition cycle detected: ${[...chain, key].join(" -> ")}`);
      error.code = "COMPOSITION_CYCLE";
      throw error;
    }
    if (chain.length >= this.maxDepth) {
      const error = new Error(`composition depth limit (${this.maxDepth}) exceeded`);
      error.code = "COMPOSITION_DEPTH";
      throw error;
    }
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/actions.js
var plain = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var badKeys = /* @__PURE__ */ new Set(["__proto__", "prototype", "constructor"]);
function cloneData(value) {
  const text = JSON.stringify(value);
  if (!text || text.length > 65536) throw new Error("Action data exceeds 64 KB.");
  return JSON.parse(text, (key, v) => {
    if (badKeys.has(key)) throw new Error("Unsafe object key.");
    return v;
  });
}
var keywords = /* @__PURE__ */ new Set(["type", "properties", "required", "additionalProperties", "items", "enum", "minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems", "format", "title", "description", "default"]);
function checkSchema(schema, depth = 0) {
  if (!plain(schema) || depth > 8) throw new Error("Invalid action schema.");
  for (const key of Object.keys(schema)) if (!keywords.has(key) && !key.startsWith("x-")) throw new Error(`Unsupported action schema keyword: ${key}`);
  if (!["object", "array", "string", "integer", "number", "boolean"].includes(schema.type)) throw new Error("Action schema requires a supported type.");
  if (schema.enum && (!Array.isArray(schema.enum) || !schema.enum.length)) throw new Error("Invalid enum.");
  if (schema.format && !["date", "email"].includes(schema.format)) throw new Error("Supported formats: date, email.");
  for (const key of ["minimum", "maximum", "minLength", "maxLength", "minItems", "maxItems"]) {
    if (schema[key] !== void 0 && !Number.isFinite(schema[key])) throw new Error(`Invalid ${key}.`);
  }
  if (schema.type === "object") {
    if (!plain(schema.properties)) throw new Error("Object schema requires properties.");
    if (schema.additionalProperties !== void 0 && schema.additionalProperties !== false) throw new Error("Action objects must reject extra fields.");
    if (schema.required && (!Array.isArray(schema.required) || schema.required.some((k) => !Object.hasOwn(schema.properties, k)))) throw new Error("Invalid required fields.");
    Object.values(schema.properties).forEach((s) => checkSchema(s, depth + 1));
  }
  if (schema.type === "array") checkSchema(schema.items, depth + 1);
}
function validateData(schema, value, path = "arguments") {
  const fail = () => {
    throw new Error(`Invalid ${path}.`);
  };
  if (schema.type === "object") {
    if (!plain(value)) fail();
    for (const key of schema.required || []) if (!Object.hasOwn(value, key)) throw new Error(`Missing ${path}.${key}.`);
    for (const [key, v] of Object.entries(value)) {
      if (badKeys.has(key) || !Object.hasOwn(schema.properties, key)) throw new Error(`Unexpected ${path}.${key}.`);
      validateData(schema.properties[key], v, `${path}.${key}`);
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value) || value.length < (schema.minItems ?? 0) || value.length > (schema.maxItems ?? 1e3)) fail();
    value.forEach((v, i) => validateData(schema.items, v, `${path}[${i}]`));
  } else if (schema.type === "integer" || schema.type === "number") {
    if (typeof value !== "number" || !Number.isFinite(value) || schema.type === "integer" && !Number.isInteger(value) || value < (schema.minimum ?? -Infinity) || value > (schema.maximum ?? Infinity)) fail();
  } else if (schema.type === "string") {
    if (typeof value !== "string" || value.length < (schema.minLength ?? 0) || value.length > (schema.maxLength ?? 65536)) fail();
    if (schema.format === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) fail();
    if (schema.format === "date" && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) fail();
  } else if (typeof value !== "boolean") fail();
  if (schema.enum && !schema.enum.some((v) => JSON.stringify(v) === JSON.stringify(value))) fail();
}
function actionBindings(component) {
  if (component.kind === "action") return [{ action: component.action, arguments: component.arguments || {} }];
  return component.submit?.actions || [];
}
function proposalRefs(result) {
  return (result?.presentation?.components || []).flatMap((c) => actionBindings(c).map((b) => b.action));
}
var slyKey = /^[A-Za-z_][\w-]{0,63}$/;
function slyDataPolicy(policy2) {
  const lists = { reads: [], writes: [] };
  if (policy2 === void 0 || policy2 === null) return lists;
  if (!plain(policy2)) throw new Error("slyData must be an object with reads and writes.");
  for (const kind of ["reads", "writes"]) {
    const keys = policy2[kind] ?? [];
    if (!Array.isArray(keys) || keys.some((k) => typeof k !== "string" || !slyKey.test(k) || badKeys.has(k))) throw new Error(`slyData.${kind} must list sly_data keys.`);
    lists[kind] = [...new Set(keys)];
  }
  return lists;
}
function pickSlyData(slyData, keys) {
  const out = {};
  if (!plain(slyData)) return out;
  for (const key of keys || []) {
    if (Object.hasOwn(slyData, key) && slyData[key] !== null && slyData[key] !== void 0) out[key] = slyData[key];
  }
  return out;
}
function actionContext(catalog) {
  if (!catalog.length) return "\nNo browser actions are registered for this network. Forms can collect information only. Do not say availability/menu data was checked or an operation ran. Report missing integration explicitly. Validated proposals from children may still be relayed.\n";
  return `
CRUSE browser actions (proposals only; these are NOT tool calls):
${JSON.stringify(catalog)}
Return proposals in the ordinary version:1 cruse-ui components. A ready action is {kind:"action",id:"save",action:"EXACT ref",label:"Save",arguments:{...}}. A form may have submit:{actions:[{action:"EXACT ref",arguments:{knownValue:123},inputs:{argumentName:"fieldName"}}]}. inputs maps argument names to top-level form field names, not expressions. Use inputSchema for field types, enum choices and constraints. Preserve exact action references from this catalog or validated child proposals. Consolidate child/local forms and their submit.actions into one form where useful. Keep the mappings when renaming fields. An action proposal never means completion. Submission is executed by the browser after user review; only returned receipts establish results. Do not collect passwords, tokens or payment credentials in CRUSE. Never invent handlers, destinations or successful receipts.`;
}
var ActionRegistry = class {
  constructor() {
    this.entries = /* @__PURE__ */ new Map();
    this.sequence = 0;
    this.discoveryIssues = [];
  }
  register(scope, definition, execute = definition.execute) {
    const { name, description, inputSchema, outputSchema, effect = "write", availability = "local-only", callerOrigins = [], timeoutMs = 18e4, confirmsInWindow = false, slyData } = cloneData(definition);
    if (!/^[A-Za-z][\w-]{0,79}$/.test(name || "") || !description || typeof execute !== "function") throw new Error("Action requires name, description and execute function.");
    if (!["read", "write", "irreversible"].includes(effect) || !["local-only", "bridge", "top-level"].includes(availability)) throw new Error("Invalid action policy.");
    if (!Array.isArray(callerOrigins) || callerOrigins.some((o) => o !== "*" && new URL(o).origin !== o)) throw new Error("callerOrigins must contain exact origins.");
    if (!Number.isInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 3e5) throw new Error("timeoutMs must be 100\u2013300000.");
    checkSchema(inputSchema);
    if (inputSchema.type !== "object") throw new Error("Action input must be an object.");
    if (outputSchema) checkSchema(outputSchema);
    const ref = `${scope.base.replace(/\/$/, "")}/${encodeURIComponent(scope.network)}#${name}`;
    if (this.entries.has(ref)) throw new Error(`Duplicate action: ${name}`);
    const entry = { ref, name, description, inputSchema, outputSchema, effect, availability, callerOrigins, timeoutMs, confirmsInWindow: confirmsInWindow === true, slyData: slyDataPolicy(slyData), ...scope, execute };
    this.entries.set(ref, entry);
    return ref;
  }
  catalog(scope) {
    return [...this.entries.values()].filter((e) => e.base === scope.base && e.network === scope.network).map(({ ref, name, description, inputSchema, effect, availability }) => cloneData({ ref, name, description, inputSchema, effect, availability }));
  }
  validatePresentation(result, allowed) {
    const issues = [];
    if (result.presentation) result.presentation.components = result.presentation.components.filter((c) => {
      try {
        const bindings = actionBindings(c);
        if (!Array.isArray(bindings) || bindings.length > 12) throw new Error("Invalid action list.");
        for (const b of bindings) {
          if (!plain(b) || !allowed.has(b.action) || !this.entries.has(b.action)) throw new Error("Action is not available to this invocation.");
          if (Object.keys(b).some((k) => !["action", "arguments", "inputs"].includes(k))) throw new Error("Unknown action binding field.");
          const args = cloneData(b.arguments || {});
          if (!plain(args) || b.inputs !== void 0 && !plain(b.inputs)) throw new Error("Invalid arguments or input mapping.");
          for (const [key, field] of Object.entries(b.inputs || {})) {
            if (c.kind !== "form" || typeof field !== "string" || !Object.hasOwn(c.schema.properties, field) || Object.hasOwn(args, key)) throw new Error("Invalid field mapping.");
            if (!Object.hasOwn(this.entries.get(b.action).inputSchema.properties, key)) throw new Error("Unknown action argument.");
          }
          const schema = this.entries.get(b.action).inputSchema;
          for (const [key, value] of Object.entries(args)) {
            if (!Object.hasOwn(schema.properties, key)) throw new Error("Unknown action argument.");
            validateData(schema.properties[key], value, key);
          }
          for (const key of schema.required || []) if (!Object.hasOwn(args, key) && !Object.hasOwn(b.inputs || {}, key)) throw new Error(`Missing action argument: ${key}`);
        }
        return true;
      } catch (err) {
        issues.push(err.message);
        return false;
      }
    });
    if (issues.length) result.presentationIssues = [...result.presentationIssues || [], ...issues];
    if (result.presentation?.components.length === 0) {
      result.presentation = null;
      if (!result.text) result.text = "The proposed action could not be validated. Please ask me to try again.";
    }
    return result;
  }
  prepare(component, values = {}) {
    values = cloneData(values);
    return actionBindings(component).map((b) => {
      const entry = this.entries.get(b.action);
      if (!entry) throw new Error("Action is no longer available.");
      const args = cloneData(b.arguments || {});
      for (const [key, field] of Object.entries(b.inputs || {})) if (Object.hasOwn(values, field)) args[key] = values[field];
      validateData(entry.inputSchema, args);
      return { entry, args };
    });
  }
  async execute(plan, confirm, invocationId) {
    if (!await confirm(plan.map(({ entry, args }) => ({ action: entry.name, description: entry.description, origin: new URL(entry.base).origin, effect: entry.effect, arguments: cloneData(args) })))) return null;
    const receipts = [];
    for (let i = 0; i < plan.length; i++) {
      const { entry, args } = plan[i];
      const requestId = `${invocationId}:${i}`;
      const controller = new AbortController();
      const slyData = pickSlyData(plan[i].slyData, entry.slyData.reads);
      let timer;
      try {
        const returned = cloneData(await Promise.race([
          Promise.resolve().then(() => entry.execute(cloneData(args), { requestId, signal: controller.signal, slyData: cloneData(slyData) })),
          new Promise((_, reject) => {
            timer = setTimeout(() => {
              controller.abort();
              reject(new Error("Action timed out; outcome unknown. Check the site before retrying."));
            }, entry.timeoutMs);
          })
        ]));
        let result = returned;
        let written = null;
        if (plain(returned) && Object.hasOwn(returned, "sly_data")) {
          ({ sly_data: written, ...result } = returned);
          written = pickSlyData(written, entry.slyData.writes);
        }
        if (entry.outputSchema) validateData(entry.outputSchema, result, "result");
        receipts.push({ action: entry.ref, requestId, status: "succeeded", result, ...written ? { slyData: written } : {} });
      } catch (error) {
        receipts.push({ action: entry.ref, requestId, status: "unknown", error: String(error.message || error) });
        for (const { entry: rest } of plan.slice(i + 1)) receipts.push({ action: rest.ref, status: "not_started" });
        break;
      } finally {
        clearTimeout(timer);
      }
    }
    return receipts;
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/cruse.js
var object = (v) => !!v && typeof v === "object" && !Array.isArray(v);
var kinds = /* @__PURE__ */ new Set(["form", "choice", "confirm", "info", "report", "table", "chart", "html", "action"]);
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
  }
  try {
    return JSON.parse(text.replace(/[“”]/g, '"').replace(/,\s*([}\]])/g, "$1"));
  } catch {
  }
  return null;
}
function isPresentation(value) {
  return object(value) && (Array.isArray(value.components) || object(value.schema?.properties) || kinds.has(value.kind) || object(value.fields));
}
function validComponent(c) {
  if (!object(c) || !kinds.has(c.kind)) return false;
  if (c.submit && (c.kind !== "form" || !Array.isArray(c.submit.actions) || !c.submit.actions.length)) return false;
  if (c.kind === "action") return typeof c.action === "string" && (!c.arguments || object(c.arguments));
  if (c.kind === "form") {
    const p = c.schema?.properties;
    return object(p) && Object.keys(p).length > 0 && Object.keys(p).length <= 40 && Object.values(p).every((f) => object(f) && (!f.type || ["string", "number", "integer", "boolean", "array"].includes(f.type)) && (!f.enum || Array.isArray(f.enum))) && (!c.schema.required || Array.isArray(c.schema.required) && c.schema.required.every((k) => Object.hasOwn(p, k)));
  }
  if (c.kind === "choice") return Array.isArray(c.options) && c.options.length > 0 && c.options.every(object);
  if (c.kind === "confirm") return typeof c.confirmText === "string" && !!c.confirmText.trim();
  if (c.kind === "info") return object(c.fields);
  if (c.kind === "report") return typeof c.markdown === "string";
  if (c.kind === "html") return typeof c.html === "string";
  if (c.kind === "table") return Array.isArray(c.columns) && c.columns.length > 0 && c.columns.every((s) => typeof s === "string") && Array.isArray(c.rows) && c.rows.every((r) => Array.isArray(r) && r.length === c.columns.length && r.every((v) => v === null || ["string", "number", "boolean"].includes(typeof v)));
  if (c.kind === "chart") return ["bar", "line"].includes(c.chartType) && typeof c.summary === "string" && !!c.summary.trim() && Array.isArray(c.labels) && c.labels.length > 0 && c.labels.length <= 120 && c.labels.every((s) => typeof s === "string") && Array.isArray(c.series) && c.series.length > 0 && c.series.length <= 8 && c.series.every((s) => object(s) && typeof s.name === "string" && Array.isArray(s.values) && s.values.length === c.labels.length && s.values.every((v) => typeof v === "number" && Number.isFinite(v)));
  return false;
}
function canonical(value) {
  if (Array.isArray(value)) return value.map(canonical);
  if (!object(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical(value[k])]));
}
function normalizePresentation(value, prefix = "component") {
  const components = [];
  const issues = [];
  const seen = /* @__PURE__ */ new Set();
  const ids = /* @__PURE__ */ new Set();
  const candidates = Array.isArray(value?.components) ? value.components : [value];
  if (value?.version !== void 0 && value.version !== 1) return { presentation: null, issues: ["Unsupported presentation version."] };
  for (const candidate of candidates) {
    if (candidate?.display === false) continue;
    const c = object(candidate) ? { ...candidate, kind: candidate.kind || (candidate.schema ? "form" : "info") } : null;
    if (c?.kind === "confirm" && !c.confirmText) c.confirmText = c.confirmLabel || "Confirm";
    if (!validComponent(c)) {
      issues.push(`Invalid ${c?.kind || "presentation"} component${c?.title ? `: ${c.title}` : ""}.`);
      continue;
    }
    const key = JSON.stringify(canonical(c));
    if (seen.has(key)) continue;
    seen.add(key);
    let id = typeof c.id === "string" && /^[\w.-]{1,100}$/.test(c.id) ? c.id : `${prefix}-${components.length + 1}`;
    while (ids.has(id)) id += "-next";
    ids.add(id);
    components.push({ ...c, id });
  }
  return { presentation: components.length ? { version: 1, components } : null, issues };
}
function consolidateIntakePresentations(presentations) {
  const components = [];
  let intake;
  for (const presentation of presentations) {
    for (const component of presentation.components || []) {
      if (component.kind !== "form" || component.submit) {
        components.push(component);
        continue;
      }
      const properties = component.schema.properties;
      const compatible = intake && Object.entries(properties).every(([key, schema]) => !Object.hasOwn(intake.schema.properties, key) || JSON.stringify(canonical(intake.schema.properties[key])) === JSON.stringify(canonical(schema)));
      if (!compatible || Object.keys({ ...intake?.schema.properties, ...properties }).length > 40) {
        intake = { ...component, schema: {
          ...component.schema,
          properties: { ...properties },
          required: [...component.schema.required || []]
        } };
        components.push(intake);
      } else {
        Object.assign(intake.schema.properties, properties);
        intake.schema.required = [.../* @__PURE__ */ new Set([...intake.schema.required, ...component.schema.required || []])];
      }
    }
  }
  return normalizePresentation({ version: 1, components }).presentation;
}
function parseAgentResponse(raw, source = {}) {
  let text = typeof raw === "string" ? raw : JSON.stringify(raw ?? "");
  const proposals = [];
  const issues = [];
  let protocol2;
  const strip = (input) => input.replace(/```(cruse-ui|json)\s*([\s\S]*?)```/gi, (full, label2, body) => {
    const value = parseJson(body.trim());
    if (label2.toLowerCase() === "json" && !isPresentation(value)) return full;
    if (value && isPresentation(value)) proposals.push(value);
    else issues.push("The presentation could not be parsed.");
    return "";
  }).replace(/```cruse-ui[\s\S]*$/i, () => {
    issues.push("The presentation was incomplete.");
    return "";
  }).trim();
  const unwrap = (input) => {
    const plain2 = input.replace(/<\/?tool_(?:response|call)>/gi, "").trim();
    const match = plain2.match(/^```(?:json)?\s*([\s\S]*?)```$/i);
    const doc = parseJson(match ? match[1] : plain2);
    if (isPresentation(doc) || isPresentation(doc?.presentation)) {
      proposals.push(isPresentation(doc?.presentation) ? doc.presentation : doc);
      return typeof doc.text === "string" ? doc.text : "";
    }
    if (object(doc) && doc.Mode !== void 0 && (doc.Name !== void 0 || doc.Inquiry !== void 0)) {
      protocol2 = doc;
      if (object(doc.Response)) return unwrap(JSON.stringify(doc.Response));
      return typeof doc.Response === "string" ? doc.Response : Array.isArray(doc.Requirements) ? doc.Requirements.map((r) => typeof r === "string" ? r : r?.description || r?.title || "").filter(Boolean).join("\n") : "";
    }
    return plain2;
  };
  text = strip(unwrap(text));
  if (!protocol2) text = strip(unwrap(text));
  const merged = [];
  for (const proposal of proposals) {
    const normalized = normalizePresentation(proposal, source.invocation || "component");
    issues.push(...normalized.issues);
    merged.push(...normalized.presentation?.components || []);
  }
  const { presentation } = normalizePresentation({ version: 1, components: merged }, source.invocation || "component");
  if (!text && !presentation && issues.length) text = "I couldn\u2019t display that response. Please ask me to try again.";
  if (protocol2 && typeof protocol2.Response === "string") protocol2 = { ...protocol2, Response: text };
  return {
    cruse: 1,
    text,
    presentation,
    source,
    ...protocol2 ? { protocol: protocol2 } : {},
    ...issues.length ? { presentationIssues: issues, unrenderedProposals: proposals } : {}
  };
}
function agentPresentationContext(ctx, agentName) {
  const spec = ctx.network.getAgentSpec(agentName);
  if (!ctx.network.config?.cruse && !spec?.instructions?.includes("GENERATIVE UI (CRUSE)")) return "";
  return `CRUSE invocation context (takes precedence over earlier presentation preferences):
Audience: ${ctx.isTop && agentName === ctx.frontMan ? "the user" : "your parent agent; your presentation is a proposal, not directly displayed"}.
The render_cruse tool is available to create widgets directly. When collecting multiple missing details, call render_cruse with ONE consolidated form, then finish with a brief introduction. Widgets submitted through this tool are preserved even if your final answer is plain text. A final answer or tool receipt must not claim that collecting form details places an order. For information-only requests, choose a useful component when it helps; do not ask for checkout details prematurely.
Tool results may contain {cruse:1,text,presentation,protocol,source}. Read all relevant child answers AND presentation components. During your normal final synthesis, consolidate them into your own presentation. Merge redundant questions by meaning, use facts already supplied, preserve distinct requirements and disagreements, and defer details needed only for later steps. Do not copy a stack of child forms. You may replace proposed forms with prose, a table, report or chart, or omit a presentation when chat suffices. Prefer one focused input step when input is needed, with complementary visual components when useful. Plain chat can answer or amend a form; never require form submission just to continue. If presentationIssues or unrenderedProposals are present, recover useful facts and requirements into your answer or a valid presentation. Return human-facing text and optionally one consolidated cruse-ui block; child protocol metadata is context, not another UI. Never invent data to fill a chart or report.`;
}
function interactionMessage(text, interaction) {
  return interaction ? `${text}

CRUSE interaction: ${JSON.stringify(interaction)}` : text;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/turn-control.js
var TurnControl = class {
  constructor() {
    this.pending = [];
    this.accepted = [];
    this.watchers = /* @__PURE__ */ new Set();
    this.closed = false;
    this.trace = null;
    this.parentSpan = null;
    this.tracedCount = 0;
  }
  attach(trace, parentSpan) {
    this.trace = trace;
    this.parentSpan = parentSpan;
    for (const input of this.accepted.slice(this.tracedCount)) this._traceReceived(input);
    this.tracedCount = this.accepted.length;
  }
  _traceReceived(input) {
    this.trace?.note("steering", {
      parent: this.parentSpan,
      state: "received",
      input: input.text
    });
  }
  steer(value) {
    const text = String(value || "").trim();
    if (!text || this.closed) return false;
    const input = { text, receivedAt: Date.now() };
    this.pending.push(input);
    this.accepted.push(input);
    if (this.trace) {
      this._traceReceived(input);
      this.tracedCount = this.accepted.length;
    }
    for (const resolve of this.watchers) resolve();
    this.watchers.clear();
    return true;
  }
  drain() {
    if (!this.pending.length) return [];
    return this.pending.splice(0);
  }
  watch() {
    if (this.pending.length || this.closed) {
      return { promise: Promise.resolve(), cancel() {
      } };
    }
    let resolve;
    const promise = new Promise((done) => {
      resolve = done;
    });
    this.watchers.add(resolve);
    return {
      promise,
      cancel: () => this.watchers.delete(resolve)
    };
  }
  applied(inputs) {
    if (!inputs?.length) return;
    this.trace?.note("steering", {
      parent: this.parentSpan,
      state: "applied",
      count: inputs.length,
      input: inputs.map((item) => item.text).join("\n")
    });
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    for (const resolve of this.watchers) resolve();
    this.watchers.clear();
  }
};
async function runInterruptibleModelCall(turnControl, invoke) {
  if (!turnControl) return { interrupted: false, value: await invoke(void 0) };
  const abort = new AbortController();
  const watch = turnControl.watch();
  const operation = Promise.resolve().then(() => invoke(abort.signal));
  const settled = operation.then(
    (value) => ({ kind: "result", value }),
    (error) => ({ kind: "error", error })
  );
  try {
    const winner = await Promise.race([
      settled,
      watch.promise.then(() => ({ kind: "steering" }))
    ]);
    if (winner.kind === "steering" && turnControl.pending.length) {
      abort.abort(new DOMException("Model call superseded by user steering", "AbortError"));
      settled.then(() => {
      });
      return { interrupted: true };
    }
    if (winner.kind === "steering") {
      const completed = await settled;
      if (completed.kind === "error") throw completed.error;
      return { interrupted: false, value: completed.value };
    }
    if (winner.kind === "error") throw winner.error;
    return { interrupted: false, value: winner.value };
  } finally {
    watch.cancel();
  }
}
function applyPendingSteering(turnControl, append) {
  const inputs = turnControl?.drain() || [];
  for (const input of inputs) append(input.text);
  turnControl?.applied(inputs);
  return inputs.length;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/runner.js
var invocationSequence = 0;
function argsToText(args) {
  if (args == null) return "";
  if (typeof args === "string") return args;
  if (args.request) return String(args.request);
  if (args.input) return String(args.input);
  if (args.input_string) return String(args.input_string);
  return JSON.stringify(args);
}
function safeName(s) {
  return s.replace(/[^A-Za-z0-9_]/g, "_").replace(/^_+/, "").slice(0, 60) || "tool";
}
function hostOfUrl(url2) {
  try {
    return new URL(url2).host;
  } catch {
    return url2;
  }
}
function requiresThirdPartyApproval(ref, baseOrigin) {
  const raw = typeof ref === "string" ? ref : ref?.url;
  try {
    const base = new URL(baseOrigin);
    const target = new URL(raw, base);
    const externalMcpProxy = /^\/ext-mcp(?:\/|$)/i.test(target.pathname);
    return externalMcpProxy || target.origin !== base.origin;
  } catch {
    return true;
  }
}
function remoteIsInChain(ref, baseOrigin, chain = []) {
  try {
    return chain.includes(RemoteRegistry.peerOf(ref, baseOrigin).key);
  } catch {
    return false;
  }
}
function consumeRemoteBudget(composition, targetKey, now = Date.now()) {
  if (!composition) return null;
  if (now >= composition.deadline) return "the composition deadline was reached";
  if (composition.remoteCalls >= composition.maxRemoteCalls) {
    return `the per-query limit of ${composition.maxRemoteCalls} third-party calls was reached`;
  }
  const prior = composition.peerCalls.get(targetKey) || 0;
  if (prior >= composition.maxCallsPerPeer) return "that network was already consulted for this query";
  composition.remoteCalls += 1;
  composition.peerCalls.set(targetKey, prior + 1);
  return null;
}
function releaseRemoteBudget(composition, targetKey) {
  if (!composition) return;
  composition.remoteCalls = Math.max(0, composition.remoteCalls - 1);
  const prior = composition.peerCalls.get(targetKey) || 0;
  if (prior > 1) composition.peerCalls.set(targetKey, prior - 1);
  else composition.peerCalls.delete(targetKey);
}
function consumeAgentBudget(composition, now = Date.now()) {
  if (!composition) return null;
  if (now >= composition.deadline) return "the 90-second query deadline was reached";
  if (composition.agentCalls >= composition.maxAgentCalls) {
    return `the per-query limit of ${composition.maxAgentCalls} agent invocations was reached`;
  }
  composition.agentCalls += 1;
  return null;
}
function schemaFor(name, fn) {
  return {
    type: "function",
    function: {
      name,
      description: fn && fn.description || name,
      parameters: fn && fn.parameters || {
        type: "object",
        properties: { request: { type: "string", description: "The request to handle." } },
        required: ["request"]
      }
    }
  };
}
function websiteToolRefusal(ctx, action) {
  if (!action) return "no such action is registered for this network";
  if (!(ctx.manifest?.actions?.agentTools || []).includes(action.name)) return "not listed in the manifest's actions.agentTools";
  if (!ctx.isTop) {
    if (action.availability !== "bridge") return "a partner network gets only actions its bridge shares";
    return "";
  }
  if (action.availability !== "local-only") return "not a local-only action";
  if (action.effect === "irreversible" && typeof ctx.confirmWebsiteActions !== "function") {
    return "irreversible, and the page has no confirmation dialog";
  }
  return "";
}
async function buildToolTable(ctx, spec, chain, parentSpan) {
  const { network } = ctx;
  const toolByName = /* @__PURE__ */ new Map();
  const toolSchemas = [];
  const actions = siteActions(ctx, network);
  for (const ref of spec.tools || []) {
    const c = network.classifyTool(ref);
    if (c.kind === "missing") continue;
    if (c.kind === "mcp") {
      const host = hostOfUrl(typeof ref === "string" ? ref : ref.url);
      const requiresApproval = requiresThirdPartyApproval(ref, ctx.baseOrigin);
      if (requiresApproval) {
        const decision = await ctx.requestConsent?.({
          kind: "mcp",
          phase: "discover",
          peerLabel: "Destination service",
          peerOrigin: host,
          requestText: "(discover available tools)",
          est: { totalTokens: 0, costText: ctx.mock ? "$0.00 (mock)" : "metadata only" }
        });
        if (decision === "decline") {
          ctx.trace.note("consent", { parent: parentSpan, origin: ctx.displayOrigin, peerOrigin: host, phase: "discover", decision: "declined" });
          continue;
        }
      }
      const client = await ctx.resolveMcp(ref, parentSpan);
      for (const t of await client.listTools(parentSpan)) {
        const name = safeName(`mcp_${t.name}`);
        toolByName.set(name, { kind: "mcp", ref, client, mcpName: t.name, requiresApproval });
        toolSchemas.push(schemaFor(name, { description: t.description, parameters: t.inputSchema }));
      }
    } else if (c.kind === "remote") {
      if (remoteIsInChain(ref, ctx.baseOrigin, chain)) {
        ctx.trace.note("composition_skip", {
          parent: parentSpan,
          origin: ctx.displayOrigin,
          target: ref,
          reason: "already visited in this request"
        });
        continue;
      }
      const name = safeName(parseExternalAgent(ref, ctx.baseOrigin).agentName);
      const host = hostOfUrl(ref);
      const label2 = ctx.network.linkLabels?.[ref] || name;
      toolByName.set(name, { kind: "remote", url: ref, label: label2, callerSpec: spec });
      toolSchemas.push(schemaFor(name, { description: `Hand off to the ${label2} network. Provide a natural-language request.` }));
    } else if (c.kind === "link") {
      const name = safeName(ref);
      toolByName.set(name, { kind: "link", reference: ref, callerSpec: spec });
      toolSchemas.push(schemaFor(name, {
        description: `Hand off to the linked agent network "${ref}". If it is not linked yet, ask the developer for its nsDeploy site URL.`
      }));
    } else if (c.kind === "toolbox" && siteActionName(c.spec)) {
      const action = actions.get(siteActionName(c.spec));
      const reason = websiteToolRefusal(ctx, action);
      if (reason) {
        ctx.trace?.note("toolbox_skip", { parent: parentSpan, origin: ctx.displayOrigin, tool: ref, toolbox: c.spec.toolbox, reason });
        continue;
      }
      const name = safeName(c.ref);
      if (toolByName.has(name)) throw new Error(`Duplicate website tool: ${name}`);
      toolByName.set(name, { kind: "website", ref: action.ref, parallelSafe: false });
      toolSchemas.push(schemaFor(name, { description: action.description, parameters: action.inputSchema }));
    } else {
      const name = safeName(c.ref);
      toolByName.set(name, c);
      toolSchemas.push(schemaFor(name, c.spec.function));
    }
  }
  if (!namesWebsiteToolbox(network)) {
    for (const action of actions.values()) {
      if (websiteToolRefusal(ctx, action)) continue;
      const name = `website_${action.name}`;
      if (toolByName.has(name)) throw new Error(`Duplicate website tool: ${name}`);
      toolByName.set(name, { kind: "website", ref: action.ref, parallelSafe: false });
      toolSchemas.push(schemaFor(name, { description: action.description, parameters: action.inputSchema }));
    }
  }
  if (network.config?.cruse) {
    toolByName.set("render_cruse", { kind: "presentation", parallelSafe: false });
    toolSchemas.push(schemaFor("render_cruse", {
      description: "Create the CRUSE widgets for this response. Use this to show a consolidated form when several answers are needed, or a table, choice, report or other supported component. Widgets are preserved even if your final answer is plain text. This collects input or presents information; it does not execute website operations.",
      parameters: {
        type: "object",
        required: ["presentation"],
        additionalProperties: false,
        properties: {
          presentation: {
            type: "object",
            required: ["version", "components"],
            additionalProperties: false,
            properties: {
              version: { type: "integer", enum: [1] },
              components: { type: "array", minItems: 1, items: { type: "object" } }
            }
          }
        }
      }
    }));
  }
  return { toolByName, toolSchemas };
}
function siteActions(ctx, network) {
  const actions = /* @__PURE__ */ new Map();
  for (const action of ctx.actions?.catalog({ base: ctx.baseOrigin, network: network.name }) || []) {
    actions.set(action.name, action);
  }
  return actions;
}
function siteActionName(spec) {
  if (!spec || typeof spec.toolbox !== "string" || spec.args?.url) return null;
  return spec.toolbox.startsWith("website_") ? spec.toolbox.slice("website_".length) : null;
}
function namesWebsiteToolbox(network) {
  for (const agent of network.config?.tools || []) {
    if (siteActionName(agent)) return true;
  }
  return false;
}
function agentHasWebsiteTools(ctx, network, spec) {
  const actions = siteActions(ctx, network);
  if (!namesWebsiteToolbox(network)) {
    for (const action of actions.values()) {
      if (!websiteToolRefusal(ctx, action)) return true;
    }
    return false;
  }
  for (const ref of spec?.tools || []) {
    const entry = typeof ref === "string" ? network.getAgentSpec(ref) : null;
    const action = siteActionName(entry);
    if (action && !websiteToolRefusal(ctx, actions.get(action))) return true;
  }
  return false;
}
function mergeToolSlyData(ctx, spec, slyData) {
  if (!slyData || typeof slyData !== "object") return;
  const declared = spec.function?.sly_data_output_schema?.properties;
  const allowWrite = declared ? new Set(Object.keys(declared)) : null;
  for (const [k, v] of Object.entries(slyData)) {
    if (allowWrite) {
      if (allowWrite.has(k)) ctx.slyData[k] = v;
    } else if (!(k in ctx.slyData)) {
      ctx.slyData[k] = v;
    }
  }
}
function entryAllowsParallel(entry) {
  if (!entry) return true;
  if (entry.parallelSafe === false || entry.spec?.parallel_safe === false || entry.spec?.execution?.parallel_safe === false) return false;
  if (entry.kind === "toolbox") {
    return String(entry.spec?.args?.method || "GET").toUpperCase() === "GET";
  }
  return true;
}
function toolKind(entry) {
  if (!entry) return "unknown";
  return {
    agent: "agent",
    coded: "coded (sandbox)",
    toolbox: "REST (backend)",
    mcp: "MCP",
    link: "linked network",
    remote: "remote network"
  }[entry.kind] || entry.kind;
}
function changed(a, b) {
  if (Object.is(a, b)) return false;
  try {
    return JSON.stringify(a) !== JSON.stringify(b);
  } catch {
    return true;
  }
}
function toolFailure(text, cause) {
  const error = new Error(text, { cause });
  error.toolResult = text;
  return error;
}
async function executeToolCalls(ctx, calls, parentSpan, chain, { maxConcurrency = 4 } = {}) {
  if (!calls.length) return [];
  if (!ctx.slyData) ctx.slyData = {};
  const initialSly = { ...ctx.slyData || {} };
  const concurrency = calls.every((call) => entryAllowsParallel(call.entry)) ? Math.max(1, Math.min(maxConcurrency, calls.length)) : 1;
  const results = new Array(calls.length);
  let next = 0;
  const worker = async () => {
    while (true) {
      const index = next++;
      if (index >= calls.length) return;
      const call = calls[index];
      const callCtx = { ...ctx, slyData: { ...initialSly } };
      const span = ctx.trace.start("tool", {
        parent: parentSpan,
        origin: ctx.displayOrigin,
        tool: call.name,
        callId: call.id,
        toolKind: toolKind(call.entry),
        args: call.args
      });
      try {
        const raw = call.entry ? await dispatchToolCall(callCtx, call.entry, call.args, span, chain) : `Error: unknown tool '${call.name}'`;
        const encoded = typeof raw === "string" ? raw : JSON.stringify(raw);
        const content = encoded ?? String(raw ?? "");
        ctx.trace.end(span, { resultPreview: content.slice(0, 240) });
        results[index] = { ...call, content, slyData: callCtx.slyData };
      } catch (error) {
        const message = String(error?.message || error);
        const content = typeof error?.toolResult === "string" ? error.toolResult : `Error from tool '${call.name}': ${message}`;
        ctx.trace.end(span, { status: "error", error: message, resultPreview: content.slice(0, 240) });
        results[index] = { ...call, content, error, slyData: callCtx.slyData };
      }
    }
  };
  await Promise.all(Array.from({ length: concurrency }, () => worker()));
  for (const result of results) {
    for (const [key, value] of Object.entries(result.slyData || {})) {
      if (changed(initialSly[key], value)) ctx.slyData[key] = value;
    }
  }
  return results;
}
async function dispatchToolCall(ctx, entry, args, parentSpan, chain) {
  const { trace } = ctx;
  if (entry.kind === "presentation") {
    if (!ctx.presentationOutput) throw new Error("No presentation output is available for this invocation.");
    const normalized = normalizePresentation(args.presentation, ctx.invocation);
    if (!normalized.presentation || normalized.issues.length) {
      throw new Error(normalized.issues.join(" ") || "Provide at least one valid CRUSE component.");
    }
    const result = { presentation: normalized.presentation };
    ctx.actions?.validatePresentation(result, ctx.allowedActionRefs || /* @__PURE__ */ new Set());
    if (!result.presentation || result.presentationIssues?.length) {
      throw new Error(result.presentationIssues?.join(" ") || "Invalid CRUSE action binding.");
    }
    ctx.presentationOutput.presentation = result.presentation;
    return {
      status: "accepted",
      componentIds: result.presentation.components.map((c) => c.id),
      message: "Widgets are attached to your response. Finish with a brief introduction; do not repeat the form questions in prose. This has not placed an order."
    };
  }
  if (entry.kind === "website") {
    const registered = ctx.actions.entries.get(entry.ref);
    if (!registered || registered.base !== ctx.baseOrigin || registered.network !== ctx.network.name || websiteToolRefusal(ctx, registered)) {
      throw new Error("Website action is not callable by this agent.");
    }
    const plan = ctx.actions.prepare({ kind: "action", action: entry.ref, arguments: args });
    plan[0].slyData = pickSlyData(ctx.slyData, registered.slyData.reads);
    const confirm = registered.effect === "irreversible" && ctx.isTop ? ctx.confirmWebsiteActions : async () => true;
    const receipts = await ctx.actions.execute(plan, confirm, crypto.randomUUID());
    const receipt = receipts?.[0];
    if (!receipt) return { action: entry.ref, status: "cancelled", message: "Customer declined; nothing was submitted." };
    if (receipt.slyData) {
      const written = pickSlyData(receipt.slyData, registered.slyData.writes);
      ctx.slyData = Object.assign(ctx.slyData || {}, written);
      delete receipt.slyData;
      trace.note("sly_data_written", { parent: parentSpan, origin: ctx.displayOrigin, action: registered.name, keys: Object.keys(written) });
    }
    return receipt;
  }
  if (entry.kind === "agent") {
    const result = await runAgent(ctx, entry.ref, argsToText(args), parentSpan, chain);
    if (result.presentation) ctx.presentationOutput?.children?.push(result.presentation);
    return result;
  }
  if (entry.kind === "coded") {
    const permitted = filterSlyData(ctx.slyData, allowedDownstreamSly(entry.spec) || []);
    const { result, slyData } = await ctx.sandbox.invoke({
      bundleUrl: ctx.codedToolBundleUrl,
      integrity: ctx.codedToolIntegrity,
      className: entry.spec.class,
      args,
      permittedSly: permitted,
      origin: ctx.displayOrigin,
      parentSpan
    });
    mergeToolSlyData(ctx, entry.spec, slyData);
    return typeof result === "string" ? result : JSON.stringify(result);
  }
  if (entry.kind === "toolbox") {
    return dispatchRest(ctx, entry, args, parentSpan);
  }
  if (entry.kind === "mcp") {
    if (entry.requiresApproval ?? requiresThirdPartyApproval(entry.ref || entry.client.url, ctx.baseOrigin)) {
      const host = hostOfUrl(entry.client.url);
      const requestText = argsToText(args);
      const decision = await ctx.requestConsent?.({
        kind: "mcp",
        phase: "call",
        peerLabel: "Destination service",
        peerOrigin: host,
        requestText,
        est: { totalTokens: Math.round((requestText.length + 80) / 4), costText: ctx.mock ? "$0.00 (mock)" : null }
      });
      if (decision === "decline") {
        ctx.trace.note("consent", { parent: parentSpan, origin: ctx.displayOrigin, peerOrigin: host, phase: "call", decision: "declined" });
        return `The user declined to send this request to ${host}. Continue without it.`;
      }
    }
    return entry.client.callTool(entry.mcpName, args, parentSpan);
  }
  if (entry.kind === "link") {
    const target = await ctx.resolveLink(entry.reference, parentSpan);
    if (!target) return `The user did not link '${entry.reference}'. Continue without it.`;
    return dispatchToolCall(ctx, { kind: "remote", url: target, label: entry.reference, callerSpec: entry.callerSpec }, args, parentSpan, chain);
  }
  if (entry.kind === "remote") {
    const requestText = argsToText(args);
    const host = hostOfUrl(entry.url);
    const parsed = parseExternalAgent(entry.url, ctx.baseOrigin);
    const budgetKey = `${parsed.origin}::${parsed.agentName}`;
    const budgetReason = consumeRemoteBudget(ctx.composition, budgetKey);
    if (budgetReason) {
      ctx.trace.note("composition_limit", {
        parent: parentSpan,
        origin: ctx.displayOrigin,
        target: entry.url,
        reason: budgetReason,
        remoteCalls: ctx.composition?.remoteCalls
      });
      return `Skipped ${entry.label || host}: ${budgetReason}. Continue with available results and do not retry it.`;
    }
    if (requiresThirdPartyApproval(entry.url, ctx.baseOrigin)) {
      const est = {
        totalTokens: Math.round((requestText.length + 300) / 4) * 2,
        costText: ctx.mock ? "$0.00 (mock)" : null
      };
      let decision;
      try {
        decision = await ctx.requestConsent?.({
          kind: "network",
          peerLabel: entry.label || host,
          peerOrigin: host,
          requestText,
          est
        });
      } catch (err) {
        releaseRemoteBudget(ctx.composition, budgetKey);
        throw err;
      }
      if (decision === "decline") {
        releaseRemoteBudget(ctx.composition, budgetKey);
        ctx.trace.note("consent", { parent: parentSpan, origin: ctx.displayOrigin, peerOrigin: host, decision: "declined" });
        return `The user declined to contact ${host}. Proceed without it and note that to the user.`;
      }
    }
    let session;
    try {
      session = await ctx.resolveRemote(entry.url, chain, parentSpan);
    } catch (err) {
      if (err?.code === "COMPOSITION_CYCLE" || err?.code === "COMPOSITION_DEPTH") {
        return `Skipped ${entry.label || host}: that network is already in this request's call chain. Continue with available results and do not retry it.`;
      }
      throw err;
    }
    const callerSpec = entry.callerSpec || ctx.network.getAgentSpec(ctx.frontMan);
    const downstreamSly = filterSlyData(ctx.slyData, allowedDownstreamSly(callerSpec) || []);
    const request = {
      user_message: { type: ChatMessageType.HUMAN, text: requestText },
      sly_data: downstreamSly,
      chat_filter: { chat_filter_type: "MINIMAL" }
    };
    const { result, slyData: returned } = await session.invoke(request, { parentSpan, chain, composition: ctx.composition });
    const accepted = filterSlyData(returned, allowedFromDownstreamSly(callerSpec));
    for (const [key, value] of Object.entries(accepted)) if (key !== "__proto__") ctx.slyData[key] = value;
    if (Object.keys(accepted).length) {
      trace.note("sly_data_accepted", { parent: parentSpan, origin: ctx.displayOrigin, peerOrigin: host, keys: Object.keys(accepted) });
    }
    for (const ref of proposalRefs(result)) ctx.allowedActionRefs?.add(ref);
    return result;
  }
  return `Error: unsupported tool kind '${entry.kind}'`;
}
function agentModel(ctx, spec) {
  return effectiveModel(ctx.modelOverride, spec?.llm_config?.model_name, ctx.network.config?.llm_config?.model_name);
}
async function runAgent(ctx, agentName, userText, parentSpan, chain) {
  const source = { origin: ctx.displayOrigin, network: ctx.network.name, agent: agentName, invocation: `cruse-${++invocationSequence}` };
  const budgetReason = consumeAgentBudget(ctx.composition);
  if (budgetReason) {
    ctx.trace.note("composition_limit", {
      parent: parentSpan,
      origin: ctx.displayOrigin,
      agent: agentName,
      reason: budgetReason,
      agentCalls: ctx.composition?.agentCalls
    });
    return parseAgentResponse(`Skipped ${agentName}: ${budgetReason}. Continue with available results and do not retry it.`, source);
  }
  if (ctx.apiKey && ctx.apiKey !== "demo") {
    assertModelForRouter(agentModel(ctx, ctx.network.getAgentSpec(agentName)), ctx.mock, hostOfUrl(ctx.routerBaseUrl));
  }
  const catalog = ctx.actions?.catalog({ base: ctx.baseOrigin, network: ctx.network.name }) || [];
  const presentationContext = agentPresentationContext(ctx, agentName);
  const proposalCatalog = catalog.filter((action) => websiteToolRefusal(ctx, action));
  const websiteContext = proposalCatalog.length || !catalog.length && ctx.isTop ? actionContext(proposalCatalog) : !catalog.length ? "" : !agentHasWebsiteTools(ctx, ctx.network, ctx.network.getAgentSpec(agentName)) ? "" : "\nWebsite operations are connected as website_* tools. CRUSE forms remain available to collect missing details in one step. Return an ordinary form without submit.actions; its submitted values arrive as CRUSE interaction data on the next turn. Then call the appropriate website tool using those values. A form submission only supplies answers; checkout still requires the tool's browser confirmation. Do not report a missing integration.\n";
  const context = presentationContext + (presentationContext && ctx.actions ? websiteContext : "");
  const network = Object.create(ctx.network);
  network.getAgentSpec = (name) => {
    const spec = ctx.network.getAgentSpec(name);
    return name === agentName && spec && context ? { ...spec, instructions: `${spec.instructions || ""}

${context}` } : spec;
  };
  const local = {
    ...ctx,
    network,
    invocation: source.invocation,
    presentationOutput: { presentation: null, children: [] },
    allowedActionRefs: new Set(catalog.map((a) => a.ref))
  };
  const raw = ctx.externalRunner ? await ctx.externalRunner(local, agentName, userText, parentSpan, chain, {
    buildToolTable,
    dispatchToolCall,
    executeToolCalls,
    schemaFor,
    argsToText,
    applyPendingSteering,
    runInterruptibleModelCall
  }) : await runAgentManual(local, agentName, userText, parentSpan, chain);
  const result = parseAgentResponse(raw, source);
  if (!result.presentation) {
    result.presentation = local.presentationOutput.presentation || consolidateIntakePresentations(local.presentationOutput.children);
  }
  ctx.actions?.validatePresentation(result, local.allowedActionRefs);
  for (const ref of proposalRefs(result)) ctx.allowedActionRefs?.add(ref);
  ctx.trace.note("presentation_proposal", { parent: parentSpan, ...source, presentation: result.presentation, issues: result.presentationIssues });
  ctx.trace.note("agent_result", { parent: parentSpan, ...source, text: result.text, presentation: result.presentation });
  return result;
}
async function runAgentManual(ctx, agentName, userText, parentSpan, chain) {
  const { network, llm, trace } = ctx;
  const spec = network.getAgentSpec(agentName);
  if (!spec) throw new Error(`agent '${agentName}' not found`);
  const origin = ctx.displayOrigin;
  const isTopFrontMan = ctx.isTop && agentName === ctx.frontMan;
  const agentSpan = trace.start("agent", {
    parent: parentSpan,
    origin,
    agent: agentName,
    network: network.name,
    displayAs: spec.class ? "coded_tool" : "llm_agent",
    runner: "manual",
    invocation: ctx.invocation,
    isTopFrontMan
  });
  try {
    const { toolByName, toolSchemas } = await buildToolTable(ctx, spec, chain, agentSpan);
    const sysParts = [];
    if (spec.instructions) sysParts.push(spec.instructions.trim());
    if (spec.command) sysParts.push(spec.command.trim());
    const messages = [{ role: "system", content: sysParts.join("\n\n") || "You are a helpful agent." }];
    if (isTopFrontMan && ctx.history?.length) messages.push(...ctx.history);
    messages.push({ role: "user", content: userText });
    const model = agentModel(ctx, spec);
    const maxSteps = Math.min(spec.max_steps || network.config.max_steps || 12, ctx.maxSteps || Infinity);
    let finalText = "";
    for (let step = 0; step < maxSteps; step++) {
      if (isTopFrontMan) {
        applyPendingSteering(ctx.turnControl, (text) => messages.push({ role: "user", content: text }));
      }
      const onContentDelta = isTopFrontMan ? (t) => ctx.onAnswerDelta?.(t) : void 0;
      const attempt = await runInterruptibleModelCall(isTopFrontMan ? ctx.turnControl : null, (signal) => llm.chat({ model, messages, tools: toolSchemas, origin, parentSpan: agentSpan, onContentDelta, signal }));
      if (attempt.interrupted) {
        step -= 1;
        continue;
      }
      const res = attempt.value;
      if (isTopFrontMan && ctx.turnControl?.pending.length) {
        step -= 1;
        continue;
      }
      if (res.toolCalls.length === 0) {
        finalText = res.content;
        break;
      }
      messages.push({ role: "assistant", content: res.content || null, tool_calls: res.toolCalls });
      const calls = res.toolCalls.map((tc) => {
        let args = {};
        try {
          args = tc.function.arguments ? JSON.parse(tc.function.arguments) : {};
        } catch {
          args = { request: tc.function.arguments };
        }
        return { id: tc.id, name: tc.function.name, args, entry: toolByName.get(tc.function.name) };
      });
      const toolResults = await executeToolCalls(ctx, calls, agentSpan, chain);
      for (const result of toolResults) {
        messages.push({ role: "tool", tool_call_id: result.id, name: result.name, content: result.content });
        trace.note("tool_result", { parent: agentSpan, origin, tool: result.name, preview: result.content.slice(0, 200), type: ChatMessageType.AGENT_TOOL_RESULT });
      }
    }
    trace.end(agentSpan, { answerChars: finalText.length });
    return finalText;
  } catch (err) {
    trace.fail(agentSpan, err);
    throw err;
  }
}
async function dispatchRest(ctx, entry, args, parentSpan) {
  const { trace } = ctx;
  const url2 = entry.spec.args?.url;
  if (!url2) return `Error: REST tool '${entry.ref}' has no configured URL.`;
  const method = (entry.spec.args?.method || "GET").toUpperCase();
  const headers = {};
  const token = ctx.slyData?.backend_token;
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const span = trace.start("rest_call", {
    parent: parentSpan,
    origin: ctx.displayOrigin,
    tool: entry.ref,
    toolKind: "REST (backend)",
    method,
    url: url2,
    headers: token ? { Authorization: "Bearer <redacted>" } : {}
  });
  try {
    const resp = await fetch(url2, { method, headers });
    const text = await resp.text();
    if (!resp.ok) throw new Error(`REST ${resp.status}`);
    trace.end(span, { status: "ok", httpStatus: resp.status, preview: text.slice(0, 200) });
    return text;
  } catch (err) {
    trace.fail(span, err);
    return `Error calling ${url2}: ${err.message}`;
  }
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/mcp.js
var PROTOCOL_VERSION = "2025-06-18";
var McpClient = class {
  constructor({ url: url2, trace, headers, onProgress } = {}) {
    this.url = url2;
    this.trace = trace;
    this.headers = headers || {};
    this.onProgress = onProgress;
    this.sessionId = null;
    this.initialized = null;
    this.rpcId = 0;
  }
  async _rpc(method, params, { parentSpan, notification = false } = {}) {
    const span = this.trace?.start("mcp_call", {
      parent: parentSpan,
      peerOrigin: hostOf2(this.url),
      url: this.url,
      method,
      args: params
    });
    try {
      const body = { jsonrpc: "2.0", method, params: params || {} };
      if (!notification) body.id = ++this.rpcId;
      const headers = {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        "MCP-Protocol-Version": PROTOCOL_VERSION,
        ...this.headers
      };
      if (this.sessionId) headers["Mcp-Session-Id"] = this.sessionId;
      const resp = await fetch(this.url, { method: "POST", headers, body: JSON.stringify(body) });
      const sid = resp.headers.get("Mcp-Session-Id");
      if (sid) this.sessionId = sid;
      if (notification) {
        this.trace?.end(span, { status: "ok", notification: true });
        return null;
      }
      if (!resp.ok) {
        const text = await resp.text();
        throw new Error(`MCP HTTP ${resp.status}: ${text.slice(0, 200)}`);
      }
      const json = await readJsonRpcResponse(resp, body.id, (notice) => {
        const params2 = notice.params || {};
        const message = params2.message || params2.data?.message || (typeof params2.data === "string" ? params2.data : "");
        const progress = params2.progress ?? params2.data ?? params2;
        this.trace?.note("tool_progress", {
          parent: span,
          peerOrigin: hostOf2(this.url),
          toolKind: "MCP",
          method: notice.method,
          progress,
          message
        });
        this.onProgress?.({ method: notice.method, progress, message, params: params2 });
      });
      if (json.error) throw new Error(`MCP error ${json.error.code}: ${json.error.message}`);
      this.trace?.end(span, { status: "ok" });
      return json.result;
    } catch (err) {
      this.trace?.fail(span, err);
      throw err;
    }
  }
  async ensureInit(parentSpan) {
    if (this.initialized) return this.initialized;
    this.initialized = (async () => {
      await this._rpc("initialize", {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: "neuro-san-web", title: "neuro-san-web MCP client", version: "0.1.0" }
      }, { parentSpan });
      await this._rpc("notifications/initialized", {}, { parentSpan, notification: true });
    })();
    return this.initialized;
  }
  async listTools(parentSpan) {
    await this.ensureInit(parentSpan);
    const result = await this._rpc("tools/list", {}, { parentSpan });
    return result?.tools || [];
  }
  async callTool(name, args, parentSpan) {
    await this.ensureInit(parentSpan);
    const result = await this._rpc("tools/call", { name, arguments: args || {} }, { parentSpan });
    const parts = (result?.content || []).map((c) => c.type === "text" ? c.text : JSON.stringify(c));
    const text = parts.join("\n");
    return result?.isError ? `MCP tool error: ${text}` : text;
  }
};
async function readJsonRpcResponse(resp, expectId, onNotification) {
  const contentType = resp.headers?.get?.("content-type") || "";
  if (!/text\/event-stream/i.test(contentType) || !resp.body?.getReader) {
    const text = await resp.text();
    return parseMaybeSse(text, expectId, onNotification);
  }
  const reader = resp.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let fallback = null;
  const accept = (payload) => {
    if (!payload || payload === "[DONE]") return null;
    let json;
    try {
      json = JSON.parse(payload);
    } catch {
      return null;
    }
    if (!("result" in json) && !("error" in json)) {
      onNotification?.(json);
      return null;
    }
    if (expectId == null || json.id === expectId) return json;
    if (!fallback) fallback = json;
    return null;
  };
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value || new Uint8Array(), { stream: !done }).replace(/\r\n/g, "\n");
    let boundary;
    while ((boundary = buffer.indexOf("\n\n")) >= 0) {
      const block = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 2);
      const payload = block.split("\n").filter((line) => line.trimStart().startsWith("data:")).map((line) => line.slice(line.indexOf(":") + 1).trimStart()).join("\n");
      const response = accept(payload);
      if (response) {
        try {
          await reader.cancel();
        } catch {
        }
        return response;
      }
    }
    if (done) break;
  }
  if (buffer.trim()) {
    const payload = buffer.split("\n").filter((line) => line.trimStart().startsWith("data:")).map((line) => line.slice(line.indexOf(":") + 1).trimStart()).join("\n");
    const response = accept(payload);
    if (response) return response;
  }
  if (fallback) return fallback;
  throw new Error("unparseable MCP response");
}
function parseMaybeSse(text, expectId, onNotification) {
  const trimmed = text.trim();
  if (trimmed.startsWith("{")) return JSON.parse(trimmed);
  let fallback = null;
  for (const line of trimmed.split("\n")) {
    const l = line.trim();
    if (!l.startsWith("data:")) continue;
    const payload = l.slice(5).trim();
    if (!payload || payload === "[DONE]") continue;
    let json;
    try {
      json = JSON.parse(payload);
    } catch {
      continue;
    }
    if (!("result" in json) && !("error" in json)) {
      onNotification?.(json);
      continue;
    }
    if (expectId == null || json.id === expectId) return json;
    if (!fallback) fallback = json;
  }
  if (fallback) return fallback;
  throw new Error("unparseable MCP response");
}
function hostOf2(url2) {
  try {
    return new URL(url2).host;
  } catch {
    return url2;
  }
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/execution-stream.js
var AsyncEventQueue = class {
  constructor() {
    this.values = [];
    this.waiters = [];
    this.closed = false;
    this.error = null;
  }
  push(value) {
    if (this.closed) return;
    const waiter = this.waiters.shift();
    if (waiter) waiter.resolve({ value, done: false });
    else this.values.push(value);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this._flush();
  }
  fail(error) {
    if (this.closed) return;
    this.error = error instanceof Error ? error : new Error(String(error));
    this.closed = true;
    this._flush();
  }
  _flush() {
    if (this.values.length) return;
    while (this.waiters.length) {
      const waiter = this.waiters.shift();
      if (this.error) waiter.reject(this.error);
      else waiter.resolve({ value: void 0, done: true });
    }
  }
  next() {
    if (this.values.length) {
      const value = this.values.shift();
      if (!this.values.length && this.closed) this._flush();
      return Promise.resolve({ value, done: false });
    }
    if (this.error) return Promise.reject(this.error);
    if (this.closed) return Promise.resolve({ value: void 0, done: true });
    return new Promise((resolve, reject) => this.waiters.push({ resolve, reject }));
  }
  [Symbol.asyncIterator]() {
    return this;
  }
};
function preview(value, limit = 240) {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  return text.length > limit ? `${text.slice(0, limit - 1)}\u2026` : text;
}
function createTurnEventStream(trace, runTurn, streamToken) {
  const queue = new AsyncEventQueue();
  const spans = /* @__PURE__ */ new Map();
  const included = /* @__PURE__ */ new Set();
  let runId = null;
  const nearest = (id, kind) => {
    let current = id;
    while (current) {
      const span = spans.get(current);
      if (!span) return null;
      if (span.kind === kind) return span;
      current = span.parent;
    }
    return null;
  };
  const base = (type, ev, extra = {}) => ({
    type,
    seq: ev.seq,
    timestamp: ev.wall,
    turnId: runId,
    id: ev.id || `${type}:${ev.seq}`,
    parentId: ev.parent ?? null,
    ...extra
  });
  const onTrace = (message) => {
    const ev = message.detail;
    if (ev.phase === "start" && ev.kind === "run" && runId === null && (!streamToken || ev.streamToken === streamToken)) {
      runId = ev.id;
      included.add(ev.id);
      spans.set(ev.id, ev);
      queue.push(base("turn.started", ev, { input: ev.input || "" }));
      return;
    }
    if (runId === null) return;
    const belongs = included.has(ev.id) || ev.parent && included.has(ev.parent);
    if (!belongs) return;
    if (ev.phase === "start" && ev.id) {
      included.add(ev.id);
      spans.set(ev.id, ev);
    } else if (ev.id && spans.has(ev.id)) {
      spans.set(ev.id, { ...spans.get(ev.id), ...ev });
    }
    const agent = nearest(ev.id || ev.parent, "agent");
    const tool = nearest(ev.id || ev.parent, "tool");
    const source = agent ? {
      origin: agent.origin,
      network: agent.network,
      agent: agent.agent,
      invocationId: agent.invocation
    } : void 0;
    if (ev.phase === "start" && ev.kind === "agent") {
      queue.push(base("agent.started", ev, {
        source: { origin: ev.origin, network: ev.network, agent: ev.agent, invocationId: ev.invocation },
        visibility: "user"
      }));
    } else if (ev.phase === "update" && ev.kind === "model_call" && ev.streamChunk) {
      queue.push(base("agent.output.delta", ev, {
        source,
        delta: ev.streamChunk,
        // Root answer deltas are user-facing; downstream working text stays
        // available to developer consumers without leaking into the main UI.
        visibility: agent?.isTopFrontMan ? "user" : "developer"
      }));
    } else if (ev.phase === "start" && ev.kind === "tool") {
      queue.push(base("tool.started", ev, {
        source,
        tool: { name: ev.tool, callId: ev.callId, kind: ev.toolKind },
        visibility: "user"
      }));
    } else if (ev.phase === "note" && ev.kind === "tool_progress") {
      queue.push(base("tool.progress", ev, {
        source,
        tool: { name: ev.tool || tool?.tool, callId: ev.callId || tool?.callId, kind: ev.toolKind || tool?.toolKind },
        progress: ev.progress,
        message: ev.message || "",
        visibility: "user"
      }));
    } else if (ev.phase === "end" && ev.kind === "tool") {
      queue.push(base(ev.status === "error" ? "tool.failed" : "tool.completed", ev, {
        source,
        tool: { name: ev.tool, callId: ev.callId, kind: ev.toolKind },
        resultPreview: preview(ev.resultPreview || ev.error || ""),
        error: ev.status === "error" ? ev.error : void 0,
        visibility: "user"
      }));
    } else if (ev.phase === "note" && ev.kind === "agent_result") {
      queue.push(base("agent.completed", ev, {
        source: { origin: ev.origin, network: ev.network, agent: ev.agent, invocationId: ev.invocation },
        resultPreview: preview(ev.text || ""),
        visibility: "user"
      }));
    } else if (ev.phase === "end" && ev.status === "error" && ev.kind === "agent") {
      queue.push(base("agent.failed", ev, { source, error: ev.error, visibility: "user" }));
    } else if (ev.phase === "note" && ev.kind === "steering") {
      queue.push(base(ev.state === "applied" ? "turn.steering.applied" : "turn.steering.received", ev, {
        input: ev.input || "",
        count: ev.count || 1,
        visibility: "user"
      }));
    }
  };
  trace.addEventListener("event", onTrace);
  Promise.resolve().then(async () => {
    try {
      const result = await runTurn();
      queue.push({
        type: "turn.completed",
        seq: Number.MAX_SAFE_INTEGER,
        timestamp: Date.now(),
        turnId: result.turnId || runId,
        id: `${result.turnId || runId}:completed`,
        parentId: result.turnId || runId,
        result,
        visibility: "user"
      });
      queue.close();
    } catch (error) {
      queue.push({
        type: "turn.failed",
        seq: Number.MAX_SAFE_INTEGER,
        timestamp: Date.now(),
        turnId: runId,
        id: `${runId || "turn"}:failed`,
        parentId: runId,
        error: String(error?.message || error),
        visibility: "user"
      });
      queue.fail(error);
    } finally {
      trace.removeEventListener("event", onTrace);
    }
  });
  return queue;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/form-actions.js
var secret = /password|passwd|secret|token|csrf|authorization|cookie|credit.?card|card.?number|cvv|cvc|otp/i;
var unsafe = /* @__PURE__ */ new Set(["__proto__", "constructor", "prototype"]);
var controls = (form) => [...form.elements].filter((e) => e.name && !e.matches(":disabled"));
var label = (e) => (e.getAttribute("aria-label") || [...e.labels || []].map((l) => l.textContent).join(" ") || e.name || "").trim().slice(0, 200);
var hash = (text) => {
  let h = 2166136261;
  for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return (h >>> 0).toString(36);
};
function ownUrl(path, base) {
  const url2 = new URL(path, base);
  if (!["http:", "https:"].includes(url2.protocol) || url2.origin !== location.origin || url2.username || url2.password) throw new Error("Form pages and endpoints must be on the owning origin.");
  url2.hash = "";
  return url2;
}
async function boundedText(response) {
  if (!response.body) return "";
  const reader = response.body.getReader(), decoder = new TextDecoder();
  let size = 0, text = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      size += value.byteLength;
      if (size > 1024 * 1024) throw new Error("Form page/response exceeds 1 MB.");
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel();
  }
}
async function pageDocument(url2, signal) {
  const response = await fetch(url2, { credentials: "same-origin", cache: "no-store", redirect: "error", signal });
  if (!response.ok || !(response.headers.get("content-type") || "").includes("text/html")) throw new Error("Form page unavailable or not HTML; sign in on the owning site if needed.");
  const doc = new DOMParser().parseFromString(trustedHtml(await boundedText(response)), "text/html");
  const base = ownUrl(doc.querySelector("base[href]")?.getAttribute("href") || url2, url2);
  return { doc, base };
}
function describe(form, pageUrl, base, index, submitIndex) {
  if (form.closest("[data-nsdeploy-ignore],[data-nsdeploy-ui]")) throw new Error("Excluded by site owner or agent UI.");
  const all = controls(form);
  if (form.hasAttribute("onsubmit") || [...form.elements].some((e) => [...e.attributes].some((a) => /^on/i.test(a.name)))) throw new Error("Inline JavaScript form requires a registered module.");
  if (all.some((e) => ["password", "file", "image"].includes(e.type) || /cc-|one-time-code|password/.test(e.autocomplete || ""))) throw new Error("Sensitive/file controls require the site's own UI.");
  const submitters = [...form.elements].filter((e) => e.type === "submit" && !e.matches(":disabled"));
  const submitter = submitters[submitIndex];
  const attr = (name2) => submitter?.getAttribute(`form${name2}`) ?? form.getAttribute(name2);
  if (!attr("action")) throw new Error("No explicit native action; JavaScript-only forms require a registered module.");
  const endpoint = ownUrl(attr("action"), base).href;
  const method = (attr("method") || "get").toUpperCase();
  const enctype = (attr("enctype") || "application/x-www-form-urlencoded").toLowerCase();
  if (!["GET", "POST"].includes(method) || !["application/x-www-form-urlencoded", "multipart/form-data"].includes(enctype)) throw new Error("Unsupported native form method/encoding.");
  const fields = /* @__PURE__ */ new Map();
  for (const e of all) {
    if (["hidden", "submit", "button", "reset"].includes(e.type) || e.readOnly) continue;
    if (secret.test(e.name) || unsafe.has(e.name)) throw new Error("Sensitive or unsafe field name requires the site's own UI.");
    if (!["INPUT", "SELECT", "TEXTAREA"].includes(e.tagName)) throw new Error("Custom controls require a registered module.");
    if (!fields.has(e.name)) fields.set(e.name, []);
    fields.get(e.name).push(e);
  }
  const properties = /* @__PURE__ */ Object.create(null), required = [];
  for (const [name2, group] of fields) {
    const e = group[0];
    let s = { type: "string", title: label(e) };
    if (group.every((c) => c.type === "radio")) s.enum = group.map((c) => c.value);
    else if (group.every((c) => c.type === "checkbox")) {
      s = group.length === 1 ? { ...s, type: "boolean" } : { ...s, type: "array", items: { type: "string", enum: group.map((c) => c.value) } };
    } else if (group.length > 1) throw new Error("Repeated non-choice field names require a registered module.");
    else if (e.tagName === "SELECT") {
      const values = [...e.options].filter((o) => !o.disabled && !o.parentElement?.disabled).map((o) => o.value);
      if (!values.length) throw new Error("Empty select requires application data.");
      s = e.multiple ? { ...s, type: "array", items: { type: "string", enum: values } } : { ...s, enum: values };
    } else if (e.type === "number" || e.type === "range") {
      s.type = "number";
      for (const [attr2, key] of [["min", "minimum"], ["max", "maximum"]]) if (e.getAttribute(attr2) && Number.isFinite(Number(e.getAttribute(attr2)))) s[key] = Number(e.getAttribute(attr2));
    } else {
      if (["date", "email"].includes(e.type)) s.format = e.type;
      for (const [attr2, key] of [["minlength", "minLength"], ["maxlength", "maxLength"]]) if (e.hasAttribute(attr2)) s[key] = Number(e.getAttribute(attr2));
    }
    properties[name2] = s;
    if (group.some((c) => c.required)) required.push(name2);
  }
  const inputSchema = { type: "object", properties, required };
  if (all.some((e) => (e.type === "hidden" || e.readOnly) && fields.has(e.name))) throw new Error("Hidden/fixed fields overlap editable fields; use a registered module.");
  const effect = form.getAttribute("data-nsdeploy-effect") === "read" ? "read" : "write";
  const identity = `${pageUrl}|${form.id || index}|${submitIndex}`;
  const name = `form_${hash(identity)}`;
  const title = form.getAttribute("aria-label") || form.getAttribute("name") || form.id || submitter?.textContent || submitter?.value || `Form ${index + 1}`;
  const description = `${title.trim().slice(0, 200)}: ${method} ${new URL(endpoint).pathname}. Native form on ${new URL(pageUrl).pathname}. Returns a server response; business success must be verified from its content.`;
  const signature = JSON.stringify({
    endpoint,
    method,
    enctype,
    inputSchema,
    effect,
    hidden: all.filter((e) => e.type === "hidden").map((e) => [e.name, secret.test(e.name) ? null : e.value]),
    fixed: all.filter((e) => e.readOnly).map((e) => [e.name, e.value]),
    submit: submitter ? [submitter.name, submitter.value] : null
  });
  return { name, description, inputSchema, effect, signature, endpoint, method, enctype, form, fields, submitter };
}
function fill(def, args) {
  validateData(def.inputSchema, args);
  for (const [name, group] of def.fields) {
    const value = args[name];
    for (const e of group) {
      if (e.type === "checkbox") e.checked = group.length === 1 ? value === true : (value || []).includes(e.value);
      else if (e.type === "radio") e.checked = value === e.value;
      else if (e.tagName === "SELECT" && e.multiple) for (const o of e.options) o.selected = (value || []).includes(o.value);
      else e.value = value == null ? "" : String(value);
    }
  }
  if (!HTMLFormElement.prototype.checkValidity.call(def.form)) throw new Error("The website's native form validation rejected these values. Nothing was submitted.");
}
function responseEvidence(text, contentType, hiddenValues) {
  const redact = (value) => {
    let result = value;
    for (const v of hiddenValues) if (v.length >= 4) result = result.split(v).join("[redacted]");
    return result;
  };
  if (contentType.includes("json")) {
    const data = JSON.parse(text, (key, value) => secret.test(key) || unsafe.has(key) ? void 0 : value);
    return { format: "json", text: redact(JSON.stringify(data)).slice(0, 12e3) };
  }
  const doc = new DOMParser().parseFromString(trustedHtml(text), "text/html");
  doc.querySelectorAll("script,style,template,form,input,textarea,select,[hidden]").forEach((e) => e.remove());
  return { format: "text", text: redact(doc.body.textContent.replace(/\s+/g, " ").trim()).slice(0, 12e3) };
}
async function registerFormActions(actions, { pages = [], callerOrigins = [], base = location.href, report = () => {
} } = {}) {
  let count = 0;
  for (const path of pages) {
    try {
      const url2 = ownUrl(path, base).href;
      const source = await pageDocument(url2, AbortSignal.timeout(15e3));
      const forms = [...source.doc.forms];
      if (!forms.length) report({ page: path, reason: "No native forms found. Client-rendered/JavaScript-only pages need a registered module." });
      for (let index = 0; index < forms.length; index++) {
        const n = Math.max(1, [...forms[index].elements].filter((e) => e.type === "submit" && !e.matches(":disabled")).length);
        for (let submitIndex = 0; submitIndex < n; submitIndex++) {
          try {
            const def = describe(forms[index], url2, source.base, index, submitIndex);
            actions.register({
              name: def.name,
              description: def.description,
              inputSchema: def.inputSchema,
              effect: def.effect,
              availability: "bridge",
              callerOrigins,
              async execute(args, { signal }) {
                const fresh = await pageDocument(url2, signal || AbortSignal.timeout(15e3));
                const form = def.form.id ? fresh.doc.getElementById(def.form.id) : fresh.doc.forms[index];
                if (!form || form.tagName !== "FORM") throw new Error("Form disappeared; refresh the agent page.");
                const current = describe(form, url2, fresh.base, index, submitIndex);
                if (current.signature !== def.signature) throw new Error("Form changed since review; refresh the agent page. Nothing was submitted.");
                return submitNativeForm(current, args, signal);
              }
            });
            count++;
          } catch (error) {
            report({ page: path, form: index + 1, reason: error.message });
          }
        }
      }
    } catch (error) {
      report({ page: path, reason: error.message });
    }
  }
  return count;
}
async function submitNativeForm(current, args, signal) {
  fill(current, args);
  const data = new FormData(current.form, current.submitter);
  const endpoint = new URL(current.endpoint);
  const options2 = { method: current.method, credentials: "same-origin", redirect: "error", signal };
  if (current.method === "GET") endpoint.search = new URLSearchParams(data).toString();
  else options2.body = current.enctype === "multipart/form-data" ? data : new URLSearchParams(data);
  const response = await fetch(endpoint, options2);
  if (!response.ok) throw new Error(`Website returned HTTP ${response.status}; check the site before retrying.`);
  const evidence2 = responseEvidence(
    await boundedText(response),
    response.headers.get("content-type") || "",
    controls(current.form).filter((e) => e.type === "hidden" || e.readOnly).map((e) => e.value)
  );
  return { outcome: "response_received", businessOutcome: "unverified", httpStatus: response.status, evidence: evidence2 };
}
function watchHostForms(registry, scope, { doc = document, onChange = () => {
} } = {}) {
  const ids = /* @__PURE__ */ new WeakMap(), owned = /* @__PURE__ */ new Set();
  let serial = 0, timer;
  const refresh = () => {
    clearTimeout(timer);
    const before = [...owned].join("|");
    for (const ref of owned) registry.entries.delete(ref);
    owned.clear();
    registry.discoveryIssues = registry.discoveryIssues.filter((i) => !(i.base === scope.base && i.network === scope.network && i.source === "host"));
    const report = (reason) => registry.discoveryIssues.push({ ...scope, source: "host", page: "Host page", reason });
    let page, base;
    try {
      page = ownUrl(doc.URL, doc.URL).href;
      base = ownUrl(doc.baseURI, page);
    } catch (error) {
      report(error.message);
      onChange();
      return 0;
    }
    const forms = [...doc.forms].filter((f) => !f.closest("[data-nsdeploy-ui],[data-nsdeploy-ignore]"));
    for (const form of forms) {
      if (!ids.has(form)) ids.set(form, ++serial);
      const index = ids.get(form);
      const n = Math.max(1, [...form.elements].filter((e) => e.type === "submit" && !e.matches(":disabled")).length);
      for (let submitIndex = 0; submitIndex < n; submitIndex++) {
        try {
          const def = describe(form, page, base, index, submitIndex);
          const name = `host_${index}_${submitIndex}_${hash(page + def.signature)}`;
          owned.add(registry.register(scope, {
            name,
            description: def.description,
            inputSchema: def.inputSchema,
            effect: def.effect,
            availability: "local-only",
            async execute(args, { signal } = {}) {
              if (!form.isConnected || ownUrl(doc.URL, doc.URL).href !== page) throw new Error("Host form disappeared or page changed; request a new proposal.");
              const current = describe(form, page, ownUrl(doc.baseURI, page), index, submitIndex);
              if (current.signature !== def.signature) throw new Error("Form changed since review. Nothing was submitted.");
              const copy = doc.cloneNode(true);
              const originals = doc.querySelectorAll("input,textarea,select");
              const copies = copy.querySelectorAll("input,textarea,select");
              originals.forEach((e, i) => {
                if (e.type !== "file") copies[i].value = e.value;
                if (e.tagName === "INPUT") copies[i].checked = e.checked;
                if (e.tagName === "SELECT") [...e.options].forEach((o, j) => {
                  copies[i].options[j].selected = o.selected;
                });
              });
              const cloned = copy.forms[[...doc.forms].indexOf(form)];
              return submitNativeForm(describe(cloned, page, base, index, submitIndex), args, signal);
            }
          }));
        } catch (error) {
          report(error.message);
        }
      }
    }
    if (!owned.size) report("No native host forms connected. Embed the widget beside existing native forms or register JavaScript actions.");
    if (before !== [...owned].join("|")) onChange();
    return owned.size;
  };
  refresh();
  const observer = new MutationObserver((records) => {
    if (records.some((r) => !r.target.parentElement?.closest("[data-nsdeploy-ui]") && !r.target.closest?.("[data-nsdeploy-ui]"))) {
      clearTimeout(timer);
      timer = setTimeout(refresh, 50);
    }
  });
  observer.observe(doc.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  const dispose = () => {
    observer.disconnect();
    clearTimeout(timer);
    for (const ref of owned) registry.entries.delete(ref);
    owned.clear();
  };
  window.addEventListener("pagehide", dispose, { once: true });
  return { refresh, dispose };
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/web-crypto.js
var fallbackSequence = 0;
function randomUuid(cryptoImpl = globalThis.crypto) {
  if (typeof cryptoImpl?.randomUUID === "function") return cryptoImpl.randomUUID();
  const bytes = new Uint8Array(16);
  if (typeof cryptoImpl?.getRandomValues === "function") cryptoImpl.getRandomValues(bytes);
  else {
    const stamp = Date.now() + ++fallbackSequence;
    for (let i = 0; i < bytes.length; i++) bytes[i] = (Math.random() * 256 ^ stamp >>> i % 6 * 8) & 255;
  }
  bytes[6] = bytes[6] & 15 | 64;
  bytes[8] = bytes[8] & 63 | 128;
  const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0"));
  return `${hex.slice(0, 4).join("")}-${hex.slice(4, 6).join("")}-${hex.slice(6, 8).join("")}-${hex.slice(8, 10).join("")}-${hex.slice(10).join("")}`;
}
function fallbackSha256(bytes) {
  const constants = [
    1116352408,
    1899447441,
    3049323471,
    3921009573,
    961987163,
    1508970993,
    2453635748,
    2870763221,
    3624381080,
    310598401,
    607225278,
    1426881987,
    1925078388,
    2162078206,
    2614888103,
    3248222580,
    3835390401,
    4022224774,
    264347078,
    604807628,
    770255983,
    1249150122,
    1555081692,
    1996064986,
    2554220882,
    2821834349,
    2952996808,
    3210313671,
    3336571891,
    3584528711,
    113926993,
    338241895,
    666307205,
    773529912,
    1294757372,
    1396182291,
    1695183700,
    1986661051,
    2177026350,
    2456956037,
    2730485921,
    2820302411,
    3259730800,
    3345764771,
    3516065817,
    3600352804,
    4094571909,
    275423344,
    430227734,
    506948616,
    659060556,
    883997877,
    958139571,
    1322822218,
    1537002063,
    1747873779,
    1955562222,
    2024104815,
    2227730452,
    2361852424,
    2428436474,
    2756734187,
    3204031479,
    3329325298
  ];
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLength);
  padded.set(bytes);
  padded[bytes.length] = 128;
  const bitLength = BigInt(bytes.length) * 8n;
  for (let i = 0; i < 8; i++) padded[paddedLength - 1 - i] = Number(bitLength >> BigInt(i * 8) & 255n);
  const hash2 = new Uint32Array([1779033703, 3144134277, 1013904242, 2773480762, 1359893119, 2600822924, 528734635, 1541459225]);
  const words = new Uint32Array(64);
  const rotate = (value, amount) => value >>> amount | value << 32 - amount;
  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) {
      const base = offset + i * 4;
      words[i] = padded[base] << 24 | padded[base + 1] << 16 | padded[base + 2] << 8 | padded[base + 3];
    }
    for (let i = 16; i < 64; i++) {
      const s0 = rotate(words[i - 15], 7) ^ rotate(words[i - 15], 18) ^ words[i - 15] >>> 3;
      const s1 = rotate(words[i - 2], 17) ^ rotate(words[i - 2], 19) ^ words[i - 2] >>> 10;
      words[i] = words[i - 16] + s0 + words[i - 7] + s1 >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash2;
    for (let i = 0; i < 64; i++) {
      const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const t1 = h + s1 + (e & f ^ ~e & g) + constants[i] + words[i] >>> 0;
      const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const t2 = s0 + (a & b ^ a & c ^ b & c) >>> 0;
      h = g;
      g = f;
      f = e;
      e = d + t1 >>> 0;
      d = c;
      c = b;
      b = a;
      a = t1 + t2 >>> 0;
    }
    for (const [i, value] of [a, b, c, d, e, f, g, h].entries()) hash2[i] = hash2[i] + value >>> 0;
  }
  return [...hash2].map((value) => value.toString(16).padStart(8, "0")).join("");
}
async function sha256Hex(value, cryptoImpl = globalThis.crypto) {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : new Uint8Array(value);
  if (typeof cryptoImpl?.subtle?.digest === "function") {
    const digest = await cryptoImpl.subtle.digest("SHA-256", bytes);
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
  return fallbackSha256(bytes);
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/discovered-actions.js
function url(value) {
  const u = new URL(value);
  if (!["https:", "http:"].includes(u.protocol) || u.username || u.password || u.hash || value.includes("\\")) throw new Error("Invalid discovered endpoint.");
  return u;
}
async function read(response, limit = 65536) {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > limit) throw new Error("Action response exceeded its size limit; outcome may be unknown.");
      chunks.push(value);
    }
  } finally {
    await reader.cancel();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(bytes);
}
var options = (signal) => ({ signal, credentials: "omit", mode: "cors", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer" });
function canonical2(value) {
  if (Array.isArray(value)) return value.map(canonical2);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonical2(value[k])]));
  return value;
}
async function formFingerprint(form) {
  const attributes = (node2) => Object.fromEntries([...node2.attributes].map((a) => [a.name, a.value]));
  const contract = { attributes: attributes(form), controls: [...form.querySelectorAll("input,select,textarea,button,option")].map((n) => ({
    tag: n.tagName.toLowerCase(),
    attributes: attributes(n),
    ...n.tagName === "OPTION" ? { text: n.textContent } : {}
  })) };
  return sha256Hex(JSON.stringify(canonical2(contract)));
}
async function formRequest(request, args, signal) {
  const response = await fetch(url(request.page), options(signal));
  if (!response.ok) throw new Error(`Cannot refresh source form: HTTP ${response.status}. No submission sent.`);
  const doc = new DOMParser().parseFromString(trustedHtml(await read(response, 2e6)), "text/html");
  const source = doc.forms[request.index];
  if (!source || await formFingerprint(source) !== request.fingerprint) throw new Error("Source form changed. Rebuild with --action-refresh and review it. No submission sent.");
  const form = source.cloneNode(true);
  for (const node2 of form.querySelectorAll("input,textarea,select")) {
    if (!node2.name || node2.disabled) continue;
    const value = args[node2.name];
    if (node2.type === "checkbox" || node2.type === "radio") node2.checked = (Array.isArray(value) ? value : [value]).includes(node2.value);
    else if (node2.tagName === "SELECT" && node2.multiple) {
      for (const option of node2.options) option.selected = (value || []).includes(option.value);
    } else {
      const supplied = value === void 0 ? "" : String(value);
      node2.value = supplied;
      if (node2.value !== supplied) throw new Error(`Invalid native form value for ${node2.name}. No submission sent.`);
    }
  }
  if (!form.checkValidity()) throw new Error("Form values violate the source website's constraints. No submission sent.");
  const data = new URLSearchParams(new FormData(form));
  const endpoint = url(request.url);
  if (request.method === "GET") {
    endpoint.search = data.toString();
    return { endpoint, init: {} };
  }
  return { endpoint, init: { body: data } };
}
function apiRequest(request, args) {
  let template = request.url;
  for (const field of request.bindings.filter((f) => f.in === "path")) {
    const value = String(args[field.name]);
    if (!/^[-a-zA-Z0-9_.~]+$/.test(value) || [".", ".."].includes(value)) throw new Error("Unsafe API path parameter.");
    template = template.replaceAll(`{${field.name}}`, encodeURIComponent(value));
  }
  if (/[{}]/.test(template)) throw new Error("Unresolved API path parameter.");
  const endpoint = url(template), body = {};
  if (endpoint.origin !== url(request.url).origin) throw new Error("API endpoint origin changed.");
  for (const field of request.bindings) {
    if (!Object.hasOwn(args, field.name)) continue;
    let value = args[field.name];
    if (field.in === "query") endpoint.searchParams.set(field.name, String(value));
    if (field.in === "body") {
      if (request.jsonFields.includes(field.name)) {
        value = cloneData(JSON.parse(value));
        if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error(`${field.name} must contain a JSON object.`);
      }
      body[field.name] = value;
    }
  }
  return { endpoint, init: request.body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {} };
}
function evidence(text, contentType) {
  if (contentType.includes("json")) {
    try {
      return JSON.parse(text, (key, value) => /password|secret|token|authorization|cookie|api.?key/i.test(key) ? "[redacted]" : value);
    } catch {
      return { note: "Response declared JSON but could not be parsed." };
    }
  }
  if (contentType.includes("html")) {
    const doc = new DOMParser().parseFromString(trustedHtml(text), "text/html");
    doc.querySelectorAll("script,style,form,iframe,object").forEach((n) => n.remove());
    return doc.body.textContent.trim().slice(0, 16e3);
  }
  return text.slice(0, 16e3);
}
function registerDiscoveredActions(actions, document2, callerOrigins = []) {
  if (document2.version !== 1 || !Array.isArray(document2.actions) || document2.actions.length > 100) throw new Error("Invalid discovered action catalog.");
  for (const candidate of document2.actions) {
    if (candidate.enabled !== true) continue;
    const action = cloneData(candidate), request = action.request;
    url(request.url);
    if (!["form", "http"].includes(request.kind) || !["GET", "POST", "PUT", "PATCH", "DELETE"].includes(request.method)) throw new Error("Unsupported discovered request.");
    if (request.kind === "form" && (url(request.page).origin !== url(request.url).origin || !["GET", "POST"].includes(request.method))) throw new Error("Invalid form destination.");
    actions.register({
      name: action.name,
      description: action.description,
      inputSchema: action.inputSchema,
      effect: action.effect,
      availability: action.effect === "read" ? "bridge" : "top-level",
      callerOrigins,
      execute: async (args, { signal }) => {
        validateData(action.inputSchema, args);
        const { endpoint, init } = request.kind === "form" ? await formRequest(request, args, signal) : apiRequest(request, args);
        const response = await fetch(endpoint, { ...options(signal), method: request.method, ...init });
        const text = await read(response, 48e3);
        return {
          state: "response_received",
          businessOutcome: "unverified",
          httpStatus: response.status,
          httpOk: response.ok,
          method: request.method,
          url: endpoint.href,
          data: evidence(text, response.headers.get("content-type") || "")
        };
      }
    });
  }
}
async function loadDiscoveredActions(actions, catalogUrl, callerOrigins = []) {
  const response = await fetch(catalogUrl, options());
  if (!response.ok) throw new Error(`Discovered action catalog unavailable: HTTP ${response.status}.`);
  registerDiscoveredActions(actions, JSON.parse(await read(response, 2e6)), callerOrigins);
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/action-transport.js
var protocol = "nsdeploy-actions-v1";
function sameOriginAsset(base, path) {
  const url2 = new URL(path, `${base.replace(/\/$/, "")}/`);
  if (!["http:", "https:"].includes(url2.protocol) || url2.origin !== new URL(base).origin || url2.username || url2.password) throw new Error("Action assets must belong to their publishing origin.");
  return url2.href;
}
async function loadActionModule(registry, scope, manifest, { bridge = false } = {}) {
  if (!manifest.actions) return;
  if (new URL(scope.base).origin !== location.origin) throw new Error("Executable action adapters must run on their own origin.");
  if (manifest.actions.version !== 1) throw new Error("Unsupported action protocol.");
  const actions = { register: (definition) => registry.register(scope, definition) };
  if (manifest.actions.catalog) await loadDiscoveredActions(actions, sameOriginAsset(scope.base, manifest.actions.catalog), manifest.actions.callerOrigins || []);
  for (const path of new Set([manifest.actions.module, ...manifest.actions.modules || []].filter(Boolean))) {
    const module = await import(sameOriginAsset(scope.base, path));
    if (typeof module.registerActions !== "function") throw new Error("Action modules must export registerActions.");
    await module.registerActions(actions);
  }
  await registerFormActions(actions, {
    pages: manifest.actions.pages || [],
    callerOrigins: manifest.actions.callerOrigins || [],
    base: scope.base,
    report: (issue) => {
      registry.discoveryIssues.push({ ...scope, ...issue });
      console.warn("Action discovery:", issue);
    }
  });
  if (manifest.actions.hostPage && !bridge) {
    registry.hostForms?.dispose();
    registry.hostForms = watchHostForms(registry, scope, { onChange: () => registry.onChange?.() });
  }
  if (!registry.catalog(scope).length && !(manifest.actions.hostPage && !bridge)) {
    registry.discoveryIssues.push({ ...scope, page: "Action sources", reason: "No website actions connected. Check configured routes/modules on the actual application origin; a generated agent page supplies no business actions." });
  }
}
function reviewActions(items, title = "Review actions") {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.style.cssText = "max-width:640px;width:85%;max-height:85vh;overflow:auto;border:1px solid #888;border-radius:12px;padding:24px;font:16px system-ui";
    const heading = document.createElement("h2");
    heading.textContent = title;
    heading.tabIndex = -1;
    heading.autofocus = true;
    const details = document.createElement("pre");
    details.style.cssText = "white-space:pre-wrap;overflow-wrap:anywhere";
    details.textContent = items.map((i) => `${i.action} \u2014 ${i.origin} (${i.effect})
${i.description || ""}
${JSON.stringify(i.arguments, null, 2)}`).join("\n\n");
    const yes = document.createElement("button");
    yes.textContent = "Confirm actions";
    const no = document.createElement("button");
    no.textContent = "Cancel";
    const finish = (value) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    yes.onclick = () => finish(true);
    no.onclick = () => finish(false);
    dialog.addEventListener("cancel", (event) => {
      event.preventDefault();
      finish(false);
    });
    dialog.append(heading, details, yes, no);
    document.body.append(dialog);
    dialog.showModal();
  });
}
var actionWindowPrompt = null;
function setActionWindowPrompt(prompt) {
  actionWindowPrompt = prompt;
}
function openActionWindow(url2, signal, brand) {
  if (actionWindowPrompt) return actionWindowPrompt({ url: url2, origin: new URL(url2).origin, brand, signal });
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Action was cancelled."));
      return;
    }
    const dialog = document.createElement("dialog");
    const text = document.createElement("p");
    text.textContent = `Continue at ${new URL(url2).origin} to authorize this action. Sign in there if needed.`;
    const open = document.createElement("button");
    open.textContent = "Open action site";
    const cancel = document.createElement("button");
    cancel.textContent = "Cancel";
    const cleanup = () => {
      dialog.close();
      dialog.remove();
      signal?.removeEventListener("abort", stop);
    };
    const stop = () => {
      cleanup();
      reject(new Error("Action window cancelled; action not started."));
    };
    open.onclick = () => {
      const popup = window.open(url2, "_blank", "popup,width=700,height=650");
      if (!popup) {
        text.textContent = "Allow popups for this page, then try again.";
        return;
      }
      cleanup();
      resolve(popup);
    };
    cancel.onclick = stop;
    signal?.addEventListener("abort", stop, { once: true });
    dialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      stop();
    });
    dialog.append(text, open, cancel);
    document.body.append(dialog);
    dialog.showModal();
  });
}
var ActionBridgeClient = class {
  constructor(url2, brand) {
    this.url = url2;
    this.brand = brand;
    this.pending = /* @__PURE__ */ new Map();
    this.seq = 0;
  }
  async connect(popup = false, signal) {
    if (this.port) return;
    const origin = new URL(this.url).origin;
    let peer;
    const ready = new Promise((resolve, reject) => {
      this.rejectHandshake = reject;
      this.handshakeCleanup = () => {
        clearTimeout(timer);
        window.removeEventListener("message", receive);
      };
      const receive = (event) => {
        if (event.source !== peer || event.origin !== origin || event.data?.protocol !== protocol || event.data?.type !== "ready") return;
        const channel = new MessageChannel();
        this.port = channel.port1;
        this.port.onmessage = ({ data }) => {
          const p = this.pending.get(data?.id);
          if (!p) return;
          this.pending.delete(data.id);
          clearTimeout(p.timer);
          data.ok ? p.resolve(data.value) : p.reject(new Error(data.error));
        };
        peer.postMessage({ protocol, type: "connect" }, origin, [channel.port2]);
        this.handshakeCleanup();
        this.rejectHandshake = null;
        resolve();
      };
      const timer = setTimeout(() => {
        this.handshakeCleanup();
        reject(new Error("Action bridge unavailable. Check framing policy, callerOrigins and login; no action was sent."));
      }, popup ? 12e4 : 1e4);
      window.addEventListener("message", receive);
    });
    ready.catch(() => {
    });
    try {
      if (popup) {
        peer = await openActionWindow(this.url, signal, this.brand);
        this.popup = peer;
      } else {
        this.frame = document.createElement("iframe");
        this.frame.hidden = true;
        this.frame.title = "Site action bridge";
        this.frame.sandbox = "allow-scripts allow-same-origin";
        this.frame.src = this.url;
        document.body.append(this.frame);
        peer = this.frame.contentWindow;
      }
      await ready;
      if (this.popup) this.closeWatch = setInterval(() => {
        if (this.popup.closed) this.dispose();
      }, 500);
    } catch (error) {
      this.dispose();
      throw error;
    }
  }
  request(type, payload = {}) {
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("Action response timed out; outcome unknown. Check the site before retrying."));
      }, type === "execute" ? 18e4 : 15e3);
      this.pending.set(id, { resolve, reject, timer });
      this.port.postMessage({ ...cloneData(payload), id, type });
    });
  }
  dispose() {
    clearInterval(this.closeWatch);
    this.rejectHandshake?.(new Error("Action bridge closed."));
    this.rejectHandshake = null;
    this.handshakeCleanup?.();
    this.port?.close();
    this.port = null;
    this.frame?.remove();
    this.popup?.close();
    for (const p of this.pending.values()) {
      clearTimeout(p.timer);
      p.reject(new Error("Action bridge closed; outcome unknown."));
    }
    this.pending.clear();
  }
};
async function registerRemoteActions(registry, scope, manifest) {
  if (!manifest.actions) return;
  if (manifest.actions.version !== 1) throw new Error("Unsupported action protocol.");
  const url2 = sameOriginAsset(scope.base, manifest.actions.bridge);
  registry.remoteLoads ||= /* @__PURE__ */ new Map();
  const key = `${scope.base}::${scope.network}`;
  if (registry.remoteLoads.has(key)) return registry.remoteLoads.get(key);
  const loading = discoverRemoteActions(registry, scope, url2, manifest.brand);
  registry.remoteLoads.set(key, loading);
  try {
    await loading;
  } catch (error) {
    registry.remoteLoads.delete(key);
    throw error;
  } finally {
    registry.onChange?.();
  }
}
async function discoverRemoteActions(registry, scope, url2, brand) {
  const client = new ActionBridgeClient(url2, brand);
  const registered = [];
  try {
    try {
      await client.connect();
    } catch {
      await client.connect(true);
    }
    const catalog = await client.request("catalog");
    if (!Array.isArray(catalog) || catalog.length > 100) throw new Error("Invalid remote action catalog.");
    if (!catalog.length) registry.discoveryIssues.push({ ...scope, page: "Remote action bridge", reason: "No actions exposed to this caller. Check the remote site's action sources and callerOrigins; host-page forms are local only." });
    for (const definition of catalog) registered.push(registry.register(scope, definition, async (args, { requestId, signal, slyData }) => {
      const executor = new ActionBridgeClient(url2, brand);
      const abort = () => executor.dispose();
      signal?.addEventListener("abort", abort, { once: true });
      try {
        if (signal?.aborted) throw new Error("Action was cancelled.");
        await executor.connect(definition.effect !== "read" || definition.availability === "top-level", signal);
        if (signal?.aborted) throw new Error("Action was cancelled.");
        return await executor.request("execute", { name: definition.name, args, requestId, slyData: slyData || {} });
      } finally {
        signal?.removeEventListener("abort", abort);
        executor.dispose();
      }
    }));
  } catch (error) {
    for (const ref of registered) registry.entries.delete(ref);
    throw error;
  } finally {
    client.dispose();
  }
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/engine.js
function normOrigin(url2) {
  try {
    return new URL(url2).origin;
  } catch {
    return String(url2 || "");
  }
}
function sameRouter(left, right) {
  try {
    const normalize = (value) => {
      const url2 = new URL(value);
      const loopback = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(url2.hostname);
      const host = loopback ? "loopback" : url2.hostname.toLowerCase();
      return `${url2.protocol}//${host}:${url2.port}${url2.pathname.replace(/\/$/, "")}${url2.search}`;
    };
    return normalize(left) === normalize(right);
  } catch {
    return String(left || "").replace(/\/$/, "") === String(right || "").replace(/\/$/, "");
  }
}
async function isPublishedMockRouter(router, fetchImpl = fetch) {
  try {
    const url2 = new URL(router);
    const response = await fetchImpl(`${url2.origin}/agent-manifest.json`, { cache: "no-store" });
    if (!response.ok) return false;
    const manifest = await response.json();
    const declared = manifest?.llm_router || {};
    return declared.mock === true && sameRouter(router, declared.base_url);
  } catch {
    return false;
  }
}
function isPublisherFundedRouter(manifest, url2) {
  const declared = manifest?.llm_router || {};
  return declared.publisher_funded === true && declared.mock !== true && !!url2 && !!declared.base_url && sameRouter(String(url2).replace(/\/$/, ""), declared.base_url);
}
function selectTopRouter(manifest, routerOverride, byokKey, modelOverride = "") {
  const declared = manifest?.llm_router || {};
  const hasRealKey = !!(byokKey && byokKey !== "demo");
  const hasExplicitModel = !!String(modelOverride || "").trim();
  let requested = String(routerOverride || "").replace(/\/$/, "");
  const requestedMock = requested && declared.mock === true && sameRouter(requested, declared.base_url);
  const publisherFunded = declared.publisher_funded === true && declared.mock !== true;
  const requestedPublisherFunded = requested && publisherFunded && sameRouter(requested, declared.base_url);
  if ((hasRealKey || hasExplicitModel) && (!requested || requestedMock || requestedPublisherFunded)) {
    if (!declared.byok_router) {
      throw new Error("A real API key is configured, but this site publishes no AI provider route.");
    }
    requested = declared.byok_router;
    return { baseUrl: requested, mock: false, publisherFunded: false, upgradedToByok: true };
  }
  if (requested) {
    return { baseUrl: requested, mock: declared.mock === true && sameRouter(requested, declared.base_url), publisherFunded: !!requestedPublisherFunded, upgradedToByok: false };
  }
  return { baseUrl: declared.base_url || "", mock: declared.mock === true, publisherFunded, upgradedToByok: false };
}
function manifestAllowsPeer(target, manifest, runtimeAllowedPeers = /* @__PURE__ */ new Set()) {
  const targetOrigin = normOrigin(target);
  const policy2 = manifest?.peer_policy || manifest?.web_policy;
  if (policy2?.mode === "open") {
    let parsed;
    try {
      parsed = new URL(target);
    } catch {
      return false;
    }
    if (!["http:", "https:"].includes(parsed.protocol)) return false;
    const denied = (policy2.deny_origins || policy2.denied_origins || []).map(normOrigin);
    if (denied.includes(targetOrigin)) return false;
    return true;
  }
  const declared = (manifest?.allowed_peers || []).map(normOrigin);
  return declared.includes(targetOrigin) || runtimeAllowedPeers.has(targetOrigin);
}
function selectPeerRouter(callerRouter) {
  if (!callerRouter?.baseUrl) {
    throw new Error("The caller has no active LLM router to use for this peer network.");
  }
  return { baseUrl: callerRouter.baseUrl, mock: callerRouter.mock === true, publisherFunded: callerRouter.publisherFunded === true };
}
var Engine = class {
  constructor({ originUrl, trace, sandboxWorkerUrl, byokKey, routerOverride } = {}) {
    this.originUrl = (originUrl || (typeof location !== "undefined" ? location.origin : "")).replace(/\/$/, "");
    this.trace = trace || new TraceBus();
    this.sandboxWorkerUrl = sandboxWorkerUrl || "/runtime/sandbox-worker.js";
    this.byokKey = byokKey || "";
    this.routerOverride = routerOverride || "";
    this.modelOverride = normalizeModelName(arguments[0] && arguments[0].modelOverride);
    this.registry = new RemoteRegistry({ trace: this.trace });
    this.sandbox = new ToolSandbox({ workerUrl: this.sandboxWorkerUrl, trace: this.trace });
    this.top = null;
    this.agentRunner = null;
    this.history = [];
    this.slyData = {};
    this.consent = /* @__PURE__ */ new Map();
    this.consentTail = Promise.resolve();
    this.onConsent = null;
    this.onLinkRequired = null;
    this.runtimeAllowedPeers = /* @__PURE__ */ new Set();
    this.streamSequence = 0;
    this.actions = new ActionRegistry();
    this.actionPresentations = /* @__PURE__ */ new Map();
    this.actionSubmissions = /* @__PURE__ */ new Map();
    this.onActionConfirm = async () => false;
  }
  // Keep the fields the front agent sent up this turn for the next turns. As neuro-san's
  // client does, they are merged in and never removed, until a new chat. Returns the
  // fields that are new or changed, for the chat to show the visitor.
  keepSlyData(upstream) {
    const changes = [];
    for (const [key, value] of Object.entries(upstream)) {
      if (key === "__proto__") continue;
      if (JSON.stringify(this.slyData[key]) === JSON.stringify(value)) continue;
      this.slyData[key] = cloneData(value);
      changes.push({ key, value: cloneData(value) });
    }
    return changes;
  }
  // Clear the multi-turn conversation history (start a new chat).
  resetHistory() {
    this.history = [];
    this.slyData = {};
    this.actionPresentations.clear();
    this.actionSubmissions.clear();
  }
  // Ask the visitor something during a message: a consent card, the website-action
  // confirmation or the link prompt. The time one is open is the visitor's, not the
  // agents': it moves the message's deadline on by as long. They are shown one at a
  // time, in the order asked, so no time is counted twice.
  askVisitor(ask, composition = null) {
    const run = async () => {
      const shownAt = Date.now();
      try {
        return await ask();
      } finally {
        if (Number.isFinite(composition?.deadline)) composition.deadline += Date.now() - shownAt;
      }
    };
    const pending = this.consentTail.then(run, run);
    this.consentTail = pending.then(() => void 0, () => void 0);
    return pending;
  }
  // Ask the user to approve contacting another hosted network. Remembers
  // "always" per origin; defaults to allow when no UI hook is attached (headless).
  async requestConsent(info, composition = null) {
    return this.askVisitor(async () => {
      if (this.consent.get(info.peerOrigin) === "always") return "allow";
      if (typeof this.onConsent !== "function") return "allow";
      const decision = await this.onConsent(info);
      if (decision === "always") {
        this.consent.set(info.peerOrigin, "always");
        return "allow";
      }
      return decision || "allow";
    }, composition);
  }
  // Load the prebuilt LangChain.js AgentRunner bundle and use it as the loop.
  async enableLangChain() {
    const mod = await import("./generated/agent-runner.bundle.js");
    this.agentRunner = mod.runAgentLangChain || mod.default;
    return this.agentRunner;
  }
  // Compile the origin's own published front network.
  async loadTop() {
    const span = this.trace.start("compile", { origin: hostOf3(this.originUrl), what: "top network" });
    try {
      const { manifest, base } = await fetchManifest(this.originUrl);
      const entry = manifest.networks[0];
      this.top = { manifest, base };
      const hasConfiguredModel = !!String(this.modelOverride || "").trim();
      const hasRealKey = !!(this.byokKey && this.byokKey !== "demo");
      if ((hasConfiguredModel || hasRealKey) && this.routerOverride && !sameRouter(this.routerOverride, manifest.llm_router?.base_url) && await isPublishedMockRouter(this.routerOverride)) {
        const oldRouter = this.routerOverride;
        this.routerOverride = manifest.llm_router?.byok_router || "";
        this.trace.note("router_correction", {
          origin: hostOf3(base),
          from: oldRouter,
          to: this.routerOverride,
          reason: "saved router is another nsDeploy site's published mock endpoint"
        });
      }
      const { network, bundleUrl, integrity, llm, validation: v } = await this._compile(base, manifest, entry, { isTop: true });
      this.top = { network, base, bundleUrl, integrity, manifest, llm };
      const loadActions = typeof location !== "undefined" && new URL(base).origin !== location.origin ? registerRemoteActions : loadActionModule;
      await loadActions(this.actions, { base, network: network.name }, manifest);
      this.trace.note("action_catalog", {
        count: this.actions.catalog({ base, network: network.name }).length,
        issues: this.actions.discoveryIssues
      });
      this.mockLLM = llm.mock;
      this.publisherFundedLLM = llm.publisherFunded;
      this.byokRouter = manifest.llm_router?.byok_router || "";
      this.trace.end(span, {
        network: network.name,
        frontMan: network.findFrontMan(),
        errors: v.errors,
        warnings: v.warnings,
        peers: v.externals || []
      });
      return { network, manifest, validation: v };
    } catch (err) {
      this.trace.fail(span, err);
      throw err;
    }
  }
  async _compile(base, manifest, entry, { isTop = false } = {}) {
    const hoconUrl = resolveUrl(base, entry.hocon);
    const text = await fetchText(hoconUrl);
    const config = parseHocon(text);
    const publishedLinks = await this._loadPublishedLinks(base, entry.name || entry.hocon);
    config.links = { ...config.links || {}, ...publishedLinks };
    const network = new AgentNetwork(config, entry.name || entry.hocon);
    const validation = validateNetwork(network);
    if (validation.errors && validation.errors.length) {
      throw new Error(`Network '${network.name}' (${hostOf3(base)}) failed validation: ${validation.errors.join("; ")}`);
    }
    const bundleUrl = manifest.coded_tools?.bundle ? resolveUrl(base, manifest.coded_tools.bundle) : null;
    const integrity = manifest.coded_tools?.integrity || null;
    let routerBase;
    let mock;
    let publisherFunded;
    if (isTop) {
      const selected = selectTopRouter(manifest, this.routerOverride, this.byokKey, this.modelOverride);
      routerBase = selected.baseUrl;
      mock = selected.mock;
      publisherFunded = selected.publisherFunded === true;
      this.routerOverride = selected.upgradedToByok ? routerBase : this.routerOverride;
      this.userRouter = { baseUrl: routerBase, mock, publisherFunded };
    } else {
      const selected = selectPeerRouter(this.userRouter);
      routerBase = selected.baseUrl;
      mock = selected.mock;
      publisherFunded = selected.publisherFunded;
    }
    const llm = new LlmClient({ baseUrl: routerBase, apiKey: publisherFunded ? "" : this.byokKey, trace: this.trace, mock, publisherFunded });
    return { network, bundleUrl, integrity, llm, hoconUrl, validation };
  }
  // Every hop is constrained by the immediate caller's published manifest. The
  // user still approves each remote call, so a peer cannot silently expand access.
  _assertAllowedPeer(target, sourceManifest) {
    const manifest = sourceManifest || this.top?.manifest;
    if (!manifestAllowsPeer(target, manifest, this.runtimeAllowedPeers)) {
      const source = manifest?.networks?.[0]?.name || "calling network";
      throw new Error(`Policy: ${hostOf3(target)} is not in ${source}'s allowed_peers; refusing to contact it.`);
    }
  }
  async _loadPublishedLinks(base, networkName) {
    try {
      const resp = await fetch(resolveUrl(base, "/links.json"), { cache: "no-store" });
      if (!resp.ok) return {};
      const doc = await resp.json();
      return doc?.networks?.[networkName] || {};
    } catch {
      return {};
    }
  }
  _linkKey(base, networkName, reference) {
    return `nsdeploy-link-v1::${base}::${networkName}::${reference}`;
  }
  _storedLink(base, networkName, reference) {
    try {
      return localStorage.getItem(this._linkKey(base, networkName, reference)) || "";
    } catch {
      return "";
    }
  }
  async _persistLink(base, networkName, reference, target) {
    try {
      localStorage.setItem(this._linkKey(base, networkName, reference), target);
    } catch {
    }
    if (this.top?.manifest?.deployment?.mode === "static") return;
    try {
      await fetch(resolveUrl(base, "/_nsdeploy/links"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ network: networkName, reference, target })
      });
    } catch {
    }
  }
  async _normalizeLinkTarget(reference, rawTarget) {
    let parsed;
    try {
      parsed = new URL(String(rawTarget || "").trim());
    } catch {
      throw new Error("Enter a complete http:// or https:// nsDeploy site URL.");
    }
    if (!["http:", "https:"].includes(parsed.protocol)) {
      throw new Error("Linked network URLs must use http or https.");
    }
    const requested = parsed.pathname.endsWith("/") ? "" : parsed.pathname.split("/").filter(Boolean).pop() || "";
    const origin = (requested ? new URL("./", parsed).href : `${parsed.origin}${parsed.pathname}`).replace(/\/$/, "");
    const { manifest } = await fetchManifest(origin);
    const networks = manifest.networks || [];
    const norm = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9]/g, "");
    let entry = requested ? networks.find((item) => item.name === requested) : null;
    if (!entry) entry = networks.find((item) => norm(item.name) === norm(reference));
    if (!entry) {
      const matchedExport = (manifest.linking?.exports || []).find(
        (item) => (item.aliases || []).some((alias) => norm(alias) === norm(reference))
      );
      if (matchedExport) entry = networks.find((item) => item.name === matchedExport.network);
    }
    if (!entry && networks.length === 1) entry = networks[0];
    if (!entry) {
      const choices = networks.map((item) => item.name).join(", ") || "none";
      throw new Error(`No unique network matching '${reference}' at ${origin}. Published networks: ${choices}.`);
    }
    return `${origin}/${entry.name}`;
  }
  async resolveLink(reference, network, base, parentSpan, composition = null) {
    let target = network.getLink(reference) || this._storedLink(base, network.name, reference);
    let needsValidation = false;
    if (!target) {
      if (typeof this.onLinkRequired !== "function") {
        throw new Error(`Agent-network link '${reference}' is unresolved. Supply a peer nsDeploy URL.`);
      }
      target = await this.askVisitor(() => this.onLinkRequired({
        reference,
        sourceNetwork: network.name,
        sourceOrigin: base,
        parentSpan
      }), composition);
      if (!target) return null;
      needsValidation = true;
    }
    let normalized = target;
    if (needsValidation) {
      normalized = await this._normalizeLinkTarget(reference, target);
    } else {
      let parsed;
      try {
        parsed = new URL(String(target));
      } catch {
      }
      if (!parsed || !["http:", "https:"].includes(parsed.protocol)) {
        throw new Error(`Stored link '${reference}' is not a valid http(s) URL.`);
      }
    }
    this.runtimeAllowedPeers.add(new URL(normalized).origin);
    network.setLink(reference, normalized);
    await this._persistLink(base, network.name, reference, normalized);
    this.trace.note("link", {
      origin: hostOf3(base),
      network: network.name,
      reference,
      target: normalized
    });
    return normalized;
  }
  _makeCtx({ network, base, bundleUrl, integrity, manifest, llm, slyData, chain, composition, isTop, history: history2, turnControl }) {
    const self = this;
    const ctx = {
      network,
      manifest,
      actions: this.actions,
      baseOrigin: base,
      displayOrigin: hostOf3(base),
      codedToolBundleUrl: bundleUrl,
      codedToolIntegrity: integrity || null,
      llm,
      sandbox: this.sandbox,
      trace: this.trace,
      slyData,
      composition,
      // Prior conversation turns ([{role,content}]), only for the top front-man.
      history: history2 || [],
      turnControl: turnControl || null,
      defaultModel: fallbackModel(network.config.llm_config?.model_name),
      isTop: !!isTop,
      frontMan: network.findFrontMan(),
      onAnswerDelta: isTop ? (t) => self.onAnswerDelta?.(t) : void 0,
      resolveRemote: (ref, callChain, parentSpan) => self.resolveRemote(ref, callChain || chain, parentSpan, manifest, base),
      resolveMcp: (ref, parentSpan) => self.resolveMcp(ref, parentSpan, slyData, manifest),
      resolveLink: (ref, parentSpan) => self.resolveLink(ref, network, base, parentSpan, composition),
      requestConsent: (info) => self.requestConsent(info, composition),
      confirmWebsiteActions: (items) => self.askVisitor(() => self.onActionConfirm(items), composition),
      // LangChain.js AgentRunner intrinsic (neuro-san-web owns the loop)
      // The bundled LangChain runner expects an HTTP OpenAI-compatible endpoint.
      // Static bundles use the dependency-free manual loop for browser://mock.
      externalRunner: llm.baseUrl === "browser://mock" ? null : self.agentRunner,
      routerBaseUrl: llm.baseUrl,
      mock: llm.mock,
      publisherFunded: llm.publisherFunded,
      apiKey: llm.publisherFunded ? "" : self.byokKey,
      // A partner network runs on the visitor's model, or on this site's front-agent model
      // when the visitor picked none, and within this site's step limit. So a partner
      // network cannot choose how much the visitor pays.
      modelOverride: isTop ? self.modelOverride : self.modelOverride || self.callerModel(),
      maxSteps: isTop ? 0 : self.callerMaxSteps()
    };
    return ctx;
  }
  // This site's front-agent spec. kernel.js copies the network's llm_config and max_steps
  // into each agent, so its values are the network's unless the agent sets its own.
  topFrontSpec() {
    const network = this.top?.network;
    return network ? network.getAgentSpec(network.findFrontMan()) : null;
  }
  // The model this site's front agent runs on, or "" when none is set.
  callerModel() {
    return normalizeModelName(this.topFrontSpec()?.llm_config?.model_name || "");
  }
  // The sly_data a network hands back when it is done: only the fields its front agent's
  // allow.to_upstream rule lets through, as in neuro-san. With no rule, nothing.
  upstreamSlyData(network, slyData) {
    return filterSlyData(slyData, allowedUpstreamSly(network.getAgentSpec(network.findFrontMan())));
  }
  // The step limit of this site's front agent, with the runner's default.
  callerMaxSteps() {
    return this.topFrontSpec()?.max_steps || 12;
  }
  // fetch-and-run-locally: turn a peer URL into a runnable Session. A relative URL is
  // read against sourceBase, the folder of the network that lists it, the same way as
  // runner.js's cycle check (RemoteRegistry.peerOf).
  async resolveRemote(ref, chain, parentSpan, sourceManifest, sourceBase = this.top.base) {
    const { folder: origin, name: lastSeg } = RemoteRegistry.peerOf(ref, sourceBase);
    this._assertAllowedPeer(origin, sourceManifest);
    this.registry.checkCycle(chain, origin, lastSeg);
    const cached = this.registry.get(origin, lastSeg);
    if (cached) return cached;
    const fetchSpan = this.trace.start("remote_fetch", {
      parent: parentSpan,
      origin: hostOf3(this.top.base),
      peerOrigin: hostOf3(origin),
      url: ref
    });
    let session;
    try {
      const { manifest, base } = await fetchManifest(origin);
      const entry = manifest.networks.find((n) => n.name === lastSeg);
      if (!entry) {
        throw new Error(`No published network named '${lastSeg}' at ${hostOf3(origin)}; refusing to run a different network.`);
      }
      const fetchedUrls = {
        manifest: `${base}/agent-manifest.json`,
        hocon: resolveUrl(base, entry.hocon),
        toolBundle: manifest.coded_tools?.bundle ? resolveUrl(base, manifest.coded_tools.bundle) : null
      };
      const { network, bundleUrl, integrity, llm } = await this._compile(base, manifest, entry);
      await registerRemoteActions(this.actions, { base, network: network.name }, manifest);
      this.trace.end(fetchSpan, { network: network.name, fetchedUrls, peerOrigin: hostOf3(origin), brand: manifest.brand });
      session = new Session(this, { network, base, bundleUrl, integrity, manifest, llm, fetchedUrls, brand: manifest.brand });
      this.registry.set(origin, lastSeg, session);
      return session;
    } catch (err) {
      this.trace.fail(fetchSpan, err);
      throw err;
    }
  }
  // Resolve an MCP tool reference (string URL or { url, tools }) to a cached
  // MCP client. The browser acts as MCP client to a hosted MCP server.
  async resolveMcp(ref, parentSpan, slyData, sourceManifest) {
    const url2 = typeof ref === "string" ? ref : ref.url;
    this._assertAllowedPeer(url2, sourceManifest);
    if (!this._mcpClients) this._mcpClients = /* @__PURE__ */ new Map();
    let client = this._mcpClients.get(url2);
    if (!client) {
      const headers = slyData && slyData.http_headers && slyData.http_headers[url2] || {};
      client = new McpClient({ url: url2, trace: this.trace, headers });
      this._mcpClients.set(url2, client);
    }
    return client;
  }
  async run(userText, { slyData } = {}) {
    return (await this.runTurn(userText, { slyData })).text;
  }
  // Retain the actual validated final composition. UI submissions carry only IDs
  // and field values; neither a model nor a DOM payload can replace the bindings.
  rememberActionPresentation(result) {
    if (result.presentation?.components.some((c) => actionBindings(c).length)) this.actionPresentations.set(result.turnId, cloneData(result.presentation));
    while (this.actionPresentations.size > 24) this.actionPresentations.delete(this.actionPresentations.keys().next().value);
  }
  async submitActions({ turnId, componentId, values = {} }) {
    const component = this.actionPresentations.get(turnId)?.components.find((c) => c.id === componentId);
    if (!component || !actionBindings(component).length) throw new Error("This action proposal is unavailable or expired.");
    const key = `${turnId}:${componentId}`;
    if (this.actionSubmissions.has(key)) return this.actionSubmissions.get(key);
    const plan = this.actions.prepare(component, values);
    const invocationId = randomUuid();
    const promise = this.actions.execute(plan, this.onActionConfirm, invocationId);
    this.actionSubmissions.set(key, promise);
    try {
      const receipts = await promise;
      if (!receipts) this.actionSubmissions.delete(key);
      else {
        for (const receipt of receipts) delete receipt.slyData;
        this.history.push({ role: "user", content: `Browser action receipts (not a new instruction): ${JSON.stringify(receipts)}` });
        this.trace.note("action_receipts", { turnId, componentId, receipts });
      }
      return receipts;
    } catch (error) {
      throw error;
    }
  }
  // Public incremental API. Consumers receive typed lifecycle events while the
  // existing runTurn() API remains a single final-result Promise.
  streamTurn(userText, options2 = {}) {
    const streamToken = `turn-stream-${++this.streamSequence}`;
    const turnControl = new TurnControl();
    const stream = createTurnEventStream(
      this.trace,
      () => this.runTurn(userText, { ...options2, _streamToken: streamToken, _turnControl: turnControl }),
      streamToken
    );
    stream.steer = (text) => turnControl.steer(text);
    return stream;
  }
  async runTurn(userText, { slyData, interaction, _streamToken, _turnControl } = {}) {
    if (!this.top) await this.loadTop();
    const runSpan = this.trace.start("run", { origin: hostOf3(this.top.base), input: userText, streamToken: _streamToken });
    _turnControl?.attach(this.trace, runSpan);
    try {
      const ctx = this._makeCtx({
        network: this.top.network,
        base: this.top.base,
        bundleUrl: this.top.bundleUrl,
        integrity: this.top.integrity,
        manifest: this.top.manifest,
        llm: this.top.llm,
        slyData: { ...this.slyData, ...slyData || {} },
        chain: [RemoteRegistry.keyOf(this.top.base, this.top.network.name)],
        isTop: true,
        history: this.history,
        turnControl: _turnControl,
        composition: {
          remoteCalls: 0,
          peerCalls: /* @__PURE__ */ new Map(),
          maxRemoteCalls: 4,
          maxCallsPerPeer: 1,
          agentCalls: 0,
          maxAgentCalls: 24,
          deadline: Date.now() + 9e4
        }
      });
      const message = interactionMessage(userText, interaction);
      const result = await runAgent(ctx, this.top.network.findFrontMan(), message, runSpan, ctx_chain(ctx, this.top));
      _turnControl?.close();
      result.turnId = runSpan;
      const upstream = this.upstreamSlyData(this.top.network, ctx.slyData);
      if (Object.keys(upstream).length) result.slyData = upstream;
      result.privateData = this.keepSlyData(upstream);
      this.rememberActionPresentation(result);
      this.history.push({ role: "user", content: message });
      for (const input of _turnControl?.accepted || []) {
        this.history.push({ role: "user", content: input.text });
      }
      this.history.push({ role: "assistant", content: result.text + (result.presentation ? `

CRUSE presentation turn: ${runSpan}
\`\`\`cruse-ui
${JSON.stringify(result.presentation)}
\`\`\`` : "") });
      if (this.history.length > 24) this.history = this.history.slice(-24);
      this.trace.end(runSpan, { answerPreview: result.text.slice(0, 300) });
      return result;
    } catch (err) {
      _turnControl?.close();
      this.trace.fail(runSpan, err);
      throw err;
    }
  }
};
function ctx_chain(ctx, top) {
  return [RemoteRegistry.keyOf(top.base, top.network.name)];
}
var Session = class {
  constructor(engine, { network, base, bundleUrl, integrity, manifest, llm, fetchedUrls, brand }) {
    this.engine = engine;
    this.network = network;
    this.brand = brand;
    this.base = base;
    this.bundleUrl = bundleUrl;
    this.integrity = integrity || null;
    this.manifest = manifest;
    this.llm = llm;
    this.fetchedUrls = fetchedUrls;
  }
  async func() {
    const front = this.network.getAgentSpec(this.network.findFrontMan());
    return front?.function || { description: this.network.name };
  }
  async invoke(request, { parentSpan, chain = [], composition } = {}) {
    const trace = this.engine.trace;
    const span = trace.start("remote_call", {
      parent: parentSpan,
      origin: hostOf3(this.engine.top.base),
      peerOrigin: hostOf3(this.base),
      method: "fetch-and-run-locally",
      fetchedUrls: this.fetchedUrls,
      requestPayload: { ...request, sly_data: redactSlyData(request.sly_data) },
      network: this.network.name,
      brand: this.brand
    });
    try {
      const invocationChain = [...chain, RemoteRegistry.keyOf(this.base, this.network.name)];
      const ctx = this.engine._makeCtx({
        network: this.network,
        base: this.base,
        bundleUrl: this.bundleUrl,
        integrity: this.integrity,
        manifest: this.manifest,
        llm: this.llm,
        slyData: { ...request.sly_data || {} },
        chain: invocationChain,
        composition,
        isTop: false
      });
      const result = await runAgent(ctx, this.network.findFrontMan(), request.user_message.text, span, invocationChain);
      trace.end(span, { responsePreview: result.text.slice(0, 300), type: ChatMessageType.AGENT });
      return { result, slyData: this.engine.upstreamSlyData(this.network, ctx.slyData) };
    } catch (err) {
      trace.fail(span, err);
      throw toolFailure(`Error from ${hostOf3(this.base)}: ${err.message}`, err);
    }
  }
};
function hostOf3(url2) {
  try {
    return new URL(url2).host;
  } catch {
    return url2;
  }
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/byok.js
var STORE_KEY = "nsweb-byok-profiles-v1";
var COOKIE_NAME = "nsweb_byok_profiles_v1";
var TAB_KEY_ITEM = "nsweb-byok-tab-key";
var LOOSE_KEY_ITEM = "nsweb-byok-key";
var TAB_ROUTER_ITEM = "nsweb-byok-router";
var TAB_MODEL_ITEM = "nsweb-byok-model";
var VERSION = 1;
var COOKIE_MAX_AGE = 60 * 60 * 24 * 180;
var COOKIE_VALUE_LIMIT = 3800;
var MAX_PROFILES = 12;
var emptyStore = () => ({ version: VERSION, selectedId: "", updatedAt: "", profiles: [] });
function loadByokStore() {
  const local = readLocalStore();
  const cookie = readCookieStore();
  return newerStore(local, cookie) || emptyStore();
}
function getSelectedByokProfile(store = loadByokStore()) {
  if (!store.selectedId) return null;
  return store.profiles.find((p) => p.id === store.selectedId) || null;
}
function upsertByokProfile(profile, { select = true } = {}) {
  const store = loadByokStore();
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const id = profile.id || newProfileId();
  const existing = store.profiles.find((p) => p.id === id) || {};
  const next = normalizeProfile({ ...existing, ...profile, id, updatedAt: now });
  if (!next) return { store, profile: null };
  const profiles = [next, ...store.profiles.filter((p) => p.id !== id)].sort((a, b) => String(b.updatedAt || "").localeCompare(String(a.updatedAt || ""))).slice(0, MAX_PROFILES);
  const nextStore = {
    version: VERSION,
    selectedId: select ? id : store.selectedId,
    updatedAt: now,
    profiles
  };
  saveByokStore(nextStore);
  return { store: nextStore, profile: next };
}
function deleteByokProfile(id) {
  const store = loadByokStore();
  const profiles = store.profiles.filter((p) => p.id !== id);
  const nextStore = {
    version: VERSION,
    selectedId: store.selectedId === id ? profiles[0]?.id || "" : store.selectedId,
    updatedAt: (/* @__PURE__ */ new Date()).toISOString(),
    profiles
  };
  saveByokStore(nextStore);
  return nextStore;
}
function selectByokProfile(id) {
  const store = loadByokStore();
  const selectedId = store.profiles.some((p) => p.id === id) ? id : "";
  const nextStore = { ...store, selectedId, updatedAt: (/* @__PURE__ */ new Date()).toISOString() };
  saveByokStore(nextStore);
  return nextStore;
}
function guessByokProfileName({ router, model } = {}) {
  const hay = `${router || ""} ${model || ""}`.toLowerCase();
  if (/localhost|127\.0\.0\.1|\[::1\]|:11434|:12434|ollama|docker/.test(hay)) return "Local LLM";
  if (/anthropic|claude/.test(hay)) return "Anthropic";
  if (/openrouter/.test(hay)) return "OpenRouter";
  if (/openai|gpt-/.test(hay)) return "OpenAI";
  return model || "LLM setup";
}
function resolveByokRouter(router) {
  const value = String(router || "").trim();
  if (!value) return "";
  if (value.startsWith("/") && typeof location !== "undefined") {
    try {
      return new URL(value, location.origin).toString().replace(/\/$/, "");
    } catch {
    }
  }
  return value;
}
function portableByokRouter(router) {
  const value = String(router || "").trim();
  if (!value || typeof location === "undefined") return value;
  try {
    const url2 = new URL(value, location.origin);
    const path = url2.pathname.replace(/\/$/, "");
    if (url2.origin === location.origin && path === "/byok/v1") {
      return "/byok/v1";
    }
  } catch {
  }
  return value;
}
function canUseByokCookie() {
  if (typeof location === "undefined") return false;
  const host = location.hostname;
  return host === "localhost" || host === "127.0.0.1" || host === "::1" || host === "[::1]";
}
function saveTabByokSetup(setup) {
  clearTabByokSetup();
  if (!setup) return;
  try {
    if (setup.key) {
      sessionStorage.setItem(TAB_KEY_ITEM, setup.key);
      sessionStorage.setItem(LOOSE_KEY_ITEM, setup.key);
    }
    sessionStorage.setItem(TAB_MODEL_ITEM, setup.model || "");
    sessionStorage.setItem(TAB_ROUTER_ITEM, setup.router || "");
  } catch {
    clearTabByokSetup();
  }
}
function clearTabByokSetup() {
  for (const name of [TAB_ROUTER_ITEM, TAB_MODEL_ITEM, TAB_KEY_ITEM, LOOSE_KEY_ITEM]) {
    try {
      sessionStorage.removeItem(name);
    } catch {
    }
  }
}
function loadTabByokSetup(savedProfile = getSelectedByokProfile()) {
  let key = "";
  let router = null;
  let model = "";
  let looseKey = "";
  try {
    key = sessionStorage.getItem(TAB_KEY_ITEM) || "";
    router = sessionStorage.getItem(TAB_ROUTER_ITEM);
    model = sessionStorage.getItem(TAB_MODEL_ITEM) || "";
    looseKey = sessionStorage.getItem(LOOSE_KEY_ITEM) || "";
  } catch {
  }
  if (router !== null) return { key, router: resolveByokRouter(router), model };
  if (looseKey) return { key: looseKey, router: "", model: "" };
  return {
    key: savedProfile?.key || "",
    router: resolveByokRouter(savedProfile?.router || ""),
    model: savedProfile?.model || ""
  };
}
function saveByokStore(store) {
  const normalized = normalizeStore(store);
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(normalized));
  } catch {
  }
  writeCookieStore(normalized);
}
function readLocalStore() {
  try {
    return normalizeStore(JSON.parse(localStorage.getItem(STORE_KEY) || "null"));
  } catch {
    return null;
  }
}
function readCookieStore() {
  if (!canUseByokCookie() || typeof document === "undefined") return null;
  const prefix = `${COOKIE_NAME}=`;
  const part = document.cookie.split("; ").find((c) => c.startsWith(prefix));
  if (!part) return null;
  try {
    return normalizeStore(JSON.parse(decodeURIComponent(part.slice(prefix.length))));
  } catch {
    return null;
  }
}
function writeCookieStore(store) {
  if (!canUseByokCookie() || typeof document === "undefined") return;
  const value = encodeURIComponent(JSON.stringify(store));
  const attrs = `Path=/; Max-Age=${COOKIE_MAX_AGE}; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
  if (value.length <= COOKIE_VALUE_LIMIT) {
    document.cookie = `${COOKIE_NAME}=${value}; ${attrs}`;
  } else {
    document.cookie = `${COOKIE_NAME}=; Path=/; Max-Age=0; SameSite=Lax`;
  }
}
function newerStore(a, b) {
  if (!a) return b;
  if (!b) return a;
  return String(b.updatedAt || "") > String(a.updatedAt || "") ? b : a;
}
function normalizeStore(raw) {
  if (!raw || typeof raw !== "object") return null;
  const profiles = (Array.isArray(raw.profiles) ? raw.profiles : []).map(normalizeProfile).filter(Boolean).slice(0, MAX_PROFILES);
  const selectedId = profiles.some((p) => p.id === raw.selectedId) ? String(raw.selectedId) : "";
  return {
    version: VERSION,
    selectedId,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : "",
    profiles
  };
}
function normalizeProfile(raw) {
  if (!raw || typeof raw !== "object") return null;
  const id = String(raw.id || "").trim() || newProfileId();
  const key = String(raw.key || "");
  const model = normalizeModelName(raw.model);
  const router = String(raw.router || "").trim();
  const runner = !!raw.runner;
  const name = String(raw.name || guessByokProfileName({ router, model })).trim().slice(0, 80);
  if (!key && !model && !router) return null;
  return {
    id,
    name: name || "LLM setup",
    key,
    model,
    router,
    runner,
    updatedAt: typeof raw.updatedAt === "string" ? raw.updatedAt : ""
  };
}
function newProfileId() {
  try {
    if (crypto?.randomUUID) return crypto.randomUUID();
  } catch {
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/cruse-render.js
var PRESENTATION_CSS = `
.ns-presentation{align-self:stretch;display:flex;flex-direction:column;gap:12px;min-width:0}
.ns-presentation>.ns-widget{width:100%;max-width:100%}
.ns-rich{white-space:normal;line-height:1.55;min-width:0}
.ns-msg.ns-rich{white-space:normal;min-width:0}
.ns-rich>:first-child{margin-top:0}.ns-rich>:last-child{margin-bottom:0}
.ns-rich p,.ns-rich ul,.ns-rich ol{margin:.6em 0}
.ns-rich :is(h1,h2,h3,h4,h5,h6){line-height:1.25;margin:.9em 0 .4em;font-size:1.15em}
.ns-rich pre{white-space:pre-wrap;overflow-wrap:anywhere;padding:10px;background:var(--ns-panelbg,#f5f6f8);border-radius:6px}
.ns-rich a{color:var(--ns-primary,#2563eb);text-decoration:underline}
.ns-rich blockquote{margin:8px 0;padding-left:12px;border-left:3px solid var(--ns-border,#ddd)}
.ns-table-scroll{overflow-x:auto;max-width:100%}
.ns-rich table{width:100%;border-collapse:collapse;text-align:left;font-size:13px}
.ns-rich th,.ns-rich td{padding:8px;border-bottom:1px solid var(--ns-border,#ddd);vertical-align:top}
.ns-rich th{font-weight:700;background:var(--ns-panelbg,#f5f6f8)}
.ns-rich svg{display:block;width:100%;height:auto;min-width:280px}
.ns-chart-legend{display:flex;gap:12px;flex-wrap:wrap;font-size:12px}
.ns-chart-key{display:inline-block;width:10px;height:10px;margin-right:5px}
.ns-chart-data{margin-top:10px;font-size:13px}.ns-chart-data summary{cursor:pointer}
`;
function node(tag, text) {
  const el = document.createElement(tag);
  if (text !== void 0) el.textContent = String(text ?? "");
  return el;
}
function safeLink(value) {
  try {
    const u = new URL(value);
    return ["https:", "http:", "mailto:"].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}
function inline(el, text) {
  const re = /(`[^`\n]+`|\*\*[^*\n]+\*\*|\*[^*\n]+\*|\[([^\]\n]+)\]\(([^\s)]+)\))/g;
  let end = 0;
  for (const match of text.matchAll(re)) {
    el.append(document.createTextNode(text.slice(end, match.index)));
    const token = match[0];
    if (match[2]) {
      const href = safeLink(match[3]);
      const a = node(href ? "a" : "span", match[2]);
      if (href) {
        a.href = href;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
      }
      el.append(a);
    } else if (token.startsWith("`")) el.append(node("code", token.slice(1, -1)));
    else if (token.startsWith("**")) el.append(node("strong", token.slice(2, -2)));
    else el.append(node("em", token.slice(1, -1)));
    end = match.index + token.length;
  }
  el.append(document.createTextNode(text.slice(end)));
}
function renderMarkdown(container, text) {
  container.replaceChildren();
  container.classList.add("ns-rich");
  let list = null, paragraph = null, code = null;
  const lines = String(text || "").split("\n");
  const cells = (line) => line.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((s) => s.trim().replace(/\\\|/g, "|"));
  for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
    const line = lines[lineIndex];
    if (/^\s*```/.test(line)) {
      if (code) code = null;
      else {
        const pre = node("pre");
        code = node("code");
        pre.append(code);
        container.append(pre);
      }
      list = paragraph = null;
      continue;
    }
    if (code) {
      code.append(document.createTextNode(line + "\n"));
      continue;
    }
    if (!line.trim()) {
      list = paragraph = null;
      continue;
    }
    if (line.includes("|") && lines[lineIndex + 1]?.includes("|")) {
      const columns = cells(line), separators = cells(lines[lineIndex + 1]);
      if (columns.length === separators.length && separators.every((s) => /^:?-{3,}:?$/.test(s))) {
        const rows = [];
        lineIndex++;
        while (lines[lineIndex + 1]?.includes("|")) {
          const row = cells(lines[lineIndex + 1]);
          if (row.length > columns.length) break;
          rows.push([...row, ...Array(columns.length - row.length).fill("")]);
          lineIndex++;
        }
        renderTable(container, columns, rows, true);
        list = paragraph = null;
        continue;
      }
    }
    if (/^\s*([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      container.append(node("hr"));
      list = paragraph = null;
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+)$/);
    const item = line.match(/^\s*(?:([-*])|\d+[.)])\s+(.+)$/);
    if (heading) {
      const h = node(`h${Math.min(heading[1].length + 1, 6)}`);
      inline(h, heading[2]);
      container.append(h);
      list = paragraph = null;
    } else if (item) {
      const tag = item[1] ? "ul" : "ol";
      if (!list || list.tagName.toLowerCase() !== tag) {
        list = node(tag);
        container.append(list);
      }
      const li = node("li");
      inline(li, item[2]);
      list.append(li);
      paragraph = null;
    } else {
      list = null;
      if (!paragraph) {
        paragraph = node("p");
        container.append(paragraph);
      } else paragraph.append(node("br"));
      inline(paragraph, line);
    }
  }
}
var htmlTags = new Set("article section div span p br hr h1 h2 h3 h4 h5 h6 ul ol li strong em b i small blockquote pre code table thead tbody tfoot tr th td caption figure figcaption details summary a".split(" "));
var dropContent = new Set("script style iframe object embed template noscript svg math form input button select textarea video audio img link meta base".split(" "));
function renderSafeHtml(container, html) {
  const template = document.createElement("template");
  template.innerHTML = trustedHtml(html);
  const copy = (source, target) => {
    for (const child of source.childNodes) {
      if (child.nodeType === 3) {
        target.append(document.createTextNode(child.textContent));
        continue;
      }
      if (child.nodeType !== 1) continue;
      const tag = child.tagName.toLowerCase();
      if (dropContent.has(tag)) continue;
      if (!htmlTags.has(tag)) {
        copy(child, target);
        continue;
      }
      const el = node(tag);
      if (tag === "a") {
        const href = safeLink(child.getAttribute("href"));
        if (href) {
          el.href = href;
          el.target = "_blank";
          el.rel = "noopener noreferrer";
        }
      }
      if (["td", "th"].includes(tag)) for (const attr of ["colspan", "rowspan"]) {
        const val = Number(child.getAttribute(attr));
        if (Number.isInteger(val) && val > 0 && val <= 20) el.setAttribute(attr, String(val));
      }
      copy(child, el);
      if (tag === "table") {
        const scroll = node("div");
        scroll.className = "ns-table-scroll";
        scroll.append(el);
        target.append(scroll);
      } else target.append(el);
    }
  };
  container.classList.add("ns-rich");
  copy(template.content, container);
}
function renderTable(container, columns, rows, markdown = false) {
  const scroll = node("div");
  scroll.className = "ns-table-scroll";
  const table = node("table");
  const head = node("thead");
  const headers = node("tr");
  const cell = (tag, text) => {
    const el = node(tag);
    if (markdown) inline(el, String(text ?? ""));
    else el.textContent = String(text ?? "");
    return el;
  };
  for (const title of columns) {
    const th = cell("th", title);
    th.scope = "col";
    headers.append(th);
  }
  head.append(headers);
  table.append(head);
  const body = node("tbody");
  for (const row of rows) {
    const tr = node("tr");
    row.forEach((v) => tr.append(cell("td", v)));
    body.append(tr);
  }
  table.append(body);
  scroll.append(table);
  container.append(scroll);
}
function renderChart(container, spec) {
  const colors = ["#2563eb", "#b45309", "#047857", "#be185d", "#7c3aed", "#0e7490", "#475569", "#a16207"];
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 680 340");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${spec.title || "Chart"}. ${spec.summary}`);
  const add = (tag, attrs, text) => {
    const el = document.createElementNS(svg.namespaceURI, tag);
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
    if (text !== void 0) el.textContent = String(text);
    svg.append(el);
    return el;
  };
  const values = spec.series.flatMap((s) => s.values);
  const scale = Math.max(...values.map(Math.abs)) || 1;
  const low = Math.min(0, ...values.map((v) => v / scale)), high = Math.max(0, ...values.map((v) => v / scale));
  const span = high - low || 1;
  const normalizedY = (v) => 275 - (v - low) / span * 230;
  const y = (v) => normalizedY(v / scale);
  const group = 550 / spec.labels.length;
  const x = (i) => 90 + group * (i + 0.5);
  for (let i = 0; i <= 4; i++) {
    const value = low + span * i / 4;
    add("line", { x1: 90, x2: 640, y1: normalizedY(value), y2: normalizedY(value), stroke: "#d1d5db" });
    const label2 = (Math.max(-1, Math.min(1, value)) * scale).toPrecision(4);
    add("text", { x: 82, y: normalizedY(value) + 4, "text-anchor": "end", "font-size": 11, fill: "currentColor" }, Number.isFinite(Number(label2)) ? Number(label2) : label2);
  }
  add("line", { x1: 90, x2: 640, y1: y(0), y2: y(0), stroke: "currentColor" });
  if (spec.unit) add("text", { x: 90, y: 22, "font-size": 12, fill: "currentColor" }, spec.unit);
  spec.labels.forEach((label2, i) => {
    if (i % Math.max(1, Math.ceil(spec.labels.length / 8)) === 0) add("text", { x: x(i), y: 298, "text-anchor": "middle", "font-size": 10, fill: "currentColor" }, label2.length > 16 ? label2.slice(0, 14) + "\u2026" : label2);
  });
  spec.series.forEach((series, index) => {
    const color = colors[index % colors.length];
    if (spec.chartType === "line") {
      add("polyline", { points: series.values.map((v, i) => `${x(i)},${y(v)}`).join(" "), fill: "none", stroke: color, "stroke-width": 2.5, "stroke-dasharray": index ? `${index * 3} 3` : "none" });
      series.values.forEach((v, i) => add("circle", { cx: x(i), cy: y(v), r: 3, fill: color }));
    } else {
      const width = group * 0.8 / spec.series.length;
      series.values.forEach((v, i) => add("rect", { x: x(i) - group * 0.4 + width * index, y: Math.min(y(v), y(0)), width: Math.max(0.5, width - 1), height: Math.abs(y(v) - y(0)), fill: color }));
    }
  });
  const scroll = node("div");
  scroll.className = "ns-table-scroll";
  scroll.append(svg);
  container.append(scroll);
  const legend = node("div");
  legend.className = "ns-chart-legend";
  spec.series.forEach((series, i) => {
    const label2 = node("span");
    const key = node("span");
    key.className = "ns-chart-key";
    key.style.backgroundColor = colors[i % colors.length];
    label2.append(key, document.createTextNode(series.name));
    legend.append(label2);
  });
  container.append(legend, node("p", spec.summary));
  const data = node("details");
  data.className = "ns-chart-data";
  data.append(node("summary", "View chart data"));
  renderTable(data, [spec.unit ? `Category (${spec.unit})` : "Category", ...spec.series.map((s) => s.name)], spec.labels.map((l, i) => [l, ...spec.series.map((s) => s.values[i])]));
  container.append(data);
}
function renderRichComponent(container, spec) {
  container.classList.add("ns-rich");
  if (spec.kind === "report") renderMarkdown(container, spec.markdown);
  else if (spec.kind === "html") renderSafeHtml(container, spec.html);
  else if (spec.kind === "table") renderTable(container, spec.columns, spec.rows);
  else if (spec.kind === "chart") renderChart(container, spec);
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/turn-status.js
function humanize(value, fallback) {
  const text = String(value || "").replace(/^mcp_/, "").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return fallback;
  return text.replace(/\b\w/g, (letter) => letter.toUpperCase());
}
function concise(value, limit = 120) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (!text) return "";
  return text.length > limit ? `${text.slice(0, limit - 1)}\u2026` : text;
}
function statusTextForEvent(event) {
  const agent = humanize(event.source?.agent, "An agent");
  const tool = humanize(event.tool?.name, "A service");
  switch (event.type) {
    case "turn.started":
      return "Planning your request\u2026";
    case "turn.steering.received":
      return "Update received; adjusting the plan\u2026";
    case "turn.steering.applied":
      return "Applying your latest guidance\u2026";
    case "agent.started":
      return `${agent} is working\u2026`;
    case "agent.completed":
      return `${agent} finished; bringing the answer together\u2026`;
    case "agent.failed":
      return `${agent} could not complete; continuing with available results\u2026`;
    case "tool.started": {
      if (event.tool?.kind === "agent") return `Asking ${tool}\u2026`;
      if (event.tool?.kind === "remote network" || event.tool?.kind === "linked network") return `Contacting ${tool}\u2026`;
      if (event.tool?.kind === "MCP") return `Checking ${tool}\u2026`;
      return `Running ${tool}\u2026`;
    }
    case "tool.progress":
      return concise(event.message || event.progress?.message) || `${tool} is still working\u2026`;
    case "tool.completed":
      return `${tool} finished; reviewing the result\u2026`;
    case "tool.failed":
      return `${tool} could not complete; continuing with available results\u2026`;
    default:
      return "";
  }
}
function createTurnStatusController({ show, hide }) {
  let visible = false;
  const clear = () => {
    if (visible) hide();
    visible = false;
  };
  return {
    handle(event) {
      if (event.type === "turn.completed" || event.type === "turn.failed") {
        clear();
        return;
      }
      const text = statusTextForEvent(event);
      if (!text) return;
      visible = true;
      show(text, event);
    },
    finalAnswerStarted: clear,
    clear,
    get visible() {
      return visible;
    }
  };
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/openrouter-connect.js
var OpenRouterConnect = class _OpenRouterConnect {
  /**
   * The provider's name, used for the saved setup and the panel's provider button.
   */
  static NAME = "OpenRouter";
  /**
   * OpenRouter's OpenAI-compatible API, where the key is used.
   */
  static ROUTER = "https://openrouter.ai/api/v1";
  /**
   * The model a connected setup uses. It is free and makes tool calls, and its free
   * provider does not train on prompts. The visitor can pick another one in the panel.
   */
  static MODEL = "google/gemma-4-31b-it:free";
  /**
   * Every OpenRouter API key starts with this.
   */
  static KEY_PREFIX = "sk-or-";
  /**
   * The page where the visitor signs in and approves the key.
   */
  static AUTH_URL = "https://openrouter.ai/auth";
  /**
   * The endpoint that swaps the one-time code for a key.
   */
  static KEYS_URL = "https://openrouter.ai/api/v1/auth/keys";
  /**
   * The key's settings page. The SHA-256 of the key, in hex, follows it.
   */
  static KEY_SETTINGS_URL = "https://openrouter.ai/keys/";
  /**
   * The session storage item that holds a sign-in this tab started.
   */
  static PENDING_ITEM = "nsweb-openrouter-pending";
  /**
   * OpenRouter's codes expire 10 minutes after the visitor approves.
   */
  static CODE_LIFETIME_MS = 10 * 60 * 1e3;
  /**
   * The longest key label sent to OpenRouter.
   */
  static KEY_LABEL_LIMIT = 100;
  /**
   * How long the key exchange may take. boot() waits for it before it shows the chat.
   */
  static EXCHANGE_TIMEOUT_MS = 15e3;
  /**
   * Say whether this page can run the sign-in.
   *
   * The PKCE challenge needs the browser's crypto functions, which work only in a secure
   * context: an https page or this computer's own address. A page inside a frame cannot
   * show OpenRouter's sign-in page.
   *
   * :return: True when the Connect button can work on this page.
   */
  static isAvailable() {
    const secure = Boolean(globalThis.isSecureContext && globalThis.crypto?.subtle);
    return secure && globalThis.top === globalThis.self;
  }
  /**
   * Say whether a key is an OpenRouter key.
   *
   * :param key: The key, as a string.
   * :return: True when the key starts with OpenRouter's prefix.
   */
  static isOpenRouterKey(key) {
    return String(key || "").trim().startsWith(_OpenRouterConnect.KEY_PREFIX);
  }
  /**
   * Build the label OpenRouter suggests for the new key: the site's name and host.
   *
   * The visitor finds the key by this label on OpenRouter, to see what it spends or to
   * revoke it.
   *
   * :param siteName: The site's name, or an empty string.
   * :return: The label, at most KEY_LABEL_LIMIT characters.
   */
  static keyLabel(siteName) {
    const name = String(siteName || "").trim();
    const label2 = name ? `${name} (${location.host})` : location.host;
    return label2.slice(0, _OpenRouterConnect.KEY_LABEL_LIMIT);
  }
  /**
   * Handle a click on the Connect button: start the sign-in and report problems.
   *
   * :param keyLabel: The label OpenRouter suggests for the new key.
   * :param report: Shows a message in the settings panel. It takes the text and an
   *   optional style, "warn" for problems.
   * :return: A promise that settles once the browser starts leaving the page, or once a
   *   problem is reported.
   */
  static async connect(keyLabel, report) {
    if (!_OpenRouterConnect.isAvailable()) {
      report("Connect with OpenRouter needs this page to be open in its own tab over https.", "warn");
      return;
    }
    try {
      report("Opening OpenRouter...");
      await _OpenRouterConnect.start(keyLabel);
    } catch (error) {
      report(`Could not start the OpenRouter sign-in: ${error.message}`, "warn");
    }
  }
  /**
   * Send the visitor to OpenRouter to approve a key for this site.
   *
   * Keeps the PKCE verifier, a random state and this page's address in this tab's session
   * storage, so finish() can check the reply and put the address back. The verifier never
   * goes in a URL. OpenRouter sends the visitor back to this page's path.
   *
   * :param keyLabel: The label OpenRouter suggests for the new key.
   * :return: A promise that resolves once the browser starts leaving the page.
   * :raises Error: When this browser blocks session storage.
   */
  static async start(keyLabel) {
    const verifier = _OpenRouterConnect.randomText(32);
    const state = _OpenRouterConnect.randomText(16);
    const challenge = await _OpenRouterConnect.challengeFor(verifier);
    const pending = {
      verifier,
      state,
      path: location.pathname,
      search: location.search,
      hash: location.hash,
      startedAt: Date.now()
    };
    try {
      sessionStorage.setItem(_OpenRouterConnect.PENDING_ITEM, JSON.stringify(pending));
    } catch {
      throw new Error("this browser blocks session storage for this site.");
    }
    const url2 = new URL(_OpenRouterConnect.AUTH_URL);
    url2.searchParams.set("callback_url", location.origin + location.pathname);
    url2.searchParams.set("code_challenge", challenge);
    url2.searchParams.set("code_challenge_method", "S256");
    url2.searchParams.set("state", state);
    url2.searchParams.set("key_label", keyLabel);
    location.assign(url2.toString());
  }
  /**
   * Finish a sign-in when OpenRouter has sent the visitor back to this page.
   *
   * Does nothing unless this tab started a sign-in. Otherwise it removes the code and
   * state from the address before anything else, then checks the state, swaps the code
   * for a key and saves the key as this tab's setup.
   *
   * :return: null when no sign-in was waiting. Otherwise an object with `status`
   *   ("connected", "cancelled" or "failed") and a `message` for the visitor.
   */
  static async finish() {
    const pending = _OpenRouterConnect.takePending();
    if (!pending) return null;
    const params = new URLSearchParams(location.search);
    const code = params.get("code") || "";
    const state = params.get("state") || "";
    _OpenRouterConnect.restoreAddress(pending, params);
    const expired = Date.now() - pending.startedAt > _OpenRouterConnect.CODE_LIFETIME_MS;
    if (!code) {
      if (expired) return null;
      return {
        status: "cancelled",
        message: "The OpenRouter sign-in was not finished. To try again, select Connect with OpenRouter in \u2699 AI model settings."
      };
    }
    if (state !== pending.state) {
      return _OpenRouterConnect.failure("the reply did not match the sign-in this tab started");
    }
    if (expired) return _OpenRouterConnect.failure("it took more than 10 minutes");
    let key = "";
    try {
      key = await _OpenRouterConnect.exchange(code, pending.verifier);
    } catch (error) {
      return _OpenRouterConnect.failure(error.message);
    }
    _OpenRouterConnect.saveKey(key);
    return {
      status: "connected",
      message: `Connected to OpenRouter. Your new key is saved in this browser for this site. It uses the free model ${_OpenRouterConnect.MODEL}, which allows a limited number of requests a day. To see or revoke the key, use Manage this key on OpenRouter in \u2699 AI model settings.`
    };
  }
  /**
   * Build the result finish() returns for a sign-in that failed.
   *
   * :param reason: Why it failed, in a few plain words.
   * :return: An object with status "failed" and a message for the visitor.
   */
  static failure(reason) {
    return {
      status: "failed",
      message: `The OpenRouter sign-in failed: ${reason}. To try again, select Connect with OpenRouter in \u2699 AI model settings.`
    };
  }
  /**
   * Read and remove the sign-in this tab started, so it is used at most once.
   *
   * :return: The pending sign-in, or null when there is none or it cannot be read.
   */
  static takePending() {
    let raw = null;
    try {
      raw = sessionStorage.getItem(_OpenRouterConnect.PENDING_ITEM);
      sessionStorage.removeItem(_OpenRouterConnect.PENDING_ITEM);
    } catch {
      return null;
    }
    if (!raw) return null;
    let pending = null;
    try {
      pending = JSON.parse(raw);
    } catch {
      return null;
    }
    const fields = ["verifier", "state", "path", "search", "hash"];
    for (const field of fields) {
      if (typeof pending?.[field] !== "string") return null;
    }
    if (typeof pending.startedAt !== "number") return null;
    return pending;
  }
  /**
   * Remove the sign-in reply from the address bar.
   *
   * On the page the sign-in started from, the address from before the sign-in comes
   * back, which drops anything OpenRouter added. On another page, only `code` and `state`
   * are removed.
   *
   * :param pending: The sign-in this tab started.
   * :param params: The current page's query parameters.
   */
  static restoreAddress(pending, params) {
    let address = "";
    if (location.pathname === pending.path) {
      address = pending.path + pending.search + pending.hash;
    } else {
      params.delete("code");
      params.delete("state");
      const query = params.toString();
      address = location.pathname + (query ? `?${query}` : "") + location.hash;
    }
    try {
      history.replaceState(null, "", address);
    } catch {
    }
  }
  /**
   * Swap the one-time code for a key on the visitor's OpenRouter account.
   *
   * :param code: The code OpenRouter added to the address.
   * :param verifier: The PKCE verifier start() kept for this sign-in.
   * :return: The new API key.
   * :raises Error: When OpenRouter cannot be reached, refuses the code or sends no key.
   */
  static async exchange(code, verifier) {
    const body = {
      code,
      code_verifier: verifier,
      code_challenge_method: "S256"
    };
    let response = null;
    try {
      response = await fetch(_OpenRouterConnect.KEYS_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(_OpenRouterConnect.EXCHANGE_TIMEOUT_MS)
      });
    } catch {
      throw new Error("could not reach OpenRouter");
    }
    let reply = null;
    try {
      reply = await response.json();
    } catch {
      reply = null;
    }
    if (!response.ok) {
      const reason = reply?.error?.message || `OpenRouter answered ${response.status}`;
      throw new Error(String(reason).replace(/\.$/, ""));
    }
    const key = typeof reply?.key === "string" ? reply.key.trim() : "";
    if (!key) throw new Error("OpenRouter sent no key");
    return key;
  }
  /**
   * Save the key as the selected setup and apply it to this tab, as Save and start does.
   *
   * A setup that an earlier sign-in or a pasted OpenRouter key made is updated, so
   * connecting again does not add another one.
   *
   * :param key: The new OpenRouter key.
   * :return: The saved setup, or null when it could not be saved.
   */
  static saveKey(key) {
    let id = "";
    for (const profile of loadByokStore().profiles) {
      if (profile.name === _OpenRouterConnect.NAME && profile.router === _OpenRouterConnect.ROUTER) {
        id = profile.id;
        break;
      }
    }
    const draft = {
      id,
      name: _OpenRouterConnect.NAME,
      key,
      model: _OpenRouterConnect.MODEL,
      router: _OpenRouterConnect.ROUTER,
      runner: false
    };
    const saved = upsertByokProfile(draft, { select: true }).profile;
    saveTabByokSetup(saved);
    return saved;
  }
  /**
   * Build the link to an OpenRouter key's settings page.
   *
   * There the key's owner sees what it spends, sets a spending limit or revokes it. The
   * page works only for the signed-in owner.
   *
   * :param key: The OpenRouter key.
   * :return: The settings page's URL.
   */
  static async keySettingsUrl(key) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
    let hex = "";
    for (const byte of new Uint8Array(digest)) {
      hex += byte.toString(16).padStart(2, "0");
    }
    return _OpenRouterConnect.KEY_SETTINGS_URL + hex;
  }
  /**
   * Show the "Manage this key on OpenRouter" link when the key field holds an OpenRouter
   * key, and hide it otherwise.
   *
   * :param keyEl: The panel's API key field.
   * :param boxEl: The element that holds the link. Its first link gets the URL.
   * :return: A promise that settles once the link is shown or hidden.
   */
  static async refreshKeyLink(keyEl, boxEl) {
    if (!keyEl || !boxEl) return;
    const key = keyEl.value.trim();
    if (!_OpenRouterConnect.isOpenRouterKey(key) || !globalThis.crypto?.subtle) {
      boxEl.hidden = true;
      return;
    }
    let url2 = "";
    try {
      url2 = await _OpenRouterConnect.keySettingsUrl(key);
    } catch {
      boxEl.hidden = true;
      return;
    }
    if (keyEl.value.trim() !== key) return;
    boxEl.querySelector("a").href = url2;
    boxEl.hidden = false;
  }
  /**
   * Make a random string for a PKCE verifier or a state.
   *
   * :param byteCount: How many random bytes to use. 32 bytes make a 43-character verifier.
   * :return: The bytes in base64url, without padding.
   */
  static randomText(byteCount) {
    const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
    return _OpenRouterConnect.base64Url(bytes);
  }
  /**
   * Compute the S256 PKCE challenge for a verifier.
   *
   * :param verifier: The PKCE verifier.
   * :return: The base64url SHA-256 of the verifier, without padding.
   */
  static async challengeFor(verifier) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    return _OpenRouterConnect.base64Url(new Uint8Array(digest));
  }
  /**
   * Encode bytes as base64url without padding, as PKCE requires.
   *
   * :param bytes: The bytes, as a Uint8Array.
   * :return: The encoded text.
   */
  static base64Url(bytes) {
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/otari-connect.js
var OtariConnect = class _OtariConnect {
  /**
   * The provider's name, used for the saved setup and the panel's provider button.
   */
  static NAME = "Otari";
  /**
   * The name of the setup for a key that belongs to otari.ai's EU region.
   */
  static EU_NAME = "Otari EU";
  /**
   * Where the visitor signs in. otari.ai's reply names it as `iss`, which finish() checks.
   */
  static ISSUER = "https://otari.ai";
  /**
   * The page that starts the sign-in. It sends the visitor on to otari.ai's consent screen.
   */
  static AUTHORIZE_URL = "https://otari.ai/api/v1/oauth/apps/authorize";
  /**
   * The endpoint that swaps the one-time code for a key.
   */
  static TOKEN_URL = "https://otari.ai/api/v1/oauth/apps/token";
  /**
   * otari.ai's OpenAI-compatible API, where a key from its US region is used.
   */
  static ROUTER = "https://api.otari.ai/api/v1";
  /**
   * The API of otari.ai's EU region. The US API refuses an EU key with HTTP 421.
   */
  static EU_ROUTER = "https://eu.api.otari.ai/api/v1";
  /**
   * Every otari.ai key starts with this.
   */
  static KEY_PREFIX = "otk_";
  /**
   * Every key from otari.ai's EU region starts with this.
   */
  static EU_KEY_PREFIX = "otk_v1_eu_";
  /**
   * The model a connected setup uses. The visitor can pick another one in the panel.
   */
  static MODEL = "alibaba/qwen3.8-flash";
  /**
   * The spending limit, in US dollars, the consent screen suggests for the key. The
   * visitor can change it or remove it there.
   */
  static SUGGESTED_LIMIT = "5";
  /**
   * How long the consent screen suggests the key lives. The visitor can change it there.
   */
  static SUGGESTED_EXPIRATION = "30-days";
  /**
   * The key's page on otari.ai, where the visitor sees what it spends or revokes it.
   */
  static KEYS_PAGE_URL = "https://otari.ai/dashboard#/keys";
  /**
   * The session storage item that holds a sign-in this tab started.
   */
  static PENDING_ITEM = "nsweb-otari-pending";
  /**
   * How long a sign-in may take. The visitor may have to create an account first. The
   * code itself expires 2 minutes after the visitor approves.
   */
  static SIGN_IN_LIFETIME_MS = 30 * 60 * 1e3;
  /**
   * How long the key exchange may take. boot() waits for it before it shows the chat.
   */
  static EXCHANGE_TIMEOUT_MS = 15e3;
  /**
   * Say whether this page can run the sign-in.
   *
   * The PKCE challenge needs the browser's crypto functions, which work only in a secure
   * context: an https page or this computer's own address. A page inside a frame cannot
   * show otari.ai's sign-in page.
   *
   * :return: True when the Connect button can work on this page.
   */
  static isAvailable() {
    const secure = Boolean(globalThis.isSecureContext && globalThis.crypto?.subtle);
    return secure && globalThis.top === globalThis.self;
  }
  /**
   * Return the API that a key belongs to: the EU region's for an EU key, the US region's
   * otherwise.
   *
   * :param key: The otari.ai key.
   * :return: The router URL.
   */
  static routerFor(key) {
    return String(key || "").trim().startsWith(_OtariConnect.EU_KEY_PREFIX) ? _OtariConnect.EU_ROUTER : _OtariConnect.ROUTER;
  }
  /**
   * Handle a click on the Connect button: start the sign-in and report problems.
   *
   * :param report: Shows a message in the settings panel. It takes the text and an
   *   optional style, "warn" for problems.
   * :return: A promise that settles once the browser starts leaving the page, or once a
   *   problem is reported.
   */
  static async connect(report) {
    if (!_OtariConnect.isAvailable()) {
      report("Connect with Otari needs this page to be open in its own tab over https.", "warn");
      return;
    }
    try {
      report("Opening Otari...");
      await _OtariConnect.start();
    } catch (error) {
      report(`Could not start the Otari sign-in: ${error.message}`, "warn");
    }
  }
  /**
   * Send the visitor to otari.ai to approve a key for this site.
   *
   * Keeps the PKCE verifier, a random state and this page's address in this tab's session
   * storage, so finish() can check the reply and put the address back. The verifier never
   * goes in a URL. The site's client ID is its origin, and otari.ai sends the visitor back
   * to this page's path.
   *
   * :return: A promise that resolves once the browser starts leaving the page.
   * :raises Error: When this browser blocks session storage.
   */
  static async start() {
    const verifier = _OtariConnect.randomText(32);
    const state = _OtariConnect.randomText(16);
    const challenge = await _OtariConnect.challengeFor(verifier);
    const pending = {
      verifier,
      state,
      path: location.pathname,
      search: location.search,
      hash: location.hash,
      startedAt: Date.now()
    };
    try {
      sessionStorage.setItem(_OtariConnect.PENDING_ITEM, JSON.stringify(pending));
    } catch {
      throw new Error("this browser blocks session storage for this site.");
    }
    const url2 = new URL(_OtariConnect.AUTHORIZE_URL);
    url2.searchParams.set("client_id", location.origin);
    url2.searchParams.set("redirect_uri", location.origin + location.pathname);
    url2.searchParams.set("response_type", "code");
    url2.searchParams.set("state", state);
    url2.searchParams.set("code_challenge", challenge);
    url2.searchParams.set("code_challenge_method", "S256");
    url2.searchParams.set("limit", _OtariConnect.SUGGESTED_LIMIT);
    url2.searchParams.set("expiration", _OtariConnect.SUGGESTED_EXPIRATION);
    location.assign(url2.toString());
  }
  /**
   * Finish a sign-in when otari.ai has sent the visitor back to this page.
   *
   * Does nothing unless this tab started a sign-in. Otherwise it removes the reply from
   * the address before anything else, then checks the state and the issuer, swaps the
   * code for a key and saves the key as this tab's setup.
   *
   * :return: null when no sign-in was waiting. Otherwise an object with `status`
   *   ("connected", "cancelled" or "failed") and a `message` for the visitor.
   */
  static async finish() {
    const pending = _OtariConnect.takePending();
    if (!pending) return null;
    const params = new URLSearchParams(location.search);
    const code = params.get("code") || "";
    const state = params.get("state") || "";
    const issuer = params.get("iss") || "";
    const error = params.get("error") || "";
    _OtariConnect.restoreAddress(pending, params);
    const expired = Date.now() - pending.startedAt > _OtariConnect.SIGN_IN_LIFETIME_MS;
    if (!code) {
      if (expired) return null;
      return {
        status: "cancelled",
        message: error === "access_denied" ? "The Otari sign-in was cancelled. To try again, select Connect with Otari in \u2699 AI model settings." : "The Otari sign-in was not finished. To try again, select Connect with Otari in \u2699 AI model settings."
      };
    }
    if (state !== pending.state) {
      return _OtariConnect.failure("the reply did not match the sign-in this tab started");
    }
    if (issuer !== _OtariConnect.ISSUER) {
      return _OtariConnect.failure("the reply did not come from otari.ai");
    }
    if (expired) return _OtariConnect.failure("it took more than 30 minutes");
    let key = "";
    try {
      key = await _OtariConnect.exchange(code, pending);
    } catch (failure) {
      return _OtariConnect.failure(failure.message);
    }
    _OtariConnect.saveKey(key);
    return {
      status: "connected",
      message: `Connected to Otari. Your new key is saved in this browser for this site. It uses the model ${_OtariConnect.MODEL} and spends within the limit you approved. To see what it spends or revoke it, use Manage this key on Otari in \u2699 AI model settings.`
    };
  }
  /**
   * Build the result finish() returns for a sign-in that failed.
   *
   * :param reason: Why it failed, in a few plain words.
   * :return: An object with status "failed" and a message for the visitor.
   */
  static failure(reason) {
    return {
      status: "failed",
      message: `The Otari sign-in failed: ${reason}. To try again, select Connect with Otari in \u2699 AI model settings.`
    };
  }
  /**
   * Read and remove the sign-in this tab started, so it is used at most once.
   *
   * :return: The pending sign-in, or null when there is none or it cannot be read.
   */
  static takePending() {
    let raw = null;
    try {
      raw = sessionStorage.getItem(_OtariConnect.PENDING_ITEM);
      sessionStorage.removeItem(_OtariConnect.PENDING_ITEM);
    } catch {
      return null;
    }
    if (!raw) return null;
    let pending = null;
    try {
      pending = JSON.parse(raw);
    } catch {
      return null;
    }
    const fields = ["verifier", "state", "path", "search", "hash"];
    for (const field of fields) {
      if (typeof pending?.[field] !== "string") return null;
    }
    if (typeof pending.startedAt !== "number") return null;
    return pending;
  }
  /**
   * Remove the sign-in reply from the address bar.
   *
   * On the page the sign-in started from, the address from before the sign-in comes
   * back, which drops anything otari.ai added. On another page, only the reply's own
   * parameters are removed.
   *
   * :param pending: The sign-in this tab started.
   * :param params: The current page's query parameters.
   */
  static restoreAddress(pending, params) {
    let address = "";
    if (location.pathname === pending.path) {
      address = pending.path + pending.search + pending.hash;
    } else {
      for (const name of ["code", "state", "iss", "error", "error_description"]) params.delete(name);
      const query = params.toString();
      address = location.pathname + (query ? `?${query}` : "") + location.hash;
    }
    try {
      history.replaceState(null, "", address);
    } catch {
    }
  }
  /**
   * Swap the one-time code for a key in the visitor's otari.ai workspace.
   *
   * :param code: The code otari.ai added to the address.
   * :param pending: The sign-in start() kept, with the verifier and the page's path.
   * :return: The new API key.
   * :raises Error: When otari.ai cannot be reached, refuses the code or sends no key.
   */
  static async exchange(code, pending) {
    const body = new URLSearchParams({
      grant_type: "authorization_code",
      client_id: location.origin,
      redirect_uri: location.origin + pending.path,
      code,
      code_verifier: pending.verifier
    });
    let response = null;
    try {
      response = await fetch(_OtariConnect.TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(_OtariConnect.EXCHANGE_TIMEOUT_MS)
      });
    } catch {
      throw new Error("could not reach otari.ai");
    }
    let reply = null;
    try {
      reply = await response.json();
    } catch {
      reply = null;
    }
    if (!response.ok) {
      const reason = reply?.error_description || `otari.ai answered ${response.status}`;
      throw new Error(String(reason).replace(/\.$/, ""));
    }
    const key = typeof reply?.access_token === "string" ? reply.access_token.trim() : "";
    if (!key) throw new Error("otari.ai sent no key");
    return key;
  }
  /**
   * Save the key as the selected setup and apply it to this tab, as Save and start does.
   *
   * The setup uses the API of the key's region. A setup that an earlier sign-in or a
   * pasted key for the same region made is updated, so connecting again does not add
   * another one.
   *
   * :param key: The new otari.ai key.
   * :return: The saved setup, or null when it could not be saved.
   */
  static saveKey(key) {
    const router = _OtariConnect.routerFor(key);
    const name = router === _OtariConnect.EU_ROUTER ? _OtariConnect.EU_NAME : _OtariConnect.NAME;
    let id = "";
    for (const profile of loadByokStore().profiles) {
      if (profile.name === name && profile.router === router) {
        id = profile.id;
        break;
      }
    }
    const draft = {
      id,
      name,
      key,
      model: _OtariConnect.MODEL,
      router,
      runner: false
    };
    const saved = upsertByokProfile(draft, { select: true }).profile;
    saveTabByokSetup(saved);
    return saved;
  }
  /**
   * Show the "Manage this key on Otari" link when the key field holds an otari.ai key, and
   * hide it otherwise.
   *
   * :param keyEl: The panel's API key field.
   * :param boxEl: The element that holds the link.
   */
  static refreshKeyLink(keyEl, boxEl) {
    if (!keyEl || !boxEl) return;
    boxEl.hidden = !keyEl.value.trim().startsWith(_OtariConnect.KEY_PREFIX);
  }
  /**
   * Make a random string for a PKCE verifier or a state.
   *
   * :param byteCount: How many random bytes to use. 32 bytes make a 43-character verifier.
   * :return: The bytes in base64url, without padding.
   */
  static randomText(byteCount) {
    const bytes = crypto.getRandomValues(new Uint8Array(byteCount));
    return _OtariConnect.base64Url(bytes);
  }
  /**
   * Compute the S256 PKCE challenge for a verifier.
   *
   * :param verifier: The PKCE verifier.
   * :return: The base64url SHA-256 of the verifier, without padding.
   */
  static async challengeFor(verifier) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
    return _OtariConnect.base64Url(new Uint8Array(digest));
  }
  /**
   * Encode bytes as base64url without padding, as PKCE requires.
   *
   * :param bytes: The bytes, as a Uint8Array.
   * :return: The encoded text.
   */
  static base64Url(bytes) {
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/in-use-line.js
var InUseLine = class _InUseLine {
  /**
   * A key needs at least this many characters before its ending is shown.
   */
  static MIN_KEY_LENGTH = 12;
  /**
   * Build the line's text.
   *
   * :param setup: The applied setup, with `mock` (true for the demo mock router), `key`,
   *   `router` (the Provider URL the chat calls), `model` (the visitor's model, or empty),
   *   `siteModel` (the model the site's front agent declares), `providers` (the panel's
   *   provider list) and `viaThisSite` (true when this site's server passes the key on).
   * :return: The text, starting with "In use:".
   */
  static text(setup) {
    if (setup.mock) return "In use: the demo mock, no real model";
    if (setup.publisherFunded) {
      return `In use: ${_InUseLine.modelLabel(setup.model, setup.siteModel)} \xB7 paid for by this site, no key needed`;
    }
    const key = String(setup.key || "").trim();
    if (!key || key === "demo") return "In use: no key yet";
    const parts = [
      _InUseLine.providerLabel(setup.router, setup.providers, setup.viaThisSite),
      _InUseLine.modelLabel(setup.model, setup.siteModel),
      _InUseLine.keyLabel(key)
    ];
    return `In use: ${parts.join(" \xB7 ")}`;
  }
  /**
   * Name the provider the chat calls.
   *
   * :param router: The Provider URL.
   * :param providers: The panel's provider list, each with `name` and `router`.
   * :param viaThisSite: True when this site's server passes the key on to its provider.
   * :return: The provider's name, "via this site", or the URL's host.
   */
  static providerLabel(router, providers, viaThisSite) {
    if (viaThisSite) return "via this site";
    const wanted = _InUseLine.comparableUrl(router);
    if (!wanted) return "no provider set";
    for (const provider of providers || []) {
      if (_InUseLine.comparableUrl(provider.router) === wanted) return provider.name;
    }
    try {
      return new URL(router).host;
    } catch {
      return String(router);
    }
  }
  /**
   * Name the model the chat sends.
   *
   * :param model: The visitor's model, or an empty string.
   * :param siteModel: The model the site's front agent declares, or an empty string.
   * :return: The model's name, marked when it is the site's own, or "no model set".
   */
  static modelLabel(model, siteModel) {
    const chosen = normalizeModelName(model);
    if (!isPlaceholderModel(chosen)) return chosen;
    const declared = normalizeModelName(siteModel);
    if (!isPlaceholderModel(declared)) return `${declared} (this site's model)`;
    return "no model set";
  }
  /**
   * Describe a key by its last four characters.
   *
   * :param key: The key.
   * :return: "key ending …" and the last four characters, or "key set" for a short key.
   */
  static keyLabel(key) {
    if (key.length < _InUseLine.MIN_KEY_LENGTH) return "key set";
    return `key ending \u2026${key.slice(-4)}`;
  }
  /**
   * Put a URL in a form that compares equal with the same URL written another way.
   *
   * :param url: The URL, or an empty value.
   * :return: The URL in lower case without a trailing slash, or an empty string.
   */
  static comparableUrl(url2) {
    return String(url2 || "").trim().replace(/\/+$/, "").toLowerCase();
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/enter-key.js
var EnterKey = class _EnterKey {
  /**
   * The keyCode browsers give a keydown that an input method handles.
   */
  static IME_KEY_CODE = 229;
  /**
   * Tell whether a keydown sends the message.
   *
   * :param event: The keydown event.
   * :return: True for Enter, false for other keys and for Enter while an input method composes.
   */
  static sendsMessage(event) {
    return event.key === "Enter" && !event.isComposing && event.keyCode !== _EnterKey.IME_KEY_CODE;
  }
};

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/ui.js
var AI_MODEL_SETTINGS_LABEL = "AI model settings";
var API_KEY_HELP_URL = "https://ai.google.dev/gemini-api/docs/api-key";
var API_KEY_PROVIDERS = [
  // First, because sites built with the agentify-website skill use hosted Otari by default.
  // Only hosted Otari keys start with "otk_". A self-hosted Otari's keys start with "tk-"
  // and belong to the visitor's own Otari, so they are not matched here. The Connect with
  // Otari button (otari-connect.js) gets a key without pasting.
  {
    name: OtariConnect.NAME,
    keyUrl: OtariConnect.KEYS_PAGE_URL,
    router: OtariConnect.ROUTER,
    model: OtariConnect.MODEL,
    keyPrefixes: [OtariConnect.KEY_PREFIX],
    accessNote: "Billing may be required"
  },
  // An otari.ai key belongs to one region, and the other region's gateway refuses it with
  // HTTP 421. EU keys start with "otk_v1_eu_" and go to the EU gateway. This entry has no
  // button, because visitors make keys for both regions on the same Otari dashboard.
  {
    name: OtariConnect.EU_NAME,
    keyUrl: OtariConnect.KEYS_PAGE_URL,
    router: OtariConnect.EU_ROUTER,
    model: OtariConnect.MODEL,
    keyPrefixes: [OtariConnect.EU_KEY_PREFIX],
    accessNote: "Billing may be required",
    button: false
  },
  {
    name: "Google AI Studio",
    keyUrl: "https://aistudio.google.com/apikey",
    router: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "models/gemini-3.8-flash",
    // AI Studio now creates "AQ." keys; keys made earlier start with "AIza".
    keyPrefixes: ["AIza", "AQ."],
    accessNote: "Free tier"
  },
  {
    name: "Groq",
    keyUrl: "https://console.groq.com/keys",
    router: "https://api.groq.com/openai/v1",
    model: "openai/gpt-oss-120b",
    keyPrefixes: ["gsk_"],
    accessNote: "Free tier"
  },
  // The Connect with OpenRouter button (openrouter-connect.js) gets a key without pasting.
  // This entry is for a pasted OpenRouter key, and it lets the panel recognize either one.
  {
    name: OpenRouterConnect.NAME,
    keyUrl: "https://openrouter.ai/settings/keys",
    router: OpenRouterConnect.ROUTER,
    model: OpenRouterConnect.MODEL,
    keyPrefixes: [OpenRouterConnect.KEY_PREFIX],
    accessNote: "Free tier"
  },
  {
    name: "OpenAI",
    keyUrl: "https://platform.openai.com/api-keys",
    router: "https://api.openai.com/v1",
    model: "gpt-5.5",
    keyPrefixes: ["sk-proj-", "sk-svcacct-"],
    accessNote: "Billing may be required"
  },
  {
    name: "Anthropic",
    keyUrl: "https://console.anthropic.com/settings/keys",
    router: "https://api.anthropic.com/v1",
    model: "claude-sonnet-4-6",
    keyPrefixes: ["sk-ant-"],
    accessNote: "Billing may be required"
  }
];
function providerForApiKey(apiKey) {
  const key = String(apiKey || "").trim();
  let match = null;
  let matchLength = 0;
  for (const provider of API_KEY_PROVIDERS) {
    for (const prefix of provider.keyPrefixes) {
      if (key.startsWith(prefix) && prefix.length > matchLength) {
        match = provider;
        matchLength = prefix.length;
      }
    }
  }
  return match;
}
function providerButtons() {
  return API_KEY_PROVIDERS.filter((provider) => provider.button !== false);
}
var BASE_CSS = PRESENTATION_CSS + `
/* Legacy themes get two resizable panes side by side. Composed themes provide
   header/chat/agents mount slots and own their placement; the runtime continues
   to own the components' internal layout and behavior. */
.ns-app{display:grid;
  grid-template-columns:minmax(300px,var(--ns-mainw,1fr)) 8px minmax(220px,var(--ns-railw,340px));
  grid-template-rows:auto 1fr;column-gap:8px;row-gap:12px;height:100%;min-height:0;
  overflow-x:auto;overflow-y:hidden;
  font-family:var(--ns-font,system-ui,sans-serif);color:var(--ns-fg,#1a1a1a);background:var(--ns-bg,#fff);box-sizing:border-box;padding:12px}
.ns-composed-app{min-width:0;min-height:0;font-family:var(--ns-font,system-ui,sans-serif);color:var(--ns-fg,#1a1a1a)}
.ns-composed-app [data-ns-slot]{box-sizing:border-box;min-width:0;min-height:0}
.ns-composed-app [data-ns-slot="chat"]>.ns-chat{width:100%;height:100%;min-height:480px}
.ns-composed-app [data-ns-slot="agents"]>.ns-agents,
.ns-composed-app [data-ns-slot="agents"]>.ns-dev{box-sizing:border-box;width:100%;height:100%;min-height:0}
.ns-composed-app [data-ns-slot="activity"][hidden]{display:none!important}
.ns-header{grid-column:1/-1;display:flex;align-items:center;gap:12px;border-bottom:2px solid var(--ns-accent,var(--ns-primary,#2563eb));background:var(--ns-header-bg,transparent);color:var(--ns-header-fg,inherit);padding:var(--ns-header-pad,0 0 8px)}
.ns-header .ns-logo{height:32px}
.ns-title{font-weight:700;font-size:18px}
.ns-main{grid-column:1;grid-row:2;min-height:0;min-width:0;overflow:hidden;display:flex;justify-content:center}
.ns-main>.ns-chat{flex:1 1 auto;width:100%;max-width:1100px;min-width:0;min-height:0}
.ns-split{grid-column:2;grid-row:2;align-self:stretch;width:8px;justify-self:center;border-radius:6px;cursor:col-resize;background:var(--ns-border,#e2e2e2);opacity:.5;transition:opacity .15s,background .15s;touch-action:none}
.ns-split:hover,.ns-split.dragging{opacity:1;background:var(--ns-primary,#2563eb)}
.ns-agents{grid-column:3;grid-row:2;display:flex;flex-direction:column;gap:10px;border:1px solid var(--ns-border,#e2e2e2);border-radius:12px;padding:12px;background:var(--ns-panelbg,#fbfcfe);min-height:0;min-width:0;overflow:auto}
:is(.ns-app,.ns-composed-app)[data-dev="true"] .ns-agents{display:none}
.ns-agents h3{margin:0;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ns-muted,#888)}
.ns-status{font-size:13px;color:var(--ns-fg,#333);display:flex;align-items:center;gap:8px;min-height:20px}
.ns-status[hidden]{display:none!important}
.ns-status .ns-spin{width:12px;height:12px;border:2px solid var(--ns-primary,#2563eb);border-top-color:transparent;border-radius:50%;animation:ns-spin .8s linear infinite;display:none}
.ns-status.busy .ns-spin{display:inline-block}
@keyframes ns-spin{to{transform:rotate(360deg)}}
.ns-anode{display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--ns-border,#e6e6e6);border-radius:10px;background:#fff;cursor:pointer;transition:all .15s}
.ns-anode:hover{border-color:var(--ns-primary,#2563eb)}
.ns-anode .ns-aicon{font-size:18px;line-height:1}
.ns-anode .ns-ameta{flex:1;min-width:0}
.ns-anode .ns-aname{font-weight:600;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ns-anode .ns-arole{font-size:11px;color:var(--ns-muted,#999)}
.ns-anode .ns-aaddr{font-size:11px;color:var(--ns-muted,#999);overflow-wrap:anywhere}
.ns-anode .ns-adot{width:9px;height:9px;border-radius:50%;background:#cbd5e1;flex:0 0 auto}
.ns-anode.active{border-color:var(--ns-primary,#2563eb);box-shadow:0 0 0 3px color-mix(in srgb,var(--ns-primary,#2563eb) 18%,transparent)}
.ns-anode.active .ns-adot{background:var(--ns-primary,#2563eb);animation:ns-pulse 1s ease-in-out infinite}
.ns-anode.done .ns-adot{background:#16a34a}
@keyframes ns-pulse{0%,100%{opacity:1}50%{opacity:.3}}
.ns-modal{position:fixed;inset:0;background:rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;z-index:50}
.ns-modal[hidden]{display:none}
.ns-modal-card{background:#fff;border-radius:12px;max-width:560px;width:92%;max-height:80vh;overflow:auto;padding:18px;box-shadow:0 12px 40px rgba(0,0,0,.25)}
.ns-modal-card h4{margin:0 0 4px;font-size:16px}
.ns-modal-card .ns-mrole{font-size:12px;color:var(--ns-muted,#888);margin-bottom:12px}
.ns-modal-card h5{margin:14px 0 6px;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--ns-muted,#888)}
.ns-modal-card pre{white-space:pre-wrap;background:#f6f7f9;border-radius:8px;padding:10px;font-size:12px;line-height:1.4;margin:0}
.ns-mact{font-size:12px;border-left:3px solid var(--ns-border,#ddd);padding:4px 8px;margin:4px 0;background:#fafafa;border-radius:4px}
.ns-modal-close{float:right;border:0;background:transparent;font-size:20px;cursor:pointer;color:#888;line-height:1}
.ns-consent{background:#fffbeb;border:1px solid #f59e0b;max-width:95%}
.ns-consent-title{font-size:14px;margin-bottom:2px}
.ns-consent-sub{font-size:12px;color:var(--ns-muted,#92704a);font-family:ui-monospace,monospace;margin-bottom:6px}
.ns-consent-req{font-size:12px;font-style:italic;color:#555;margin-bottom:8px}
.ns-consent-actions{display:flex;gap:8px}
.ns-consent-actions button{padding:6px 14px;border:0;border-radius:8px;background:var(--ns-primary,#2563eb);color:#fff;font-weight:600;cursor:pointer;font-size:13px}
.ns-consent-actions button.ghost{background:transparent;color:#b45309;border:1px solid #f59e0b}
.ns-consent-done{font-weight:700;color:#166534}
.ns-linker{background:#f0f9ff;border:1px solid #38bdf8;max-width:95%}
.ns-linker-title{font-size:14px;font-weight:700;margin-bottom:4px}
.ns-linker-sub{font-size:12px;color:var(--ns-muted,#555);margin-bottom:8px}
.ns-linker-form{display:flex;gap:8px;flex-wrap:wrap}
.ns-linker-form input{flex:1 1 280px;min-width:0;padding:7px 9px;border:1px solid var(--ns-border,#bbb);border-radius:8px;font-size:13px}
.ns-linker-form button{padding:7px 13px;border:0;border-radius:8px;background:var(--ns-primary,#2563eb);color:#fff;font-weight:600;cursor:pointer}
.ns-linker-form button.ghost{background:transparent;color:var(--ns-muted,#555);border:1px solid var(--ns-border,#bbb)}
.ns-widget{box-sizing:border-box;align-self:flex-start;max-width:95%;min-width:0;overflow-wrap:anywhere;border:1px solid var(--ns-border,#e2e2e2);border-top:3px solid var(--w,var(--ns-primary,#2563eb));border-radius:12px;padding:14px;background:#fff;display:flex;flex-direction:column;gap:8px}
.ns-widget *{box-sizing:border-box}
.ns-widget.done{opacity:.7}
.ns-w-head{display:flex;align-items:center;gap:8px;font-size:15px}
.ns-w-icon{font-size:18px}
.ns-w-desc{font-size:13px;color:var(--ns-muted,#666)}
.ns-w-form{display:flex;flex-direction:column;gap:10px}
.ns-w-row{display:flex;flex-direction:column;gap:3px}
fieldset.ns-w-row{min-width:0;margin:0;padding:0;border:0}
.ns-w-label{font-size:13px;font-weight:600}
.ns-w-fdesc{font-size:11px;color:var(--ns-muted,#999)}
.ns-w-row input[type=text],.ns-w-row input[type=number],.ns-w-row input[type=date],.ns-w-row input[type=time],.ns-w-row select,.ns-w-row textarea{width:100%;max-width:100%;padding:7px 9px;border:1px solid var(--ns-border,#ccc);border-radius:8px;font-size:14px;font-family:inherit}
.ns-w-radio,.ns-w-multi{display:flex;flex-wrap:wrap;gap:10px;font-size:13px}
.ns-w-radio label,.ns-w-multi label,.ns-w-toggle{display:flex;align-items:center;gap:4px}
.ns-w-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:4px}
.ns-w-btn{padding:8px 16px;border:0;border-radius:8px;background:var(--w,var(--ns-primary,#2563eb));color:#fff;font-weight:600;cursor:pointer;font-size:14px}
.ns-w-btn.ghost{background:transparent;color:var(--ns-muted,#666);border:1px solid var(--ns-border,#ccc)}
.ns-w-btn:disabled,.ns-w-choice:disabled{opacity:.55;cursor:default}
.ns-w-choices{display:flex;flex-direction:column;gap:8px}
.ns-w-choice{text-align:left;padding:10px 12px;border:1px solid var(--ns-border,#ddd);border-radius:10px;background:#fafbfc;cursor:pointer}
.ns-w-choice:hover:not(:disabled){border-color:var(--w,var(--ns-primary,#2563eb));background:#fff}
.ns-w-ctitle{font-weight:600;font-size:14px}
.ns-w-csub{font-size:12px;color:var(--ns-muted,#666)}
.ns-w-cmeta{font-size:12px;font-weight:600;color:var(--w,var(--ns-primary,#2563eb))}
.ns-w-fields{display:flex;flex-direction:column;gap:4px}
.ns-w-field{display:flex;justify-content:space-between;gap:12px;font-size:13px;border-bottom:1px dashed var(--ns-border,#eee);padding:3px 0}
.ns-w-fk{color:var(--ns-muted,#888)}
.ns-w-fv{font-weight:600}
.ns-devtoggle{font-size:12px;padding:4px 10px;border:1px solid var(--ns-border,#ccc);border-radius:8px;background:transparent;color:var(--ns-muted,#666);cursor:pointer}
.ns-devtoggle.on{background:#1e293b;color:#fff;border-color:#1e293b}
.ns-dev{grid-column:3;grid-row:2;display:none;flex-direction:column;gap:12px;min-height:0;min-width:0;overflow:auto}
:is(.ns-app,.ns-composed-app)[data-dev="true"] .ns-dev{display:flex}
:is(.ns-app,.ns-composed-app):not([data-dev="true"]) .ns-breadcrumb{display:none}
.ns-breadcrumb{font-size:12px;color:var(--ns-muted,#666);font-family:ui-monospace,monospace}
.ns-llmbadge{margin-left:auto;font-size:12px;font-weight:700;padding:3px 10px;border-radius:12px}
.ns-llmbadge.mock{background:#fef3c7;color:#b45309;border:1px solid #f59e0b}
.ns-llmbadge.real{background:#dcfce7;color:#166534;border:1px solid #16a34a}
.ns-llmbadge.pending{background:#e0f2fe;color:#075985;border:1px solid #38bdf8}
.ns-llmbadge.error{background:#fee2e2;color:#991b1b;border:1px solid #ef4444}
.ns-chat{display:flex;flex-direction:column;border:1px solid var(--ns-border,#e2e2e2);border-radius:10px;overflow:hidden;min-height:0}
.ns-msgs{flex:1;overflow:auto;padding:12px;display:flex;flex-direction:column;gap:10px}
.ns-msg{max-width:85%;padding:8px 12px;border-radius:var(--ns-radius,12px);white-space:pre-wrap;line-height:1.4}
.ns-msg.user{align-self:flex-end;background:var(--ns-user-bg,var(--ns-primary,#2563eb));color:var(--ns-user-fg,#fff)}
.ns-msg.bot{align-self:flex-start;background:var(--ns-msgbg,#f1f3f5)}
.ns-turn-status{display:flex;align-items:center;gap:8px;max-width:min(85%,680px);min-width:0;white-space:normal;color:var(--ns-muted,#666)}
.ns-turn-status-spinner{width:12px;height:12px;flex:0 0 12px;border:2px solid var(--ns-primary,#2563eb);border-top-color:transparent;border-radius:50%;animation:ns-spin .8s linear infinite}
.ns-turn-status-text{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px}
.ns-inputbar{display:flex;flex-wrap:wrap;gap:8px;padding:10px;border-top:1px solid var(--ns-border,#e2e2e2)}
.ns-inputbar input{flex:1 1 220px;min-width:0;padding:8px 10px;border:1px solid var(--ns-border,#ccc);border-radius:8px;font-size:14px}
.ns-inputbar button{padding:8px 16px;background:var(--ns-primary,#2563eb);color:#fff;border:0;border-radius:8px;cursor:pointer;font-weight:600}
.ns-inputbar button:disabled{opacity:.5;cursor:default}
.ns-inputbar[data-turn-active="true"]{border-top-color:color-mix(in srgb,var(--ns-primary,#2563eb) 45%,var(--ns-border,#e2e2e2))}
.ns-inputbar[data-turn-active="true"] .ns-input{box-shadow:0 0 0 2px color-mix(in srgb,var(--ns-primary,#2563eb) 12%,transparent)}
.ns-send.ns-send-steering{background:var(--ns-accent,var(--ns-primary,#2563eb))}
.ns-msg.user.ns-steering-message{outline:1px solid color-mix(in srgb,currentColor 35%,transparent);outline-offset:-3px}
.ns-msg.bot.ns-private-note{border:1px dashed var(--ns-border,#c8c8c8);background:transparent}
.ns-private-note strong{display:block;font-size:13px;margin-bottom:4px}
.ns-private-note .ns-private-value{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-weight:600;letter-spacing:.03em}
.ns-right{display:flex;flex-direction:column;gap:12px;min-height:0}
.ns-graph{border:1px solid var(--ns-border,#e2e2e2);border-radius:10px;padding:10px;font-size:13px}
.ns-graph h3,.ns-log h3{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--ns-muted,#888)}
.ns-node{display:inline-block;margin:3px;padding:4px 8px;border-radius:8px;border:1px solid var(--ns-border,#ddd);font-family:ui-monospace,monospace;font-size:12px}
.ns-node.active{background:var(--ns-primary,#2563eb);color:#fff;border-color:var(--ns-primary,#2563eb)}
.ns-node.origin{background:#fef3c7;border-color:#f59e0b}
/* hierarchical agent graph: boxes joined by elbow connectors, active box glows */
.ns-tree,.ns-tchildren{list-style:none;margin:0;padding:0}
.ns-tree li{position:relative}
.ns-tchildren{margin-left:11px;padding-left:16px;border-left:1.5px solid var(--ns-border,#dde3ea)}
.ns-tchildren>li::before{content:"";position:absolute;left:-16px;top:17px;width:13px;height:1.5px;background:var(--ns-border,#dde3ea)}
.ns-tchildren>li:last-child::after{content:"";position:absolute;left:-17.5px;top:18px;bottom:0;width:1.5px;background:var(--ns-panelbg,#fbfcfe)}
.ns-tbox{display:inline-flex;align-items:center;gap:6px;margin:3px 0;padding:5px 10px;border:1px solid var(--ns-border,#dde3ea);border-radius:10px;background:#fff;font-family:ui-monospace,monospace;font-size:12px;position:relative;transition:box-shadow .15s,border-color .15s,background .15s}
.ns-tbox .ns-ticon{font-size:13px;line-height:1}
.ns-tbox .ns-tdot{width:8px;height:8px;border-radius:50%;background:#cbd5e1;margin-left:2px}
.ns-tbox.root{font-weight:700;border-color:var(--ns-primary,#2563eb)}
.ns-tbox.leaf{color:var(--ns-muted,#7a869a);border-style:dashed;background:var(--ns-panelbg,#fafbfe)}
.ns-tbox.active{border-color:var(--ns-primary,#2563eb);background:color-mix(in srgb,var(--ns-primary,#2563eb) 10%,#fff);box-shadow:0 0 0 3px color-mix(in srgb,var(--ns-primary,#2563eb) 20%,transparent)}
.ns-tbox.active .ns-tdot{background:var(--ns-primary,#2563eb);animation:ns-pulse 1s ease-in-out infinite}
.ns-log{flex:1;border:1px solid var(--ns-border,#e2e2e2);border-radius:10px;padding:10px;overflow:auto;min-height:0}
.ns-row{font-family:ui-monospace,monospace;font-size:12px;border-left:3px solid #cbd5e1;padding:4px 8px;margin:3px 0;background:#fafafa;border-radius:4px;cursor:pointer}
.ns-row .ns-tag{font-weight:700;margin-right:6px}
.ns-row .ns-meta{color:var(--ns-muted,#888)}
.ns-row.k-run{border-left-color:#7c3aed}
.ns-row.k-agent{border-left-color:#2563eb}
.ns-row.k-model_call{border-left-color:#0891b2}
.ns-row.k-tool,
.ns-row.k-tool_call{border-left-color:#16a34a}
.ns-row.k-rest_call{border-left-color:#ca8a04}
.ns-row.k-remote_fetch{border-left-color:#db2777}
.ns-row.k-remote_call{border-left-color:#db2777;background:#fdf2f8}
.ns-row.k-mcp_call{border-left-color:#0d9488;background:#f0fdfa}
.ns-row.k-error,.ns-row.status-error{border-left-color:#dc2626;background:#fef2f2}
.ns-row pre{margin:6px 0 0;white-space:pre-wrap;word-break:break-word;background:#fff;border:1px solid #eee;border-radius:4px;padding:6px;max-height:240px;overflow:auto}
.ns-toolbar{display:flex;gap:8px;align-items:center;margin-bottom:6px}
.ns-toolbar input{font-size:12px;padding:4px 6px;border:1px solid #ccc;border-radius:6px}
.ns-pill{font-size:11px;padding:1px 6px;border-radius:10px;background:#eef;color:#446;margin-left:6px}
.ns-settings{border-top:1px solid var(--ns-border,#e2e2e2);font-size:12px}
.ns-settings summary{padding:6px 10px;cursor:pointer;color:var(--ns-muted,#666)}
.ns-settings-body{padding:6px 10px;display:flex;flex-direction:column;gap:6px}
.ns-settings-body label{display:flex;flex-direction:column;gap:2px;color:var(--ns-muted,#666)}
.ns-settings-body input[type=text],.ns-settings-body input[type=password],.ns-settings-body input:not([type]),.ns-settings-body select{padding:5px 7px;border:1px solid var(--ns-border,#ccc);border-radius:6px;font-size:12px}
.ns-settings-body .ns-row-inline{flex-direction:row;align-items:center;gap:6px}
.ns-settings-body button{padding:6px 12px;background:var(--ns-primary,#2563eb);color:#fff;border:0;border-radius:6px;cursor:pointer;align-self:flex-start}
.ns-settings-body button.ghost{background:transparent;color:var(--ns-muted,#666);border:1px solid var(--ns-border,#ccc)}
.ns-profile-actions{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.ns-key-help{padding:10px;border:1px solid color-mix(in srgb,var(--ns-primary,#2563eb) 30%,var(--ns-border,#ccc));border-radius:8px;background:color-mix(in srgb,var(--ns-primary,#2563eb) 6%,var(--ns-panelbg,#fff));display:flex;flex-direction:column;gap:6px}
.ns-key-help[hidden]{display:none}
.ns-key-help p{margin:0;line-height:1.45}
.ns-key-help>a{color:var(--ns-primary,#2563eb);font-weight:600}
.ns-key-providers{display:flex;flex-wrap:wrap;gap:6px}
.ns-key-providers a{padding:6px 9px;border:1px solid var(--ns-primary,#2563eb);border-radius:6px;color:var(--ns-primary,#2563eb);font-weight:600;text-decoration:none;background:var(--ns-panelbg,#fff)}
.ns-key-providers small{display:block;color:var(--ns-muted,#777);font-size:10px;font-weight:400;margin-top:2px}
.ns-in-use{font-size:12px;font-weight:600;color:var(--ns-fg,#333);overflow-wrap:anywhere}
.ns-start-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.ns-start-actions button{align-self:center}
.ns-or{color:var(--ns-muted,#666)}
.ns-openrouter-key{display:flex;flex-direction:column;gap:2px}
.ns-openrouter-key[hidden]{display:none}
.ns-openrouter-key a{color:var(--ns-primary,#2563eb);font-weight:600}
.ns-otari-key{display:flex;flex-direction:column;gap:2px}
.ns-otari-key[hidden]{display:none}
.ns-otari-key a{color:var(--ns-primary,#2563eb);font-weight:600}
.ns-settings-advanced{border-top:1px solid var(--ns-border,#e2e2e2);margin-top:2px}
.ns-settings-advanced>summary{padding:7px 0;color:var(--ns-muted,#666)}
.ns-settings-advanced-body{display:flex;flex-direction:column;gap:6px;padding:2px 0 4px}
.ns-hint{font-size:11px;color:var(--ns-muted,#777);margin-top:-2px}
.ns-hint.warn{color:#b45309;font-weight:600}
`;
var KIND_TAG = {
  run: "RUN",
  compile: "COMPILE",
  agent: "AGENT",
  model_call: "LLM",
  tool_call: "TOOL",
  rest_call: "REST",
  remote_fetch: "FETCH",
  remote_call: "REMOTE CALL",
  mcp_call: "MCP",
  tool_result: "RESULT"
};
function mountApp(root, { engine, trace, manifest, connect = null }) {
  const style = document.createElement("style");
  style.textContent = BASE_CSS;
  document.head.appendChild(style);
  const theme = manifest?.theme || {};
  if (theme.primary) root.style.setProperty("--ns-primary", theme.primary);
  const net = engine.top?.network;
  const title = manifest?.networks?.[0]?.description || net?.name || "Agent network";
  const needsByok = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  const canConnect = OpenRouterConnect.isAvailable();
  const canConnectOtari = OtariConnect.isAvailable();
  const connectNames = [canConnectOtari && "Connect with Otari", canConnect && "Connect with OpenRouter"].filter(Boolean).join(" or ");
  const setupMessage = connectNames ? `To start, connect an AI provider. In \u2699 ${AI_MODEL_SETTINGS_LABEL}, select ${connectNames}. Or choose a provider, create a key on its site, paste it into the API key field and select Save and start. Your key is saved in this browser.` : `To start, add an AI provider key. In \u2699 ${AI_MODEL_SETTINGS_LABEL}, choose a provider, create a key on its site, and paste it into the API key field. Then select Save and start. Your key is saved in this browser.`;
  const chatSlot = root.querySelector('[data-ns-slot="chat"]');
  const agentsSlot = root.querySelector('[data-ns-slot="agents"]');
  const activitySlot = root.querySelector('[data-ns-slot="activity"]');
  const composed = Boolean(chatSlot && agentsSlot);
  const settingsSlot = composed ? root.querySelector('[data-ns-slot="settings"]') : null;
  let providerLinksHtml = "";
  for (const provider of providerButtons()) {
    if (canConnect && provider.name === OpenRouterConnect.NAME) continue;
    if (canConnectOtari && provider.name === OtariConnect.NAME) continue;
    providerLinksHtml += `
        <a href="${escapeHtml(provider.keyUrl)}" target="_blank" rel="noopener noreferrer" data-ns-provider="${escapeHtml(provider.name)}" data-router="${escapeHtml(provider.router)}" data-model="${escapeHtml(provider.model)}">${escapeHtml(provider.name)} <span aria-hidden="true">\u2197</span><small>${escapeHtml(provider.accessNote)}</small></a>`;
  }
  const settingsBodyHtml = `
    <div class="ns-settings-body">
      <div class="ns-in-use" id="ns-in-use"></div>
      <label>Saved setup <select id="ns-profile"></select></label>
      <div class="ns-key-help"${needsByok ? "" : " hidden"}>
        <strong>Don't have an API key?</strong>
        <p>An API key is a private code from an AI provider. It lets this page use that provider for you; it is not your password.</p>
        <a href="${API_KEY_HELP_URL}" target="_blank" rel="noopener noreferrer">What is an API key and how do I get one? <span aria-hidden="true">\u2197</span></a>
        <p>Choose a provider below and create a key. Its recommended settings will be filled in for you.</p>
        <div class="ns-key-providers">${providerLinksHtml}</div>
        <div class="ns-hint">Free tiers have usage limits and may vary by region. Other providers may require billing.</div>
      </div>
      <label><span>API key <span aria-hidden="true">*</span></span><input id="ns-key" type="password" autocomplete="off" placeholder="Paste your API key" required aria-required="true"></label>
      <div class="ns-openrouter-key" hidden>
        <a href="https://openrouter.ai/settings/keys" target="_blank" rel="noopener noreferrer">Manage this key on OpenRouter <span aria-hidden="true">\u2197</span></a>
        <div class="ns-hint">See what it spends, set a spending limit, or revoke it.</div>
      </div>
      <div class="ns-otari-key" hidden>
        <a href="${OtariConnect.KEYS_PAGE_URL}" target="_blank" rel="noopener noreferrer">Manage this key on Otari <span aria-hidden="true">\u2197</span></a>
        <div class="ns-hint">See what it spends, or revoke it.</div>
      </div>
      <div class="ns-start-actions">
        <button id="ns-apply">Save and start</button>
        ${canConnectOtari ? `<span class="ns-or">or</span>
        <button id="ns-connect-otari" type="button">Connect with Otari</button>` : ""}
        ${canConnect ? `<span class="ns-or">or</span>
        <button id="ns-connect-openrouter" type="button">Connect with OpenRouter</button>` : ""}
      </div>
      ${canConnectOtari ? `<div class="ns-hint">Connect with Otari: sign in to otari.ai and approve a key for this site, with nothing to copy. You choose its spending limit and when it expires.</div>` : ""}
      ${canConnect ? `<div class="ns-hint">Connect with OpenRouter: sign in and approve a key for this site, with nothing to copy. It uses a free model, which has a daily limit.</div>` : ""}
      <details class="ns-settings-advanced">
        <summary>Advanced settings (optional)</summary>
        <div class="ns-settings-advanced-body">
          <label>Setup name (optional) <input id="ns-profile-name" placeholder="Local model, Google AI Studio, Groq"></label>
          <label><span id="ns-model-label">Model (optional)</span> <input id="ns-model" list="ns-model-options" placeholder="Uses this site's model"></label>
          <datalist id="ns-model-options"></datalist>
          <label>Provider URL (optional) <input id="ns-router" placeholder="Uses the configured default"></label>
          <div id="ns-router-hint" class="ns-hint"></div>
          <div class="ns-profile-actions">
            <button id="ns-save-profile" class="ghost">Save setup</button>
            <button id="ns-delete-profile" class="ghost">Delete setup</button>
          </div>
        </div>
      </details>
      <div id="ns-profile-hint" class="ns-hint">
      </div>
    </div>`;
  const settingsHtml = `
    <details class="ns-settings"${needsByok ? " open" : ""}>
      <summary>\u2699 ${AI_MODEL_SETTINGS_LABEL}</summary>
      ${settingsBodyHtml}
    </details>`;
  const headerHtml = `
    <div class="ns-header">
      ${theme.logo ? `<img class="ns-logo" src="${escapeHtml(theme.logo)}" alt="logo">` : ""}
      <div class="ns-title">${escapeHtml(manifest?.brand || net?.name || "neuro-san-web")}</div>
      ${engine.mockLLM ? `<div class="ns-llmbadge mock" title="The default router is a deterministic mock \u2014 it ignores the model name. Add a real key + router in \u2699 settings.">\u26A0 MOCK LLM \u2014 no real model</div>` : needsByok ? `<div class="ns-llmbadge error" title="${escapeHtml(setupMessage)}">API key required</div>` : `<div class="ns-llmbadge pending" title="Configured router: ${escapeHtml(engine.top?.llm?.baseUrl || "")}. It will be verified by the first response.">LLM configured \u2014 awaiting verification</div>`}
      <div class="ns-breadcrumb" id="ns-breadcrumb">${escapeHtml(location.host)}</div>
      <button class="ns-devtoggle" id="ns-devtoggle" title="Show the technical execution trace">\u2699 Developer</button>
    </div>`;
  const chatHtml = `
    <div class="ns-chat">
      <div class="ns-msgs" id="ns-msgs">
        <div class="ns-msg bot">${escapeHtml(title)}

${escapeHtml(needsByok ? setupMessage : "Ask me anything to see the web of agents in action.")}</div>
      </div>
      ${settingsSlot ? "" : settingsHtml}
      <div class="ns-inputbar" data-turn-active="false">
        <input id="ns-input" class="ns-input" placeholder="Type a request\u2026" />
        <button id="ns-send" class="ns-send">Send</button>
        <button id="ns-newchat" title="Clear conversation history" style="background:transparent;color:var(--ns-muted,#888);border:1px solid var(--ns-border,#ccc)">New chat</button>
      </div>
    </div>`;
  const agentsHtml = `
    <aside class="ns-agents">
      <h3>Agents working for you</h3>
      <div class="ns-status" id="ns-status" hidden><span class="ns-spin"></span><span id="ns-status-text">Ready when you are.</span></div>
      <div id="ns-anodes"></div>
    </aside>`;
  const devHtml = `
    <aside class="ns-dev">
      <div class="ns-graph" id="ns-graph"><h3>Agent graph &amp; origins</h3><div id="ns-nodes"></div></div>
      <div class="ns-log" id="ns-log">
        <div class="ns-toolbar">
          <h3 style="margin:0">Execution log</h3>
          <span class="ns-pill" id="ns-count">0 events</span>
          <button id="ns-export" style="margin-left:auto;font-size:11px">Export JSON</button>
        </div>
        <div id="ns-rows"></div>
      </div>
    </aside>`;
  const modalHtml = `<div class="ns-modal" id="ns-modal" hidden><div class="ns-modal-card" id="ns-modal-card"></div></div>`;
  let app;
  if (composed) {
    let headerSlot = root.querySelector('[data-ns-slot="header"]');
    if (!headerSlot) {
      headerSlot = document.createElement("div");
      headerSlot.dataset.nsSlot = "header";
      root.prepend(headerSlot);
    }
    root.classList.add("ns-composed-app");
    root.dataset.nsLayout = "composed";
    root.dataset.dev = "false";
    headerSlot.innerHTML = trustedHtml(headerHtml);
    chatSlot.innerHTML = trustedHtml(chatHtml);
    agentsSlot.innerHTML = trustedHtml(agentsHtml + devHtml);
    if (settingsSlot) {
      const disclosure = settingsSlot.closest("details");
      if (disclosure && root.contains(disclosure)) {
        disclosure.classList.add("ns-settings");
        if (needsByok) disclosure.open = true;
        settingsSlot.innerHTML = trustedHtml(settingsBodyHtml);
      } else {
        settingsSlot.innerHTML = trustedHtml(settingsHtml);
      }
    }
    if (activitySlot) {
      activitySlot.replaceChildren();
      activitySlot.hidden = true;
    }
    root.insertAdjacentHTML("beforeend", trustedHtml(modalHtml));
    app = root;
  } else {
    root.removeAttribute("data-ns-layout");
    root.innerHTML = trustedHtml(`
      <div class="ns-app" data-dev="false">
        ${headerHtml}
        <main class="ns-main">${chatHtml}</main>
        <div class="ns-split" id="ns-split" role="separator" aria-orientation="vertical" tabindex="0" title="Drag to resize the panels"></div>
        ${agentsHtml}
        ${modalHtml}
        ${devHtml}
      </div>`);
    app = root.querySelector(".ns-app");
  }
  const msgs = root.querySelector("#ns-msgs");
  const rows = root.querySelector("#ns-rows");
  const nodesEl = root.querySelector("#ns-nodes");
  const input = root.querySelector("#ns-input");
  const sendBtn = root.querySelector("#ns-send");
  const inputBar = root.querySelector(".ns-inputbar");
  const newChatBtn = root.querySelector("#ns-newchat");
  const countEl = root.querySelector("#ns-count");
  const breadcrumb = root.querySelector("#ns-breadcrumb");
  renderNodes(nodesEl, net, /* @__PURE__ */ new Set());
  const activeOrigins = /* @__PURE__ */ new Set();
  const activeAgents = /* @__PURE__ */ new Set();
  let routingViolation = false;
  let count = 0;
  trace.addEventListener("event", (e) => {
    const ev = e.detail;
    count++;
    countEl.textContent = `${count} events`;
    if (ev.phase === "start") {
      if (ev.origin) activeOrigins.add(ev.origin);
      if (ev.kind === "agent" && ev.agent) activeAgents.add(ev.agent);
      addRow(rows, ev, "\u25B6 start");
      if (ev.peerOrigin) breadcrumb.textContent = `${ev.origin} \u25B8 ${ev.peerOrigin}`;
    } else if (ev.phase === "end") {
      if (ev.kind === "agent" && ev.agent) activeAgents.delete(ev.agent);
      if (ev.kind === "model_call") {
        const badge = root.querySelector(".ns-llmbadge");
        if (badge) {
          if (ev.status === "error") {
            badge.className = "ns-llmbadge error";
            badge.textContent = "LLM ERROR \u2014 not verified";
            badge.title = ev.error || "The configured LLM request failed.";
          } else if (ev.mock) {
            if (!engine.mockLLM) {
              routingViolation = true;
              badge.className = "ns-llmbadge error";
              badge.textContent = "LLM ROUTING ERROR \u2014 peer used mock";
              badge.title = `A model call from ${ev.origin || "a linked network"} reached the mock router.`;
            } else {
              badge.className = "ns-llmbadge mock";
              badge.textContent = "\u26A0 MOCK LLM \u2014 no real model";
              badge.title = "The endpoint returned the nsDeploy mock model.";
            }
          } else if (routingViolation) {
          } else if (ev.verifiedReal || ev.respModel) {
            badge.className = "ns-llmbadge real";
            badge.textContent = `\u25CF real LLM (${ev.respModel || ev.model})`;
            badge.title = `Verified response from ${ev.respModel || ev.model}.`;
          } else if (ev.phase === "end") {
            badge.className = "ns-llmbadge real";
            const requestedModel = ev.model || engine.modelOverride || "unknown";
            badge.textContent = requestedModel === "unknown" ? "LLM active \u2014 provider omitted model" : `LLM active (requested: ${requestedModel})`;
            badge.title = "The configured non-mock router returned a successful response, but the provider did not identify the actual model.";
          }
        }
      }
      updateRow(rows, ev);
    } else if (ev.phase === "update") {
    } else if (ev.phase === "note") {
      addRow(rows, ev, "\u2022");
    }
    renderNodes(nodesEl, net, activeAgents, activeOrigins);
    rows.parentElement.scrollTop = rows.parentElement.scrollHeight;
  });
  let currentBot = null;
  let turnStatus = null;
  const turnStatusController = createTurnStatusController({
    show(text, event) {
      if (!turnStatus) {
        turnStatus = document.createElement("div");
        turnStatus.className = "ns-msg bot ns-turn-status";
        turnStatus.setAttribute("role", "status");
        turnStatus.setAttribute("aria-live", "polite");
        turnStatus.setAttribute("aria-atomic", "true");
        const spinner = document.createElement("span");
        spinner.className = "ns-turn-status-spinner";
        spinner.setAttribute("aria-hidden", "true");
        const copy = document.createElement("span");
        copy.className = "ns-turn-status-text";
        turnStatus.append(spinner, copy);
        msgs.appendChild(turnStatus);
      }
      turnStatus.dataset.statusType = event.type;
      turnStatus.querySelector(".ns-turn-status-text").textContent = text;
      msgs.scrollTop = msgs.scrollHeight;
    },
    hide() {
      turnStatus?.remove();
      turnStatus = null;
    }
  });
  let validateConfiguredModel = async () => true;
  engine.onAnswerDelta = void 0;
  let activeTurnStream = null;
  engine.onActionConfirm = (items) => reviewActions(items);
  let actionSubmissionBusy = false;
  const idlePlaceholder = input.getAttribute("placeholder") || "Type a request\u2026";
  function setTurnInputState(active) {
    inputBar.dataset.turnActive = String(active);
    inputBar.classList.toggle("ns-steering-active", active);
    sendBtn.classList.toggle("ns-send-steering", active);
    sendBtn.textContent = active ? "Update" : "Send";
    sendBtn.title = active ? "Add guidance to the running turn" : "Send a new request";
    input.placeholder = active ? "Add guidance while the agents work\u2026" : idlePlaceholder;
    newChatBtn.disabled = active;
  }
  async function runUserTurn(text, interaction) {
    if (actionSubmissionBusy) return false;
    if (interaction?.executeActions) {
      if (activeTurnStream) return false;
      actionSubmissionBusy = true;
      newChatBtn.disabled = true;
      input.disabled = true;
      sendBtn.disabled = true;
      try {
        const receipts = await engine.submitActions(interaction);
        if (!receipts) return false;
        const bubble = addBubble(msgs, "bot", "");
        bubble.textContent = receipts.map((r) => `${r.action}: ${r.result?.businessOutcome === "unverified" ? "response received; business outcome unverified" : r.status}
${JSON.stringify(r.result ?? r.error ?? "", null, 2)}`).join("\n\n");
        return true;
      } catch (error) {
        addBubble(msgs, "bot", error.message);
        return false;
      } finally {
        actionSubmissionBusy = false;
        newChatBtn.disabled = false;
        input.disabled = false;
        sendBtn.disabled = false;
      }
    }
    text = (text || "").trim();
    if (!text || activeTurnStream) return false;
    if (!await validateConfiguredModel()) return false;
    input.value = "";
    addBubble(msgs, "user", text);
    currentBot = null;
    const stream = engine.streamTurn(text, { interaction });
    activeTurnStream = stream;
    setTurnInputState(true);
    try {
      let result = null;
      for await (const event of stream) {
        if (event.visibility !== "developer" && event.type !== "agent.output.delta") turnStatusController.handle(event);
        if (event.type === "turn.completed") result = event.result;
      }
      if (!result) throw new Error("The agent turn ended without a result.");
      turnStatusController.finalAnswerStarted();
      const clean = visibleText(result.text);
      if (!currentBot) currentBot = addBubble(msgs, "bot", clean);
      renderMarkdown(currentBot, clean);
      if (!clean) currentBot.remove();
      renderPresentation(msgs, result.presentation, runUserTurn, result.turnId);
      renderPrivateNote(msgs, result.privateData);
      requestAnimationFrame(() => {
        msgs.scrollTop = msgs.scrollHeight;
      });
    } catch (err) {
      turnStatusController.clear();
      addBubble(msgs, "bot", "\u26A0\uFE0F " + err.message);
    } finally {
      turnStatusController.clear();
      if (activeTurnStream === stream) activeTurnStream = null;
      setTurnInputState(false);
      currentBot = null;
    }
    return true;
  }
  const send = () => {
    const text = (input.value || "").trim();
    if (!text) return false;
    if (activeTurnStream) {
      if (!activeTurnStream.steer?.(text)) return false;
      input.value = "";
      const bubble = addBubble(msgs, "user", text);
      bubble.classList.add("ns-steering-message");
      bubble.dataset.inputKind = "steering";
      msgs.scrollTop = msgs.scrollHeight;
      return true;
    }
    return runUserTurn(text);
  };
  sendBtn.addEventListener("click", send);
  input.addEventListener("keydown", (e) => {
    if (EnterKey.sendsMessage(e)) send();
  });
  newChatBtn.addEventListener("click", () => {
    engine.resetHistory();
    currentBot = null;
    [...msgs.children].forEach((el) => {
      if (el !== msgs.firstElementChild && el.dataset.welcome !== "true") el.remove();
    });
    const welcome = msgs.querySelector('[data-welcome="true"]');
    if (welcome) lockWidget(welcome, false);
  });
  const devToggle = root.querySelector("#ns-devtoggle");
  const store = (() => {
    try {
      return window.localStorage;
    } catch {
      return null;
    }
  })();
  let devOn = new URLSearchParams(location.search).get("dev") === "1" || store?.getItem("nsweb-dev") === "1";
  const applyDev = () => {
    app.dataset.dev = devOn ? "true" : "false";
    devToggle.classList.toggle("on", devOn);
    if (devOn) agentsSlot?.closest("details")?.setAttribute("open", "");
  };
  applyDev();
  devToggle.addEventListener("click", () => {
    devOn = !devOn;
    try {
      store?.setItem("nsweb-dev", devOn ? "1" : "0");
    } catch {
    }
    applyDev();
  });
  const splitter = root.querySelector("#ns-split");
  if (splitter) {
    const RAIL_KEY = "nsweb-railw";
    const clampRail = (px) => {
      const total = app.clientWidth || 1e3;
      const max = Math.max(260, total - 360);
      return Math.round(Math.min(Math.max(px, 220), max));
    };
    const setRail = (px, persist) => {
      const v = clampRail(px);
      app.style.setProperty("--ns-railw", v + "px");
      if (persist) {
        try {
          store?.setItem(RAIL_KEY, String(v));
        } catch {
        }
      }
      return v;
    };
    const curRail = () => parseInt(getComputedStyle(app).getPropertyValue("--ns-railw"), 10) || app.clientWidth * 0.34;
    const saved = parseInt(store?.getItem(RAIL_KEY) || "", 10);
    if (Number.isFinite(saved)) setRail(saved, false);
    let dragging = false;
    splitter.addEventListener("pointerdown", (e) => {
      dragging = true;
      splitter.classList.add("dragging");
      document.body.style.cursor = "col-resize";
      try {
        splitter.setPointerCapture(e.pointerId);
      } catch {
      }
      e.preventDefault();
    });
    splitter.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const rect = app.getBoundingClientRect();
      setRail(rect.right - e.clientX - 12, false);
      e.preventDefault();
    });
    const endDrag = () => {
      if (!dragging) return;
      dragging = false;
      splitter.classList.remove("dragging");
      document.body.style.cursor = "";
      setRail(curRail(), true);
    };
    splitter.addEventListener("pointerup", endDrag);
    splitter.addEventListener("pointercancel", endDrag);
    splitter.addEventListener("keydown", (e) => {
      if (e.key === "ArrowLeft") setRail(curRail() + 24, true);
      else if (e.key === "ArrowRight") setRail(curRail() - 24, true);
      else return;
      e.preventDefault();
    });
  }
  const splitBrand = (brand) => {
    const ch = Array.from(brand || "");
    if (ch[0] && ch[0].codePointAt(0) > 8192) return { icon: ch[0], label: ch.slice(1).join("").trim() };
    return { icon: "\u{1F9ED}", label: brand || "" };
  };
  const localHost = location.host;
  const nodeMeta = /* @__PURE__ */ new Map();
  const nodeStatus = /* @__PURE__ */ new Map();
  const addressOf = (u) => u.host + u.pathname.replace(/\/+$/, "");
  const networkNameOf = (u) => u.pathname.split("/").filter(Boolean).pop() || u.host;
  {
    const b = splitBrand(manifest?.brand || net?.name);
    nodeMeta.set(localHost, { label: b.label || net?.name, role: "your concierge", icon: b.icon, kind: "local" });
  }
  const frontSpec = net?.getAgentSpec(net.findFrontMan());
  for (const ref of frontSpec?.tools || []) {
    const c = net.classifyTool(ref);
    try {
      if (c.kind === "remote") {
        const u = new URL(ref);
        const label2 = net.linkLabels?.[ref] || networkNameOf(u);
        if (!nodeMeta.has(u.host)) nodeMeta.set(u.host, { label: label2, role: "partner network", icon: "\u{1F3E2}", kind: "remote", origin: u.origin, address: addressOf(u) });
      } else if (c.kind === "mcp") {
        const u = new URL(typeof ref === "string" ? ref : ref.url);
        if (!nodeMeta.has(u.host)) nodeMeta.set(u.host, { label: "Destination service", role: "hosted MCP server", icon: "\u{1F310}", kind: "mcp", origin: u.origin, address: addressOf(u) });
      }
    } catch {
    }
  }
  const anodesEl = root.querySelector("#ns-anodes");
  const statusEl = root.querySelector("#ns-status");
  const statusText = root.querySelector("#ns-status-text");
  const labelOf = (host) => nodeMeta.get(host)?.label || host;
  const ensureRemoteNode = (host, { brand = "", network = "", url: url2 = "" } = {}) => {
    if (!host || host === localHost) return null;
    let address = "";
    try {
      if (url2) address = addressOf(new URL(url2));
    } catch {
    }
    let meta = nodeMeta.get(host);
    if (!meta) {
      const display = brand || network || host;
      const b = splitBrand(display);
      meta = {
        label: b.label || display,
        role: "partner network",
        icon: b.icon || "\u{1F3E2}",
        kind: "remote",
        origin: host.startsWith("http") ? host : `http://${host}`,
        address
      };
      nodeMeta.set(host, meta);
      return meta;
    }
    if (address && !meta.address) meta.address = address;
    if (brand || network) {
      const b = splitBrand(brand || network);
      meta.label = b.label || network || meta.label;
      if (brand) meta.icon = b.icon;
    }
    return meta;
  };
  function renderANodes() {
    anodesEl.replaceChildren();
    for (const [host, meta] of nodeMeta) {
      const st = nodeStatus.get(host) || "idle";
      const el = document.createElement("div");
      el.className = "ns-anode " + st;
      const address = meta.address ? `<div class="ns-aaddr">${escapeHtml(meta.address).replace(/[/_]/g, "$&<wbr>")}</div>` : "";
      el.innerHTML = trustedHtml(`<span class="ns-aicon">${escapeHtml(meta.icon)}</span><div class="ns-ameta"><div class="ns-aname">${escapeHtml(meta.label)}</div><div class="ns-arole">${escapeHtml(meta.role)}</div>${address}</div><span class="ns-adot" title="${escapeHtml(st)}"></span>`);
      el.addEventListener("click", () => openInspector(host));
      anodesEl.appendChild(el);
    }
  }
  renderANodes();
  const setActive = (host, busyText) => {
    for (const k of nodeStatus.keys()) if (nodeStatus.get(k) === "active") nodeStatus.set(k, "done");
    if (host && host !== localHost) ensureRemoteNode(host);
    if (host && nodeMeta.has(host)) nodeStatus.set(host, "active");
    if (busyText) {
      statusText.textContent = busyText;
      statusEl.classList.add("busy");
    }
    renderANodes();
  };
  trace.addEventListener("event", (e) => {
    const ev = e.detail;
    if (ev.phase === "start") {
      switch (ev.kind) {
        case "run":
          for (const k of nodeStatus.keys()) nodeStatus.set(k, "idle");
          setActive(localHost, "Planning your trip\u2026");
          break;
        case "remote_fetch":
          ensureRemoteNode(ev.peerOrigin, { network: ev.network, url: ev.url });
          setActive(ev.peerOrigin, `Loading ${labelOf(ev.peerOrigin)}\u2026`);
          break;
        case "remote_call":
          ensureRemoteNode(ev.peerOrigin, { brand: ev.brand, network: ev.network });
          setActive(ev.peerOrigin, `Contacting ${labelOf(ev.peerOrigin)}\u2026`);
          break;
        case "mcp_call":
          setActive(ev.peerOrigin, `Asking ${labelOf(ev.peerOrigin)}\u2026`);
          break;
        case "rest_call":
          statusText.textContent = `Checking ${labelOf(ev.origin)} systems\u2026`;
          break;
        case "tool_call":
          statusText.textContent = `Running ${ev.tool}\u2026`;
          break;
        case "model_call":
          if (nodeMeta.has(ev.origin)) setActive(ev.origin, ev.origin === localHost ? "Thinking\u2026" : void 0);
          break;
        default:
          break;
      }
    } else if (ev.phase === "end" && ev.kind === "remote_fetch") {
      const host = ev.peerOrigin;
      const meta = ensureRemoteNode(host, { brand: ev.brand, network: ev.network });
      if (meta) {
        if (ev.brand) {
          const b = splitBrand(ev.brand);
          meta.label = b.label || ev.network || meta.label;
          meta.icon = b.icon;
        }
        renderANodes();
      }
    } else if (ev.phase === "end" && ev.kind === "run") {
      for (const k of nodeStatus.keys()) if (nodeStatus.get(k) === "active") nodeStatus.set(k, "done");
      statusEl.classList.remove("busy");
      statusText.textContent = "Done \u2014 see your answer on the left.";
      renderANodes();
    }
  });
  engine.onLinkRequired = (info) => new Promise((resolve) => {
    statusEl.classList.remove("busy");
    statusText.textContent = `Waiting for the ${info.reference} network URL\u2026`;
    const el = document.createElement("div");
    el.className = "ns-msg bot ns-linker";
    el.innerHTML = trustedHtml(
      `<div class="ns-linker-title">Link ${escapeHtml(info.reference)}</div><div class="ns-linker-sub">Enter the root URL of the nsDeploy site that provides this network.</div><form class="ns-linker-form"><input type="url" required placeholder="https://airline.example.com" aria-label="Target nsDeploy site URL"><button type="submit">Link</button><button type="button" class="ghost">Cancel</button></form>`
    );
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    const form = el.querySelector("form");
    const input2 = el.querySelector("input");
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const target = input2.value.trim();
      let host = "";
      try {
        host = new URL(target).host;
      } catch {
      }
      if (!host) {
        input2.setCustomValidity("Enter a complete http:// or https:// URL.");
        input2.reportValidity();
        return;
      }
      input2.setCustomValidity("");
      if (!nodeMeta.has(host)) {
        nodeMeta.set(host, { label: host, role: "linked partner network", icon: "\u{1F3E2}", kind: "remote", origin: new URL(target).origin });
        renderANodes();
      }
      form.innerHTML = trustedHtml(`<div class="ns-consent-done">Linked to ${escapeHtml(host)}. Validating\u2026</div>`);
      statusEl.classList.add("busy");
      statusText.textContent = `Validating ${host}\u2026`;
      resolve(target);
    }, { once: true });
    el.querySelector("button.ghost").addEventListener("click", () => {
      form.innerHTML = trustedHtml(`<div class="ns-consent-done">Linking cancelled.</div>`);
      statusText.textContent = "Continuing without that network\u2026";
      resolve(null);
    }, { once: true });
    input2.focus();
  });
  const peerLabels = /* @__PURE__ */ new Map();
  engine.onConsent = (info) => new Promise((resolve) => {
    peerLabels.set(info.peerOrigin, info.peerLabel);
    statusEl.classList.remove("busy");
    statusText.textContent = `Waiting for your OK to contact ${info.peerLabel}\u2026`;
    const tokens = info.est?.totalTokens ? `~${Number(info.est.totalTokens).toLocaleString()} tokens` : "";
    const cost = info.est?.costText ? ` (~${info.est.costText})` : "";
    const el = document.createElement("div");
    el.className = "ns-msg bot ns-consent";
    el.innerHTML = trustedHtml(
      `<div class="ns-consent-title">\u{1F517} Contact <b>${escapeHtml(info.peerLabel)}</b> on your behalf?</div><div class="ns-consent-sub">${escapeHtml(info.peerOrigin)}${tokens ? " \xB7 est. " + escapeHtml(tokens) + escapeHtml(cost) : ""}</div>` + (info.requestText ? `<div class="ns-consent-req">\u201C${escapeHtml(info.requestText.slice(0, 140))}\u201D</div>` : "") + `<div class="ns-consent-actions"><button data-d="allow">Allow</button><button data-d="always">Always allow</button><button data-d="decline" class="ghost">Decline</button></div>`
    );
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    el.querySelectorAll("button").forEach(
      (b) => b.addEventListener("click", () => {
        const d = b.dataset.d;
        el.querySelector(".ns-consent-actions").outerHTML = trustedHtml(`<div class="ns-consent-done">${d === "decline" ? "\u2715 Declined" : "\u2713 Allowed"}</div>`);
        statusEl.classList.add("busy");
        statusText.textContent = d === "decline" ? "Skipping that partner\u2026" : `Contacting ${info.peerLabel}\u2026`;
        resolve(d);
      }, { once: true })
    );
  });
  setActionWindowPrompt(({ url: url2, origin, brand, signal }) => new Promise((resolve, reject) => {
    const host = new URL(origin).host;
    const label2 = peerLabels.get(host) || brand || host;
    statusEl.classList.remove("busy");
    statusText.textContent = `Waiting for you to open ${label2}\u2026`;
    const el = document.createElement("div");
    el.className = "ns-msg bot ns-consent ns-action-window";
    el.innerHTML = trustedHtml(
      `<div class="ns-consent-title"><b>${escapeHtml(label2)}</b> will open its own window, so you can check and finish this there.</div><div class="ns-consent-sub">Opens on ${escapeHtml(host)}</div><div class="ns-consent-actions"><button data-d="open">Open ${escapeHtml(label2)}</button><button data-d="cancel" class="ghost">Cancel</button></div>`
    );
    msgs.appendChild(el);
    msgs.scrollTop = msgs.scrollHeight;
    const finish = (text) => {
      const done = document.createElement("div");
      done.className = "ns-consent-done";
      done.textContent = text;
      el.querySelector(".ns-consent-actions")?.replaceWith(done);
    };
    const stop = () => {
      finish("\u2715 Cancelled");
      statusEl.classList.add("busy");
      reject(new Error("Action window cancelled; action not started."));
    };
    signal?.addEventListener("abort", stop, { once: true });
    el.querySelector('[data-d="open"]').addEventListener("click", () => {
      const popup = window.open(url2, "_blank", "popup,width=700,height=650");
      if (!popup) {
        el.querySelector(".ns-consent-sub").textContent = "Your browser blocked the window. Allow pop-ups for this page, then click again.";
        return;
      }
      signal?.removeEventListener("abort", stop);
      finish(`\u2713 Opened ${label2}`);
      statusEl.classList.add("busy");
      statusText.textContent = `Waiting for ${label2}\u2026`;
      resolve(popup);
    });
    el.querySelector('[data-d="cancel"]').addEventListener("click", () => {
      signal?.removeEventListener("abort", stop);
      stop();
    }, { once: true });
  }));
  const modal = root.querySelector("#ns-modal");
  const modalCard = root.querySelector("#ns-modal-card");
  const closeModal = () => {
    modal.hidden = true;
  };
  modal.addEventListener("click", (e) => {
    if (e.target === modal) closeModal();
  });
  function friendlyActivity(ev) {
    switch (ev.kind) {
      case "remote_call":
        return ev.phase === "start" ? `\u2192 Asked: \u201C${(ev.requestPayload?.user_message?.text || "").slice(0, 120)}\u201D` : `\u2190 Replied: ${(ev.responsePreview || "").slice(0, 140)}`;
      case "mcp_call":
        return ev.phase === "end" ? `MCP ${ev.method}` : null;
      case "tool_call":
        return ev.phase === "end" ? `Ran tool: ${ev.tool}` : null;
      case "rest_call":
        return ev.phase === "end" ? `Backend call: ${ev.url}` : null;
      case "model_call":
        return ev.phase === "end" ? `LLM call (${ev.model || "?"})${ev.mock ? " [mock]" : ""}` : null;
      case "agent":
        return ev.phase === "start" ? `Agent \u201C${ev.agent}\u201D started` : null;
      default:
        return null;
    }
  }
  function openInspector(host) {
    const meta = nodeMeta.get(host);
    if (!meta) return;
    let instructions = "";
    if (meta.kind === "local") {
      instructions = net.getAgentSpec(net.findFrontMan())?.instructions?.trim() || "";
    } else {
      const sess = [...engine.registry?.cache?.values() || []].find((s) => {
        try {
          return new URL(s.base).host === host;
        } catch {
          return false;
        }
      });
      if (sess) instructions = sess.network.getAgentSpec(sess.network.findFrontMan())?.instructions?.trim() || "";
    }
    const acts = trace.events.filter((ev) => ev.phase !== "update" && (ev.origin === host || ev.peerOrigin === host)).map(friendlyActivity).filter(Boolean);
    modalCard.innerHTML = trustedHtml(
      `<button class="ns-modal-close" title="Close">\xD7</button><h4>${escapeHtml(meta.icon)} ${escapeHtml(meta.label)}</h4><div class="ns-mrole">${escapeHtml(meta.role)} \xB7 ${escapeHtml(meta.address || host)}</div><h5>Instructions</h5>` + (instructions ? `<pre>${escapeHtml(instructions)}</pre>` : `<div class="ns-mrole">Loaded when first contacted.</div>`) + `<h5>What it did this session</h5>` + (acts.length ? acts.map((a) => `<div class="ns-mact">${escapeHtml(a)}</div>`).join("") : `<div class="ns-mrole">Nothing yet.</div>`)
    );
    modalCard.querySelector(".ns-modal-close").addEventListener("click", closeModal);
    modal.hidden = false;
  }
  let profileStore = loadByokStore();
  let selectedProfile = getSelectedByokProfile(profileStore);
  const profileEl = root.querySelector("#ns-profile");
  const profileNameEl = root.querySelector("#ns-profile-name");
  const routerEl = root.querySelector("#ns-router");
  const keyEl = root.querySelector("#ns-key");
  const modelEl = root.querySelector("#ns-model");
  const modelOptionsEl = root.querySelector("#ns-model-options");
  const hintEl = root.querySelector("#ns-router-hint");
  const profileHintEl = root.querySelector("#ns-profile-hint");
  const saveProfileBtn = root.querySelector("#ns-save-profile");
  const deleteProfileBtn = root.querySelector("#ns-delete-profile");
  const providerLinks = root.querySelectorAll("[data-ns-provider]");
  const keyHelpEl = root.querySelector(".ns-key-help");
  const openRouterKeyEl = root.querySelector(".ns-openrouter-key");
  const otariKeyEl = root.querySelector(".ns-otari-key");
  const refreshKeyHelp = () => {
    if (keyHelpEl) keyHelpEl.hidden = keyEl.value.trim().length > 0;
    OpenRouterConnect.refreshKeyLink(keyEl, openRouterKeyEl);
    OtariConnect.refreshKeyLink(keyEl, otariKeyEl);
  };
  const mockUrl = manifest?.llm_router?.mock_router || (manifest?.llm_router?.mock ? manifest?.llm_router?.base_url : "");
  const byokRouter = engine.byokRouter || "";
  const staticMode = manifest?.deployment?.mode === "static";
  const activeRouter = engine.top?.llm?.baseUrl || "";
  const inUseEl = root.querySelector("#ns-in-use");
  inUseEl.textContent = InUseLine.text({
    mock: engine.mockLLM,
    publisherFunded: engine.publisherFundedLLM,
    key: engine.byokKey,
    router: activeRouter,
    model: engine.modelOverride,
    siteModel: effectiveModel("", frontSpec?.llm_config?.model_name, net?.config?.llm_config?.model_name),
    providers: API_KEY_PROVIDERS,
    viaThisSite: !staticMode && !!byokRouter && resolveByokRouter(activeRouter) === resolveByokRouter(byokRouter)
  });
  inUseEl.title = activeRouter;
  let everyAgentHasModel = true;
  for (const spec of net?.config?.tools || []) {
    const callsModel = spec === frontSpec || net.classifyTool(spec?.name).kind === "agent";
    const sent = effectiveModel("", spec?.llm_config?.model_name, net?.config?.llm_config?.model_name);
    if (callsModel && isPlaceholderModel(sent)) everyAgentHasModel = false;
  }
  if (!everyAgentHasModel) {
    root.querySelector("#ns-model-label").innerHTML = trustedHtml('Model <span aria-hidden="true">*</span>');
    modelEl.placeholder = "Enter a model your provider supports";
    modelEl.required = true;
    modelEl.setAttribute("aria-required", "true");
  }
  routerEl.value = engine.routerOverride || engine.top?.llm?.baseUrl || byokRouter || mockUrl;
  modelEl.value = engine.modelOverride || "";
  keyEl.value = loadTabByokSetup(selectedProfile).key;
  let formProvider = providerForApiKey(keyEl.value);
  OpenRouterConnect.refreshKeyLink(keyEl, openRouterKeyEl);
  OtariConnect.refreshKeyLink(keyEl, otariKeyEl);
  profileNameEl.value = selectedProfile?.name || "";
  const profileStorageText = canUseByokCookie() ? "Saved setups are kept in this browser and mirrored to a local cookie, so they follow nsDeploy across localhost ports." : "Saved setups are kept in this browser for this site.";
  const profileLabel = (p) => `${p.name || guessByokProfileName(p)}${p.model ? ` (${p.model})` : ""}`;
  const refreshProfileOptions = (selectedId = profileStore.selectedId) => {
    profileEl.innerHTML = trustedHtml(`<option value="">Custom / unsaved</option>` + profileStore.profiles.map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(profileLabel(p))}</option>`).join(""));
    profileEl.value = profileStore.profiles.some((p) => p.id === selectedId) ? selectedId : "";
    deleteProfileBtn.disabled = !profileEl.value;
  };
  const setProfileHint = (text = profileStorageText, cls = "") => {
    profileHintEl.className = cls ? `ns-hint ${cls}` : "ns-hint";
    profileHintEl.textContent = text;
  };
  const applyProfileToForm = (profile) => {
    if (!profile) return;
    profileNameEl.value = profile.name || "";
    keyEl.value = profile.key || "";
    formProvider = providerForApiKey(keyEl.value);
    refreshKeyHelp();
    modelEl.value = profile.model || "";
    routerEl.value = resolveByokRouter(profile.router || "");
    refreshHint();
  };
  const currentProfileDraft = (id) => {
    let router = routerEl.value.trim();
    const key = keyEl.value.trim();
    const model = normalizeModelName(modelEl.value);
    if ((key || model) && byokRouter && isMockRouter(router)) {
      router = byokRouter;
      routerEl.value = router;
    }
    return {
      id: id || "",
      name: profileNameEl.value.trim() || guessByokProfileName({ router, model }),
      key,
      model,
      router: portableByokRouter(router),
      runner: false
    };
  };
  const saveCurrentProfile = () => {
    const draft = currentProfileDraft(profileEl.value);
    if (!draft.key) {
      setProfileHint("API key is required. Paste your key above to continue.", "warn");
      keyEl.focus();
      return null;
    }
    const res = upsertByokProfile(draft, { select: true });
    if (!res.profile) return null;
    profileStore = res.store;
    selectedProfile = res.profile;
    profileNameEl.value = res.profile.name;
    refreshProfileOptions(res.profile.id);
    setProfileHint(`Saved setup "${res.profile.name}".`);
    return res.profile;
  };
  refreshProfileOptions(selectedProfile?.id || "");
  setProfileHint();
  const normalizedRouter = (url2) => {
    try {
      const parsed = new URL(url2, location.origin);
      const loopback = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(parsed.hostname);
      const host = loopback ? "loopback" : parsed.hostname.toLowerCase();
      return `${parsed.protocol}//${host}:${parsed.port}${parsed.pathname.replace(/\/$/, "")}${parsed.search}`;
    } catch {
      return String(url2 || "").replace(/\/$/, "");
    }
  };
  const isMockRouter = (url2) => Boolean(
    url2 && (mockUrl && normalizedRouter(url2) === normalizedRouter(mockUrl) || /:8003(\/|$)/.test(url2))
  );
  const refreshHint = () => {
    const hasKey = keyEl.value.trim().length > 0;
    if (hasKey && isMockRouter(routerEl.value.trim())) {
      hintEl.className = "ns-hint warn";
      hintEl.textContent = `\u26A0 This router is the MOCK (ignores your key). It will be switched to the real proxy ${byokRouter || ""} when you save.`;
    } else if (isMockRouter(routerEl.value.trim())) {
      hintEl.className = "ns-hint";
      hintEl.textContent = `Mock router (no key needed). To use a real LLM, enter a key \u2014 it will route via ${byokRouter || "the proxy"}.`;
    } else {
      hintEl.className = "ns-hint";
      const viaThisSite = !staticMode && !!byokRouter && resolveByokRouter(routerEl.value) === resolveByokRouter(byokRouter);
      hintEl.textContent = viaThisSite ? "This site passes your key on to your AI provider." : !routerEl.value.trim() && hasKey && byokRouter ? `Your browser sends your key directly to ${byokRouter}, this site's router for visitors' own keys.` : "Your browser sends your key directly to the Provider URL above.";
    }
  };
  const applyProviderDefaults = (provider, message) => {
    formProvider = provider;
    routerEl.value = provider.router;
    modelEl.value = provider.model;
    profileNameEl.value = provider.name;
    profileEl.value = "";
    if (message) setProfileHint(message);
    refreshHint();
  };
  const fetchAvailableModels = async (router, key) => {
    if (!router || isMockRouter(router)) return null;
    if (key && isPublisherFundedRouter(manifest, router)) return null;
    try {
      const response = await fetch(`${router.replace(/\/$/, "")}/models`, {
        cache: "no-store",
        headers: key ? { Authorization: `Bearer ${key}` } : {}
      });
      if (!response.ok) return null;
      const body = await response.json();
      const models = (Array.isArray(body?.data) ? body.data : []).map((item) => normalizeModelName(item?.id)).filter(Boolean);
      modelOptionsEl.replaceChildren();
      for (const id of models) {
        const option = document.createElement("option");
        option.value = id;
        modelOptionsEl.appendChild(option);
      }
      return models;
    } catch {
      return null;
    }
  };
  const lacksModel = (requireActiveKey, router, key, model) => {
    if (requireActiveKey) {
      if (engine.mockLLM) return false;
      if (engine.modelOverride) return isPlaceholderModel(engine.modelOverride);
      return !everyAgentHasModel;
    }
    if (!key || key === "demo") return false;
    const nextRouter = byokRouter && isMockRouter(router) ? byokRouter : router;
    if (isMockRouter(nextRouter)) return false;
    if (model) return isPlaceholderModel(model);
    return !everyAgentHasModel;
  };
  const focusModelField = () => {
    root.querySelector(".ns-settings-advanced").open = true;
    modelEl.focus();
  };
  const modelSetupMessage = () => {
    const choice = modelOptionsEl.options.length ? "Pick a suggested model in the Model field, or enter another model your provider supports" : "Enter a model your provider supports in the Model field";
    return `This site needs a model name before it can answer with your key. ${choice}, then select Save and start.`;
  };
  validateConfiguredModel = async (requireActiveKey = true) => {
    let router = routerEl.value.trim();
    const key = keyEl.value.trim();
    const model = normalizeModelName(modelEl.value);
    modelEl.value = model;
    if (requireActiveKey && !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo")) {
      const message = key ? "Your API key is ready. Select Save and start before sending a request." : setupMessage;
      setProfileHint(message, "warn");
      root.querySelector(".ns-settings").open = true;
      (key ? root.querySelector("#ns-apply") : keyEl).focus();
      addBubble(msgs, "bot", `\u26A0\uFE0F ${message}`);
      return false;
    }
    if (lacksModel(requireActiveKey, router, key, model)) {
      const unapplied = requireActiveKey && !!model && !isPlaceholderModel(model);
      const message = unapplied ? "Your model is ready. Select Save and start before sending a request." : modelSetupMessage();
      setProfileHint(message, "warn");
      root.querySelector(".ns-settings").open = true;
      if (unapplied) root.querySelector("#ns-apply").focus();
      else focusModelField();
      addBubble(msgs, "bot", `\u26A0\uFE0F ${message}`);
      return false;
    }
    if (!model) return true;
    if ((key || model) && byokRouter && isMockRouter(router)) {
      router = byokRouter;
      routerEl.value = router;
      refreshHint();
    }
    const availableModels = await fetchAvailableModels(router, key);
    if (!availableModels?.length || isPublishedModel(model, availableModels)) return true;
    const shown = availableModels.slice(0, 6);
    const remainder = availableModels.length - shown.length;
    setProfileHint(
      `Model "${model}" is not published by this upstream. Available: ${shown.join(", ")}${remainder > 0 ? `, and ${remainder} more` : ""}.`,
      "warn"
    );
    root.querySelector(".ns-settings").open = true;
    focusModelField();
    return false;
  };
  const clearProviderDefaults = (provider) => {
    if (routerEl.value.trim() === provider.router) routerEl.value = byokRouter || mockUrl;
    if (modelEl.value.trim() === provider.model) modelEl.value = "";
    if (profileNameEl.value.trim() === provider.name) profileNameEl.value = "";
    formProvider = null;
  };
  const unrecognizedKeyMessage = () => {
    const needsModel = !everyAgentHasModel && !modelEl.value.trim();
    return "The page can't tell which provider this key is for. Check the Provider URL, " + (needsModel ? "enter a model your provider supports in the Model field, " : "") + "then select Save and start.";
  };
  keyEl.addEventListener("input", () => {
    const key = keyEl.value.trim();
    const provider = providerForApiKey(key);
    if (provider && provider !== formProvider) {
      applyProviderDefaults(provider, `${provider.name} key detected. Recommended settings are ready.`);
    } else if (!provider && key) {
      if (formProvider) clearProviderDefaults(formProvider);
      if (byokRouter && isMockRouter(routerEl.value.trim())) routerEl.value = byokRouter;
      if (isPublisherFundedRouter(manifest, routerEl.value.trim())) routerEl.value = "";
      root.querySelector(".ns-settings-advanced").open = true;
      setProfileHint(unrecognizedKeyMessage());
    } else if (!key && needsByok) {
      setProfileHint(setupMessage, "warn");
    }
    if (profileEl.value && selectedProfile?.key !== keyEl.value.trim()) profileEl.value = "";
    refreshKeyHelp();
    refreshHint();
  });
  routerEl.addEventListener("input", refreshHint);
  modelEl.addEventListener("input", () => {
    const normalized = normalizeModelName(modelEl.value);
    if (normalized !== modelEl.value.trim() && normalized) modelEl.value = normalized;
    if (modelEl.value.trim() && byokRouter && isMockRouter(routerEl.value.trim())) routerEl.value = byokRouter;
    if (!profileNameEl.value.trim()) profileNameEl.value = guessByokProfileName({ router: routerEl.value, model: modelEl.value });
    refreshHint();
  });
  providerLinks.forEach((link) => {
    link.addEventListener("click", () => {
      const provider = API_KEY_PROVIDERS.find((candidate) => candidate.name === link.dataset.nsProvider);
      if (!provider) return;
      const keyProvider = providerForApiKey(keyEl.value.trim());
      if (keyProvider && keyProvider !== provider) keyEl.value = "";
      refreshKeyHelp();
      applyProviderDefaults(provider, `${provider.name} selected. Create a key in the new tab, then paste it here.`);
    });
  });
  const keyLabel = OpenRouterConnect.keyLabel(manifest?.brand || net?.name || "");
  root.querySelector("#ns-connect-openrouter")?.addEventListener(
    "click",
    OpenRouterConnect.connect.bind(OpenRouterConnect, keyLabel, setProfileHint)
  );
  root.querySelector("#ns-connect-otari")?.addEventListener(
    "click",
    OtariConnect.connect.bind(OtariConnect, setProfileHint)
  );
  profileEl.addEventListener("change", () => {
    const id = profileEl.value;
    profileStore = selectByokProfile(id);
    selectedProfile = getSelectedByokProfile(profileStore);
    if (selectedProfile) {
      applyProfileToForm(selectedProfile);
      setProfileHint(`Loaded setup "${selectedProfile.name}". Select Save and start to use it for this page.`);
    } else {
      profileNameEl.value = "";
      setProfileHint();
    }
    refreshProfileOptions(id);
    refreshHint();
  });
  saveProfileBtn.addEventListener("click", () => {
    saveCurrentProfile();
  });
  deleteProfileBtn.addEventListener("click", () => {
    const id = profileEl.value;
    if (!id) return;
    const oldName = profileStore.profiles.find((p) => p.id === id)?.name || "setup";
    profileStore = deleteByokProfile(id);
    selectedProfile = getSelectedByokProfile(profileStore);
    refreshProfileOptions(profileStore.selectedId);
    setProfileHint(`Deleted setup "${oldName}".`);
  });
  refreshHint();
  if (needsByok) setProfileHint(setupMessage, "warn");
  if (connect) {
    const connected = connect.status === "connected";
    setProfileHint(connect.message, connected ? "" : "warn");
    addBubble(msgs, "bot", connected ? connect.message : `\u26A0\uFE0F ${connect.message}`);
    if (!connected) root.querySelector(".ns-settings").open = true;
  }
  root.querySelector("#ns-apply").addEventListener("click", async () => {
    const p = new URLSearchParams(location.search);
    p.delete("key");
    const key = keyEl.value.trim();
    const model = normalizeModelName(modelEl.value);
    modelEl.value = model;
    if (!key) {
      setProfileHint("API key is required. Paste your key above to continue.", "warn");
      root.querySelector(".ns-settings").open = true;
      keyEl.focus();
      return;
    }
    if (!await validateConfiguredModel(false)) return;
    const saved = saveCurrentProfile();
    saveTabByokSetup(saved);
    const qs = p.toString();
    try {
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    } catch {
    }
    if (saved) setProfileHint(`Saved setup "${saved.name}". Reloading...`);
    location.reload();
  });
  root.querySelector("#ns-export").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(trace.export(), null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "agent-trace.json";
    a.click();
  });
  if (manifest?.welcome?.widget) {
    const greet = msgs.querySelector(".ns-msg.bot");
    if (manifest.welcome.message && greet) greet.textContent = manifest.welcome.message;
    const welcome = renderWidget(msgs, { ...manifest.welcome.widget, id: "welcome" }, runUserTurn, "welcome");
    welcome.dataset.welcome = "true";
  }
}
function addBubble(msgs, cls, text) {
  const el = document.createElement("div");
  el.className = `ns-msg ${cls}`;
  el.textContent = text;
  msgs.appendChild(el);
  msgs.scrollTop = msgs.scrollHeight;
  return el;
}
function renderPrivateNote(msgs, changes) {
  if (!Array.isArray(changes) || !changes.length) return;
  const note = addBubble(msgs, "bot", "");
  note.classList.add("ns-private-note");
  const heading = document.createElement("strong");
  heading.textContent = "Private to you. The assistant can't see this.";
  note.append(heading);
  for (const change of changes) {
    const line = document.createElement("div");
    const label2 = String(change.key).replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
    const value = document.createElement("span");
    value.className = "ns-private-value";
    value.textContent = typeof change.value === "string" ? change.value : JSON.stringify(change.value);
    line.append(`${label2}: `, value);
    note.append(line);
  }
}
function visibleText(s) {
  if (!s) return "";
  let out = s.replace(/```cruse-ui[\s\S]*?```/gi, "").trim();
  const i = out.search(/```cruse-ui/i);
  if (i >= 0) out = out.slice(0, i).trim();
  return unwrapAaosa(out);
}
function unwrapAaosa(s) {
  if (!s) return s;
  const t = s.replace(/<\/?tool_(?:response|call)>/gi, "").trim();
  if (!/"Mode"\s*:/.test(t) || !t.includes("{")) return t;
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (end <= start) return t;
  const obj = tolerantParse(t.slice(start, end + 1));
  if (!obj || obj.Mode === void 0 || obj.Name === void 0 && obj.Inquiry === void 0) return t;
  if (typeof obj.Response === "string" && obj.Response.trim()) return obj.Response.trim();
  if (Array.isArray(obj.Requirements)) {
    const qs = obj.Requirements.map((r) => r && (r.description || r.title)).filter(Boolean);
    if (qs.length) return qs.join("\n");
  }
  return "";
}
function tolerantParse(s) {
  try {
    return JSON.parse(s);
  } catch {
  }
  try {
    return JSON.parse(s.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/,\s*([}\]])/g, "$1"));
  } catch {
  }
  return null;
}
function lockWidget(card, locked = true) {
  card.querySelectorAll("button,input,select,textarea").forEach((el) => el.disabled = locked);
  card.classList.toggle("done", locked);
}
function renderField(fid, key, f, req) {
  const ui = f["x-ui"] || {};
  const radio = Array.isArray(f.enum) && f.enum.length && ui.widget === "radio";
  const labelTag = radio ? "legend" : "label";
  const label2 = `<${labelTag} class="ns-w-label">${escapeHtml(f.title || key)}${req ? " *" : ""}</${labelTag}>`;
  const desc = f.description ? `<div class="ns-w-fdesc">${escapeHtml(f.description)}</div>` : "";
  const enumVals = Array.isArray(f.enum) ? f.enum.map((v) => escapeHtml(v)) : [];
  const enumLabels = enumVals.map((value, i) => Array.isArray(ui.enumLabels) && typeof ui.enumLabels[i] === "string" ? escapeHtml(ui.enumLabels[i]) : value);
  const itemVals = Array.isArray(f.items?.enum) ? f.items.enum.map((v) => escapeHtml(v)) : [];
  const min = Number(f.minimum);
  const max = Number(f.maximum);
  let ctl;
  if (enumVals.length && ui.widget === "radio") {
    ctl = `<div class="ns-w-radio">` + enumVals.map((v, i) => `<label><input type="radio" name="${fid}" value="${v}"><span>${enumLabels[i]}</span></label>`).join("") + `</div>`;
  } else if (enumVals.length) {
    ctl = `<select data-field="${fid}"><option value="">\u2014</option>` + enumVals.map((v, i) => `<option value="${v}">${enumLabels[i]}</option>`).join("") + `</select>`;
  } else if (f.type === "boolean") {
    ctl = `<label class="ns-w-toggle"><input type="checkbox" data-field="${fid}"> Yes</label>`;
  } else if (f.type === "array" && itemVals.length) {
    ctl = `<div class="ns-w-multi" data-field="${fid}">` + itemVals.map((v) => `<label><input type="checkbox" value="${v}"> ${v}</label>`).join("") + `</div>`;
  } else if (f.type === "number" || f.type === "integer") {
    ctl = `<input type="number" data-field="${fid}"${Number.isFinite(min) ? ` min="${min}"` : ""}${Number.isFinite(max) ? ` max="${max}"` : ""}>`;
  } else if (f.format === "date") {
    ctl = `<input type="date" data-field="${fid}">`;
  } else if (f.format === "time") {
    ctl = `<input type="time" data-field="${fid}" step="60">`;
  } else if (ui.widget === "textarea") {
    ctl = `<textarea data-field="${fid}" rows="3"></textarea>`;
  } else {
    ctl = `<input type="text" data-field="${fid}">`;
  }
  const rowTag = radio ? "fieldset" : "div";
  return `<${rowTag} class="ns-w-row">${label2}${desc}${ctl}</${rowTag}>`;
}
function collectForm(card, entries) {
  const vals = /* @__PURE__ */ Object.create(null);
  entries.forEach(([key, f], i) => {
    const fid = "f" + i;
    if (Array.isArray(f.enum) && f["x-ui"]?.widget === "radio") {
      const sel = card.querySelector(`input[name="${fid}"]:checked`);
      vals[key] = sel ? sel.value : "";
    } else if (f.type === "array" && f.items?.enum) {
      const box = card.querySelector(`[data-field="${fid}"]`);
      vals[key] = box ? [...box.querySelectorAll("input:checked")].map((i2) => i2.value) : [];
    } else if (f.type === "boolean") {
      const el = card.querySelector(`[data-field="${fid}"]`);
      vals[key] = !!el?.checked;
    } else {
      const el = card.querySelector(`[data-field="${fid}"]`);
      vals[key] = el ? el.value : "";
      if (["number", "integer"].includes(f.type) && vals[key] !== "") vals[key] = Number(vals[key]);
    }
  });
  return vals;
}
function renderPresentation(container, presentation, onSubmit, turnId) {
  const normalized = normalizePresentation(presentation);
  if (!normalized.presentation) return null;
  const surface = document.createElement("section");
  surface.className = "ns-presentation";
  surface.setAttribute("aria-label", "Response");
  for (const spec of normalized.presentation.components) renderWidget(surface, spec, onSubmit, turnId);
  container.append(surface);
  return surface;
}
function renderWidget(container, spec, onSubmit, turnId) {
  const kind = spec.kind || (spec.schema ? "form" : "info");
  const card = document.createElement("div");
  card.className = "ns-widget";
  card.dataset.componentId = spec.id || "welcome";
  const submit = async (text, data) => {
    lockWidget(card);
    try {
      const accepted = await onSubmit(text, { turnId, componentId: spec.id || "welcome", kind, ...data, ...spec.submit?.actions || kind === "action" ? { executeActions: true } : {} });
      if (accepted === false) lockWidget(card, false);
    } catch {
      lockWidget(card, false);
    }
  };
  if (spec.color && /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]+|(rgb|hsl)a?\([0-9.,%\s/]+\))$/.test(String(spec.color).trim())) {
    card.style.setProperty("--w", String(spec.color).trim());
  }
  let html = `<div class="ns-w-head">${spec.icon ? `<span class="ns-w-icon">${escapeHtml(spec.icon)}</span>` : ""}<b>${escapeHtml(spec.title || "")}</b></div>`;
  if (spec.description) html += `<div class="ns-w-desc">${escapeHtml(spec.description)}</div>`;
  if (kind === "action") {
    card.innerHTML = trustedHtml(html);
    const button = document.createElement("button");
    button.className = "ns-w-btn";
    button.textContent = spec.label || "Review action";
    button.onclick = () => submit(button.textContent, {});
    card.append(button);
  } else if (["report", "table", "chart", "html"].includes(kind)) {
    card.innerHTML = trustedHtml(html);
    const body = document.createElement("div");
    renderRichComponent(body, spec);
    card.append(body);
  } else if (kind === "confirm") {
    html += `<div class="ns-w-actions"><button class="ns-w-btn" data-act="confirm">${escapeHtml(spec.confirmLabel || "Confirm")}</button><button class="ns-w-btn ghost" data-act="cancel">${escapeHtml(spec.cancelLabel || "Cancel")}</button></div>`;
    card.innerHTML = trustedHtml(html);
    card.querySelector('[data-act="confirm"]').addEventListener("click", () => submit(spec.confirmText || spec.confirmLabel || "Confirm", { action: "confirm" }));
    card.querySelector('[data-act="cancel"]').addEventListener("click", () => submit(spec.cancelText || "Not yet, hold off.", { action: "cancel" }));
  } else if (kind === "choice") {
    html += `<div class="ns-w-choices">` + (spec.options || []).map((o, idx) => `<button class="ns-w-choice" data-idx="${idx}"><div class="ns-w-ctitle">${escapeHtml(o.title || o.value || "")}</div>${o.subtitle ? `<div class="ns-w-csub">${escapeHtml(o.subtitle)}</div>` : ""}${o.meta ? `<div class="ns-w-cmeta">${escapeHtml(o.meta)}</div>` : ""}</button>`).join("") + `</div>`;
    card.innerHTML = trustedHtml(html);
    card.querySelectorAll(".ns-w-choice").forEach((b) => b.addEventListener("click", () => {
      const o = (spec.options || [])[+b.dataset.idx];
      submit(`${spec.choosePrefix || "I'll go with"}: ${o.title || o.value}`, { value: o.value ?? o.title });
    }));
  } else if (kind === "info") {
    html += `<div class="ns-w-fields">` + Object.entries(spec.fields || {}).map(([k, v]) => `<div class="ns-w-field"><span class="ns-w-fk">${escapeHtml(k)}</span><span class="ns-w-fv">${escapeHtml(String(v))}</span></div>`).join("") + `</div>`;
    card.innerHTML = trustedHtml(html);
  } else {
    const props = spec.schema && spec.schema.properties || {};
    const required = spec.schema && spec.schema.required || [];
    const entries = Object.entries(props);
    html += `<form class="ns-w-form">` + entries.map(([key, f], i) => renderField("f" + i, key, f, required.includes(key))).join("") + `<div class="ns-w-actions"><button type="submit" class="ns-w-btn">${escapeHtml(spec.submitLabel || "Submit")}</button></div></form>`;
    card.innerHTML = trustedHtml(html);
    entries.forEach(([key, field], i) => {
      const control = card.querySelector(`[data-field="f${i}"]`) || card.querySelector(`input[name="f${i}"]`);
      if (!control) return;
      control.id = `${turnId || "welcome"}-${spec.id || "welcome"}-f${i}`;
      const label2 = control.closest(".ns-w-row")?.querySelector(".ns-w-label");
      if (label2?.tagName === "LABEL") label2.htmlFor = control.id;
      const description = control.closest(".ns-w-row")?.querySelector(".ns-w-fdesc");
      if (description) {
        description.id = `${control.id}-description`;
        control.setAttribute("aria-describedby", description.id);
      }
      if (required.includes(key) && field.type !== "boolean" && field.type !== "array") control.required = true;
      if (field.type === "number") control.step = "any";
      if (field.type === "integer") control.step = "1";
      if (field.default !== void 0) {
        if (field.type === "boolean") control.checked = field.default === true;
        else if (field["x-ui"]?.widget === "radio") {
          card.querySelectorAll(`input[name="f${i}"]`).forEach((el) => {
            el.checked = el.value === String(field.default);
          });
        } else if (field.type !== "array") control.value = String(field.default);
      }
    });
    card.querySelector("form").addEventListener("submit", (e) => {
      e.preventDefault();
      const vals = collectForm(card, entries);
      const summary = (spec.title ? `${spec.title} \u2014 ` : "") + Object.entries(vals).filter(([, v]) => v !== "" && v != null && !(Array.isArray(v) && v.length === 0)).map(([k, v]) => `${props[k]?.title || k}: ${Array.isArray(v) ? v.join(", ") : v}`).join("; ");
      submit(summary || "(submitted)", { values: vals });
    });
  }
  container.appendChild(card);
  container.scrollTop = container.scrollHeight;
  return card;
}
function renderNodes(el, net, activeAgents, activeOrigins = /* @__PURE__ */ new Set()) {
  if (!net) return;
  const tools = net.config.tools || [];
  const specByName = new Map(tools.filter((a) => a && a.name).map((a) => [a.name, a]));
  const isAgent = (n) => {
    const s = specByName.get(n);
    return !!(s && s.instructions && !s.class && !s.toolbox);
  };
  const hostOfRef = (ref) => {
    try {
      return new URL(ref).host;
    } catch {
      return String(ref);
    }
  };
  const front = net.findFrontMan();
  const rendered = /* @__PURE__ */ new Set();
  function box(cls, icon, label2, { active = false, dot = false, title = "" } = {}) {
    return `<div class="ns-tbox ${cls}${active ? " active" : ""}"${title ? ` title="${escapeHtml(title)}"` : ""}>${icon ? `<span class="ns-ticon">${escapeHtml(icon)}</span>` : ""}<span>${escapeHtml(label2)}</span>${dot ? '<span class="ns-tdot"></span>' : ""}</div>`;
  }
  function node2(name) {
    const spec = specByName.get(name);
    rendered.add(name);
    const kids = [];
    for (const ref of spec?.tools || []) {
      let kind = "missing";
      try {
        kind = net.classifyTool(ref).kind;
      } catch {
      }
      if (kind === "agent" && isAgent(ref)) {
        kids.push(`<li>${rendered.has(ref) ? box("leaf", "\u21A9", ref, { title: "defined above" }) : node2(ref)}</li>`);
      } else if (kind === "mcp") {
        const h = hostOfRef(ref);
        kids.push(`<li>${box("leaf", "\u{1F310}", h, { active: activeOrigins.has(h) })}</li>`);
      } else if (kind === "remote") {
        const h = hostOfRef(ref);
        kids.push(`<li>${box("leaf", "\u{1F3E2}", h, { active: activeOrigins.has(h) })}</li>`);
      } else if (kind === "link") {
        kids.push(`<li>${box("leaf", "\u{1F517}", ref, { title: "pending agent-network link" })}</li>`);
      } else if (kind === "coded" || kind === "toolbox") {
        kids.push(`<li>${box("leaf", "\u2699", typeof ref === "string" ? ref : ref.url || "tool")}</li>`);
      }
    }
    const self = box(
      "agent" + (name === front ? " root" : ""),
      "",
      name,
      { active: activeAgents.has(name), dot: true, title: spec?.function?.description || "" }
    );
    return self + (kids.length ? `<ul class="ns-tchildren">${kids.join("")}</ul>` : "");
  }
  const top = [];
  if (front) top.push(`<li>${node2(front)}</li>`);
  for (const n of specByName.keys()) if (isAgent(n) && !rendered.has(n)) top.push(`<li>${node2(n)}</li>`);
  el.innerHTML = trustedHtml(`<ul class="ns-tree">${top.join("")}</ul>`);
}
function rowLabel(ev) {
  const tag = ev.kind === "model_call" && ev.mock ? "MOCK" : KIND_TAG[ev.kind] || ev.kind.toUpperCase();
  let detail = "";
  switch (ev.kind) {
    case "run":
      detail = escapeHtml(ev.input || "");
      break;
    case "agent":
      detail = `${escapeHtml(ev.agent)} <span class="ns-meta">@ ${escapeHtml(ev.origin || "")}</span>`;
      break;
    case "model_call": {
      const via = ev.routerHost ? ` via ${escapeHtml(ev.routerHost)}` : "";
      const flag = ev.mock ? ' <span style="color:#b45309;font-weight:700">[MOCK \u2014 not a real LLM]</span>' : "";
      detail = `${escapeHtml(ev.model || "")}${flag} <span class="ns-meta">${via} \xB7 key: ${escapeHtml(ev.keySource || "")}</span>`;
      break;
    }
    case "tool_call":
      detail = `${escapeHtml(ev.tool || "")} <span class="ns-meta">(${escapeHtml(ev.toolKind || "")})</span>`;
      break;
    case "rest_call":
      detail = `${escapeHtml(ev.method || "GET")} ${escapeHtml(ev.url || "")}`;
      break;
    case "remote_fetch":
      detail = `${escapeHtml(ev.brand || ev.network || ev.peerOrigin || "")} <span class="ns-meta">${escapeHtml(ev.peerOrigin || ev.url || "")}</span>`;
      break;
    case "remote_call":
      detail = `${escapeHtml(ev.brand || ev.network || ev.peerOrigin || "")} <span class="ns-meta">@ ${escapeHtml(ev.peerOrigin || "")} \xB7 via ${escapeHtml(ev.method || "")}</span>`;
      break;
    case "mcp_call":
      detail = `${escapeHtml(ev.method || "")} <span class="ns-meta">@ ${escapeHtml(ev.peerOrigin || "")}</span>`;
      break;
    case "tool_result":
      detail = `${escapeHtml(ev.tool || "")} <span class="ns-meta">${escapeHtml((ev.preview || "").slice(0, 80))}</span>`;
      break;
    case "presentation_proposal":
      detail = `${escapeHtml(ev.agent || "")} <span class="ns-meta">${Number(ev.presentation?.components?.length) || 0} components</span>`;
      break;
    default:
      detail = "";
  }
  return `<span class="ns-tag">${escapeHtml(tag)}</span>${detail}`;
}
function detailJson(ev) {
  const keep = {};
  for (const k of ["fetchedUrls", "requestPayload", "args", "result", "presentation", "issues", "invocation", "headers", "toolNames", "usage", "responsePreview", "preview", "errors", "warnings", "peers", "error", "httpStatus", "responseText", "url", "method", "endpoint", "routerHost", "mock"]) {
    if (ev[k] !== void 0) keep[k] = ev[k];
  }
  return Object.keys(keep).length ? JSON.stringify(keep, null, 2) : "";
}
function addRow(rows, ev, marker) {
  const div = document.createElement("div");
  div.className = `ns-row k-${ev.kind}` + (ev.status === "error" ? " status-error" : "");
  if (ev.id) div.dataset.id = ev.id;
  const json = detailJson(ev);
  div.innerHTML = trustedHtml(`<div class="ns-line">${rowLabel(ev)}</div>` + (json ? `<pre style="display:none">${escapeHtml(json)}</pre>` : ""));
  if (json) {
    div.addEventListener("click", () => {
      const pre = div.querySelector("pre");
      pre.style.display = pre.style.display === "none" ? "block" : "none";
    });
  }
  rows.appendChild(div);
}
function updateRow(rows, ev) {
  const existing = ev.id ? rows.querySelector(`[data-id="${ev.id}"]`) : null;
  if (!existing) {
    addRow(rows, ev, "\u2713");
    return;
  }
  if (ev.status === "error") existing.classList.add("status-error");
  const ms = ev.durationMs != null ? ` <span class="ns-meta">\xB7 ${Math.round(ev.durationMs)}ms</span>` : "";
  const err = ev.error ? ` <span class="ns-meta" style="color:#dc2626">\xB7 ${escapeHtml(ev.error)}</span>` : "";
  existing.querySelector(".ns-line").innerHTML = trustedHtml(rowLabel(ev) + ms + err);
  const json = detailJson(ev);
  if (json) {
    let pre = existing.querySelector("pre");
    if (!pre) {
      pre = document.createElement("pre");
      pre.style.display = "none";
      existing.appendChild(pre);
      existing.addEventListener("click", () => {
        pre.style.display = pre.style.display === "none" ? "block" : "none";
      });
    }
    pre.textContent = json;
  }
}
function escapeHtml(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// hackathons/2027-01-cognizant-agentic-web/clearport-agentic-customs/public/runtime/index.js
async function boot(rootSelector = "#app", opts = {}) {
  const connect = await OpenRouterConnect.finish() || await OtariConnect.finish();
  const root = typeof rootSelector === "string" ? document.querySelector(rootSelector) : rootSelector;
  if (!root) throw new Error("Agent widget mount not found.");
  root.setAttribute("data-nsdeploy-ui", "");
  const trace = new TraceBus();
  const params = new URLSearchParams(location.search);
  const ignoredParams = [];
  for (const name of ["key", "router", "model"]) {
    if (params.has(name)) ignoredParams.push(name);
  }
  if (params.has("key")) {
    params.delete("key");
    const qs = params.toString();
    try {
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    } catch {
    }
  }
  if (ignoredParams.length) {
    const names = ignoredParams.join(", ");
    console.warn(`Inference settings in the page URL are ignored (${names}). Set them in AI model settings.`);
  }
  const savedProfile = getSelectedByokProfile();
  const tabSetup = loadTabByokSetup(savedProfile);
  const siteBase = (opts.originUrl || location.origin).replace(/\/$/, "");
  const engine = new Engine({
    originUrl: siteBase,
    trace,
    sandboxWorkerUrl: opts.sandboxWorkerUrl || "/runtime/sandbox-worker.js",
    byokKey: opts.byokKey || tabSetup.key,
    routerOverride: opts.router || tabSetup.router,
    modelOverride: opts.model || tabSetup.model
  });
  const runnerChoice = opts.runner || params.get("runner") || "";
  const { manifest } = await engine.loadTop();
  if (manifest?.deployment?.mode !== "static" && (runnerChoice === "langchain" || runnerChoice === "langgraph")) {
    await engine.enableLangChain();
  }
  mountApp(root, {
    engine,
    trace,
    manifest,
    connect
  });
  {
    const status = document.createElement("details");
    status.className = "ns-action-status";
    status.style.cssText = "flex:none;padding:8px 12px;font-size:12px;max-height:140px;overflow:auto";
    const summary = document.createElement("summary");
    const detail = document.createElement("p");
    const list = document.createElement("p");
    list.className = "ns-action-list";
    const directTools = !!manifest?.actions?.agentTools?.length;
    const reviewed = directTools ? "You confirm actions that cannot be undone before they run. Other actions run right away." : "Actions run after you review and confirm them. Server responses appear as receipts.";
    const update = () => {
      const actions = engine.actions.catalog({ base: engine.top.base, network: engine.top.network.name });
      const count = actions.length;
      summary.textContent = count ? `${count} website actions connected` : "No website actions connected";
      detail.textContent = engine.actions.discoveryIssues.map((i) => `${i.page}: ${i.reason}`).join(" ") || (count ? reviewed : "This agent can collect information, but no website operations are connected.");
      const names = [];
      for (const action of actions) {
        const name = String(action.name).replace(/_/g, " ");
        names.push(directTools && action.effect === "irreversible" ? `${name} (asks you first)` : name);
      }
      list.textContent = names.length ? `Actions: ${names.join(", ")}.` : "";
      list.hidden = !names.length;
    };
    engine.actions.onChange = update;
    update();
    status.append(summary, detail, list);
    (root.querySelector(".ns-chat") || root).prepend(status);
  }
  if (typeof window !== "undefined") window.__nsweb = { engine, trace };
  return { engine, trace, actions: {
    register: (definition) => {
      const ref = engine.actions.register({ base: engine.top.base, network: engine.top.network.name }, definition);
      engine.actions.onChange?.();
      return ref;
    },
    refreshHostForms: () => engine.actions.hostForms?.refresh()
  } };
}
export {
  ActionRegistry,
  AgentNetwork,
  ChatMessageType,
  Engine,
  TraceBus,
  boot,
  mountApp,
  parseHocon,
  validateNetwork
};
