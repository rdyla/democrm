#!/usr/bin/env node
// Builds (and optionally deploys) the UpScript demo IVR as a Zoom Contact Center
// voice flow that talks to this app's REST API.
//
//   Caller ──► Welcome ──► LookupCaller (GET /api/v1/patients/lookup?phone=ANI)
//                 ├─ 1 or more matches ─► AskDOB ─► VerifyDOB (POST /api/v1/patients/verify)
//                 │      ├─ verified + open case ─► ExistingCaseMenu ─1─► AttachCase (PATCH /api/v1/cases/:id)
//                 │      │                                         └─2─► ReasonMenu
//                 │      ├─ verified, no open case ─► ReasonMenu
//                 │      ├─ wrong DOB (1st try) ─► AskDOB again
//                 │      └─ not verified ─► ReasonMenu (agent verifies)
//                 └─ no match ─► ReasonMenu
//   ReasonMenu ─► CreateCase (POST /api/v1/cases [+ Rx status read-back])
//   AttachCase / CreateCase ─► Announce ─► RouteByTeam ─► Pharmacy / Clinical Review / Billing / Patient Support
//
// In the demo tenant every team routes to the same queue (default "Dyla Voice");
// in production each RouteTo would point at that team's own queue.
//
// The EHR API key is stored in a *masked* ZCC global variable, never in the flow.
// Nothing secret is printed.
//
// Usage (credentials from the environment, e.g. via 1Password):
//   node --env-file=.env.zoom.session --env-file=.env.deploy scripts/zcc-ivr.mjs            # plan: build JSON only
//   node --env-file=.env.zoom.session --env-file=.env.deploy scripts/zcc-ivr.mjs --apply    # variables + import + publish
//
// Env: ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, EHR_API_KEY
// Optional: EHR_BASE_URL, ZCC_FLOW_NAME (default "Dyla"), ZCC_QUEUE_NAME (default "Dyla Voice"),
//           ZCC_VAR_GROUP (default "UpScriptIVR")

import { mkdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

const API = "https://api.zoom.us/v2";
const APPLY = process.argv.includes("--apply");
const FLOW_NAME = process.env.ZCC_FLOW_NAME || "Dyla";
const QUEUE_NAME = process.env.ZCC_QUEUE_NAME || "Dyla Voice";
const GROUP = process.env.ZCC_VAR_GROUP || "UpScriptIVR";
const BASE_URL = (process.env.EHR_BASE_URL || "https://upscript-ehr-demo.itcontact-521.workers.dev").replace(/\/$/, "");
const OUT = ".zcc-backups/upscript-ivr-flow.json";

function die(msg) {
  console.error(msg);
  process.exit(1);
}

const { ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, EHR_API_KEY } = process.env;
if (!ZOOM_ACCOUNT_ID || !ZOOM_CLIENT_ID || !ZOOM_CLIENT_SECRET) die("Missing ZOOM_* credentials in the environment.");
if (APPLY && !EHR_API_KEY) die("Missing EHR_API_KEY (the deployed app's API key) in the environment.");

// ── Zoom API ────────────────────────────────────────────────────────────────

let accessToken;
async function token() {
  const basic = Buffer.from(`${ZOOM_CLIENT_ID}:${ZOOM_CLIENT_SECRET}`).toString("base64");
  const r = await fetch(
    `https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(ZOOM_ACCOUNT_ID)}`,
    { method: "POST", headers: { authorization: `Basic ${basic}` } },
  );
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) die(`Token request failed (${r.status}).`);
  accessToken = j.access_token;
}

async function zoom(method, path, body) {
  const isForm = body instanceof FormData;
  const r = await fetch(`${API}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${accessToken}`,
      ...(body && !isForm ? { "content-type": "application/json" } : {}),
    },
    body: body ? (isForm ? body : JSON.stringify(body)) : undefined,
  });
  const text = await r.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  console.error(`${method} ${path.split("?")[0]} → ${r.status}`);
  if (!r.ok) {
    const err = new Error(`${method} ${path} failed (${r.status}): ${typeof json === "string" ? json : JSON.stringify(json)}`);
    err.status = r.status;
    err.body = json;
    throw err;
  }
  return json;
}

