// Unit tests for the implementation board's page logic (INNOBOX_SPEC.md §46.5, §46.7, §46.8): the local
// move, the put-back on a refusal, the 100-card cap, the rule for which read answer is applied, the live
// refresh under fake timers, the press that may start a drag, and the page's checks of its address.
import { test } from "node:test";
import assert from "node:assert/strict";
import { IMPLEMENTATION_BOARD_REFRESH_MS } from "@innobox/shared/implementation-board";
import {
  BoardRefresher,
  canStartDrag,
  findCard,
  impactAreaFilterToDrop,
  moveCardLocally,
  namespaceFilterToDrop,
  namespaceSelectOptions,
  restoreCard,
  shouldApplyRead,
  topicFilterNeedsLookup,
  topicLookupOutcome,
  topicSelectOptions,
  withoutMoves,
  type BoardCardData,
  type BoardData,
  type BoardReadResponse,
} from "./implementation-board-client";

const card = (n: number, status: BoardCardData["status"], at: string): BoardCardData => ({
  number: `SOL-${n}`,
  status,
  statusChangedAt: at,
  author: { userId: null, displayName: "Anonymous", anonymous: true },
  authors: [{ userId: null, displayName: "Anonymous", anonymous: true }],
  likeCount: 0,
  moves: ["in_implementation"],
  moveMode: "enforced",
  challengeNumber: `CH-${n}`,
  challengeTitle: `Challenge ${n}`,
  challengeStatus: "valid",
  namespaceSlug: "global",
  impactAreaName: "Internal",
  topics: [],
  assigneeId: null,
  assigneeDisplayName: null,
  assigneeActive: null,
  assigneeScrubbed: null,
});

const board = (waiting: BoardCardData[], inImpl: BoardCardData[], implTotal = inImpl.length): BoardData => ({
  columns: [
    { status: "accepted_internally", total: 0, cards: [] },
    { status: "waiting_for_resources", total: waiting.length, cards: waiting },
    { status: "in_implementation", total: implTotal, cards: inImpl },
    { status: "external_acceptance", total: 0, cards: [] },
    { status: "implemented", total: 0, cards: [] },
  ],
  namespaces: [],
});

const NOW = new Date("2026-11-25T12:00:00Z");

test("a moved card lands at the bottom of an in-progress column, counted, with no moves", () => {
  const b = board([card(1, "waiting_for_resources", "2026-01-01T00:00:00Z")], [card(2, "in_implementation", "2026-02-01T00:00:00Z")]);
  const r = moveCardLocally(b, "SOL-1", "in_implementation", NOW)!;
  const col = r.board.columns.find((c) => c.status === "in_implementation")!;
  assert.deepEqual(col.cards.map((c) => c.number), ["SOL-2", "SOL-1"]);
  assert.equal(col.total, 2);
  assert.equal(r.board.columns.find((c) => c.status === "waiting_for_resources")!.total, 0);
  assert.equal(r.index, 1);
  assert.equal(r.beyondCap, false);
  assert.deepEqual(findCard(r.board, "SOL-1")!.moves, []);
  assert.equal(findCard(r.board, "SOL-1")!.moveMode, undefined);
});

test("a refused move goes back where it was, with its moves", () => {
  const b = board([card(1, "waiting_for_resources", "2026-01-01T00:00:00Z")], []);
  const r = moveCardLocally(b, "SOL-1", "in_implementation", NOW)!;
  const back = restoreCard(r.board, r.original);
  assert.deepEqual(back, b);
});

test("a card whose place is past the first 100 is counted and not drawn", () => {
  const full = Array.from({ length: 100 }, (_, i) => card(100 + i, "in_implementation", "2026-01-01T00:00:00Z"));
  const b = board([card(1, "waiting_for_resources", "2026-01-01T00:00:00Z")], full, 140);
  const r = moveCardLocally(b, "SOL-1", "in_implementation", NOW)!;
  const col = r.board.columns.find((c) => c.status === "in_implementation")!;
  assert.equal(r.beyondCap, true);
  assert.equal(col.cards.length, 100);
  assert.equal(col.total, 141);
  assert.equal(findCard(r.board, "SOL-1"), undefined);
});

