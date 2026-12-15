CREATE TABLE IF NOT EXISTS school(id int PRIMARY KEY CHECK(id=1), revision integer NOT NULL, state jsonb NOT NULL, mode text NOT NULL);
CREATE TABLE IF NOT EXISTS account(id text PRIMARY KEY, email text UNIQUE NOT NULL, digest text NOT NULL, temporary boolean NOT NULL);
CREATE TABLE IF NOT EXISTS sessions(token text PRIMARY KEY, uid text REFERENCES account(id), expires bigint NOT NULL);
CREATE TABLE IF NOT EXISTS receipt(uid text REFERENCES account(id), request text, fingerprint text NOT NULL, PRIMARY KEY(uid,request));
CREATE TABLE IF NOT EXISTS history(seq bigserial PRIMARY KEY, at timestamptz DEFAULT now(), actor text, action text, reason text, changes jsonb);
CREATE TABLE IF NOT EXISTS ledger(id text PRIMARY KEY, lesson text NOT NULL, student text NOT NULL, package text NOT NULL, units integer NOT NULL CHECK(units IN (-1,1)), reversal text UNIQUE REFERENCES ledger(id), at timestamptz DEFAULT now(), CHECK((units=-1)=(reversal IS NOT NULL)));
CREATE UNIQUE INDEX IF NOT EXISTS one_reversal ON ledger(reversal) WHERE reversal IS NOT NULL;