async function listAll(path, key) {
  let out = [];
  let next = "";
  do {
    const sep = path.includes("?") ? "&" : "?";
    const page = await zoom("GET", `${path}${sep}page_size=100${next ? `&next_page_token=${encodeURIComponent(next)}` : ""}`);
    out = out.concat(page?.[key] ?? []);
    next = page?.next_page_token ?? "";
  } while (next);
  return out;
}

// ── Variables ───────────────────────────────────────────────────────────────

// name → [description, extra create options]
const SHOW = { client_show_in_client_engagement_section: true };
const VARIABLES = {
  ehrBaseUrl: ["Base URL of the UpScript EHR API", { value_category: "default_value", values: [BASE_URL] }],
  ehrApiKey: ["API key for the UpScript EHR API (masked)", { value_category: "default_value", mask_variable_data: true }],
  patientStatus: ["Caller lookup result: single | multiple | none | error", {}],
  patientId: ["EHR patient id once identified", SHOW],
  patientName: ["Verified patient name", SHOW],
  mrn: ["Verified patient MRN", SHOW],
  verified: ["DOB verification: yes | retry | no", SHOW],
  dobAttempts: ["Number of DOB attempts", {}],
  hasOpenCase: ["Verified patient has an open case: yes | no", {}],
  openCaseNumber: ["Most recent open case number", {}],
  reasonCode: ["Reason menu selection", {}],
  caseNumber: ["Case this call is attached to", SHOW],
  caseAction: ["created | attached", {}],
  targetTeam: ["Team the IVR routed to", SHOW],
  ivrSummary: ["What happened in the IVR, for the agent", SHOW],
  prompt: ["TTS text for the next announcement", {}],
  menuPrompt: ["TTS text for the reason menu", {}],
};

async function ensureVariables() {
  const groups = await listAll("/contact_center/variables/groups", "variable_groups");
  let group = groups.find((g) => g.variable_group_name === GROUP);
  if (!group) {
    if (!APPLY) return { groupId: "(new)", ids: Object.fromEntries(Object.keys(VARIABLES).map((n) => [n, "(new)"])) };
    group = await zoom("POST", "/contact_center/variables/groups", {
      variable_group_name: GROUP,
      variable_group_description: "UpScript EHR demo IVR (Packet Fusion) — used by the Dyla voice flow",
      variable_group_type: "custom",
    });
  }
  const groupId = group.variable_group_id;
  const existing = await listAll(`/contact_center/variables?variable_group_id=${groupId}`, "variables");
  const ids = {};
  for (const [name, [description, extra]] of Object.entries(VARIABLES)) {
    let v = existing.find((x) => x.variable_name === name);
    const secretValues = name === "ehrApiKey" && EHR_API_KEY ? { values: [EHR_API_KEY] } : {};
    if (!v) {
      if (!APPLY) {
        ids[name] = "(new)";
        continue;
      }
      const base = {
        variable_group_id: groupId,
        variable_name: name,
        variable_description: description,
        variable_type: "global_variable",
        data_type: "string",
        value_category: "default_value",
        values: [""],
        ...extra,
        ...secretValues,
      };
      try {
        v = await zoom("POST", "/contact_center/variables", base);
      } catch (e) {
        if (!extra.client_show_in_client_engagement_section) throw e;
        // Retry without the client-display flag if the tenant rejects it.
        const { client_show_in_client_engagement_section: _drop, ...rest } = base;
        console.error(`  retrying ${name} without engagement-section display`);
        v = await zoom("POST", "/contact_center/variables", rest);
      }
    } else if (APPLY && name === "ehrApiKey") {
      await zoom("PATCH", `/contact_center/variables/${v.variable_id}`, { mask_variable_data: true, value_category: "default_value", ...secretValues });
    } else if (APPLY && name === "ehrBaseUrl") {
      await zoom("PATCH", `/contact_center/variables/${v.variable_id}`, { value_category: "default_value", values: [BASE_URL] });
    }
    ids[name] = v.variable_id;
  }
  return { groupId, ids };
}

// ── Widget builders ─────────────────────────────────────────────────────────

const G = `global_custom.${GROUP}`;
const ref = (name) => `{{${G}.${name}}}`;
const tr = (event, next, friendlyName = event, extra = {}) => ({ event, friendlyName, next, id: randomUUID(), ...extra });

