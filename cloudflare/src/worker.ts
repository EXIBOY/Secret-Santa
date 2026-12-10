/* The Ekwenuya Family Draw Secret Santa — Cloudflare Worker.
 *
 * Replaces the Hatch-space server (server/src/actions.ts) with plain
 * Cloudflare primitives, keeping the same behaviour and the same
 * action names the front end calls:
 *   - D1 (SQLite) for participants, assignments and wishlist items
 *   - Static assets (the built site) served by the Workers
 *     Static Assets binding
 *
 * Rules, exactly as the family set them:
 *   - Wishlist first: the draw stays locked until the four people IN
 *     THE DRAW (Excel, Emeka, Nonso, Janet) have added at least one
 *     gift idea. Anu's list never holds the draw up.
 *   - Anu is NOT part of the draw: he never draws a name and nobody
 *     draws him. His name stays on the site, he can still add gift
 *     ideas, and everyone gets him a gift instead.
 *   - One draw only per person, locked in server-side: once a
 *     person has drawn, their match can never be redrawn or
 *     reshuffled, even after refreshing. There is deliberately no
 *     reset action.
 *   - Only the giver ever sees their own match, together with
 *     that person's wishlist. No bulk assignment list is ever
 *     sent to the client.
 *   - Gift budget: £50 max.
 */

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
}

export const BUDGET_GBP = 50;

// The family list, exactly as given. No other names are added.
export const FAMILY = ["Excel", "Emeka", "Nonso", "Janet", "Anu"] as const;

// Anu stays on the site and in the celebration, but he is NOT part of
// the draw: he never draws a name and nobody draws him. Instead,
// everyone buys Anu a gift. Only the other four are in the draw.
export const NOT_IN_DRAW = "Anu";

function inDrawOf(p: Row): boolean {
  // The in_draw column exists on fresh databases; on the live database
  // it was added by migration (0004_anu_not_in_draw). If the column is
  // absent, fall back to the name rule so the behaviour is identical.
  if (typeof p.in_draw === "number") return p.in_draw !== 0;
  return str(p.name) !== NOT_IN_DRAW;
}

type Row = Record<string, unknown>;

function num(v: unknown, d = 0): number {
  return typeof v === "number" ? v : d;
}
function str(v: unknown, d = ""): string {
  return typeof v === "string" ? v : d;
}
function err(message: string): Error {
  return new Error(message);
}

async function ensureFamily(db: D1Database) {
  // Migration 0004: add the in_draw column if the database predates it.
  // (Fails harmlessly if the column already exists.)
  try {
    await db.prepare("ALTER TABLE participants ADD COLUMN in_draw INTEGER NOT NULL DEFAULT 1").run();
  } catch {
    // Column already exists.
  }
  try {
    await db.prepare("UPDATE participants SET in_draw = 0 WHERE name = ?").bind(NOT_IN_DRAW).run();
  } catch {
    // Column missing — inDrawOf falls back to the name rule.
  }
  const people = (await db.prepare("SELECT * FROM participants ORDER BY id ASC").all()).results as Row[];
  if (people.length > 0) return people;
  for (const name of FAMILY) {
    await db.prepare("INSERT INTO participants (name, in_draw, created_at) VALUES (?, ?, ?)").bind(name, name === NOT_IN_DRAW ? 0 : 1, Date.now()).run();
  }
  return (await db.prepare("SELECT * FROM participants ORDER BY id ASC").all()).results as Row[];
}

async function ensureDraw(db: D1Database) {
  const people = await ensureFamily(db);
  const drawPeople = people.filter(inDrawOf);
  const existing = (await db.prepare("SELECT * FROM assignments").all()).results as Row[];
  if (existing.length > 0) {
    const drawIds = new Set(drawPeople.map((p) => num(p.id)));
    const matchesDraw =
      existing.length === drawPeople.length &&
      existing.every((a) => drawIds.has(num(a.giver_id)) && drawIds.has(num(a.receiver_id)));
    if (matchesDraw) return;
    // Stale assignments (e.g. built when Anu was still in the draw).
    // They can only be rebuilt before anyone has drawn — a revealed
    // match is final and is never reshuffled.
    if (existing.some((a) => a.revealed_at !== null && a.revealed_at !== undefined)) return;
    await db.prepare("DELETE FROM assignments").run();
  }
  if (drawPeople.length < 3) return;
  // Shuffle the draw members into a ring: each person buys for the next
  // person in the ring, so nobody can ever pick themselves and nobody in
  // the draw is left out.
  const ring = [...drawPeople];
  for (let i = ring.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const a = ring[i]!;
    ring[i] = ring[j]!;
    ring[j] = a;
  }
  for (let i = 0; i < ring.length; i++) {
    const giver = ring[i]!;
    const receiver = ring[(i + 1) % ring.length]!;
    await db.prepare("INSERT INTO assignments (giver_id, receiver_id, revealed_at) VALUES (?, ?, NULL)")
      .bind(num(giver.id), num(receiver.id)).run();
  }
}

