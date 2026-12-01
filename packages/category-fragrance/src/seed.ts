/**
 * Demo seed. The catalog (brands, fragrances) comes from the team's
 * data/*.csv via the generated module. Users and collections are demo
 * personas, since the CSVs don't include any.
 */
import { brands, fragrances } from "./generated/catalog";
import type { CollectionRow, TradeStatus, UserRow } from "./rows";

export { brands, fragrances };

export const users: UserRow[] = [
  ["u-avery", "Avery", "Boston, MA"],
  ["u-jordan", "Jordan", "Miami, FL"],
  ["u-sam", "Sam", "Chicago, IL"],
  ["u-riley", "Riley", "Brooklyn, NY"],
  ["u-morgan", "Morgan", "Austin, TX"],
  ["u-casey", "Casey", "Seattle, WA"],
  ["u-taylor", "Taylor", "Los Angeles, CA"],
  ["u-drew", "Drew", "Denver, CO"],
].map(([user_id, user_name, user_city]) => ({
  user_id: user_id!,
  user_name: user_name!,
  email: `${user_id}@example.com`,
  user_city: user_city!,
  user_address: "(demo)",
}));

/** Personas chosen so trades have a story: Avery owns only cold-weather scents. */
const PERSONA_TAGLINE: Record<string, string> = {
  "u-avery": "Sweet & spicy, all winter",
  "u-jordan": "Beach-day freshies",
  "u-sam": "Gourmand florals",
  "u-riley": "Niche woods & smoke",
  "u-morgan": "Blue freshies & Aventus types",
  "u-casey": "Classic florals",
  "u-taylor": "Hype niche & loud",
  "u-drew": "Budget & indie explorer",
};
export const personaTagline = (userId: string) => PERSONA_TAGLINE[userId] ?? "";

// [fragrance_id, bottle ml, fill %, trade_status, user_rating 1-5, user_valuation?]
type C = [fragranceId: string, size: number, fill: number, status: TradeStatus, rating: number, valuation?: number];

const COLLECTIONS: Record<string, C[]> = {
  "u-avery": [
    ["42", 90, 85, "want", 3], //   Spicebomb Extreme
    ["2", 60, 60, "not_available", 5], // Sauvage Elixir
    ["3", 100, 55, "not_available", 5], // Dior Homme Intense
    ["24", 100, 70, "open", 4], //  Khamrah
    ["41", 90, 90, "want", 2, 70], // Spicebomb
    ["32", 100, 75, "open", 4], //  Uomo Born in Roma Intense
  ],
  "u-jordan": [
    ["50", 100, 80, "want", 2], //  Nautica Voyage
    ["51", 100, 90, "want", 2, 30], // Nautica Blue
    ["5", 125, 65, "open", 4], //   L'Eau d'Issey Pour Homme
    ["22", 100, 50, "not_available", 5], // Silver Mountain Water
    ["37", 100, 70, "open", 4], //  Allure Homme Sport
    ["53", 100, 85, "want", 3], //  Ocean Noir
    ["19", 50, 60, "not_available", 5], // Bergamote 22
  ],
  "u-sam": [
    ["15", 90, 75, "want", 2], //   Black Opium
    ["44", 80, 85, "open", 3], //   Good Girl
    ["59", 100, 40, "not_available", 5], // Cloud
    ["26", 100, 70, "not_available", 4], // Yara
    ["60", 100, 90, "want", 2], //  Thank U, Next
    ["47", 80, 85, "want", 3], //   Red Temptation
    ["33", 100, 80, "open", 4, 110], // Donna Born in Roma
  ],
  "u-riley": [
    ["16", 100, 80, "want", 3, 230], // Santal 33
    ["67", 50, 60, "not_available", 5], // CDG Black
    ["68", 50, 70, "not_available", 5], // Avignon
    ["66", 50, 75, "open", 4], //   Wonderwood
    ["62", 100, 85, "open", 4], //  Interlude Man
    ["65", 100, 90, "want", 3], //  Guidance
    ["17", 50, 80, "want", 2], //   Another 13
  ],
  "u-morgan": [
    ["1", 100, 70, "want", 2], //   Sauvage
    ["34", 100, 60, "open", 3], //  Bleu de Chanel
    ["20", 100, 55, "open", 4, 300], // Aventus
    ["8", 100, 85, "want", 2], //   Eros
    ["9", 100, 90, "want", 3], //   Dylan Blue
    ["12", 100, 80, "want", 3], //  Y
    ["21", 100, 60, "not_available", 5], // Green Irish Tweed
  ],
  "u-casey": [
    ["36", 100, 70, "want", 3], //  No 5
    ["35", 100, 55, "open", 4], //  Coco Mademoiselle
    ["4", 100, 60, "not_available", 5], // J'adore
    ["18", 50, 75, "open", 4], //   Rose 31
    ["43", 100, 85, "want", 2], //  Flowerbomb
    ["39", 100, 80, "want", 3], //  Her
    ["14", 90, 80, "open", 3], //   Libre
    ["10", 90, 85, "want", 2], //   Bright Crystal
  ],
  "u-taylor": [
    ["27", 70, 70, "want", 3, 210], // Baccarat Rouge 540
    ["29", 70, 60, "not_available", 5], // Oud Satin Mood
    ["25", 100, 80, "want", 3], //  Asad
    ["30", 70, 75, "open", 3], //   Aqua Universalis
    ["56", 80, 80, "open", 4], //   Merakai Absolute
    ["54", 100, 85, "want", 3], //  Citizen Jack Parfum
    ["63", 100, 70, "open", 4], //  Reflection Man
    ["28", 70, 85, "want", 3], //   Grand Soir
    ["61", 100, 90, "want", 2], //  Ari
    ["7", 100, 80, "open", 3], //   L'Eau Majeure d'Issey
    ["57", 80, 85, "open", 4], //   Merakai Devotion
    ["64", 100, 70, "open", 4], //  Jubilation XXV
    ["13", 100, 80, "want", 3], //  La Nuit de L'Homme
  ],
  "u-drew": [
    ["48", 100, 80, "want", 3], //  Vibrant Leather
    ["49", 90, 85, "open", 3], //   Gardenia
    ["46", 100, 70, "want", 2], //  212 VIP Men
    ["38", 100, 75, "open", 4], //  Hero
    ["45", 100, 80, "open", 3], //  Bad Boy
    ["52", 100, 90, "want", 2], //  Nautica Classic
    ["58", 80, 80, "open", 4], //   Luminous Coral
    ["31", 100, 70, "open", 4], //  Uomo Born in Roma
    ["40", 100, 85, "want", 3], //  Goddess
  ],
};

export const collection: CollectionRow[] = Object.entries(COLLECTIONS).flatMap(([userId, rows]) =>
  rows.map(([fragrance_id, bottle_size, fill_level, trade_status, rating, valuation], i) => ({
    bottle_id: `${userId}-b${i + 1}`,
    user_id: userId,
    fragrance_id,
    bottle_size,
    fill_level,
    user_valuation: valuation ?? null,
    trade_status,
    user_rating: rating,
  })),
);