function speech(message) {
  return {
    id: randomUUID(),
    type: "speechAudio",
    voice_id: "Joanna",
    lang: "en-US",
    dynamicTtsSelection: false,
    languageVariable: "",
    voiceTalentVariable: "",
    asset_id: "",
    message,
    textVariableName: "",
    textVariableId: "",
    file_id: "",
  };
}

function start(next, pos) {
  return { id: randomUUID(), name: "Start", type: "Start", ...pos, start: true, acceptable: false, properties: {}, transitions: [tr("next", next, "Voice")] };
}

function sendMedia(name, message, next, pos) {
  return {
    id: randomUUID(),
    name,
    type: "SendMedia",
    ...pos,
    properties: {
      media_type: "audio",
      promptAudioId: "",
      enablePromptAudio: false,
      allowInterrupt: false,
      allowAutoPlay: true,
      autoPlayWithAudioOn: true,
      allowLeave: true,
      allowAutoTransition: false,
      autoTransitionDuration: 15,
      audioList: [speech(message)],
      videoList: [{ id: randomUUID(), type: "assetVideo", asset_id: "", videoUrl: "", videoTitle: "", text: "", enableText: true, enableImage: false, videoVariableName: "", videoVariableId: "" }],
      chatList: [{ id: randomUUID(), type: "assetImage", asset_id: "", assetsTextId: "", textSource: "TEXT", text: {}, SMSText: "", audio_id: "", plainText: "", enableText: true, enableImage: false, enableAudio: false, imageSource: "ASSET", imageVariableName: "", imageVariableId: "", textVariableName: "", textVariableId: "" }],
      slidesList: [{ id: randomUUID(), type: "assetSlides", asset_id: "", slidesVariableName: "", slidesVariableId: "", slidesSource: "ASSET" }],
      emailList: [{ id: randomUUID(), type: "assetEmail", emailAssetId: "", emailSource: "ASSET", emailVariableName: "", emailVariableId: "" }],
      from: { dataType: "", value: "", fromWarningMessageType: "" },
      to: { dataType: "", value: "", variableId: "", variable: "" },
      isHideComponents: false,
      includeConsumerEmailInQuote: true,
    },
    transitions: [tr("next", next, "Next step"), tr("sendMediaFailed", next, "Send media failed")],
    displayConfig: { enableRichTextLimit: { status: true } },
  };
}

function collectProps(collectType, message, numberOfDigits, finishOnKey, repeatPrompt) {
  return {
    collectType,
    audioList: [speech(message)],
    videoList: [],
    cardList: [{ id: randomUUID(), asset_id: "", text: "" }],
    numberOfDigits,
    finishOnKey,
    timeoutInterval: 10,
    enableTimeout: false,
    promptMediaType: "",
    promptVideoId: "",
    promptImageId: "",
    promptAudioId: "",
    enablePromptAudio: false,
    promptText: {},
    promptTextAssetsId: "",
    promptTextSource: "TEXT",
    promtSMSText: "",
    enablePromptText: true,
    allowInterrupt: true,
    endingKey: "",
    inputLength: [1, 10],
    quickReplyType: "button",
    textInputLengthMin: 1,
    textInputLengthMax: 10,
    promptSlidesId: "",
    enableVideoTimeOut: true,
    promptPlainText: "",
    hintText: "",
    allowAutoPlay: true,
    autoPlayWithAudioOn: true,
    allowLeave: true,
    enableKeypress: true,
    enableVoiceInput: false,
    maximumSpeechDuration: 20,
    endOfInput: 1.5,
    repeatPrompt,
    enableAlphanumeric: false,
    textNormalization: null,
    builtInGrammarId: null,
    voiceInputSource: "keyword",
    intentGroupId: "",
    enableKeypressForMenu: true,
    enableVoiceInputForMenu: false,
    enableDetectIntentForTextInput: false,
    textVariableName: "",
    textVariableId: "",
    imageSource: "ASSET",
    imageVariableName: "",
    imageVariableId: "",
    videoVariableName: "",
    videoVariableId: "",
    videoSource: "ASSET",
    slidesVariableName: "",
    slidesVariableId: "",
    slidesSource: "ASSET",
    optionSource: null,
    adaptiveOutputVariable: "",
    asrMigration: true,
  };
}

function digitInput(name, message, digits, next, pos) {
  return {
    id: randomUUID(),
    name,
    type: "CollectInput",
    ...pos,
    properties: collectProps("digitInput", message, digits, "#", 0),
    transitions: [
      tr("endOfInput", next, "End of input"),
      tr("incorrectInput", next, "Incorrect input"),
      tr("timeout", next, "Timeout"),
      tr("playbackAudioFail", next, "Send audio failed"),
    ],
  };
}

