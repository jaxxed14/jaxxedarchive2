-- A score is an exact decimal string with three places. Length then text
-- gives numeric order without floating point or 64-bit integer limits.
CREATE TABLE IF NOT EXISTS rng_players (
  uid TEXT PRIMARY KEY, name TEXT NOT NULL, rolls INTEGER NOT NULL,
  last_at INTEGER NOT NULL, last_value TEXT NOT NULL, best TEXT NOT NULL, low TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS rng_scores (
  id INTEGER PRIMARY KEY, uid TEXT NOT NULL, name TEXT NOT NULL, value TEXT NOT NULL, at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS rng_high ON rng_scores(length(value) DESC, value DESC, id ASC);
CREATE INDEX IF NOT EXISTS rng_low ON rng_scores(length(value), value, id);
CREATE INDEX IF NOT EXISTS rng_latest_high ON rng_players(length(last_value) DESC, last_value DESC, last_at, uid);
CREATE INDEX IF NOT EXISTS rng_latest_low ON rng_players(length(last_value), last_value, last_at, uid);
CREATE INDEX IF NOT EXISTS rng_best_high ON rng_players(length(best) DESC, best DESC, last_at, uid);
CREATE INDEX IF NOT EXISTS rng_best_low ON rng_players(length(low), low, last_at, uid);
CREATE INDEX IF NOT EXISTS rng_recent ON rng_scores(uid, id DESC);
CREATE INDEX IF NOT EXISTS rng_count ON rng_players(rolls DESC, last_at, uid);
-- The auto roll upgrade (server.mjs also creates this table by itself).
CREATE TABLE IF NOT EXISTS rng_auto (uid TEXT PRIMARY KEY, enabled INTEGER NOT NULL, since INTEGER NOT NULL);
CREATE TRIGGER IF NOT EXISTS rng_record AFTER INSERT ON rng_scores
BEGIN
  INSERT INTO rng_players(uid,name,rolls,last_at,last_value,best,low)
  VALUES(NEW.uid,NEW.name,1,NEW.at,NEW.value,NEW.value,NEW.value)
  ON CONFLICT(uid) DO UPDATE SET
    name=NEW.name, rolls=rolls+1, last_at=NEW.at, last_value=NEW.value,
    best=CASE WHEN (length(NEW.value),NEW.value) > (length(best),best) THEN NEW.value ELSE best END,
    low=CASE WHEN (length(NEW.value),NEW.value) < (length(low),low) THEN NEW.value ELSE low END;
END;
