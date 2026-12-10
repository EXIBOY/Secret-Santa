import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { asc, eq } from "drizzle-orm";
import * as schema from "./schema";

export const BUDGET_GBP = 50;

// The family list, exactly as given. No other names are added.
export const FAMILY = ["Excel", "Emeka", "Nonso", "Janet", "Anu"] as const;

async function ensureFamily(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const people = await db
    .select()
    .from(schema.participants)
    .orderBy(asc(schema.participants.id));
  if (people.length > 0) return people;
  await db.insert(schema.participants).values(FAMILY.map((name) => ({ name })));
  return db
    .select()
    .from(schema.participants)
    .orderBy(asc(schema.participants.id));
}

async function ensureDraw(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const existing = await db.select().from(schema.assignments);
  if (existing.length > 0) return;
  const people = await ensureFamily(ctx);
  if (people.length < 3) return;
  // Shuffle everyone into a ring: each person buys for the next person in
  // the ring, so nobody can ever pick themselves and nobody is left out.
  const ring = [...people];
  for (let i = ring.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = ring[i]!;
    ring[i] = ring[j]!;
    ring[j] = a;
  }
  await db.insert(schema.assignments).values(
    ring.map((giver, i) => ({
      giverId: giver.id,
      receiverId: ring[(i + 1) % ring.length]!.id,
    })),
  );
}

const participantOut = z.object({
  id: z.number(),
  name: z.string(),
  hasPicked: z.boolean(),
  wishlistCount: z.number(),
});

async function wishlistCounts(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const wishes = await db.select().from(schema.wishlistItems);
  const counts = new Map<number, number>();
  for (const w of wishes) {
    counts.set(w.participantId, (counts.get(w.participantId) ?? 0) + 1);
  }
  return counts;
}

// The draw opens once every person has added at least one wishlist idea.
// Once anyone has drawn, the draw stays open (a list emptied afterwards
// can't lock people out mid-draw).
async function drawIsOpen(ctx: Ctx) {
  const db = ctx.db<typeof schema>();
  const people = await ensureFamily(ctx);
  const counts = await wishlistCounts(ctx);
  if (people.every((p) => (counts.get(p.id) ?? 0) > 0)) return true;
  const assigns = await db.select().from(schema.assignments);
  return assigns.some((a) => a.revealedAt != null);
}

async function loadMatch(ctx: Ctx, participantId: number) {
  const db = ctx.db<typeof schema>();
  const [mine] = await db
    .select()
    .from(schema.assignments)
    .where(eq(schema.assignments.giverId, participantId));
  if (!mine) throw new Error("That name isn't in the draw.");
  const people = await ensureFamily(ctx);
  const giver = people.find((p) => p.id === mine.giverId);
  const receiver = people.find((p) => p.id === mine.receiverId);
  if (!giver || !receiver) throw new Error("That match could not be found.");
  const wishlist = await db
    .select()
    .from(schema.wishlistItems)
    .where(eq(schema.wishlistItems.participantId, receiver.id))
    .orderBy(asc(schema.wishlistItems.id));
  return {
    assignment: mine,
    giverName: giver.name,
    receiverName: receiver.name,
    receiverWishlist: wishlist.map((w) => w.text),
  };
}