function ivrMenu(name, message, options, fallback, pos) {
  const match = options.map(([digit, label, next]) => ({
    id: randomUUID(),
    isKeypress: true,
    isVoice: false,
    isButtonInput: false,
    condition: { operator: "equal", value: digit },
    buttonName: "",
    keywords: [],
    i18nKeywordArray: [],
    event: "Match",
    friendlyName: `${digit} - ${label}`,
    categoryId: "",
    skillId: "",
    skillName: "",
    next,
    intentKeywordList: [{ intentId: "" }],
    mapExit2Intent: true,
  }));
  return {
    id: randomUUID(),
    name,
    type: "CollectInput",
    ...pos,
    properties: collectProps("ivrMenu", message, 1, "", 1),
    transitions: [
      ...match,
      tr("timeout", fallback, "Timeout"),
      tr("noMatch", fallback, "No match"),
      tr("playbackAudioFail", fallback, "Send audio failed"),
    ],
  };
}

function condition(name, varName, varId, cases, noMatch, pos) {
  return {
    id: randomUUID(),
    name,
    type: "Condition",
    ...pos,
    properties: {
      type: "variable",
      variable: ref(varName),
      queueId: "",
      variableId: varId,
      queueSource: "fromQueue",
      queueVariable: "",
      useConsumerInput: false,
      conditionSkillSource: 0,
      conditionSkillWidgetId: "",
      conditionSkillWidgetName: "",
      agentRoutingProfileSkillInfo: [],
      contactListStandardFieldName: "",
      contactListStandardFieldId: "",
      contactListCustomFieldName: "",
      contactListCustomFieldId: "",
      customFieldVariableName: "",
      customFieldVariableId: "",
    },
    transitions: [
      ...cases.map(([value, label, next]) => ({
        id: randomUUID(),
        event: "Match",
        friendlyName: label,
        categoryId: "",
        skillId: "",
        skillName: "",
        next,
        condition: null,
        conditionList: [{ value, operator: "Equal to", preOperator: "None" }],
      })),
      tr("noMatch", noMatch, "No Match"),
    ],
  };
}

function setVariable(name, varName, varId, value, next, pos) {
  return {
    id: randomUUID(),
    name,
    type: "SetVariables",
    ...pos,
    properties: {
      variables: [
        { id: randomUUID(), target: ref(varName), source: value, mode: "fromValue", targetId: varId, targetDataType: "String", sourceId: "", sourceDataType: "", sourceVariableType: "" },
      ],
    },
    transitions: [{ event: "next", next, id: randomUUID() }],
  };
}

const SCRIPT_HEADER = `/*
UpScript demo IVR — generated by democrm/scripts/zcc-ivr.mjs. Edit the generator, not this widget.
Built-ins: var_get()[key]; global_var_set(key, value); req.get/post/patch (axios-style); log.info/warn/error
*/
`;

// Shared preamble for every script widget (each widget runs in isolation).
const PRELUDE = `
  const G = "${G}.";
  const v = var_get();
  const base = String(v[G + "ehrBaseUrl"] || "").replace(/\\/$/, "");
  const http = { headers: { "x-api-key": v[G + "ehrApiKey"], "x-client-name": "UpScript IVR (Zoom Contact Center)", "content-type": "application/json" } };
  const set = (k, val) => global_var_set(G + k, val === null || val === undefined ? "" : String(val));
  const ani = v["global_system.Engagement.ANI"] || v["Start.From"] || "";
  const engagementId = v["global_system.Engagement.engagementId"] || "";
  const spell = (n) => String(n || "").replace("-", "").split("").join(" ");
  const DOB_HELP = "Please enter your date of birth as two digits for the month, two digits for the day, and four digits for the year. For example, March 14th, 1984 is 0 3 1 4 1 9 8 4.";
  const MENU = "For prescription status or a refill, press 1. For an order or shipping question, press 2. If you are having side effects or have a question for a clinician, press 3. For billing, press 4. For anything else, press 0.";
`;