test("an unknown card moves nowhere; withoutMoves strips one card's menu", () => {
  const b = board([card(1, "waiting_for_resources", "2026-01-01T00:00:00Z")], []);
  assert.equal(moveCardLocally(b, "SOL-9", "implemented", NOW), null);
  assert.deepEqual(findCard(withoutMoves(b, "SOL-1"), "SOL-1")!.moves, []);
});

test("only the latest read, sent after the last move and with nothing open, is applied", () => {
  const base = { readSeq: 3, latestReadSeq: 3, moveEpochAtSend: 2, moveEpochNow: 2, movesInFlight: 0, interacting: false };
  assert.equal(shouldApplyRead(base), true);
  assert.equal(shouldApplyRead({ ...base, latestReadSeq: 4 }), false, "an older read");
  assert.equal(shouldApplyRead({ ...base, moveEpochNow: 3 }), false, "a move was sent or answered since");
  assert.equal(shouldApplyRead({ ...base, movesInFlight: 1 }), false, "a move is in flight");
  assert.equal(shouldApplyRead({ ...base, interacting: true }), false, "a drag, menu or confirmation is open");
});

// ── The live refresh (§46.8), under fake timers ──────────────────────────────────────────

const TICK = IMPLEMENTATION_BOARD_REFRESH_MS;

/** Lets a settled read run to its end (its awaits are microtasks; setImmediate is not faked). */
const flush = () => new Promise<void>((resolve) => setImmediate(resolve));

const okAnswer = (board: string): BoardReadResponse => ({ status: 200, ok: true, json: async () => board });
const statusAnswer = (status: number): BoardReadResponse => ({ status, ok: status >= 200 && status < 300, json: async () => ({}) });

/** A refresher whose reads are held until the test answers them, over a tab the test shows and hides. */
function refreshHarness() {
  let visible = true;
  let visibilityListener: (() => void) | null = null;
  const sent: { query: string; resolve: (r: BoardReadResponse) => void; reject: (e: Error) => void }[] = [];
  const applied: { board: string; query: string }[] = [];
  const failed: { query: string; appliedQuery: string | null }[] = [];
  const reading: boolean[] = [];
  const refresher = new BoardRefresher<string>({
    fetchBoard: (q) => new Promise((resolve, reject) => sent.push({ query: q, resolve, reject })),
    isVisible: () => visible,
    onVisibilityChange: (listener) => {
      visibilityListener = listener;
      return () => {
        visibilityListener = null;
      };
    },
    apply: (board, q) => applied.push({ board, query: q }),
    failed: (q, appliedQuery) => failed.push({ query: q, appliedQuery }),
    reading: (on) => reading.push(on),
  });
  return {
    refresher,
    sent,
    applied,
    failed,
    reading,
    setQuery: (q: string) => refresher.setQuery(q),
    setVisible: (v: boolean) => {
      visible = v;
      visibilityListener?.();
    },
    answer: async (i: number, answer: BoardReadResponse) => {
      sent[i]!.resolve(answer);
      await flush();
    },
    fail: async (i: number) => {
      sent[i]!.reject(new Error("network"));
      await flush();
    },
  };
}

test("the refresh reads every 30 seconds while visible, none while hidden, and at once on return", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const h = refreshHarness();
  const stop = h.refresher.start();
  assert.equal(h.sent.length, 0, "starting sends nothing: the page's own first read does");
  t.mock.timers.tick(TICK - 1);
  assert.equal(h.sent.length, 0);
  t.mock.timers.tick(1);
  assert.equal(h.sent.length, 1, "one read at the first tick");
  await h.answer(0, okAnswer("b1"));
  t.mock.timers.tick(TICK);
  assert.equal(h.sent.length, 2, "and one at each tick after");
  await h.answer(1, okAnswer("b2"));
  assert.deepEqual(h.applied.map((a) => a.board), ["b1", "b2"]);

  h.setVisible(false);
  assert.equal(h.sent.length, 2, "hiding the tab reads nothing");
  t.mock.timers.tick(TICK * 3);
  assert.equal(h.sent.length, 2, "no tick reads while the tab is hidden");
  h.setVisible(true);
  assert.equal(h.sent.length, 3, "visible again: one read at once");
  await h.answer(2, okAnswer("b3"));

  stop();
  t.mock.timers.tick(TICK * 2);
  h.setVisible(true);
  assert.equal(h.sent.length, 3, "stopped: neither the tick nor the visibility listener reads");
});

