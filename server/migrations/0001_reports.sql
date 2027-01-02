-- What people wrote with the red flag. `npm run reports` fetches them, `npm run reports -- --done 12 13` takes them away. docs/REPORTS.md
CREATE TABLE reports (
  number INTEGER PRIMARY KEY AUTOINCREMENT,
  -- Made by the device, so that the same report twice is one.
  id TEXT NOT NULL UNIQUE,
  -- The day it came in, in whole days since 1970.
  day INTEGER NOT NULL,
  -- Who it came from: only good for counting how many they sent, and no address.
  sender TEXT NOT NULL,
  username TEXT,
  kind TEXT NOT NULL,
  words TEXT NOT NULL,
  about TEXT NOT NULL,
  moment TEXT,
  picture TEXT
);
CREATE INDEX reports_day ON reports (day, sender);