function script(name, label, body, success, fail, pos) {
  const code = `${SCRIPT_HEADER}
async function main () {${PRELUDE}
  try {
${body}
  } catch (err) {
    const detail = err && err.response ? "HTTP " + err.response.status : String(err && err.message || err);
    log.error("${name} failed: " + detail);
    set("ivrSummary", "IVR step ${name} failed (" + detail + "); caller sent to Patient Support.");
    set("targetTeam", "Patient Support");
    throw err;
  }
}
`;
  return {
    id: randomUUID(),
    name,
    type: "Variable",
    ...pos,
    properties: { script: code, language: "javascript", name: label, sdkVersion: 2, varMappings: [{ source: "value", target: "", targetId: "" }] },
    transitions: [tr("Success", success, "Success"), tr("Fail", fail, "Fail")],
  };
}

function routeTo(name, template, queueCcId, pos) {
  return {
    id: randomUUID(),
    name,
    type: "RouteTo",
    ...pos,
    properties: { ...template, routeTo: "EnQueue", queueId: queueCcId, queueSource: "fromQueue", routeSource: "fromId" },
    transitions: [tr("callFinished", null, "Call finished"), tr("overflow", null, "Overflow"), tr("routingFailed", null, "Routing failed", { _tooltip: "Failed to route customer to the queue" })],
    displayConfig: { enableAgentAmountLimit: { status: true }, enableEWTOffline: { status: true } },
  };
}

// ── Script bodies ───────────────────────────────────────────────────────────

const LOOKUP = `
    set("dobAttempts", "0"); set("verified", "no"); set("hasOpenCase", "no");
    set("caseNumber", ""); set("caseAction", ""); set("reasonCode", ""); set("targetTeam", "Patient Support");
    set("patientId", ""); set("patientName", ""); set("mrn", ""); set("openCaseNumber", "");
    const r = await req.get(base + "/api/v1/patients/lookup?phone=" + encodeURIComponent(ani), http);
    const d = r.data || {};
    if (d.matchCount === 1) {
      set("patientStatus", "single");
      set("patientId", d.patientId);
      set("prompt", "To protect your privacy, I need to verify your identity. " + DOB_HELP);
      set("ivrSummary", "Caller ID matched 1 patient; verifying DOB.");
    } else if (d.matchCount > 1) {
      set("patientStatus", "multiple");
      set("prompt", "I found more than one patient on the number you're calling from. To find your record, " + DOB_HELP.charAt(0).toLowerCase() + DOB_HELP.slice(1));
      set("ivrSummary", "Caller ID shared by " + d.matchCount + " patients; verifying DOB to disambiguate.");
    } else {
      set("patientStatus", "none");
      set("menuPrompt", "I couldn't find an UpScript account for the number you're calling from, but we're happy to help. " + MENU);
      set("ivrSummary", "No patient on file for caller ID " + ani + ".");
    }
    log.info("Lookup " + ani + " -> " + d.matchCount + " match(es)");
    return { matchCount: d.matchCount };`;

const VERIFY = `
    const attempts = (parseInt(v[G + "dobAttempts"], 10) || 0) + 1;
    set("dobAttempts", attempts);
    const digits = String(v["AskDOB.Digits"] || "").replace(/[^0-9]/g, "");
    const patientId = v[G + "patientId"];
    let d = { verified: false, reason: "no_input" };
    if (digits.length === 8) {
      const payload = { dateOfBirth: digits };
      if (patientId) payload.patientId = patientId; else payload.phone = ani;
      const r = await req.post(base + "/api/v1/patients/verify", payload, http);
      d = r.data || {};
    }
    if (d.verified) {
      const first = d.preferredName || d.firstName;
      set("verified", "yes");
      set("patientId", d.patientId);
      set("patientName", d.fullName);
      set("mrn", d.mrn);
      if (d.openCaseCount > 0 && d.latestOpenCaseNumber) {
        set("hasOpenCase", "yes");
        set("openCaseNumber", d.latestOpenCaseNumber);
        set("prompt", "Thank you, " + first + ". I see an open case, " + spell(d.latestOpenCaseNumber) + ", about " + (d.latestOpenCaseSubject || "a recent request") + ". If you're calling about that case, press 1. For something else, press 2.");
        set("menuPrompt", "No problem. " + MENU);
      } else {
        set("hasOpenCase", "no");
        set("menuPrompt", "Thank you, " + first + ". How can we help today? " + MENU);
      }
      set("ivrSummary", "Verified " + d.fullName + " (" + d.mrn + ") by DOB on attempt " + attempts + ".");
    } else if (attempts < 2) {
      set("verified", "retry");
      set("prompt", "Sorry, I couldn't match that date of birth. Let's try once more. " + DOB_HELP);
    } else {
      set("verified", "no");
      set("patientId", "");
      set("menuPrompt", "I wasn't able to verify your identity, so a team member will confirm your details. " + MENU);
      set("ivrSummary", "DOB verification failed twice (" + (d.reason || "no match") + "). Agent must verify identity.");
    }
    return { verified: !!d.verified, attempts: attempts };`;