test("a read is sent with the page's query at that moment, and applied with it", async () => {
  const h = refreshHarness();
  h.setQuery("involving=1");
  void h.refresher.read();
  h.setQuery("following=1");
  assert.equal(h.sent[0]!.query, "involving=1");
  await h.answer(0, okAnswer("b"));
  assert.deepEqual(h.applied, [{ board: "b", query: "involving=1" }]);
  assert.deepEqual(h.reading, [true, false]);
});

test("a tick is skipped while a move is in flight, and read once when the move is answered", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const h = refreshHarness();
  h.refresher.start();
  h.refresher.beginMove();
  t.mock.timers.tick(TICK * 2);
  assert.equal(h.sent.length, 0, "no read while the viewer's own move is in flight");
  h.refresher.endMove(false);
  assert.equal(h.sent.length, 1, "the skipped ticks make one read when the move ends");

  await h.answer(0, okAnswer("b"));
  h.refresher.beginMove();
  h.refresher.endMove(false);
  assert.equal(h.sent.length, 1, "a move whose answer asks for no re-read, with no tick skipped, reads nothing");
  h.refresher.beginMove();
  h.refresher.endMove(true);
  assert.equal(h.sent.length, 2, "a move whose answer asks for a re-read reads at once");
});

test("with several moves in flight the board re-reads once, after the last is answered", () => {
  const h = refreshHarness();
  h.refresher.beginMove();
  h.refresher.beginMove();
  h.refresher.endMove(true);
  assert.equal(h.sent.length, 0, "one move is still in flight");
  h.refresher.endMove(true);
  assert.equal(h.sent.length, 1, "one read for both");
});

test("a drag, an open menu or the confirmation skips a tick, with one read when it ends", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const h = refreshHarness();
  h.refresher.start();
  h.refresher.beginInteraction();
  t.mock.timers.tick(TICK);
  assert.equal(h.sent.length, 0, "no read while the viewer is interacting");
  h.refresher.endInteraction();
  assert.equal(h.sent.length, 1, "one read when it ends");
  await h.answer(0, okAnswer("b"));

  h.refresher.beginInteraction();
  h.refresher.endInteraction();
  assert.equal(h.sent.length, 1, "closing a menu with no tick skipped costs no request");

  // An interaction that ends while a move is in flight waits for the move, and the other way round.
  h.refresher.beginMove();
  h.refresher.beginInteraction();
  t.mock.timers.tick(TICK);
  h.refresher.endInteraction();
  assert.equal(h.sent.length, 1, "the move is still in flight");
  h.refresher.endMove(false);
  assert.equal(h.sent.length, 2);
  h.refresher.beginInteraction();
  h.refresher.beginMove();
  h.refresher.endMove(true);
  assert.equal(h.sent.length, 2, "the menu is still open");
  h.refresher.endInteraction();
  assert.equal(h.sent.length, 3);
});

test("an answer that is not the latest read's is dropped", async () => {
  const h = refreshHarness();
  void h.refresher.read();
  void h.refresher.read();
  await h.answer(0, okAnswer("old"));
  assert.equal(h.applied.length, 0, "an older read's answer is dropped");
  assert.deepEqual(h.reading, [true, true], "and does not end the latest read");
  await h.answer(1, okAnswer("new"));
  assert.deepEqual(h.applied.map((a) => a.board), ["new"]);
  assert.deepEqual(h.reading, [true, true, false]);
});

test("an answer older than one of the viewer's moves is dropped, and read again once the moves end", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const h = refreshHarness();
  h.refresher.start();

  // A move sent after the read and still in flight when it is answered.
  void h.refresher.read();
  h.refresher.beginMove();
  await h.answer(0, okAnswer("before the move"));
  assert.equal(h.applied.length, 0);
  h.refresher.endMove(false);
  assert.equal(h.sent.length, 2, "the dropped answer is read again once the move ends");
  await h.answer(1, okAnswer("after the move"));
  assert.deepEqual(h.applied.map((a) => a.board), ["after the move"]);

  // A move sent and answered while the read was out: its answer is dropped too; the next tick reads.
  void h.refresher.read();
  h.refresher.beginMove();
  h.refresher.endMove(false);
  await h.answer(2, okAnswer("crossed a move"));
  assert.deepEqual(h.applied.map((a) => a.board), ["after the move"], "an answer older than a move is never applied");
  t.mock.timers.tick(TICK);
  assert.equal(h.sent.length, 4);

  // An answer that lands while a menu is open is dropped, and read again when it closes.
  await h.answer(3, okAnswer("tick"));
  void h.refresher.read();
  h.refresher.beginInteraction();
  await h.answer(4, okAnswer("under an open menu"));
  assert.equal(h.applied.at(-1)!.board, "tick", "no card moves under an open menu");
  h.refresher.endInteraction();
  assert.equal(h.sent.length, 6);
});

