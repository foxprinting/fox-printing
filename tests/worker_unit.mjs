// SPDX-License-Identifier: GPL-3.0-only
/* Fox Printing - worker endpoint unit tests (node tests/worker_unit.mjs).
   Imports worker/index.js directly and drives it with mocked Requests and
   a mocked EMAIL binding: no network, no Cloudflare account, no server.
   Covers validation, negotiation (JSON vs the no-JS HTML page), the
   honeypot, attachment encoding and the error mapping. */
import worker from "../worker/index.js";

const TO = "owner@example.com";
const FROM = "commissions@foxprinting.xyz";

let pass = 0, fail = 0;
function check(name, ok, detail) {
  if (ok) { pass++; console.log(`  [PASS] ${name}`); }
  else { fail++; console.log(`  [FAIL] ${name}${detail ? "  -- " + detail : ""}`); }
}

function makeEnv(sending) {
  return {
    EMAIL: { send: async (msg) => { sending.push(msg); return { messageId: "test" }; } },
    COMMISSION_TO: TO,
    COMMISSION_FROM: FROM,
    ASSETS: { fetch: async () => new Response("asset") },
  };
}

function formData(fields, files) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields || {})) fd.append(k, v);
  for (const [name, file] of Object.entries(files || {})) fd.append(name, file);
  return fd;
}

function post(fd, headers) {
  return new Request("https://foxprinting.xyz/api/commission", {
    method: "POST",
    body: fd,
    headers: Object.assign({ "X-FP-Fetch": "1" }, headers),
  });
}

const goodFiles = () => ({
  references: new File([new Uint8Array([137, 80, 78, 71])], "ref.png", { type: "image/png" }),
  model: new File([new Uint8Array([1, 2, 3])], "part.stl", { type: "application/octet-stream" }),
});
const goodFields = () => ({
  category: "aesthetic",
  name: "Ava",
  email: "ava@example.com",
  description: "A cosplay bust.",
  notes: "",
  budget: "120",
  model_for_me: "1",
  company: "",
});