const ATTACH = `
    const caseNumber = v[G + "openCaseNumber"];
    const note = "Patient called back through the UpScript IVR from " + ani + " and selected this case. Identity verified by date of birth." + (engagementId ? " Zoom engagement " + engagementId + "." : "");
    const r = await req.patch(base + "/api/v1/cases/" + encodeURIComponent(caseNumber), { engagementId: engagementId || undefined, note: note }, http);
    const c = r.data || {};
    const team = c.queue || "Patient Support";
    set("caseNumber", c.caseNumber || caseNumber);
    set("caseAction", "attached");
    set("targetTeam", team);
    set("prompt", "Thanks. I've added this call to case " + spell(c.caseNumber || caseNumber) + ". I'm connecting you with our " + team + " team, who can see your case details.");
    set("ivrSummary", v[G + "ivrSummary"] + " Calling about existing case " + (c.caseNumber || caseNumber) + " (" + (c.subject || "") + "). Routed to " + team + ".");
    return { caseNumber: c.caseNumber, team: team };`;

const CREATE = `
    const REASONS = {
      "1": ["prescription-status", "prescription status or refill"],
      "2": ["order-shipping", "order or shipping question"],
      "3": ["side-effects", "side effects or clinical question"],
      "4": ["billing", "billing question"],
      "0": ["general", "general question"]
    };
    const code = String(v[G + "reasonCode"] || "0");
    const reason = REASONS[code] || REASONS["0"];
    const verified = v[G + "verified"] === "yes";
    const patientId = verified ? v[G + "patientId"] : "";
    const note = "Created by the UpScript IVR. Caller ID " + ani + ". Menu choice " + code + " (" + reason[1] + "). " +
      (verified ? "Identity verified by date of birth." : "Identity NOT verified in the IVR, please verify before discussing PHI.");
    const payload = { category: reason[0], channel: "ivr", phone: ani, sourceSystem: "UpScript IVR (Zoom Contact Center)", note: note };
    if (patientId) payload.patientId = patientId;
    if (engagementId) payload.engagementId = engagementId;
    const r = await req.post(base + "/api/v1/cases", payload, http);
    const c = r.data || {};
    const team = c.queue || "Patient Support";

    let lead = "";
    if (reason[0] === "side-effects") lead = "If this is a medical emergency, please hang up and dial 9 1 1. ";
    if (verified && (reason[0] === "prescription-status" || reason[0] === "order-shipping")) {
      try {
        const rx = await req.get(base + "/api/v1/patients/" + encodeURIComponent(patientId) + "/prescriptions", http);
        const list = (rx.data && rx.data.prescriptions) || [];
        const moving = list.filter(function (p) { return ["processing", "shipped", "delayed", "ready-for-pickup"].indexOf(p.fulfillmentStatus) >= 0; });
        const pick = (reason[0] === "order-shipping" && moving.length ? moving : list).slice(0, 2);
        if (pick.length) lead = "Here's the latest on your prescriptions. " + pick.map(function (p) { return p.statusMessage; }).join(" ") + " ";
      } catch (e) { log.warn("Rx read-back skipped: " + e); }
    }

    set("caseNumber", c.caseNumber);
    set("caseAction", "created");
    set("targetTeam", team);
    set("prompt", lead + "I've opened case " + spell(c.caseNumber) + " for your " + reason[1] + ". I'm connecting you with our " + team + " team now.");
    set("ivrSummary", v[G + "ivrSummary"] + " Chose " + reason[1] + "; created " + c.caseNumber + (c.patientMatched ? "" : " (no patient match)") + ". Routed to " + team + ".");
    return { caseNumber: c.caseNumber, team: team };`;

// ── Flow ────────────────────────────────────────────────────────────────────

