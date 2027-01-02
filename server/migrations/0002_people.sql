-- Who the profiles belong to. What somebody owns is not here but in the profile's own Durable Object. docs/PROFILES.md
CREATE TABLE people (
  -- The long random number of the profile. Nobody else is ever told.
  profile TEXT PRIMARY KEY,
  username TEXT UNIQUE,
  -- Never the passcode itself: what comes out of it together with this salt and a secret of the server.
  salt TEXT,
  passcode TEXT,
  -- Encrypted with the same secret, because it has to be shown again.
  recovery TEXT,
  always_ask INTEGER NOT NULL DEFAULT 0,
  -- Whether the number and secret from before A 1.0 still open it. Not after a new passcode.
  old_key INTEGER NOT NULL DEFAULT 0,
  -- How they look to others, and the settings they have, both as JSON.
  face TEXT,
  settings TEXT,
  made INTEGER NOT NULL
) WITHOUT ROWID;
-- Which devices are signed in. The key is in a cookie there, and here is only what comes out of it.
CREATE TABLE devices (
  key TEXT NOT NULL,
  profile TEXT NOT NULL,
  at INTEGER NOT NULL,
  -- The last day it was seen, in whole days since 1970.
  seen INTEGER NOT NULL,
  PRIMARY KEY (key, profile)
) WITHOUT ROWID;
CREATE INDEX devices_profile ON devices (profile);
-- Wrong passcodes and codes, by username and by address. Of an address only what comes out of it is kept.
CREATE TABLE tries (
  what TEXT PRIMARY KEY,
  wrong INTEGER NOT NULL,
  locks INTEGER NOT NULL,
  until INTEGER NOT NULL,
  at INTEGER NOT NULL
) WITHOUT ROWID;
-- Codes from `npm run reset-passcode`, good once and for a day.
CREATE TABLE resets (
  username TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  until INTEGER NOT NULL
) WITHOUT ROWID;
