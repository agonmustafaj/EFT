import express from "express";
import Stripe from "stripe";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, extname } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, nowStamp } from "./lib/db.js";
import {
  canConfirm,
  duplicatePlayer,
  expireHolds,
  getPublicSession,
  listPublicSessions,
  nextWaitlistPosition,
} from "./lib/availability.js";
import {
  adminLoginPage,
  adminPage,
  coachPage,
  contactPage,
  homePage,
  missingPage,
  resultPage,
  sessionPage,
  sessionsPage,
  trainingPage,
  venmoPage,
} from "./lib/pages.js";

const root = dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3210);
const HOLD_MS = 31 * 60 * 1000;
const VENMO_HOLD_MS = 2 * 60 * 60 * 1000;

const db = openDb();
const app = express();

const PUBLIC_FILES = new Set([
  ".css",
  ".js",
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".woff2",
  ".svg",
  ".ico",
]);

function config() {
  return {
    stripeReady: Boolean(process.env.STRIPE_SECRET_KEY),
    venmoHandle: process.env.VENMO_HANDLE || "",
    adminReady: Boolean(process.env.EFT_ADMIN_PASSWORD),
    publicUrl: (process.env.PUBLIC_URL || "").replace(/\/$/, ""),
  };
}

function stripeClient() {
  if (!process.env.STRIPE_SECRET_KEY) return null;
  return new Stripe(process.env.STRIPE_SECRET_KEY);
}

function originFor(req) {
  if (process.env.PUBLIC_URL) return process.env.PUBLIC_URL.replace(/\/$/, "");
  return `${req.protocol}://${req.get("host")}`;
}

function secretKey() {
  if (process.env.EFT_SESSION_SECRET) return process.env.EFT_SESSION_SECRET;
  const path = join(root, "data", "session-secret");
  mkdirSync(join(root, "data"), { recursive: true });
  if (!existsSync(path)) writeFileSync(path, randomBytes(32).toString("hex"), { mode: 0o600 });
  return readFileSync(path, "utf8").trim();
}

function sign(value) {
  return createHmac("sha256", secretKey()).update(value).digest("hex");
}