export const Actions = {
  getState: defineAction({
    description:
      "Returns the five family members with who has picked a gift box so far (never who anyone got), how many wishlist ideas each person has added, whether the draw is open yet, plus the £50 budget.",
    request: z.object({}),
    response: z.object({
      participants: z.array(participantOut),
      pickedCount: z.number(),
      wishlistsIn: z.number(),
      drawOpen: z.boolean(),
      budgetGbp: z.number(),
    }),
    async handler(ctx) {
      await ensureDraw(ctx);
      const db = ctx.db<typeof schema>();
      const people = await ensureFamily(ctx);
      const assigns = await db.select().from(schema.assignments);
      const picked = new Set(
        assigns.filter((a) => a.revealedAt != null).map((a) => a.giverId),
      );
      const counts = await wishlistCounts(ctx);
      const wishlistsIn = people.filter(
        (p) => (counts.get(p.id) ?? 0) > 0,
      ).length;
      return {
        participants: people.map((p) => ({
          id: p.id,
          name: p.name,
          hasPicked: picked.has(p.id),
          wishlistCount: counts.get(p.id) ?? 0,
        })),
        pickedCount: picked.size,
        wishlistsIn,
        drawOpen: await drawIsOpen(ctx),
        budgetGbp: BUDGET_GBP,
      };
    },
  }),

  pick: defineAction({
    description:
      "Makes the one and only draw for one person: opens the gift box and reveals, to them only, who they are buying for — together with that person's wishlist. Refused until everyone's wishlist is in, and refused forever once that person has drawn.",
    request: z.object({ participantId: z.number().int().positive() }),
    response: z.object({
      giverName: z.string(),
      receiverName: z.string(),
      receiverWishlist: z.array(z.string()),
    }),
    async handler(ctx, args) {
      await ensureDraw(ctx);
      const match = await loadMatch(ctx, args.participantId);
      if (match.assignment.revealedAt != null) {
        throw new Error(
          "You've already made your one draw — it can't be drawn again or changed.",
        );
      }
      if (!(await drawIsOpen(ctx))) {
        throw new Error(
          "The draw isn't open yet — everyone needs to add their wishlist first.",
        );
      }
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.assignments)
        .set({ revealedAt: new Date() })
        .where(eq(schema.assignments.id, match.assignment.id));
      ctx.invalidateQueries();
      return {
        giverName: match.giverName,
        receiverName: match.receiverName,
        receiverWishlist: match.receiverWishlist,
      };
    },
  }),

  viewMatch: defineAction({
    description:
      "Shows a person who has already made their one draw the match they locked in, together with that person's wishlist. Never changes or redraws the match.",
    request: z.object({ participantId: z.number().int().positive() }),
    response: z.object({
      giverName: z.string(),
      receiverName: z.string(),
      receiverWishlist: z.array(z.string()),
    }),
    async handler(ctx, args) {
      await ensureDraw(ctx);
      const match = await loadMatch(ctx, args.participantId);
      if (match.assignment.revealedAt == null) {
        throw new Error("You haven't made your draw yet.");
      }
      return {
        giverName: match.giverName,
        receiverName: match.receiverName,
        receiverWishlist: match.receiverWishlist,
      };
    },
  }),

  getWishlist: defineAction({
    description:
      "Returns one person's own wishlist items, for that person to view and edit their own list.",
    request: z.object({ participantId: z.number().int().positive() }),
    response: z.object({
      items: z.array(z.object({ id: z.number(), text: z.string() })),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.wishlistItems)
        .where(eq(schema.wishlistItems.participantId, args.participantId))
        .orderBy(asc(schema.wishlistItems.id));
      return { items: rows.map((r) => ({ id: r.id, text: r.text })) };
    },
  }),

  addWishlistItem: defineAction({
    description: "Adds one gift idea to a person's own wishlist.",
    request: z.object({
      participantId: z.number().int().positive(),
      text: z.string().trim().min(1).max(120),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const people = await ensureFamily(ctx);
      if (!people.some((p) => p.id === args.participantId)) {
        throw new Error("That name isn't in the draw.");
      }
      const existing = await db
        .select()
        .from(schema.wishlistItems)
        .where(eq(schema.wishlistItems.participantId, args.participantId));
      if (existing.length >= 10) {
        throw new Error("That's plenty — a wishlist can hold up to 10 ideas.");
      }
      const [inserted] = await db
        .insert(schema.wishlistItems)
        .values({ participantId: args.participantId, text: args.text })
        .returning();
      if (!inserted) throw new Error("Could not add that idea.");
      ctx.invalidateQueries();
      return { id: inserted.id };
    },
  }),

  removeWishlistItem: defineAction({
    description: "Removes one gift idea from a person's own wishlist.",
    request: z.object({
      participantId: z.number().int().positive(),
      itemId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const [item] = await db
        .select()
        .from(schema.wishlistItems)
        .where(eq(schema.wishlistItems.id, args.itemId));
      if (!item || item.participantId !== args.participantId) {
        throw new Error("That idea isn't on your list.");
      }
      await db.delete(schema.wishlistItems).where(eq(schema.wishlistItems.id, args.itemId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  // There is deliberately no reset: the draw is one-time and final. Once a
  // person has drawn, their match can never be redrawn or reshuffled.
} satisfies ActionsModule;
