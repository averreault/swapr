-- QZips v1 schema (Postgres), as designed by the team.
-- brands/fragrances match data/catalog.sql (which also loads the sample rows).
-- Lines marked "PROPOSED" are suggestions from building the demo; see docs/data-model.md.

CREATE TABLE brands (
  brand_id        INTEGER PRIMARY KEY,
  brand_name      TEXT NOT NULL,
  country_origin  TEXT,
  brand_tier      TEXT NOT NULL CHECK (brand_tier IN ('designer','niche','indie','celebrity','clone')),
  brand_domain    TEXT,
  trust_score     NUMERIC CHECK (trust_score BETWEEN 0 AND 100)
);

CREATE TABLE fragrances (
  fragrance_id    INTEGER PRIMARY KEY,
  fragrance_name  TEXT NOT NULL,
  brand_id        INTEGER NOT NULL REFERENCES brands(brand_id),
  concentration   TEXT NOT NULL CHECK (concentration IN ('EDT','EDP','Parfum','Extrait')),
  gender_target   TEXT NOT NULL CHECK (gender_target IN ('men','women','unisex')),
  retail_value    NUMERIC(10,2) NOT NULL,
  retail_size_ml  SMALLINT NOT NULL DEFAULT 100,          -- PROPOSED: retail_value needs a size
  season_winter   SMALLINT CHECK (season_winter BETWEEN 0 AND 100),
  season_spring   SMALLINT CHECK (season_spring BETWEEN 0 AND 100),
  season_summer   SMALLINT CHECK (season_summer BETWEEN 0 AND 100),
  season_fall     SMALLINT CHECK (season_fall   BETWEEN 0 AND 100),
  top_notes       TEXT,      -- comma-separated, lower-case, from the controlled note vocabulary
  middle_notes    TEXT,
  base_notes      TEXT,
  rating          NUMERIC(3,2) CHECK (rating BETWEEN 0 AND 5),
  rating_count    INTEGER NOT NULL DEFAULT 0,
  description     TEXT
);

CREATE TABLE users (
  user_id       TEXT PRIMARY KEY,
  user_name     TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  user_city     TEXT,
  user_address  TEXT            -- consider moving to a separate, access-restricted table
);

CREATE TABLE collection (
  bottle_id       TEXT PRIMARY KEY,
  user_id         TEXT NOT NULL REFERENCES users(user_id),
  fragrance_id    INTEGER NOT NULL REFERENCES fragrances(fragrance_id),
  bottle_size     SMALLINT NOT NULL,                       -- ml
  fill_level      SMALLINT NOT NULL CHECK (fill_level BETWEEN 0 AND 100),
  user_valuation  NUMERIC(10,2),
  trade_status    TEXT NOT NULL CHECK (trade_status IN ('want','open','not_available')),
  user_rating     SMALLINT CHECK (user_rating BETWEEN 1 AND 5)  -- "love it" 1-5, drives the Preference score
);
CREATE INDEX collection_user_idx ON collection(user_id);
CREATE INDEX collection_tradeable_idx ON collection(trade_status) WHERE trade_status <> 'not_available';

-- PROPOSED: resale history for valuation (module 2). The demo synthesizes these.
CREATE TABLE price_comps (
  comp_id        BIGSERIAL PRIMARY KEY,
  fragrance_id   INTEGER NOT NULL REFERENCES fragrances(fragrance_id),
  price_per_ml   NUMERIC(10,2) NOT NULL,
  fill_level     SMALLINT,
  observed_at    TIMESTAMPTZ NOT NULL,
  source         TEXT NOT NULL
);

-- Swipes (module 4) and trades (modules 5-9). The deployed versions, with the
-- integer ids that data/catalog.sql uses, are in db/supabase.sql.
CREATE TABLE swipes (
  user_id       TEXT NOT NULL REFERENCES users(user_id),
  proposal_key  TEXT NOT NULL,     -- sorted pair of bottle_ids
  decision      TEXT NOT NULL CHECK (decision IN ('yes','no')),
  decided_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  mode          TEXT,             -- familiar / balanced / discovery
  compatibility NUMERIC,          -- Trade Compatibility Score shown, 0..1
  mutual_score  NUMERIC,
  simulated     BOOLEAN NOT NULL DEFAULT false,
  proposal      JSONB,
  PRIMARY KEY (user_id, proposal_key)
);

CREATE TABLE trades (
  trade_id     TEXT PRIMARY KEY,
  party_a      TEXT NOT NULL REFERENCES users(user_id),
  party_b      TEXT NOT NULL REFERENCES users(user_id),
  bottle_a     TEXT NOT NULL REFERENCES collection(bottle_id),
  bottle_b     TEXT NOT NULL REFERENCES collection(bottle_id),
  state        TEXT NOT NULL,       -- see packages/core/src/trade.ts
  cash_a_to_b  NUMERIC(10,2) NOT NULL DEFAULT 0,
  proposal_key TEXT NOT NULL,
  mode         TEXT,
  data         JSONB NOT NULL,      -- offer, inspections, history
  proposal     JSONB NOT NULL,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
