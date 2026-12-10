import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, type ApiResponse } from "./api";

type State = ApiResponse<typeof api, "getState">;
type Person = State["participants"][number];
type PickResult = ApiResponse<typeof api, "pick">;

const BOX_STYLES = [
  { body: "#7a1f2b", ribbon: "#c9a86a" },
  { body: "#1f4d3a", ribbon: "#e8cf9a" },
  { body: "#8a5a1e", ribbon: "#7a1f2b" },
  { body: "#5b2340", ribbon: "#c9a86a" },
  { body: "#274b63", ribbon: "#e8cf9a" },
];

const LIGHTS = [
  { color: "#e4572e", dur: "1.6s", delay: "0s" },
  { color: "#e8cf9a", dur: "2.1s", delay: "0.3s" },
  { color: "#7fb069", dur: "1.8s", delay: "0.6s" },
  { color: "#c9a86a", dur: "2.4s", delay: "0.15s" },
  { color: "#d64550", dur: "1.9s", delay: "0.45s" },
  { color: "#e8cf9a", dur: "1.7s", delay: "0.75s" },
  { color: "#7fb069", dur: "2.2s", delay: "0.1s" },
  { color: "#e4572e", dur: "2s", delay: "0.55s" },
  { color: "#c9a86a", dur: "1.6s", delay: "0.85s" },
  { color: "#d64550", dur: "2.3s", delay: "0.25s" },
  { color: "#e8cf9a", dur: "1.8s", delay: "0.65s" },
  { color: "#7fb069", dur: "2.1s", delay: "0.4s" },
];

const CONFETTI = [
  { left: "6%", color: "#c9a86a", size: 8, dur: "1.5s", delay: "0s", round: false },
  { left: "14%", color: "#9c2b39", size: 6, dur: "1.8s", delay: "0.1s", round: true },
  { left: "23%", color: "#e8cf9a", size: 9, dur: "1.4s", delay: "0.05s", round: false },
  { left: "32%", color: "#7fb069", size: 6, dur: "1.7s", delay: "0.2s", round: true },
  { left: "41%", color: "#fff3cf", size: 8, dur: "1.5s", delay: "0s", round: false },
  { left: "50%", color: "#c9a86a", size: 7, dur: "1.9s", delay: "0.12s", round: true },
  { left: "58%", color: "#9c2b39", size: 9, dur: "1.4s", delay: "0.03s", round: false },
  { left: "67%", color: "#e8cf9a", size: 6, dur: "1.6s", delay: "0.18s", round: true },
  { left: "75%", color: "#7fb069", size: 8, dur: "1.8s", delay: "0.07s", round: false },
  { left: "83%", color: "#fff3cf", size: 7, dur: "1.5s", delay: "0.22s", round: true },
  { left: "90%", color: "#c9a86a", size: 9, dur: "1.7s", delay: "0.09s", round: false },
  { left: "96%", color: "#d64550", size: 6, dur: "1.6s", delay: "0.15s", round: true },
];

function LightsGarland() {
  return (
    <div className="flex items-start justify-between px-1 pt-1" aria-hidden="true">
      {LIGHTS.map((b, i) => (
        <span key={i} className="flex flex-col items-center">
          <span className="h-2 w-px bg-[var(--gold)] opacity-60" />
          <span
            className="light-bulb"
            style={{
              width: 9,
              height: 12,
              background: b.color,
              boxShadow: `0 0 10px 2px ${b.color}`,
              animationDuration: b.dur,
              animationDelay: b.delay,
            }}
          />
        </span>
      ))}
    </div>
  );
}

const SNOW = [
  { left: "6%", size: 5, dur: "11s", delay: "0s" },
  { left: "18%", size: 3, dur: "14s", delay: "2s" },
  { left: "31%", size: 6, dur: "10s", delay: "4s" },
  { left: "47%", size: 3, dur: "15s", delay: "1s" },
  { left: "59%", size: 5, dur: "12s", delay: "3s" },
  { left: "72%", size: 4, dur: "13s", delay: "0.5s" },
  { left: "84%", size: 6, dur: "10.5s", delay: "2.5s" },
  { left: "93%", size: 3, dur: "14.5s", delay: "5s" },
];