function buildFlow(ids, queueCcId, routeTemplate) {
  const at = (col, row) => ({ top: 80 + row * 230, left: 80 + col * 380 });
  const W = [];
  W.push(start("Welcome", at(0, 1)));
  W.push(sendMedia("Welcome", "Thank you for calling UpScript patient support. This call may be recorded for quality. One moment while I look up your account.", "LookupCaller", at(1, 1)));
  W.push(script("LookupCaller", "upscript_lookup_caller", LOOKUP, "CallerFound", "SystemIssue", at(2, 1)));
  W.push(condition("CallerFound", "patientStatus", ids.patientStatus, [["single", "One patient", "AskDOB"], ["multiple", "Shared number", "AskDOB"]], "ReasonMenu", at(3, 1)));
  W.push(digitInput("AskDOB", ref("prompt"), 8, "VerifyDOB", at(4, 0)));
  W.push(script("VerifyDOB", "upscript_verify_dob", VERIFY, "Verified", "SystemIssue", at(5, 0)));
  W.push(condition("Verified", "verified", ids.verified, [["yes", "Verified", "HasOpenCase"], ["retry", "Try again", "AskDOB"]], "ReasonMenu", at(6, 0)));
  W.push(condition("HasOpenCase", "hasOpenCase", ids.hasOpenCase, [["yes", "Open case", "ExistingCaseMenu"]], "ReasonMenu", at(7, 0)));
  W.push(ivrMenu("ExistingCaseMenu", ref("prompt"), [["1", "About that case", "AttachCase"], ["2", "Something else", "ReasonMenu"]], "ReasonMenu", at(8, 0)));
  W.push(script("AttachCase", "upscript_attach_case", ATTACH, "Announce", "SystemIssue", at(9, 0)));

  W.push(
    ivrMenu(
      "ReasonMenu",
      ref("menuPrompt"),
      [
        ["1", "Rx status / refill", "Reason_Rx"],
        ["2", "Order / shipping", "Reason_Shipping"],
        ["3", "Side effects", "Reason_Clinical"],
        ["4", "Billing", "Reason_Billing"],
        ["0", "Other", "Reason_Other"],
      ],
      "Reason_Other",
      at(7, 2),
    ),
  );
  W.push(setVariable("Reason_Rx", "reasonCode", ids.reasonCode, "1", "CreateCase", at(8, 2)));
  W.push(setVariable("Reason_Shipping", "reasonCode", ids.reasonCode, "2", "CreateCase", at(8, 3)));
  W.push(setVariable("Reason_Clinical", "reasonCode", ids.reasonCode, "3", "CreateCase", at(8, 4)));
  W.push(setVariable("Reason_Billing", "reasonCode", ids.reasonCode, "4", "CreateCase", at(8, 5)));
  W.push(setVariable("Reason_Other", "reasonCode", ids.reasonCode, "0", "CreateCase", at(8, 6)));
  W.push(script("CreateCase", "upscript_create_case", CREATE, "Announce", "SystemIssue", at(9, 3)));

  W.push(sendMedia("Announce", ref("prompt"), "RouteByTeam", at(10, 1)));
  W.push(sendMedia("SystemIssue", "I'm having trouble reaching our records system right now. Please hold while I connect you with a patient support specialist.", "RouteByTeam", at(10, 3)));
  W.push(
    condition(
      "RouteByTeam",
      "targetTeam",
      ids.targetTeam,
      [
        ["Pharmacy", "Pharmacy", "Pharmacy Queue"],
        ["Clinical Review", "Clinical Review", "Clinical Review Queue"],
        ["Billing", "Billing", "Billing Queue"],
      ],
      "Patient Support Queue",
      at(11, 2),
    ),
  );
  W.push(routeTo("Pharmacy Queue", routeTemplate, queueCcId, at(12, 0)));
  W.push(routeTo("Clinical Review Queue", routeTemplate, queueCcId, at(12, 1.3)));
  W.push(routeTo("Billing Queue", routeTemplate, queueCcId, at(12, 2.6)));
  W.push(routeTo("Patient Support Queue", routeTemplate, queueCcId, at(12, 3.9)));

  // Sanity: every transition target exists.
  const names = new Set(W.map((w) => w.name));
  for (const w of W) for (const t of w.transitions) if (t.next && !names.has(t.next)) die(`Widget ${w.name} → unknown ${t.next}`);
  if (names.size !== W.length) die("Duplicate widget names.");

  return {
    flowName: FLOW_NAME,
    studioType: 0,
    studioScope: 0,
    desc: "",
    versionDesc: "UpScript EHR demo IVR (generated)",
    status: 0,
    version: 1,
    eventAction: JSON.stringify({ eventActions: [] }),
    widgetsJson: JSON.stringify({ state: W }),
    localVariables: "[]",
    globalVariables: "[]",
    scriptConnectors: [],
  };
}