async function run() {
  /* --- happy path --- */
  let sent = [];
  let res = await worker.fetch(post(formData(goodFields(), goodFiles())), makeEnv(sent));
  let body = await res.json();
  check("happy path answers ok", res.status === 200 && body.ok === true, JSON.stringify(body));
  check("happy path sends exactly one email", sent.length === 1);
  const msg = sent[0] || {};
  check("email addressed correctly",
    msg.to === TO && msg.from && msg.from.email === FROM && msg.from.name === "Fox Printing",
    JSON.stringify(msg.from));
  check("reply-to is the requester",
    msg.replyTo && msg.replyTo.email === "ava@example.com" && msg.replyTo.name === "Ava");
  check("subject carries category and name",
    /Commission request \(Aesthetic\) - Ava/.test(msg.subject || ""), msg.subject);
  check("html + text bodies present",
    typeof msg.html === "string" && msg.html.includes("Ava") &&
    typeof msg.text === "string" && msg.text.includes("Ava"));
  check("budget rendered in both bodies",
    msg.text.includes("$120") && msg.html.includes("$120") &&
    !msg.text.includes("$200"));
  check("both attachments encoded", (msg.attachments || []).length === 2
    && msg.attachments.every(a => a.disposition === "attachment" && typeof a.content === "string"));
  const decoded = Buffer.from((msg.attachments || [{}])[0].content || "", "base64");
  check("attachment content is valid base64 of the file",
    decoded.length === 4 && decoded[0] === 137, `len=${decoded.length}`);

  /* --- category flows through --- */
  sent = [];
  res = await worker.fetch(post(formData(
    Object.assign(goodFields(), { category: "practical" }), {})), makeEnv(sent));
  check("practical category accepted", res.status === 200);
  check("practical subject", /\(Practical\)/.test(sent[0].subject), sent[0].subject);

  /* --- validation rejects --- */
  const bad = [
    ["missing category", { category: "", name: "A", email: "a@b.co", description: "d" }, {}],
    ["missing name", { category: "aesthetic", name: "", email: "a@b.co", description: "d" }, {}],
    ["bad email", { category: "aesthetic", name: "A", email: "not-an-email", description: "d" }, {}],
    ["missing description", { category: "aesthetic", name: "A", email: "a@b.co", description: "" }, {}],
    ["negative budget", { category: "aesthetic", name: "A", email: "a@b.co", description: "d", budget: "-5" }, {}],
    ["no model and no tick", { category: "aesthetic", name: "A", email: "a@b.co", description: "d" }, {}],
    ["five images", goodFields(), { references: new File(["x"], "1.png", { type: "image/png" }), }],
    ["non-image reference", goodFields(), { references: new File(["x"], "notes.txt", { type: "text/plain" }) }],
    ["oversize image", goodFields(), { references: new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png", { type: "image/png" }) }],
    ["wrong model extension", goodFields(), { model: new File(["x"], "part.blend", { type: "application/octet-stream" }) }],
    ["oversize model", goodFields(), { model: new File([new Uint8Array(18 * 1024 * 1024 + 1)], "big.stl") }],
  ];
  // five-images case needs five distinct file parts
  const fd5 = formData(goodFields());
  for (let i = 0; i < 5; i++) fd5.append("references", new File(["x"], `r${i}.png`, { type: "image/png" }));
  bad[6] = ["five images", null, null, fd5];

  for (const [name, fields, files, fdOverride] of bad) {
    const fd = fdOverride || formData(fields, files);
    sent = [];
    res = await worker.fetch(post(fd), makeEnv(sent));
    const b = await res.json();
    check(`rejects ${name} (400, no email)`, res.status === 400 && b.ok === false && sent.length === 0,
      `${res.status} ${JSON.stringify(b).slice(0, 80)}`);
  }

  /* --- honeypot --- */
  sent = [];
  const hp = formData(Object.assign(goodFields(), { company: "Spam Co" }), goodFiles());
  res = await worker.fetch(post(hp), makeEnv(sent));
  body = await res.json();
  check("honeypot answers ok without sending", res.status === 200 && body.ok === true && sent.length === 0);

  /* --- optional fields really are optional (the tick stands in for a model) --- */
  sent = [];
  res = await worker.fetch(post(formData({
    category: "aesthetic", name: "Min", email: "min@example.com",
    description: "Small thing.", notes: "", company: "", model_for_me: "1",
  }, {})), makeEnv(sent));
  check("no budget / no files but ticked still sends", res.status === 200 && sent.length === 1
    && sent[0].text.includes("not given")
    && /asked us to model it/.test(sent[0].text));

  /* --- negotiation: no-JS native POST gets HTML --- */
  sent = [];
  const native = new Request("https://foxprinting.xyz/api/commission", {
    method: "POST",
    body: formData(goodFields(), {}),
    headers: { "Accept": "text/html,application/xhtml+xml" },
  });
  res = await worker.fetch(native, makeEnv(sent));
  const html = await res.text();
  check("native form POST gets an HTML page",
    res.status === 200 && html.includes("<!DOCTYPE html>") && html.includes("Request received")
    && sent.length === 1);

  /* --- methods and paths --- */
  res = await worker.fetch(new Request("https://foxprinting.xyz/api/commission"), makeEnv([]));
  check("GET on the endpoint is 405", res.status === 405);
  res = await worker.fetch(new Request("https://foxprinting.xyz/other", { method: "POST" }), makeEnv([]));
  check("other paths are 404", res.status === 404);

  /* --- error mapping --- */
  const envFail = (code) => ({
    EMAIL: { send: async () => { const e = new Error("boom"); e.code = code; throw e; } },
    COMMISSION_TO: TO, COMMISSION_FROM: FROM,
    ASSETS: { fetch: async () => new Response("asset") },
  });
  res = await worker.fetch(post(formData(goodFields(), {})), envFail("E_EMAIL_SENDING_NOT_READY"));
  body = await res.json();
  check("sending-not-ready maps to 503 + friendly text",
    res.status === 503 && /warming up/i.test(body.error), body.error);
  res = await worker.fetch(post(formData(goodFields(), {})), envFail("E_RECIPIENT_PLAN_RESTRICTED"));
  body = await res.json();
  check("recipient-restricted maps to 500 + direct email",
    res.status === 500 && body.error.includes("business.foxprinting@gmail.com"), body.error);
  res = await worker.fetch(post(formData(goodFields(), {})), envFail("E_WHATEVER"));
  body = await res.json();
  check("unknown failure maps to 502 + retry advice",
    res.status === 502 && /try again/i.test(body.error), body.error);

  /* ---- the uptime monitor (cron `scheduled` handler) ----
     The check's own fetch is stubbed on globalThis, so no network is touched
     and every outcome below is deterministic. KV is mocked with a tiny Map,
     which is exactly the surface the handler uses (get/put/delete). */
  const realFetch = globalThis.fetch;
  const stubFetch = (impl) => { globalThis.fetch = impl; };
  const restoreFetch = () => { globalThis.fetch = realFetch; };

  function mockKv(initial) {
    const store = new Map(initial ? [["uptime-state", JSON.stringify(initial)]] : []);
    return {
      store,
      get: async (k) => (store.has(k) ? store.get(k) : null),
      put: async (k, v) => { store.set(k, v); },
      delete: async (k) => { store.delete(k); },
    };
  }
  function monitorEnv(sent, kv) {
    return {
      EMAIL: { send: async (m) => { sent.push(m); return { messageId: "t" }; } },
      COMMISSION_TO: TO, COMMISSION_FROM: FROM, ALERT_TO: "ops@example.com",
      UPTIME_URL: "https://foxprinting.xyz/", UPTIME_KV: kv,
      ASSETS: { fetch: async () => new Response("asset") },
    };
  }
  try {
    /* healthy tick on an already-healthy monitor: silent, and no KV write */
    let sent = [], kv = mockKv({ down: false, since: null, lastAlert: 0 });
    stubFetch(async () => new Response("<html>Fox Printing</html>", { status: 200 }));
    await worker.scheduled({}, monitorEnv(sent, kv));
    check("monitor: a healthy tick sends nothing", sent.length === 0, JSON.stringify(sent));
    check("monitor: a healthy tick does not write state", kv.store.size === 1);

    /* first failure: alert + mark down */
    sent = []; kv = mockKv({ down: false, since: null, lastAlert: 0 });
    stubFetch(async () => new Response("nope", { status: 503 }));
    await worker.scheduled({}, monitorEnv(sent, kv));
    let st = JSON.parse(kv.store.get("uptime-state") || "{}");
    check("monitor: first failure alerts once",
      sent.length === 1 && /DOWN/i.test(sent[0].subject), JSON.stringify(sent.map(s => s.subject)));
    check("monitor: alert names the status and goes to ALERT_TO",
      sent[0] && /HTTP 503/.test(sent[0].text) && sent[0].to === "ops@example.com", sent[0] && sent[0].to);
    check("monitor: state marked down with a timestamp",
      st.down === true && typeof st.since === "number" && st.lastAlert > 0, JSON.stringify(st));

    /* still down, inside the nudge window: silent (no mail spam) */
    sent = [];
    await worker.scheduled({}, monitorEnv(sent, kv));
    check("monitor: repeated failures inside the window stay quiet", sent.length === 0);

    /* still down, past the nudge window: one reminder, `since` preserved */
    const aged = JSON.parse(kv.store.get("uptime-state"));
    aged.lastAlert = Date.now() - 7 * 60 * 60 * 1000;
    kv = mockKv(aged);
    sent = [];
    await worker.scheduled({}, monitorEnv(sent, kv));
    st = JSON.parse(kv.store.get("uptime-state"));
    check("monitor: a long outage re-alerts every 6h",
      sent.length === 1 && /DOWN/i.test(sent[0].subject), String(sent.length));
    check("monitor: the re-alert keeps the original down-since",
      st.since === aged.since && st.lastAlert > aged.lastAlert, JSON.stringify(st));

    /* recovery: one mail, state cleared */
    sent = [];
    kv = mockKv({ down: true, since: Date.now() - 30 * 60 * 1000, lastAlert: Date.now() });
    stubFetch(async () => new Response("<html>Fox Printing</html>", { status: 200 }));
    await worker.scheduled({}, monitorEnv(sent, kv));
    check("monitor: recovery sends one mail naming the outage length",
      sent.length === 1 && /back up/i.test(sent[0].subject) && /30 minute/.test(sent[0].text),
      sent.map(s => s.subject + " | " + (s.text || "").split("\n")[2]).join(" / "));
    check("monitor: recovery clears the state",
      !kv.store.has("uptime-state"), JSON.stringify([...kv.store.keys()]));

    /* a 200 with the wrong body is still an outage */
    sent = []; kv = mockKv({ down: false, since: null, lastAlert: 0 });
    stubFetch(async () => new Response("<html>wrong site</html>", { status: 200 }));
    await worker.scheduled({}, monitorEnv(sent, kv));
    check("monitor: 200 without the marker counts as down",
      sent.length === 1 && /marker was missing/.test(sent[0].text), sent[0] && sent[0].text);

    /* a thrown fetch (DNS failure, timeout) is a result, not a crash */
    sent = []; kv = mockKv({ down: false, since: null, lastAlert: 0 });
    stubFetch(async () => { throw new Error("network fail"); });
    await worker.scheduled({}, monitorEnv(sent, kv));
    check("monitor: a thrown fetch alerts instead of crashing",
      sent.length === 1 && /network fail/.test(sent[0].text), sent[0] && sent[0].text);

    /* no KV binding: degrades to alerting every failure, never silent */
    sent = [];
    stubFetch(async () => new Response("nope", { status: 500 }));
    await worker.scheduled({}, monitorEnv(sent, undefined));
    await worker.scheduled({}, monitorEnv(sent, undefined));
    check("monitor: without KV it still alerts on every failure",
      sent.length === 2, String(sent.length));

    /* a broken alert mail must not take the tick down with it: the mail fails,
       but the state still records the outage so the next tick can recover */
    sent = [];
    const kvBad = mockKv({ down: false, since: null, lastAlert: 0 });
    const envNoMail = monitorEnv(sent, kvBad);
    envNoMail.EMAIL = { send: async () => { throw new Error("mail down"); } };
    stubFetch(async () => new Response("nope", { status: 500 }));
    await worker.scheduled({}, envNoMail);
    const stBad = JSON.parse(kvBad.store.get("uptime-state") || "{}");
    check("monitor: a failed alert mail does not stop the tick",
      sent.length === 0 && stBad.down === true, JSON.stringify(stBad));
  } finally {
    restoreFetch();
  }

  console.log(`\n${pass}/${pass + fail} checks passed`);
  if (fail) { console.log("worker_unit: FAILURES PRESENT"); process.exit(1); }
  console.log("worker_unit: all good");
}

run().catch((e) => { console.error("worker_unit crashed:", e); process.exit(1); });