function GiftBox({
  index,
  opened,
  disabled,
  onPick,
}: {
  index: number;
  opened: boolean;
  disabled: boolean;
  onPick: () => void;
}) {
  const style = BOX_STYLES[index % BOX_STYLES.length]!;
  return (
    <button
      type="button"
      aria-label={`Pick gift box ${index + 1}`}
      disabled={disabled}
      onClick={onPick}
      className="gift-hover group flex min-h-[44px] flex-col items-center gap-1 rounded-2xl p-2 active:scale-95 disabled:opacity-50"
    >
      <svg viewBox="0 0 100 100" className="h-24 w-24 sm:h-28 sm:w-28" aria-hidden="true">
        {/* lid */}
        <g
          style={{
            transform: opened ? "translate(14px, -16px) rotate(24deg)" : undefined,
            transformOrigin: "85px 34px",
            transition: "transform 600ms cubic-bezier(.34,1.56,.64,1)",
          }}
        >
          <rect x="10" y="24" width="80" height="16" rx="3" fill={style.body} stroke={style.ribbon} strokeWidth="1.5" />
          <rect x="44" y="24" width="12" height="16" fill={style.ribbon} />
          <path d="M50 24 C 38 8, 22 14, 30 22 C 36 28, 50 24, 50 24 C 50 24, 64 28, 70 22 C 78 14, 62 8, 50 24 Z" fill={style.ribbon} />
        </g>
        {/* glow from inside when opened */}
        {opened && <ellipse cx="50" cy="46" rx="26" ry="7" fill="#e8cf9a" opacity="0.85" />}
        {/* body */}
        <rect x="16" y="40" width="68" height="50" rx="3" fill={style.body} stroke={style.ribbon} strokeWidth="1.5" />
        <rect x="44" y="40" width="12" height="50" fill={style.ribbon} />
      </svg>
      <span className="text-xs font-medium text-[var(--dim)]">Box {index + 1}</span>
    </button>
  );
}

