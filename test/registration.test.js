import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";

const dir = mkdtempSync(join(tmpdir(), "eft-"));
process.env.EFT_DB = join(dir, "test.sqlite");
process.env.EFT_NO_LISTEN = "1";
process.env.EFT_ADMIN_PASSWORD = "coach-test-password";
process.env.EFT_SESSION_SECRET = "test-session-secret";
delete process.env.STRIPE_SECRET_KEY;

const { app, db } = await import("../server.js");

function listen() {
  const server = createServer(app);
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, base: `http://127.0.0.1:${port}` });
    });
  });
}

async function json(base, path, options = {}) {
  const response = await fetch(base + path, options);
  const body = await response.json().catch(() => ({}));
  return { response, body };
}

test("seeded sessions match the brief availability", async () => {
  const { server, base } = await listen();
  try {
    const { body } = await json(base, "/api/sessions");
    assert.equal(body.sessions.length, 2);
    const open = body.sessions.find((session) => session.age === "U8–U9");
    const full = body.sessions.find((session) => session.age === "U10–U12");
    assert.equal(open.capacity, 10);
    assert.equal(open.count, 8);
    assert.equal(open.left, 2);
    assert.equal(open.start, "17:00");
    assert.equal(full.left, 0);
    assert.equal(full.full, true);
    assert.equal(full.start, "20:00");
    assert.equal(body.payments.stripeReady, false);
  } finally {
    server.close();
  }
});

test("card registration without Stripe does not confirm a spot", async () => {
  const { server, base } = await listen();
  try {
    const before = db
      .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE session_id = 1 AND status = 'confirmed'`)
      .get().n;
    const { response, body } = await json(base, "/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: 1,
        parent: "Test Parent",
        player: "Test Player",
        email: "parent@example.invalid",
        phone: "2125550100",
        method: "stripe",
        agree: "yes",
      }),
    });
    assert.equal(response.status, 503);
    assert.equal(body.confirmed, false);
    assert.match(body.error, /not configured/i);
    const after = db
      .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE session_id = 1 AND status = 'confirmed'`)
      .get().n;
    assert.equal(after, before);
    const created = db
      .prepare(`SELECT status, payment FROM registrations WHERE email = ?`)
      .get("parent@example.invalid");
    assert.equal(created, undefined);
  } finally {
    server.close();
  }
});

test("Venmo registration stays pending and does not confirm", async () => {
  const { server, base } = await listen();
  try {
    const { response, body } = await json(base, "/api/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: 1,
        parent: "Venmo Parent",
        player: "Venmo Player",
        email: "venmo@example.invalid",
        phone: "2125550101",
        method: "venmo",
        agree: "yes",
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(body.confirmed, false);
    const row = db.prepare(`SELECT status, payment FROM registrations WHERE ref = ?`).get(body.ref);
    assert.equal(row.status, "pending_venmo");
    assert.equal(row.payment, "pending");
    const session = (await json(base, "/api/sessions")).body.sessions.find((item) => item.id === 1);
    assert.equal(session.count, 8);
    assert.equal(session.left, 1);
  } finally {
    server.close();
  }
});

test("full session accepts a waitlist entry without confirming a spot", async () => {
  const { server, base } = await listen();
  try {
    const { response, body } = await json(base, "/api/waitlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        sessionId: 2,
        parent: "Wait Parent",
        player: "Wait Player",
        email: "wait@example.invalid",
        phone: "2125550102",
      }),
    });
    assert.equal(response.status, 200);
    assert.equal(body.confirmed, false);
    assert.equal(body.position, 1);
    const row = db.prepare(`SELECT status, payment FROM registrations WHERE ref = ?`).get(body.ref);
    assert.equal(row.status, "waiting");
    assert.equal(row.payment, "unpaid");
  } finally {
    server.close();
  }
});

test("admin dashboard requires login", async () => {
  const { server, base } = await listen();
  try {
    const denied = await fetch(base + "/api/admin/state");
    assert.equal(denied.status, 401);
    const login = await fetch(base + "/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: "password=coach-test-password",
      redirect: "manual",
    });
    assert.equal(login.status, 302);
    const cookie = login.headers.get("set-cookie");
    const state = await fetch(base + "/api/admin/state", { headers: { cookie } });
    assert.equal(state.status, 200);
    const payload = await state.json();
    assert.ok(payload.sessions.length >= 2);
  } finally {
    server.close();
  }
});