function parseCookies(req) {
  const out = {};
  for (const part of String(req.headers.cookie || "").split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function isAdmin(req) {
  const token = parseCookies(req).eft_admin;
  if (!token) return false;
  const [payload, mac] = token.split(".");
  if (!payload || !mac) return false;
  const expected = sign(payload);
  const a = Buffer.from(mac);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return data.role === "admin" && data.exp > Date.now();
  } catch {
    return false;
  }
}

function setAdminCookie(res) {
  const payload = Buffer.from(
    JSON.stringify({ role: "admin", exp: Date.now() + 12 * 60 * 60 * 1000 }),
  ).toString("base64url");
  res.setHeader(
    "Set-Cookie",
    `eft_admin=${payload}.${sign(payload)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=43200`,
  );
}

function clearAdminCookie(res) {
  res.setHeader("Set-Cookie", "eft_admin=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}

function requireAdmin(req, res, next) {
  if (!isAdmin(req)) return res.status(401).json({ error: "Coach login required." });
  next();
}

function newRef() {
  return `EFT-${randomBytes(4).toString("hex")}`;
}

function text(value, max = 180) {
  return String(value ?? "")
    .trim()
    .slice(0, max);
}

function validEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

function readRegistration(body) {
  const parent = text(body.parent);
  const player = text(body.player);
  const email = text(body.email).toLowerCase();
  const phone = text(body.phone, 40);
  if (!parent || !player || !phone || !validEmail(email)) {
    return { error: "Enter the parent name, player name, email, and phone." };
  }
  return { parent, player, email, phone };
}

function confirmPaid(registration, receipt) {
  if (registration.status === "confirmed" && registration.payment === "paid") return registration;
  if (!canConfirm(db, registration.session_id, registration.id)) {
    db.prepare(
      `UPDATE registrations SET status = 'waiting', payment = 'paid', receipt = ?, hold_expires = NULL, position = ?
       WHERE id = ?`,
    ).run(receipt, nextWaitlistPosition(db, registration.session_id), registration.id);
    return db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(registration.id);
  }
  db.prepare(
    `UPDATE registrations
     SET status = 'confirmed', payment = 'paid', receipt = ?, hold_expires = NULL
     WHERE id = ?`,
  ).run(receipt, registration.id);
  db.prepare(
    `UPDATE registrations SET status = 'converted'
     WHERE session_id = ? AND lower(email) = lower(?) AND lower(player) = lower(?)
       AND status IN ('waiting', 'offered') AND id != ?`,
  ).run(registration.session_id, registration.email, registration.player, registration.id);
  return db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(registration.id);
}

async function confirmStripeSession(stripeSessionId) {
  const stripe = stripeClient();
  if (!stripe) return { error: "Stripe is not configured. The spot was not confirmed." };
  const checkout = await stripe.checkout.sessions.retrieve(stripeSessionId);
  const registration = db
    .prepare(`SELECT * FROM registrations WHERE stripe_session_id = ?`)
    .get(stripeSessionId);
  if (!registration) return { error: "No registration matches this payment." };
  if (checkout.payment_status !== "paid") {
    return {
      registration,
      confirmed: false,
      error: "Payment is not complete. The spot is not confirmed.",
    };
  }
  const updated = confirmPaid(registration, checkout.payment_intent || checkout.id);
  return { registration: updated, confirmed: updated.status === "confirmed" };
}

app.set("trust proxy", 1);
app.use(express.urlencoded({ extended: false }));

app.post("/api/stripe/webhook", express.raw({ type: "application/json" }), async (req, res) => {
  const stripe = stripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!stripe || !secret) {
    return res.status(503).send("Webhook is not configured.");
  }
  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], secret);
  } catch {
    return res.status(400).send("Invalid webhook signature.");
  }
  if (event.type === "checkout.session.completed") {
    await confirmStripeSession(event.data.object.id);
  }
  res.json({ received: true });
});

app.use(express.json());

app.get("/api/sessions", (_req, res) => {
  res.json({ sessions: listPublicSessions(db), payments: config() });
});

app.get("/api/sessions/:id", (req, res) => {
  const session = getPublicSession(db, Number(req.params.id));
  if (!session) return res.status(404).json({ error: "Session not found." });
  res.json({ session });
});

app.post("/api/waitlist", (req, res) => {
  expireHolds(db);
  const session = getPublicSession(db, Number(req.body.sessionId));
  const fields = readRegistration(req.body);
  if (!session) return res.status(404).json({ error: "Session not found." });
  if (fields.error) return res.status(400).json({ error: fields.error });
  if (!session.full) {
    return res.status(409).json({ error: "This session still has spots. Register and pay instead." });
  }
  if (duplicatePlayer(db, session.id, fields.player, fields.email)) {
    return res.status(409).json({ error: "A record already exists for this player." });
  }
  const ref = newRef();
  const position = nextWaitlistPosition(db, session.id);
  db.prepare(
    `INSERT INTO registrations (ref, session_id, parent, player, email, phone, status, payment, method, cents, position, created)
     VALUES (?, ?, ?, ?, ?, ?, 'waiting', 'unpaid', 'none', ?, ?, ?)`,
  ).run(ref, session.id, fields.parent, fields.player, fields.email, fields.phone, session.cents, position, nowStamp());
  res.json({
    ok: true,
    confirmed: false,
    ref,
    position,
    message: `You are on the waitlist at position ${position}. No charge and no confirmed spot.`,
  });
});

