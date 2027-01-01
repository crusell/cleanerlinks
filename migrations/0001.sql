CREATE TABLE users(id INTEGER PRIMARY KEY, issuer TEXT, subject TEXT, name TEXT, role TEXT DEFAULT 'pending' CHECK(role IN ('pending','member','admin','blocked')), UNIQUE(issuer,subject));
CREATE TABLE sessions(hash TEXT PRIMARY KEY, uid INTEGER REFERENCES users, expires INTEGER, kind TEXT DEFAULT 'session');
CREATE INDEX session_expiry ON sessions(expires);
CREATE TABLE flows(state TEXT PRIMARY KEY, verifier TEXT, nonce TEXT, provider TEXT, expires INTEGER);
CREATE TABLE links(id INTEGER PRIMARY KEY AUTOINCREMENT, uid INTEGER REFERENCES users, domain TEXT NOT NULL, slug TEXT NOT NULL, url TEXT NOT NULL, description TEXT, expires INTEGER, password TEXT, active INTEGER DEFAULT 1, created INTEGER, UNIQUE(domain,slug));
CREATE INDEX owned ON links(uid,id);