test("a failed read keeps the cards and the next tick tries again", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const h = refreshHarness();
  h.refresher.start();
  h.setQuery("following=1");
  void h.refresher.read();
  await h.answer(0, statusAnswer(500));
  assert.deepEqual(h.failed, [{ query: "following=1", appliedQuery: null }], "a 5xx is a failed read, reported with its query");
  assert.equal(h.applied.length, 0, "nothing replaces the cards on show");
  assert.deepEqual(h.reading, [true, false]);
  t.mock.timers.tick(TICK);
  assert.equal(h.sent.length, 2, "the next tick tries again");
  await h.fail(1);
  assert.equal(h.failed.length, 2, "a network failure is a failed read too");

  // Only the latest read's failure is reported.
  void h.refresher.read();
  void h.refresher.read();
  await h.fail(2);
  assert.equal(h.failed.length, 2, "an older read's failure says nothing");
  await h.answer(3, okAnswer("b"));
  assert.deepEqual(h.applied.map((a) => a.board), ["b"]);

  // After a filter change, a failure carries the query the cards on show were read with, so the page
  // can tell it from a failed tick (which reads with the same query) and say so.
  h.setQuery("involving=1");
  void h.refresher.read();
  await h.fail(4);
  assert.deepEqual(h.failed.at(-1), { query: "involving=1", appliedQuery: "following=1" });
  h.setQuery("following=1");
  t.mock.timers.tick(TICK);
  await h.fail(5);
  assert.deepEqual(h.failed.at(-1), { query: "following=1", appliedQuery: "following=1" });
});

test("a 401 stops the refresh, as does the end of the session found by a move", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  const h = refreshHarness();
  h.refresher.start();
  void h.refresher.read();
  await h.answer(0, statusAnswer(401));
  assert.equal(h.refresher.isStopped, true);
  assert.equal(h.failed.length, 0, "a 401 is not a failed read: the session's end is handled elsewhere");
  assert.equal(h.applied.length, 0);
  t.mock.timers.tick(TICK * 3);
  h.setVisible(true);
  void h.refresher.read();
  h.refresher.beginMove();
  h.refresher.endMove(true);
  assert.equal(h.sent.length, 1, "nothing reads again");

  const m = refreshHarness();
  m.refresher.start();
  m.refresher.stop();
  t.mock.timers.tick(TICK);
  assert.equal(m.sent.length, 0, "a move's 401 stops it too");
});

// ── Dragging (§46.7) ─────────────────────────────────────────────────────────────────────

test("only a mouse's main button starts a drag, in the five columns, from a movable card's body", () => {
  const press = { stacked: false, pointerType: "mouse", button: 0, hasMoves: true, inFlight: false, onControl: false };
  assert.equal(canStartDrag(press), true);
  assert.equal(canStartDrag({ ...press, pointerType: "touch" }), false, "a finger never drags");
  assert.equal(canStartDrag({ ...press, pointerType: "pen" }), false, "a pen never drags");
  assert.equal(canStartDrag({ ...press, pointerType: "" }), false, "an unknown pointer never drags");
  assert.equal(canStartDrag({ ...press, button: 2 }), false, "not the main button");
  assert.equal(canStartDrag({ ...press, stacked: true }), false, "nothing is dragged on a phone");
  assert.equal(canStartDrag({ ...press, hasMoves: false }), false, "a card with no moves");
  assert.equal(canStartDrag({ ...press, inFlight: true }), false, "a card whose move is in flight");
  assert.equal(canStartDrag({ ...press, onControl: true }), false, "never from the title, a chip, a bubble or the menu button");
});

// ── The address's filters (§46.5) ────────────────────────────────────────────────────────

