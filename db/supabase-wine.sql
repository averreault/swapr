-- Supabase setup for wine swapr. Run in the Supabase SQL editor, in order:
--   1. data/catalog.sql       (fragrance tables + the shared users table)
--   2. db/supabase.sql        (fragrance swipes and trades)
--   3. data/wine/catalog.sql  (wineries, wines, cellar)
--   4. this file              (wine swipes and trades so the app can save)
-- Safe to re-run. Same design as db/supabase.sql, on the wine tables:
-- the app picks them from the x-swapr-category header (apps/web/lib/db-schema.ts).

-- Cellar lines added in the app get the next id.
CREATE SEQUENCE IF NOT EXISTS cellar_cellar_id_seq OWNED BY cellar.cellar_id;
SELECT setval('cellar_cellar_id_seq', GREATEST((SELECT COALESCE(MAX(cellar_id), 0) FROM cellar), 1));
ALTER TABLE cellar ALTER COLUMN cellar_id SET DEFAULT nextval('cellar_cellar_id_seq');
CREATE INDEX IF NOT EXISTS cellar_user_idx ON cellar(user_id);

CREATE TABLE IF NOT EXISTS wine_swipes (
  user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  proposal_key   TEXT NOT NULL,                 -- sorted pair of cellar_ids, "12~40"
  decision       TEXT NOT NULL CHECK (decision IN ('yes','no')),
  decided_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  mode           TEXT CHECK (mode IN ('familiar','balanced','discovery')),
  compatibility  NUMERIC,
  mutual_score   NUMERIC,
  simulated      BOOLEAN NOT NULL DEFAULT false,
  proposal       JSONB,
  PRIMARY KEY (user_id, proposal_key)
);
CREATE INDEX IF NOT EXISTS wine_swipes_proposal_idx ON wine_swipes(proposal_key);

-- bottle_a / bottle_b keep the fragrance column names so the API code is shared;
-- here they hold cellar_ids (a lot of one or more bottles).
CREATE TABLE IF NOT EXISTS wine_trades (
  trade_id      TEXT PRIMARY KEY,
  party_a       INTEGER NOT NULL REFERENCES users(user_id),
  party_b       INTEGER NOT NULL REFERENCES users(user_id),
  bottle_a      INTEGER REFERENCES cellar(cellar_id) ON DELETE SET NULL,
  bottle_b      INTEGER REFERENCES cellar(cellar_id) ON DELETE SET NULL,
  proposal_key  TEXT NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('matched','negotiating','agreed','awaiting-inbound','inspecting',
                                               'settling','completed','disputed','no-deal','cancelled')),
  cash_a_to_b   NUMERIC(10,2) NOT NULL DEFAULT 0,
  mode          TEXT,
  data          JSONB NOT NULL,
  proposal      JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS wine_trades_party_a_idx ON wine_trades(party_a);
CREATE INDEX IF NOT EXISTS wine_trades_party_b_idx ON wine_trades(party_b);
-- Key of the like that opened the trade (the proposal's own key changes if a bottle is swapped).
ALTER TABLE wine_trades ADD COLUMN IF NOT EXISTS origin_key TEXT;

ALTER TABLE wineries    ENABLE ROW LEVEL SECURITY;
ALTER TABLE wines       ENABLE ROW LEVEL SECURITY;
ALTER TABLE cellar      ENABLE ROW LEVEL SECURITY;
ALTER TABLE wine_swipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE wine_trades ENABLE ROW LEVEL SECURITY;
