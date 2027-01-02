-- Who wants a notification on which device. docs/PROFILES.md, "Notifications"
CREATE TABLE pushes (
  -- The same as in devices: what comes out of the key in the cookie.
  device TEXT NOT NULL,
  profile TEXT NOT NULL,
  -- Where the browser's maker takes in what is sent to this device.
  address TEXT NOT NULL,
  -- When the next new week is announced. Null: not wanted.
  week INTEGER,
  -- Whether friends who come online are announced.
  friends INTEGER NOT NULL DEFAULT 0,
  -- Minutes from their clock to the one of the world.
  zone INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (device, profile)
) WITHOUT ROWID;
CREATE INDEX pushes_week ON pushes (week) WHERE week IS NOT NULL;
CREATE INDEX pushes_profile ON pushes (profile);
CREATE INDEX pushes_address ON pushes (address);
-- What a device is to show. Nothing of it is sent along: the device comes and asks.
CREATE TABLE news (
  device TEXT NOT NULL,
  profile TEXT NOT NULL,
  -- week, or friend with the number of their profile in who.
  kind TEXT NOT NULL,
  who TEXT NOT NULL DEFAULT '',
  at INTEGER NOT NULL,
  -- When it was fetched.
  read INTEGER,
  PRIMARY KEY (device, profile, kind, who)
) WITHOUT ROWID;