test("a namespace the answer does not list is dropped, unless it is the one picked whose cards have left", () => {
  const listed = [
    { id: "ns-a", slug: "alpha" },
    { id: "ns-b", slug: "beta" },
  ];
  assert.equal(namespaceFilterToDrop(undefined, listed, undefined), false, "no namespace filter");
  assert.equal(namespaceFilterToDrop("ns-a", listed, undefined), false, "a listed namespace stays");
  assert.equal(namespaceFilterToDrop("ns-x", listed, undefined), true, "an unlisted one is dropped");
  assert.equal(namespaceFilterToDrop("ns-x", [], undefined), true, "also when the board is empty");
  assert.equal(namespaceFilterToDrop("ns-x", listed, "ns-x"), false, "the picked one stays put");
  assert.equal(namespaceFilterToDrop("ns-x", listed, "ns-a"), true, "a different kept namespace does not save it");

  assert.deepEqual(namespaceSelectOptions(listed, undefined, null), listed);
  assert.deepEqual(namespaceSelectOptions(listed, "ns-a", { id: "ns-a", slug: "alpha" }), listed, "a listed pick is not repeated");
  assert.deepEqual(
    namespaceSelectOptions(listed, "ns-x", { id: "ns-x", slug: "gone" }),
    [...listed, { id: "ns-x", slug: "gone" }],
    "the picked namespace keeps its option and slug after its last card leaves",
  );
  assert.deepEqual(namespaceSelectOptions(listed, "ns-y", { id: "ns-x", slug: "gone" }), listed);
});

test("an impact area that is not among the active ones is dropped once they have loaded", () => {
  const active = [{ id: "ia-1" }, { id: "ia-2" }];
  assert.equal(impactAreaFilterToDrop("ia-9", null), false, "nothing is judged before the areas load");
  assert.equal(impactAreaFilterToDrop(undefined, active), false);
  assert.equal(impactAreaFilterToDrop("ia-2", active), false);
  assert.equal(impactAreaFilterToDrop("ia-9", active), true);
  assert.equal(impactAreaFilterToDrop("ia-9", []), true);
});

test("a topic not among the active ones is looked up: unknown is dropped, retired stays", () => {
  const active = [
    { id: "t-1", name: "Cloud" },
    { id: "t-2", name: "Data" },
  ];
  assert.equal(topicFilterNeedsLookup("t-9", null), false, "nothing is judged before the topics load");
  assert.equal(topicFilterNeedsLookup(undefined, active), false);
  assert.equal(topicFilterNeedsLookup("t-1", active), false, "an active topic needs no lookup");
  assert.equal(topicFilterNeedsLookup("t-9", active), true);

  assert.equal(topicLookupOutcome(404), "drop", "an unknown topic is dropped");
  assert.equal(topicLookupOutcome(400), "drop");
  assert.equal(topicLookupOutcome(200), "retired", "a topic that answers is retired, and stays");
  assert.equal(topicLookupOutcome(500), "keep", "any other answer leaves the address alone");
  assert.equal(topicLookupOutcome(429), "keep");
});

test("the Topic select: absent with nothing to offer; a retired filter is an extra, selected option", () => {
  const active = [
    { id: "t-1", name: "Cloud" },
    { id: "t-2", name: "Data" },
  ];
  const retired = { id: "t-9", name: "Legacy" };
  assert.deepEqual(topicSelectOptions([], null, undefined), { show: false, options: [] }, "no active topic and none selected");
  assert.deepEqual(topicSelectOptions(null, null, undefined), { show: false, options: [] }, "not loaded yet");
  assert.deepEqual(topicSelectOptions(active, null, "t-1"), {
    show: true,
    options: [
      { id: "t-1", label: "Cloud" },
      { id: "t-2", label: "Data" },
    ],
  });
  assert.deepEqual(
    topicSelectOptions(active, retired, "t-9").options.at(-1),
    { id: "t-9", label: "Legacy (retired)" },
    "the retired filter comes after the active topics",
  );
  assert.deepEqual(topicSelectOptions([], retired, "t-9"), { show: true, options: [{ id: "t-9", label: "Legacy (retired)" }] }, "shown even with no active topic");
  assert.equal(
    topicSelectOptions(active, retired, "t-1").options.some((o) => o.id === "t-9"),
    false,
    "All topics or another pick clears the extra option",
  );
});
