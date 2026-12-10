-- The Ekwenuya Family Draw Secret Santa — D1 schema.
-- Run once against a fresh database. Safe to re-run: tables are
-- IF NOT EXISTS. The five family members are seeded by the Worker
-- itself (ensureFamily) on first use, so no seed rows here.

CREATE TABLE IF NOT EXISTS participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  in_draw INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL
);

-- Migration 0004 (artifact drizzle/0004_anu_not_in_draw.sql) for
-- databases created before the column existed:
--   ALTER TABLE participants ADD COLUMN in_draw INTEGER NOT NULL DEFAULT 1;
--   UPDATE participants SET in_draw = 0 WHERE name = 'Anu';
-- The Worker also runs this migration itself on first use.

CREATE TABLE IF NOT EXISTS assignments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  giver_id INTEGER NOT NULL,
  receiver_id INTEGER NOT NULL,
  revealed_at INTEGER
);

CREATE TABLE IF NOT EXISTS wishlist_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  participant_id INTEGER NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