// ── Main ────────────────────────────────────────────────────────────────────

await token();

const flows = await listAll("/contact_center/flows?channel=voice", "flows");
const flow = flows.find((f) => f.flow_name === FLOW_NAME);
if (!flow) die(`No voice flow named "${FLOW_NAME}".`);

const queues = await listAll("/contact_center/queues", "queues");
const queue = queues.find((q) => q.queue_name === QUEUE_NAME);
if (!queue) die(`No queue named "${QUEUE_NAME}".`);
const queueCcId = queue.cc_queue_id;
if (!queueCcId) die(`Queue "${QUEUE_NAME}" has no cc_queue_id.`);

// Reuse the RouteTo property set from the flow's current published version so
// the generated widgets match this tenant's schema.
const current = await zoom("GET", `/contact_center/flows/${flow.flow_id}`);
const publishedVersion =
  (current.flow_versions || []).find((x) => x.flow_version_status === "published")?.flow_version ??
  Math.max(...(current.flow_versions || [{ flow_version: 1 }]).map((x) => x.flow_version));
const exported = await zoom("GET", `/contact_center/flows/${flow.flow_id}/export?flow_version=${publishedVersion}`);
const prevWidgets = JSON.parse(exported.widgetsJson).state;
const routeTemplate =
  prevWidgets.find((w) => w.type === "RouteTo" && w.properties?.routeTo === "EnQueue")?.properties ??
  die("Current flow has no EnQueue RouteTo widget to copy settings from.");

mkdirSync(".zcc-backups", { recursive: true });
writeFileSync(`.zcc-backups/${FLOW_NAME.toLowerCase()}-flow-v${publishedVersion}.json`, JSON.stringify(exported, null, 2));

const { groupId, ids } = await ensureVariables();
const flowJson = buildFlow(ids, queueCcId, routeTemplate);
writeFileSync(OUT, JSON.stringify(flowJson, null, 2));

const widgets = JSON.parse(flowJson.widgetsJson).state;
console.log(
  JSON.stringify(
    {
      mode: APPLY ? "apply" : "plan",
      flow: { name: FLOW_NAME, id: flow.flow_id, currentPublishedVersion: publishedVersion },
      queue: { name: QUEUE_NAME, ccQueueId: queueCcId },
      variableGroup: { name: GROUP, id: groupId, variables: Object.keys(ids) },
      ehrBaseUrl: BASE_URL,
      widgets: widgets.map((w) => `${w.type}:${w.name}`),
      output: OUT,
    },
    null,
    2,
  ),
);

if (!APPLY) {
  console.error("\nPlan only. Re-run with --apply to create variables, import as a new version and publish.");
  process.exit(0);
}

const form = new FormData();
form.append("flow_file", new Blob([JSON.stringify(flowJson)], { type: "application/json" }), "upscript-ivr.json");
form.append("flow_name", FLOW_NAME);
form.append("flow_version_description", `UpScript EHR demo IVR (${new Date().toISOString().slice(0, 16)}Z)`);
form.append("import_mode", "version");
const imported = await zoom("POST", "/contact_center/flows", form);
const newVersion = Math.max(...(imported.flow_versions || []).map((x) => x.flow_version));
if (imported.flow_id !== flow.flow_id) die(`Import created a different flow (${imported.flow_id}); not publishing.`);

await zoom("PUT", `/contact_center/flows/${flow.flow_id}/publish?flow_version=${newVersion}`);
const after = await zoom("GET", `/contact_center/flows/${flow.flow_id}`);
console.log(
  JSON.stringify(
    {
      published: newVersion,
      status: after.status,
      entryPoints: (after.entry_points || []).map((e) => e.entry_number || e.entry_name),
      versions: (after.flow_versions || []).slice(-3).map((x) => `${x.flow_version}:${x.flow_version_status}`),
    },
    null,
    2,
  ),
);