app.post("/api/register", async (req, res) => {
  expireHolds(db);
  const session = getPublicSession(db, Number(req.body.sessionId));
  const fields = readRegistration(req.body);
  const method = req.body.method === "venmo" ? "venmo" : "stripe";
  if (!session) return res.status(404).json({ error: "Session not found." });
  if (fields.error) return res.status(400).json({ error: fields.error });
  if (req.body.agree !== "yes" && req.body.agree !== true && req.body.agree !== "on") {
    return res.status(400).json({ error: "Accept the terms before continuing to payment." });
  }
  if (session.full) {
    return res.status(409).json({ error: "This session is full. Join the waitlist." });
  }
  if (!session.cents) {
    return res.status(409).json({ error: "This session has no price yet. The spot cannot be confirmed." });
  }
  if (duplicatePlayer(db, session.id, fields.player, fields.email)) {
    return res.status(409).json({ error: "A record already exists for this player." });
  }

  if (method === "stripe" && !stripeClient()) {
    return res.status(503).json({
      error:
        "Card and Apple Pay checkout is not configured. Your spot was not confirmed. Add Stripe keys to enable payment.",
      confirmed: false,
    });
  }

  const ref = newRef();
  const holdUntil = Date.now() + (method === "venmo" ? VENMO_HOLD_MS : HOLD_MS);
  const status = method === "venmo" ? "pending_venmo" : "holding";
  const inserted = db
    .prepare(
      `INSERT INTO registrations (ref, session_id, parent, player, email, phone, status, payment, method, cents, hold_expires, created)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)`,
    )
    .run(
      ref,
      session.id,
      fields.parent,
      fields.player,
      fields.email,
      fields.phone,
      status,
      method,
      session.cents,
      holdUntil,
      nowStamp(),
    );
  const id = Number(inserted.lastInsertRowid);

  if (method === "venmo") {
    return res.json({
      ok: true,
      confirmed: false,
      ref,
      redirect: `/pay/venmo/${ref}/`,
    });
  }

  try {
    const stripe = stripeClient();
    const origin = originFor(req);
    const checkout = await stripe.checkout.sessions.create({
      mode: "payment",
      payment_method_types: ["card"],
      customer_email: fields.email,
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: "usd",
            unit_amount: session.cents,
            product_data: {
              name: `${session.age} ${session.title}`,
              description: `${session.venue} · ${session.start}–${session.end} ET`,
            },
          },
        },
      ],
      success_url: `${origin}/pay/success/?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/pay/cancel/?ref=${encodeURIComponent(ref)}`,
      metadata: { ref, registrationId: String(id) },
      expires_at: Math.floor(holdUntil / 1000),
    });
    db.prepare(`UPDATE registrations SET stripe_session_id = ? WHERE id = ?`).run(checkout.id, id);
    return res.json({ ok: true, confirmed: false, ref, redirect: checkout.url });
  } catch (error) {
    db.prepare(
      `UPDATE registrations SET status = 'failed', payment = 'failed', hold_expires = NULL WHERE id = ?`,
    ).run(id);
    return res.status(502).json({
      error: "Checkout could not start. The spot was not confirmed.",
      confirmed: false,
    });
  }
});

app.post("/api/contact", (req, res) => {
  const name = text(req.body.name);
  const email = text(req.body.email).toLowerCase();
  const body = text(req.body.body, 2000);
  if (!name || !validEmail(email) || !body) {
    return res.status(400).json({ error: "Enter your name, email, and message." });
  }
  db.prepare(`INSERT INTO messages (name, email, body, created) VALUES (?, ?, ?, ?)`).run(
    name,
    email,
    body,
    nowStamp(),
  );
  res.json({ ok: true, message: "Message received. The coach will follow up." });
});