export function App() {
  const queryClient = useQueryClient();
  const state = useQuery({ queryKey: ["state"], queryFn: () => api.getState({}) });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [openedBox, setOpenedBox] = useState<number | null>(null);
  const [result, setResult] = useState<PickResult | null>(null);
  const [notice, setNotice] = useState("");

  const [wishForId, setWishForId] = useState<number | null>(null);
  const [wishText, setWishText] = useState("");
  const [wishNotice, setWishNotice] = useState("");
  const wishlist = useQuery({
    queryKey: ["wishlist", wishForId],
    queryFn: () => api.getWishlist({ participantId: wishForId ?? 0 }),
    enabled: wishForId != null,
  });
  const invalidateWishlist = () =>
    queryClient.invalidateQueries({ queryKey: ["wishlist", wishForId] });
  const addWish = useMutation({
    mutationFn: async (args: { participantId: number; text: string }) =>
      await api.addWishlistItem(args),
    onSuccess: () => {
      setWishText("");
      setWishNotice("");
    },
    onError: (error) =>
      setWishNotice(error instanceof Error ? error.message : "Couldn't add that idea."),
    onSettled: () => {
      invalidateWishlist();
      invalidate();
    },
  });
  const removeWish = useMutation({
    mutationFn: async (args: { participantId: number; itemId: number }) =>
      await api.removeWishlistItem(args),
    onError: (error) =>
      setWishNotice(error instanceof Error ? error.message : "Couldn't remove that idea."),
    onSettled: () => {
      invalidateWishlist();
      invalidate();
    },
  });

  const pick = useMutation({
    mutationFn: async (args: { participantId: number }) => await api.pick(args),
    onSuccess: (data) => {
      setResult(data);
      setNotice("");
    },
    onError: (error) => {
      setOpenedBox(null);
      setNotice(error instanceof Error ? error.message : "That box couldn't be opened. Try again.");
    },
    onSettled: invalidate,
  });

  const viewMatch = useMutation({
    mutationFn: async (args: { participantId: number }) => await api.viewMatch(args),
    onSuccess: (data) => {
      setResult(data);
      setNotice("");
    },
    onError: (error) =>
      setNotice(error instanceof Error ? error.message : "Your match couldn't be shown. Try again."),
  });

  const data = state.data;
  const people = useMemo(() => data?.participants ?? [], [data]);
  // Anu is part of the celebration but not part of the draw: only the
  // other four draw names. Everyone buys Anu a gift instead.
  const drawPeople = useMemo(() => people.filter((p) => p.inDraw), [people]);
  const anu: Person | undefined = people.find((p) => !p.inDraw);
  const selected: Person | undefined = people.find((p) => p.id === selectedId);
  const drawOpen = data?.drawOpen ?? false;
  const missingLists = drawPeople.filter((p) => p.wishlistCount === 0);

  // Anu's wishlist is shown to everyone — we are all buying for him.
  const anuWishlist = useQuery({
    queryKey: ["wishlist", anu?.id],
    queryFn: () => api.getWishlist({ participantId: anu?.id ?? 0 }),
    enabled: anu != null,
  });

  const choosePerson = (p: Person) => {
    setSelectedId(p.id);
    setResult(null);
    setOpenedBox(null);
    setNotice("");
  };

  const openBox = (index: number) => {
    if (!selected) {
      setNotice("First tap your own name above, then pick a box.");
      return;
    }
    if (selected.hasPicked) {
      setNotice(
        `${selected.name}, you've already made your one draw — it can't be drawn again. Use "See my match" to look at it.`,
      );
      return;
    }
    if (!drawOpen) {
      setNotice("The draw isn't open yet — everyone needs to add their wishlist first.");
      return;
    }
    setOpenedBox(index);
    setResult(null);
    pick.mutate({ participantId: selected.id });
  };

  const hideResult = () => {
    setResult(null);
    setOpenedBox(null);
    setSelectedId(null);
  };

  return (
    <div
      className="relative min-h-screen overflow-hidden text-[var(--text)]"
      style={{
        background:
          "radial-gradient(ellipse 90% 55% at 50% -5%, #2c5a3e 0%, transparent 60%), radial-gradient(ellipse 70% 45% at 85% 110%, #4a1520 0%, transparent 55%), linear-gradient(180deg, #163826 0%, #12291e 40%, #0b1d14 100%)",
      }}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {SNOW.map((f, i) => (
          <span
            key={i}
            className="snowflake"
            style={{ left: f.left, width: f.size, height: f.size, animationDuration: f.dur, animationDelay: f.delay }}
          />
        ))}
      </div>

      <main className="relative mx-auto w-full max-w-2xl px-4 pb-10">
        <LightsGarland />
        <header className="pt-6 pb-2 text-center">
          <p className="font-display text-lg italic text-[var(--gold)]" aria-hidden="true">✦ &nbsp;✦&nbsp; ✦</p>
          <h1 className="gold-shimmer font-display px-2 text-4xl leading-tight sm:text-5xl">The Ekwenuya Family Draw Secret Santa</h1>
          <p className="mx-auto mt-3 max-w-md text-base text-[var(--dim)]">
            First, everyone adds the gifts they'd love to receive. Once all
            four draw wishlists are in, the draw opens — one draw each, and
            it's final.
          </p>
          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-[var(--gold)] px-4 py-1.5 text-sm font-semibold text-[var(--gold-bright)]">
            Gift budget: £{data?.budgetGbp ?? 50} max
          </div>
          <div
            role="note"
            className="mx-auto mt-5 max-w-md rounded-2xl border-2 border-[var(--gold)] bg-[var(--accent)] px-5 py-4"
          >
            <p className="font-display text-xl text-[var(--gold-bright)]">The golden rule</p>
            <p className="mt-1 text-base font-semibold text-[var(--on-accent)]">
              Do NOT reveal who your Secret Santa pick is to anyone — no telling, no hints —
              until we actually open the gifts on the day.
            </p>
          </div>
        </header>

        {state.isPending && <p className="py-10 text-center text-[var(--dim)]">Wrapping the boxes…</p>}
        {state.error && (
          <div className="py-10 text-center">
            <p className="text-[var(--dim)]">The boxes couldn't be brought out.</p>
            <button
              type="button"
              onClick={() => state.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2 font-semibold text-[var(--on-accent)]"
            >
              Try again
            </button>
          </div>
        )}

        {data && (
          <>
            {anu && (
              <div
                role="note"
                className="mx-auto mt-6 max-w-md rounded-2xl border-2 border-[var(--gold)] bg-[var(--surface)] px-5 py-4 text-center"
              >
                <p className="font-display text-xl text-[var(--gold-bright)]">
                  A note about {anu.name}
                </p>
                <p className="mt-1 text-base text-[var(--text)]">
                  {anu.name} isn't part of the draw — the draw is just between{" "}
                  {drawPeople.map((p) => p.name).join(", ")}. Instead,{" "}
                  <strong>everyone gets {anu.name} a gift</strong>, so he
                  doesn't miss out.
                </p>
              </div>
            )}

            <section aria-label="Add your wishlist first" className="mt-6">
              <h2 className="font-display text-2xl">
                <span className="text-[var(--gold)]">1.</span> Add your wishlist first
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                Write down exactly the gifts you'd love to receive. The draw stays
                locked until all four draw lists are in — then, when someone draws
                you, they see your list and know what to buy. {anu?.name ?? "Anu"}'s
                list doesn't hold the draw up: it's here so everyone buying for
                him can see his ideas.
              </p>
              <p role="status" className="mt-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center text-sm font-semibold">
                {drawOpen
                  ? "Every draw wishlist is in — the draw is open below."
                  : `Draw wishlists in: ${data.wishlistsIn} of ${drawPeople.length}. Still waiting on: ${missingLists.map((p) => p.name).join(", ")}.`}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {people.map((p) => {
                  const active = p.id === wishForId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      aria-label={`Edit ${p.name}'s wishlist`}
                      onClick={() => {
                        setWishForId(active ? null : p.id);
                        setWishNotice("");
                      }}
                      className={`min-h-[44px] rounded-full px-5 py-2 text-base font-semibold transition ${
                        active
                          ? "bg-[var(--gold)] text-[#12291e]"
                          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      }`}
                    >
                      {p.name}
                      {!p.inDraw && (
                        <span className="ml-2 text-sm opacity-80">· not in draw</span>
                      )}
                      {p.wishlistCount > 0 && (
                        <span className="ml-2 text-sm opacity-80">· list in ✓</span>
                      )}
                    </button>
                  );
                })}
              </div>

              {wishForId != null && (
                <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4">
                  {wishlist.isPending && <p className="text-sm text-[var(--dim)]">Opening your list…</p>}
                  {wishlist.error && (
                    <p className="text-sm text-[var(--dim)]">Your list couldn't be opened. Tap your name again to retry.</p>
                  )}
                  {wishlist.data && (
                    <>
                      {wishlist.data.items.length === 0 ? (
                        <p className="text-sm text-[var(--dim)]">
                          Nothing here yet — add your first idea below. The draw can't
                          start until your list has at least one gift on it.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {wishlist.data.items.map((item) => (
                            <li
                              key={item.id}
                              className="flex items-center justify-between gap-3 rounded-xl bg-[var(--surface-2)] px-4 py-2"
                            >
                              <span className="text-base">{item.text}</span>
                              <button
                                type="button"
                                aria-label={`Remove "${item.text}" from your wishlist`}
                                disabled={removeWish.isPending}
                                onClick={() =>
                                  removeWish.mutate({ participantId: wishForId, itemId: item.id })
                                }
                                className="min-h-[36px] shrink-0 rounded-full px-3 text-sm font-semibold text-[var(--gold-bright)]"
                              >
                                Remove
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                      <form
                        className="mt-4 flex gap-2"
                        onSubmit={(event) => {
                          event.preventDefault();
                          if (!wishText.trim()) {
                            setWishNotice("Type a gift idea first.");
                            return;
                          }
                          addWish.mutate({ participantId: wishForId, text: wishText.trim() });
                        }}
                      >
                        <input
                          maxLength={120}
                          aria-label="Gift idea for your wishlist"
                          placeholder="e.g. A cosy scarf"
                          value={wishText}
                          onChange={(event) => setWishText(event.target.value)}
                          className="min-h-[44px] flex-1 rounded-full border border-[var(--border)] bg-[var(--bg)] px-4 text-base text-[var(--text)] placeholder:text-[var(--dim)]"
                        />
                        <button
                          type="submit"
                          disabled={addWish.isPending}
                          className="min-h-[44px] shrink-0 rounded-full bg-[var(--accent)] px-5 font-semibold text-[var(--on-accent)] disabled:opacity-50"
                        >
                          Add idea
                        </button>
                      </form>
                      {wishNotice && (
                        <p role="status" className="mt-2 text-sm text-[var(--gold-bright)]">
                          {wishNotice}
                        </p>
                      )}
                    </>
                  )}
                </div>
              )}
            </section>

            {anu && (
              <section
                aria-label={`Everyone buys for ${anu.name}`}
                className="mt-8 rounded-2xl border border-[var(--gold)] bg-[var(--surface)] px-5 py-4"
              >
                <h2 className="font-display text-2xl">
                  Everyone buys for {anu.name}
                </h2>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {anu.name} isn't in the draw, so we all get him a gift. These
                  are his ideas — he adds them under his own name in step 1
                  above.
                </p>
                {anuWishlist.isPending && (
                  <p className="mt-3 text-sm text-[var(--dim)]">Opening his list…</p>
                )}
                {anuWishlist.data &&
                  (anuWishlist.data.items.length > 0 ? (
                    <ul className="mt-3 list-disc space-y-1 pl-5 text-base">
                      {anuWishlist.data.items.map((item) => (
                        <li key={item.id}>{item.text}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-[var(--dim)]">
                      {anu.name} hasn't added his wishlist yet — surprise him
                      with something thoughtful, or nudge him to add his ideas
                      in step 1.
                    </p>
                  ))}
              </section>
            )}

            <section aria-label="The draw" className="mt-10">
              <h2 className="font-display text-2xl">
                <span className="text-[var(--gold)]">2.</span> Make your draw
              </h2>
              <p className="mt-1 text-sm text-[var(--dim)]">
                One draw each — pick once and that's it. Your match is saved the
                moment you draw: refreshing the page or coming back later won't
                let you draw again or change who you got.
              </p>

              <h3 className="mt-4 text-base font-semibold">Who are you?</h3>
              <div className="mt-2 flex flex-wrap gap-2">
                {drawPeople.map((p) => {
                  const active = p.id === selectedId;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => choosePerson(p)}
                      className={`min-h-[44px] rounded-full px-5 py-2 text-base font-semibold transition ${
                        active
                          ? "bg-[var(--gold)] text-[#12291e]"
                          : "border border-[var(--border)] bg-[var(--surface)] text-[var(--text)]"
                      }`}
                    >
                      {p.name}
                      {p.hasPicked && <span className="ml-2 text-sm opacity-80">· drawn ✓</span>}
                    </button>
                  );
                })}
              </div>

              {!drawOpen && (
                <p role="status" className="mt-4 rounded-xl border border-[var(--gold)] bg-[var(--surface)] px-4 py-3 text-center text-sm font-semibold text-[var(--gold-bright)]">
                  The draw is locked until every draw wishlist is in —{" "}
                  {data.wishlistsIn} of {drawPeople.length} lists so far. Still waiting on:{" "}
                  {missingLists.map((p) => p.name).join(", ")}.
                </p>
              )}

              {selected?.hasPicked && !result ? (
                <div className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-5 py-4 text-center">
                  <p className="text-base">
                    {selected.name}, you've already made your one draw — it's locked
                    in and can't be drawn again.
                  </p>
                  <button
                    type="button"
                    disabled={viewMatch.isPending}
                    onClick={() => viewMatch.mutate({ participantId: selected.id })}
                    className="mt-3 min-h-[44px] rounded-full bg-[var(--accent)] px-6 py-2 font-semibold text-[var(--on-accent)] disabled:opacity-50"
                  >
                    See my match
                  </button>
                </div>
              ) : (
                <>
                  <p className="mt-4 text-sm text-[var(--dim)]">
                    {selected
                      ? drawOpen
                        ? `Go on, ${selected.name} — tap a box to open it. This is your one draw.`
                        : `${selected.name}, the boxes unlock once every wishlist is in.`
                      : "Tap your name first, then tap any box."}
                  </p>
                  <div
                    className={`mt-2 flex flex-wrap justify-center gap-1 sm:gap-3 ${drawOpen ? "" : "pointer-events-none opacity-40 saturate-50"}`}
                    aria-hidden={!drawOpen}
                  >
                    {drawPeople.map((p, i) => (
                      <GiftBox
                        key={p.id}
                        index={i}
                        opened={openedBox === i}
                        disabled={pick.isPending || !drawOpen}
                        onPick={() => openBox(i)}
                      />
                    ))}
                  </div>
                </>
              )}
            </section>

            {notice && (
              <p role="status" className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-center text-sm">
                {notice}
              </p>
            )}

            {result && (
              <section
                aria-label="Your Secret Santa match"
                className="pop-in glow-pulse relative mt-6 overflow-hidden rounded-3xl border-2 border-[var(--gold)] bg-[var(--surface)] px-5 py-6 text-center"
              >
                <div className="pointer-events-none absolute inset-x-0 top-0 h-40" aria-hidden="true">
                  {CONFETTI.map((c, i) => (
                    <span
                      key={i}
                      className="confetti-piece"
                      style={{
                        left: c.left,
                        width: c.size,
                        height: c.round ? c.size : c.size * 0.55,
                        background: c.color,
                        borderRadius: c.round ? "9999px" : "2px",
                        animationDuration: c.dur,
                        animationDelay: c.delay,
                      }}
                    />
                  ))}
                </div>
                <p className="text-sm tracking-wide text-[var(--dim)]">
                  {result.giverName}, you're buying for…
                </p>
                <p className="gold-shimmer font-display mt-2 px-2 text-6xl">{result.receiverName}</p>
                {result.receiverWishlist.length > 0 ? (
                  <div className="mx-auto mt-5 max-w-sm rounded-2xl border border-[var(--gold)] bg-[var(--bg)] px-5 py-4 text-left">
                    <p className="font-display text-center text-lg text-[var(--gold-bright)]">
                      {result.receiverName}'s wishlist
                    </p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-base">
                      {result.receiverWishlist.map((idea, i) => (
                        <li key={i}>{idea}</li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <p className="mt-4 text-sm text-[var(--dim)]">
                    {result.receiverName} hasn't added a wishlist yet — surprise them with
                    something thoughtful.
                  </p>
                )}
                <p className="mt-3 text-sm text-[var(--dim)]">
                  Keep the gift at £{data.budgetGbp} or under.
                </p>
                <p className="mx-auto mt-3 max-w-sm rounded-xl bg-[var(--accent)] px-4 py-3 text-sm font-semibold text-[var(--on-accent)]">
                  Remember: don't reveal who you got to anyone — no telling, no hints —
                  until we actually open the gifts on the day.
                </p>
                <button
                  type="button"
                  onClick={hideResult}
                  className="mt-5 min-h-[44px] rounded-full bg-[var(--accent)] px-6 py-2 font-semibold text-[var(--on-accent)]"
                >
                  Hide my pick
                </button>
                <p className="mt-3 text-xs text-[var(--dim)]">
                  Pass the phone on — the next person taps their own name.
                </p>
              </section>
            )}

            <footer className="mt-10 border-t border-[var(--border)] pt-5 text-center">
              <p className="text-sm text-[var(--dim)]">
                Draw wishlists in: {data.wishlistsIn} of {drawPeople.length} · Drawn:{" "}
                {data.pickedCount} of {drawPeople.length}. The draw is one-time — once
                you've drawn, your match is final.
              </p>
            </footer>
          </>
        )}
      </main>
    </div>
  );
}
