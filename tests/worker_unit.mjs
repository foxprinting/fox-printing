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
    ["oversize model", goodFields(), { model: new File([new Uint8Array(30 * 1024 * 1024 + 1)], "big.stl") }],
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

  console.log(`\n${pass}/${pass + fail} checks passed`);
  if (fail) { console.log("worker_unit: FAILURES PRESENT"); process.exit(1); }
  console.log("worker_unit: all good");
}

run().catch((e) => { console.error("worker_unit crashed:", e); process.exit(1); });