app.get("/api/admin/state", requireAdmin, (_req, res) => {
  expireHolds(db);
  const sessions = db
    .prepare(`SELECT * FROM sessions ORDER BY day, start, id`)
    .all()
    .map((row) => {
      const pub = listPublicSessions(db).find((s) => s.id === row.id);
      const confirmed = db
        .prepare(`SELECT COUNT(*) AS n FROM registrations WHERE session_id = ? AND status = 'confirmed'`)
        .get(row.id).n;
      const holds = db
        .prepare(
          `SELECT COUNT(*) AS n FROM registrations WHERE session_id = ? AND status IN ('holding', 'pending_venmo')`,
        )
        .get(row.id).n;
      return {
        ...row,
        closed: Boolean(row.closed),
        count: confirmed,
        holds,
        left: Math.max(0, row.capacity - confirmed - holds),
        publicLeft: pub ? pub.left : null,
      };
    });
  const registrations = db
    .prepare(
      `SELECT r.*, s.age, s.venue, s.start, s.day
       FROM registrations r JOIN sessions s ON s.id = r.session_id
       ORDER BY r.created DESC, r.id DESC`,
    )
    .all();
  const messages = db.prepare(`SELECT * FROM messages ORDER BY id DESC LIMIT 50`).all();
  res.json({ sessions, registrations, messages, payments: config() });
});

