CREATE TABLE IF NOT EXISTS review_accounts(uid TEXT PRIMARY KEY,created INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS review_created ON review_accounts(created);
CREATE TABLE IF NOT EXISTS review_dismissals(original TEXT, candidate TEXT, stamp INTEGER, PRIMARY KEY(original,candidate,stamp));