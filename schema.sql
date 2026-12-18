CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  age TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT 'Group skills',
  day TEXT,
  start TEXT NOT NULL,
  end TEXT NOT NULL,
  venue TEXT NOT NULL,
  address TEXT NOT NULL,
  capacity INTEGER NOT NULL,
  cents INTEGER,
  policy TEXT NOT NULL DEFAULT '',
  closed INTEGER NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  created TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS registrations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  ref TEXT NOT NULL UNIQUE,
  session_id INTEGER NOT NULL,
  parent TEXT NOT NULL,
  player TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL,
  payment TEXT NOT NULL,
  method TEXT NOT NULL,
  cents INTEGER,
  stripe_session_id TEXT,
  receipt TEXT,
  position INTEGER,
  hold_expires INTEGER,
  notes TEXT NOT NULL DEFAULT '',
  created TEXT NOT NULL,
  FOREIGN KEY (session_id) REFERENCES sessions(id)
);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  body TEXT NOT NULL,
  created TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS registrations_session ON registrations(session_id, status);
CREATE INDEX IF NOT EXISTS registrations_email ON registrations(session_id, email, player);