app.post("/api/admin/sessions", requireAdmin, (req, res) => {
  const age = text(req.body.age, 40);
  const title = text(req.body.title, 80) || "Group skills";
  const day = text(req.body.day, 20) || null;
  const start = text(req.body.start, 8);
  const end = text(req.body.end, 8);
  const venue = text(req.body.venue, 80);
  const address = text(req.body.address, 180);
  const capacity = Number(req.body.capacity);
  const cents = req.body.price === "" || req.body.price == null ? null : Math.round(Number(req.body.price) * 100);
  const policy = text(req.body.policy, 2000);
  if (!age || !start || !end || !venue || !address || !Number.isInteger(capacity) || capacity < 1) {
    return res.status(400).json({ error: "Session needs age, time, location, and capacity." });
  }
  if (cents != null && (!Number.isFinite(cents) || cents < 0)) {
    return res.status(400).json({ error: "Price must be a dollar amount." });
  }
  const result = db
    .prepare(
      `INSERT INTO sessions (age, title, day, start, end, venue, address, capacity, cents, policy, created)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(age, title, day, start, end, venue, address, capacity, cents, policy, nowStamp());
  res.json({ ok: true, id: Number(result.lastInsertRowid) });
});

app.post("/api/admin/sessions/:id", requireAdmin, (req, res) => {
  const id = Number(req.params.id);
  const current = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(id);
  if (!current) return res.status(404).json({ error: "Session not found." });
  const age = text(req.body.age, 40) || current.age;
  const title = text(req.body.title, 80) || current.title;
  const day = req.body.day === "" ? null : text(req.body.day, 20) || current.day;
  const start = text(req.body.start, 8) || current.start;
  const end = text(req.body.end, 8) || current.end;
  const venue = text(req.body.venue, 80) || current.venue;
  const address = text(req.body.address, 180) || current.address;
  const capacity = req.body.capacity == null || req.body.capacity === "" ? current.capacity : Number(req.body.capacity);
  const cents =
    req.body.price === "" || req.body.price == null
      ? current.cents
      : Math.round(Number(req.body.price) * 100);
  const policy = req.body.policy == null ? current.policy : text(req.body.policy, 2000);
  const closed = req.body.closed === "1" || req.body.closed === true ? 1 : req.body.closed === "0" || req.body.closed === false ? 0 : current.closed;
  if (!Number.isInteger(capacity) || capacity < 1) {
    return res.status(400).json({ error: "Capacity must be a whole number." });
  }
  db.prepare(
    `UPDATE sessions
     SET age = ?, title = ?, day = ?, start = ?, end = ?, venue = ?, address = ?, capacity = ?, cents = ?, policy = ?, closed = ?, version = version + 1
     WHERE id = ?`,
  ).run(age, title, day, start, end, venue, address, capacity, cents, policy, closed, id);
  res.json({ ok: true });
});

app.post("/api/admin/players", requireAdmin, (req, res) => {
  expireHolds(db);
  const sessionId = Number(req.body.sessionId);
  const session = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(sessionId);
  const fields = readRegistration({ ...req.body, phone: req.body.phone || "n/a" });
  if (!session) return res.status(404).json({ error: "Session not found." });
  if (fields.error) return res.status(400).json({ error: fields.error });
  if (duplicatePlayer(db, sessionId, fields.player, fields.email)) {
    return res.status(409).json({ error: "A record already exists for this player." });
  }
  const paid = req.body.payment === "paid";
  if (paid && !canConfirm(db, sessionId)) {
    return res.status(409).json({ error: "No open spot remains. Add the player as unpaid or free a spot first." });
  }
  const ref = newRef();
  db.prepare(
    `INSERT INTO registrations (ref, session_id, parent, player, email, phone, status, payment, method, cents, created, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'admin', ?, ?, ?)`,
  ).run(
    ref,
    sessionId,
    fields.parent,
    fields.player,
    fields.email,
    fields.phone,
    paid ? "confirmed" : "pending_admin",
    paid ? "paid" : "unpaid",
    session.cents,
    nowStamp(),
    text(req.body.notes, 300),
  );
  res.json({ ok: true, ref, confirmed: paid });
});

app.post("/api/admin/registrations/:id", requireAdmin, (req, res) => {
  expireHolds(db);
  const row = db.prepare(`SELECT * FROM registrations WHERE id = ?`).get(Number(req.params.id));
  if (!row) return res.status(404).json({ error: "Registration not found." });
  const action = text(req.body.action, 40);

  if (action === "cancel") {
    db.prepare(
      `UPDATE registrations SET status = 'cancelled', payment = CASE WHEN payment = 'paid' THEN 'refund_due' ELSE payment END, hold_expires = NULL
       WHERE id = ?`,
    ).run(row.id);
    return res.json({ ok: true });
  }
  if (action === "remove") {
    db.prepare(`DELETE FROM registrations WHERE id = ?`).run(row.id);
    return res.json({ ok: true });
  }
  if (action === "mark_paid") {
    if (["cancelled", "expired", "failed"].includes(row.status)) {
      return res.status(409).json({ error: "A cancelled or expired registration cannot be marked paid." });
    }
    if (row.payment === "paid" && row.status === "confirmed") return res.json({ ok: true });
    if (!canConfirm(db, row.session_id, row.id) && row.status !== "holding" && row.status !== "pending_venmo") {
      return res.status(409).json({ error: "No open spot remains to confirm this payment." });
    }
    confirmPaid(row, text(req.body.receipt, 80) || `manual-${row.ref}`);
    return res.json({ ok: true });
  }
  if (action === "offer") {
    if (!["waiting", "offered"].includes(row.status)) {
      return res.status(409).json({ error: "Only a waitlist family can be offered a spot." });
    }
    db.prepare(`UPDATE registrations SET status = 'offered' WHERE id = ?`).run(row.id);
    return res.json({
      ok: true,
      contact: { parent: row.parent, email: row.email, phone: row.phone, player: row.player },
    });
  }
  if (action === "note") {
    db.prepare(`UPDATE registrations SET notes = ? WHERE id = ?`).run(text(req.body.notes, 300), row.id);
    return res.json({ ok: true });
  }
  res.status(400).json({ error: "Unknown action." });
});

app.get("/", (_req, res) => {
  res.type("html").send(homePage(listPublicSessions(db), config()));
});
app.get(["/coach", "/coach/"], (_req, res) => res.type("html").send(coachPage()));
app.get(["/training", "/training/"], (_req, res) => res.type("html").send(trainingPage()));
app.get(["/sessions", "/sessions/"], (req, res) => {
  res.type("html").send(
    sessionsPage(listPublicSessions(db), config(), {
      age: text(req.query.age, 40),
      day: text(req.query.day, 20),
      venue: text(req.query.venue, 80),
    }),
  );
});
app.get(["/session/:id", "/session/:id/"], (req, res) => {
  res.type("html").send(sessionPage(getPublicSession(db, Number(req.params.id)), config()));
});
app.get(["/contact", "/contact/"], (_req, res) => res.type("html").send(contactPage()));

app.get(["/pay/venmo/:ref", "/pay/venmo/:ref/"], (req, res) => {
  expireHolds(db);
  const registration = db.prepare(`SELECT * FROM registrations WHERE ref = ?`).get(req.params.ref);
  if (!registration) {
    return res.type("html").send(
      resultPage({
        title: "Payment",
        heading: "Registration not found",
        message: "No payment record matches that reference. No spot was confirmed.",
      }),
    );
  }
  const session = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(registration.session_id);
  res.type("html").send(venmoPage(registration, session, config()));
});

app.get(["/pay/success", "/pay/success/"], async (req, res) => {
  const sessionId = text(req.query.session_id, 200);
  if (!sessionId) {
    return res.type("html").send(
      resultPage({
        title: "Payment",
        heading: "Payment not confirmed",
        message: "No payment session was returned. The spot is not confirmed.",
      }),
    );
  }
  try {
    const result = await confirmStripeSession(sessionId);
    if (!result.confirmed) {
      return res.type("html").send(
        resultPage({
          title: "Payment",
          heading: "Spot not confirmed",
          message: result.error || "Payment did not succeed. The spot is not confirmed.",
        }),
      );
    }
    return res.type("html").send(
      resultPage({
        title: "Confirmed",
        heading: "Registration confirmed",
        message: `Payment received. Reference ${result.registration.ref}. The remaining spots have been updated.`,
      }),
    );
  } catch {
    return res.type("html").send(
      resultPage({
        title: "Payment",
        heading: "Spot not confirmed",
        message: "The payment could not be verified. The spot is not confirmed.",
      }),
    );
  }
});

app.get(["/pay/cancel", "/pay/cancel/"], (req, res) => {
  const ref = text(req.query.ref, 40);
  if (ref) {
    db.prepare(
      `UPDATE registrations SET status = 'cancelled', payment = 'cancelled', hold_expires = NULL
       WHERE ref = ? AND status IN ('holding', 'pending_venmo')`,
    ).run(ref);
  }
  res.type("html").send(
    resultPage({
      title: "Checkout cancelled",
      heading: "Checkout cancelled",
      message: "No payment was taken. The spot is not confirmed.",
    }),
  );
});

app.get(["/admin", "/admin/"], (req, res) => {
  if (isAdmin(req)) return res.type("html").send(adminPage());
  res.type("html").send(adminLoginPage({ configured: config().adminReady }));
});

app.post("/admin/login", (req, res) => {
  const expected = process.env.EFT_ADMIN_PASSWORD || "";
  if (!expected) {
    return res
      .status(503)
      .type("html")
      .send(adminLoginPage({ configured: false, error: "Coach login is not configured." }));
  }
  const given = String(req.body.password || "");
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  const match = a.length === b.length && timingSafeEqual(a, b);
  if (!match) {
    return res
      .status(401)
      .type("html")
      .send(adminLoginPage({ configured: true, error: "That password was not accepted." }));
  }
  setAdminCookie(res);
  res.redirect("/admin/");
});

app.post("/admin/logout", (_req, res) => {
  clearAdminCookie(res);
  res.redirect("/admin/");
});

app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const ext = extname(req.path).toLowerCase();
  const name = req.path.replace(/^\/+/, "");
  if (!PUBLIC_FILES.has(ext) || name.includes("/") || name === "server.js") return next();
  const file = join(root, name);
  if (!file.startsWith(root)) return res.status(404).end();
  res.sendFile(file, (err) => {
    if (err) res.status(404).end();
  });
});

app.use((_req, res) => {
  res.status(404).type("html").send(missingPage());
});

if (process.env.EFT_NO_LISTEN !== "1") {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Elite Feet Training listening on http://127.0.0.1:${PORT}`);
  });
}

export { app, db, confirmPaid };
