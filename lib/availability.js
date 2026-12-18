const ACTIVE_HOLD = new Set(["holding", "pending_venmo"]);

export function expireHolds(db, now = Date.now()) {
  db.prepare(
    `UPDATE registrations
     SET status = 'expired', payment = 'expired', hold_expires = NULL
     WHERE status IN ('holding', 'pending_venmo')
       AND hold_expires IS NOT NULL
       AND hold_expires <= ?`,
  ).run(now);
}

export function sessionStats(db, sessionId) {
  const rows = db
    .prepare(`SELECT status FROM registrations WHERE session_id = ?`)
    .all(sessionId);
  const confirmed = rows.filter((row) => row.status === "confirmed").length;
  const holds = rows.filter((row) => ACTIVE_HOLD.has(row.status)).length;
  return { confirmed, holds };
}

export function publicSession(db, row) {
  const { confirmed, holds } = sessionStats(db, row.id);
  const left = Math.max(0, row.capacity - confirmed - holds);
  return {
    id: row.id,
    age: row.age,
    title: row.title,
    day: row.day,
    start: row.start,
    end: row.end,
    venue: row.venue,
    address: row.address,
    capacity: row.capacity,
    cents: row.cents,
    policy: row.policy,
    closed: Boolean(row.closed),
    version: row.version,
    count: confirmed,
    holds,
    left,
    full: left === 0,
  };
}

export function listPublicSessions(db) {
  expireHolds(db);
  return db
    .prepare(`SELECT * FROM sessions WHERE closed = 0 ORDER BY day, start, id`)
    .all()
    .map((row) => publicSession(db, row));
}

export function getPublicSession(db, id) {
  expireHolds(db);
  const row = db.prepare(`SELECT * FROM sessions WHERE id = ?`).get(id);
  if (!row || row.closed) return null;
  return publicSession(db, row);
}

export function duplicatePlayer(db, sessionId, player, email) {
  return db
    .prepare(
      `SELECT id FROM registrations
       WHERE session_id = ?
         AND lower(player) = lower(?)
         AND lower(email) = lower(?)
         AND status IN ('confirmed', 'holding', 'pending_venmo', 'waiting', 'offered')`,
    )
    .get(sessionId, player.trim(), email.trim());
}

export function nextWaitlistPosition(db, sessionId) {
  const row = db
    .prepare(
      `SELECT COALESCE(MAX(position), 0) AS n FROM registrations
       WHERE session_id = ? AND status IN ('waiting', 'offered')`,
    )
    .get(sessionId);
  return row.n + 1;
}

export function canConfirm(db, sessionId, ignoreId = null) {
  const session = db.prepare(`SELECT capacity FROM sessions WHERE id = ?`).get(sessionId);
  if (!session) return false;
  const { confirmed, holds } = sessionStats(db, sessionId);
  const self = ignoreId
    ? db.prepare(`SELECT status FROM registrations WHERE id = ?`).get(ignoreId)
    : null;
  const holdsWithoutSelf =
    self && ACTIVE_HOLD.has(self.status) ? Math.max(0, holds - 1) : holds;
  return confirmed + holdsWithoutSelf < session.capacity;
}