async function wishlistCounts(db: D1Database): Promise<Map<number, number>> {
  const wishes = (await db.prepare("SELECT participant_id FROM wishlist_items").all()).results as Row[];
  const counts = new Map<number, number>();
  for (const w of wishes) {
    const id = num(w.participant_id);
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

// The draw opens once every person IN THE DRAW has added at least one
// wishlist idea. Anu's list never holds the draw up — his list is there
// so everyone knows what to get him. Once anyone has drawn, the draw
// stays open (a list emptied afterwards can't lock people out mid-draw).
async function drawIsOpen(db: D1Database): Promise<boolean> {
  const people = await ensureFamily(db);
  const counts = await wishlistCounts(db);
  const drawPeople = people.filter(inDrawOf);
  if (drawPeople.length > 0 && drawPeople.every((p) => (counts.get(num(p.id)) ?? 0) > 0)) return true;
  const assigns = (await db.prepare("SELECT revealed_at FROM assignments").all()).results as Row[];
  return assigns.some((a) => a.revealed_at !== null && a.revealed_at !== undefined);
}

async function loadMatch(db: D1Database, participantId: number) {
  const mine = (await db.prepare("SELECT * FROM assignments WHERE giver_id = ?").bind(participantId).first()) as Row | null;
  if (!mine) throw err("That name isn't in the draw.");
  const people = await ensureFamily(db);
  const giver = people.find((p) => num(p.id) === num(mine.giver_id));
  const receiver = people.find((p) => num(p.id) === num(mine.receiver_id));
  if (!giver || !receiver) throw err("That match could not be found.");
  const wishlist = (await db.prepare("SELECT * FROM wishlist_items WHERE participant_id = ? ORDER BY id ASC").bind(num(receiver.id)).all()).results as Row[];
  return {
    assignment: mine,
    giverName: str(giver.name),
    receiverName: str(receiver.name),
    receiverWishlist: wishlist.map((w) => str(w.text)),
  };
}

const actions: Record<string, (env: Env, args: Record<string, unknown>) => Promise<unknown>> = {
  async getState(env) {
    const db = env.DB;
    await ensureDraw(db);
    const people = await ensureFamily(db);
    const assigns = (await db.prepare("SELECT giver_id, revealed_at FROM assignments").all()).results as Row[];
    const picked = new Set(
      assigns.filter((a) => a.revealed_at !== null && a.revealed_at !== undefined).map((a) => num(a.giver_id)),
    );
    const counts = await wishlistCounts(db);
    // Only the draw members' lists count towards opening the draw.
    const wishlistsIn = people.filter((p) => inDrawOf(p) && (counts.get(num(p.id)) ?? 0) > 0).length;
    return {
      participants: people.map((p) => ({
        id: num(p.id),
        name: str(p.name),
        inDraw: inDrawOf(p),
        hasPicked: picked.has(num(p.id)),
        wishlistCount: counts.get(num(p.id)) ?? 0,
      })),
      pickedCount: picked.size,
      wishlistsIn,
      drawOpen: await drawIsOpen(db),
      budgetGbp: BUDGET_GBP,
    };
  },

  async pick(env, args) {
    const db = env.DB;
    const participantId = num(args.participantId);
    if (!Number.isInteger(participantId) || participantId < 1) throw err("That name isn't in the draw.");
    await ensureDraw(db);
    const match = await loadMatch(db, participantId);
    if (match.assignment.revealed_at !== null && match.assignment.revealed_at !== undefined) {
      throw err("You've already made your one draw — it can't be drawn again or changed.");
    }
    if (!(await drawIsOpen(db))) {
      throw err("The draw isn't open yet — everyone needs to add their wishlist first.");
    }
    await db.prepare("UPDATE assignments SET revealed_at = ? WHERE id = ?")
      .bind(Date.now(), num(match.assignment.id)).run();
    return {
      giverName: match.giverName,
      receiverName: match.receiverName,
      receiverWishlist: match.receiverWishlist,
    };
  },

  async viewMatch(env, args) {
    const db = env.DB;
    const participantId = num(args.participantId);
    if (!Number.isInteger(participantId) || participantId < 1) throw err("That name isn't in the draw.");
    await ensureDraw(db);
    const match = await loadMatch(db, participantId);
    if (match.assignment.revealed_at === null || match.assignment.revealed_at === undefined) {
      throw err("You haven't made your draw yet.");
    }
    return {
      giverName: match.giverName,
      receiverName: match.receiverName,
      receiverWishlist: match.receiverWishlist,
    };
  },

  async getWishlist(env, args) {
    const participantId = num(args.participantId);
    const rows = (await env.DB.prepare("SELECT * FROM wishlist_items WHERE participant_id = ? ORDER BY id ASC").bind(participantId).all()).results as Row[];
    return { items: rows.map((r) => ({ id: num(r.id), text: str(r.text) })) };
  },

  async addWishlistItem(env, args) {
    const db = env.DB;
    const participantId = num(args.participantId);
    const text = typeof args.text === "string" ? args.text.trim() : "";
    if (text.length < 1 || text.length > 120) throw err("Type a gift idea first — up to 120 characters.");
    const people = await ensureFamily(db);
    if (!people.some((p) => num(p.id) === participantId)) throw err("That name isn't in the draw.");
    const existing = (await db.prepare("SELECT id FROM wishlist_items WHERE participant_id = ?").bind(participantId).all()).results;
    if (existing.length >= 10) throw err("That's plenty — a wishlist can hold up to 10 ideas.");
    const inserted = await db.prepare("INSERT INTO wishlist_items (participant_id, text, created_at) VALUES (?, ?, ?)")
      .bind(participantId, text, Date.now()).run();
    const id = num(inserted.meta?.last_row_id);
    if (!id) throw err("Could not add that idea.");
    return { id };
  },

  async removeWishlistItem(env, args) {
    const db = env.DB;
    const itemId = num(args.itemId);
    const participantId = num(args.participantId);
    const item = (await db.prepare("SELECT * FROM wishlist_items WHERE id = ?").bind(itemId).first()) as Row | null;
    if (!item || num(item.participant_id) !== participantId) throw err("That idea isn't on your list.");
    await db.prepare("DELETE FROM wishlist_items WHERE id = ?").bind(itemId).run();
    return { ok: true };
  },

  // There is deliberately no reset: the draw is one-time and final. Once a
  // person has drawn, their match can never be redrawn or reshuffled.
};

// Content types for static assets, by file extension. The asset store
// has recorded text/plain for every file once before (the 2026-12-10
// redeploy uploaded without per-file content types), which made phones
// display raw HTML source instead of the page. The Worker therefore
// sets the type itself on every asset response, so serving is correct
// whatever the store recorded.
const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function contentTypeFor(pathname: string): string | null {
  const dot = pathname.lastIndexOf(".");
  if (dot < 0) return null;
  return CONTENT_TYPES[pathname.slice(dot).toLowerCase()] ?? null;
}

// Serve one asset, forcing the right Content-Type for its extension.
async function serveAsset(env: Env, request: Request): Promise<Response> {
  const res = await env.ASSETS.fetch(request);
  const type = contentTypeFor(new URL(request.url).pathname);
  if (!type || res.headers.get("content-type") === type) return res;
  const headers = new Headers(res.headers);
  headers.set("content-type", type);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api" && request.method === "POST") {
        const body = (await request.json().catch(() => null)) as { action?: string; args?: Record<string, unknown> } | null;
        const action = body?.action ? actions[body.action] : undefined;
        if (!action) return Response.json({ error: "Unknown action." }, { status: 400 });
        const result = await action(env, body?.args ?? {});
        return Response.json(result);
      }
      if (url.pathname === "/api/health") {
        return Response.json({ ok: true });
      }
      // Static assets (the built site). SPA fallback: unknown paths
      // serve the app shell.
      const assetRes = await serveAsset(env, request);
      if (assetRes.status !== 404) return assetRes;
      const indexReq = new Request(new URL("/", request.url), request);
      return serveAsset(env, indexReq);
    } catch (e) {
      const message = e instanceof Error ? e.message : "Something went wrong — please try again.";
      return Response.json({ error: message }, { status: 400 });
    }
  },
};
