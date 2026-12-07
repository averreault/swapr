-- Supabase setup for the Swapr app. Run in the Supabase SQL editor, in order:
--   1. data/catalog.sql   (creates brands, fragrances, users, collection and loads the team data)
--   2. this file          (adds user ratings, swipes and trades so the app can save)
-- Safe to re-run: every statement checks whether its change already exists.
--
-- The app reaches these tables only through its Next.js API routes, using the
-- service role key on the server. Row Level Security is turned on with no
-- policies, so the public anon key can't read or write anything directly.

-- 1. Collection: owner rating (drives the Preference score), checks, new ids.
ALTER TABLE collection ADD COLUMN IF NOT EXISTS user_rating SMALLINT;
DO $$ BEGIN
  ALTER TABLE collection ADD CONSTRAINT collection_user_rating_chk CHECK (user_rating BETWEEN 1 AND 5);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE collection ADD CONSTRAINT collection_trade_status_chk CHECK (trade_status IN ('want','open','not_available'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE collection ADD CONSTRAINT collection_fill_chk CHECK (fill_level BETWEEN 0 AND 100);
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Bottles added in the app get the next id.
CREATE SEQUENCE IF NOT EXISTS collection_bottle_id_seq OWNED BY collection.bottle_id;
SELECT setval('collection_bottle_id_seq', GREATEST((SELECT COALESCE(MAX(bottle_id), 0) FROM collection), 1));
ALTER TABLE collection ALTER COLUMN bottle_id SET DEFAULT nextval('collection_bottle_id_seq');
CREATE INDEX IF NOT EXISTS collection_user_idx ON collection(user_id);

-- 2. Swipes: one decision per user per proposal (a pair of bottles).
-- mode / compatibility / mutual_score record what the user was shown, so
-- accepted vs. rejected trades can tune the matching weights later.
CREATE TABLE IF NOT EXISTS swipes (
  user_id        INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  proposal_key   TEXT NOT NULL,                 -- sorted pair of bottle_ids, "12~40"
  decision       TEXT NOT NULL CHECK (decision IN ('yes','no')),
  decided_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
  mode           TEXT CHECK (mode IN ('familiar','balanced','discovery')),
  compatibility  NUMERIC,                       -- Trade Compatibility Score for this user, 0..1
  mutual_score   NUMERIC,                       -- two-sided ranking score, 0..1
  simulated      BOOLEAN NOT NULL DEFAULT false, -- demo counterpart, not a real person
  proposal       JSONB,                         -- snapshot of the proposal (kept for "yes")
  PRIMARY KEY (user_id, proposal_key)
);
CREATE INDEX IF NOT EXISTS swipes_proposal_idx ON swipes(proposal_key);

-- 3. Trades: the lifecycle in packages/core/src/trade.ts.
CREATE TABLE IF NOT EXISTS trades (
  trade_id      TEXT PRIMARY KEY,
  party_a       INTEGER NOT NULL REFERENCES users(user_id),
  party_b       INTEGER NOT NULL REFERENCES users(user_id),
  bottle_a      INTEGER REFERENCES collection(bottle_id) ON DELETE SET NULL,
  bottle_b      INTEGER REFERENCES collection(bottle_id) ON DELETE SET NULL,
  proposal_key  TEXT NOT NULL,
  state         TEXT NOT NULL CHECK (state IN ('matched','negotiating','agreed','awaiting-inbound','inspecting',
                                               'settling','completed','disputed','no-deal','cancelled')),
  cash_a_to_b   NUMERIC(10,2) NOT NULL DEFAULT 0,  -- current offer; negative = B pays A
  mode          TEXT,
  data          JSONB NOT NULL,                    -- full trade: offer, inspections, history
  proposal      JSONB NOT NULL,                    -- the proposal as both users saw it
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS trades_party_a_idx ON trades(party_a);
CREATE INDEX IF NOT EXISTS trades_party_b_idx ON trades(party_b);
-- Key of the like that opened the trade (the proposal's own key changes if a bottle is swapped).
ALTER TABLE trades ADD COLUMN IF NOT EXISTS origin_key TEXT;

-- 4. Trade Success Probability: of the proposals people decided on, how many
-- did both sides accept, and how many completed? Per mode.
CREATE OR REPLACE VIEW trade_success AS
WITH decided AS (
  SELECT DISTINCT proposal_key, mode FROM swipes WHERE NOT simulated
)
SELECT d.mode,
       COUNT(*)                                                     AS decided,
       COUNT(t.trade_id)                                            AS matched,
       COUNT(t.trade_id) FILTER (WHERE t.state = 'completed')       AS completed,
       ROUND(COUNT(t.trade_id)::NUMERIC / NULLIF(COUNT(*), 0), 3)   AS success_rate
FROM decided d
LEFT JOIN trades t ON t.proposal_key = d.proposal_key
GROUP BY d.mode;

-- 4b. Team review queue: listings a seller's photo scan couldn't verify on
-- its own (apps/web/app/api/reviews). Shared by both categories. item_id is a
-- collection.bottle_id or a cellar.cellar_id, so it has no foreign key.
CREATE TABLE IF NOT EXISTS bottle_reviews (
  review_id   TEXT PRIMARY KEY,
  category    TEXT NOT NULL CHECK (category IN ('fragrance','wine')),
  item_id     TEXT NOT NULL,
  owner_id    INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  data        JSONB NOT NULL,                   -- listing, reasons, photo check, notes
  photos      JSONB NOT NULL DEFAULT '[]',      -- base64 JPEGs, scaled down
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS bottle_reviews_queue_idx ON bottle_reviews(category, status, created_at);

-- 4c. Photo checks, written by /api/vision itself (never by the browser), so
-- the other side of a trade and the hub see the same verification as the
-- seller. item_id is set when the check is attached to a bottle.
CREATE TABLE IF NOT EXISTS photo_checks (
  check_id    TEXT PRIMARY KEY,
  category    TEXT NOT NULL CHECK (category IN ('fragrance','wine')),
  stage       TEXT NOT NULL CHECK (stage IN ('listing','hub')),
  mode        TEXT NOT NULL CHECK (mode IN ('identify','inspect')),
  item_id     TEXT,
  owner_id    INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
  data        JSONB NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS photo_checks_item_idx ON photo_checks(category, item_id, created_at);

-- 4d. Requests for items missing from the catalog (apps/web/app/api/item-requests).
CREATE TABLE IF NOT EXISTS item_requests (
  request_id  TEXT PRIMARY KEY,
  category    TEXT NOT NULL CHECK (category IN ('fragrance','wine')),
  user_id     INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  status      TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','added','declined')),
  data        JSONB NOT NULL,                   -- brand, name, detail, size, note
  photos      JSONB NOT NULL DEFAULT '[]',      -- base64 JPEGs, scaled down
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  decided_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS item_requests_queue_idx ON item_requests(category, status, created_at);

-- 5. Lock the tables to the server (service role bypasses RLS).
ALTER TABLE brands     ENABLE ROW LEVEL SECURITY;
ALTER TABLE fragrances ENABLE ROW LEVEL SECURITY;
ALTER TABLE users      ENABLE ROW LEVEL SECURITY;
ALTER TABLE collection ENABLE ROW LEVEL SECURITY;
ALTER TABLE swipes     ENABLE ROW LEVEL SECURITY;
ALTER TABLE trades     ENABLE ROW LEVEL SECURITY;
ALTER TABLE bottle_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE photo_checks   ENABLE ROW LEVEL SECURITY;
ALTER TABLE item_requests  ENABLE ROW LEVEL SECURITY;
