-- Who knows whom. Two friends are two rows, one for each side. docs/PROFILES.md, "Friends"
CREATE TABLE friends (
  profile TEXT NOT NULL,
  other TEXT NOT NULL,
  -- asked: has asked the other one. quiet: the same, but that one does not want to hear of it, and nobody is told. friends. blocked.
  state TEXT NOT NULL,
  -- Whether they want to know when the other one comes online.
  bell INTEGER NOT NULL DEFAULT 1,
  at INTEGER NOT NULL,
  PRIMARY KEY (profile, other)
) WITHOUT ROWID;
CREATE INDEX friends_other ON friends (other, state);
