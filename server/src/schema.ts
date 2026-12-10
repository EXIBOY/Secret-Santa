import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const participants = sqliteTable("participants", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Secret assignments: giver -> receiver. Never sent to the client in bulk;
// only the giver's own receiver is returned, one pick at a time.
export const assignments = sqliteTable("assignments", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  giverId: integer("giver_id").notNull(),
  receiverId: integer("receiver_id").notNull(),
  revealedAt: integer("revealed_at", { mode: "timestamp_ms" }),
});

// Each person's own wishlist: what they would like to receive. Only ever
// returned for the person editing their own list, or to the one person who
// picked them, inside their private reveal.
export const wishlistItems = sqliteTable("wishlist_items", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  participantId: integer("participant_id").notNull(),
  text: text("text").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});
