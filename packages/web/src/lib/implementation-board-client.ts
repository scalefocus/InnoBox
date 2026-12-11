// The implementation board's page logic that needs no DOM (INNOBOX_SPEC.md §46.5, §46.7, §46.8): a
// card moved in place while its request is in flight, a card put back on a refusal, the rule for
// which read answer the page may apply, the live refresh that sends the reads, the rule for when a
// press may start a drag, and the page's checks of the filters in its address. Kept free of React so
// it is unit-testable under node:test.
import {
  IMPLEMENTATION_BOARD_COLUMN_MAX,
  IMPLEMENTATION_BOARD_REFRESH_MS,
  compareBoardCards,
  retiredTopicOption,
  type BoardColumn,
  type BoardMoveMode,
} from "@innobox/shared/implementation-board";
import type { ImpactView } from "@innobox/shared/impact";

export interface BoardPerson {
  userId: string | null;
  displayName: string;
  anonymous: boolean;
  active?: boolean;
  scrubbed?: boolean;
  external?: boolean;
}

/** A card as GET /api/implementation-board sends it (§46.13). */
export interface BoardCardData {
  number: string;
  status: BoardColumn;
  statusChangedAt: string;
  author: BoardPerson;
  authors: BoardPerson[];
  likeCount: number;
  hype?: number;
  moves: BoardColumn[];
  moveMode?: BoardMoveMode;
  challengeNumber: string;
  challengeTitle: string;
  challengeStatus: string;
  namespaceSlug: string;
  impactAreaName: string;
  topics: { id: string; name: string; active: boolean }[];
  assigneeId: string | null;
  assigneeDisplayName: string | null;
  assigneeActive: boolean | null;
  assigneeScrubbed: boolean | null;
  /** §48.8: an Implemented card's recorded impact, and whether this viewer may record it. */
  impact?: ImpactView;
  canRecordImpact?: boolean;
  /** §49.10: the column's target — sent to a reviewer of the card only, never in Implemented. */
  targetDays?: number;
}

export interface BoardData {
  columns: { status: BoardColumn; total: number; cards: BoardCardData[] }[];
  namespaces: { id: string; slug: string }[];
}

function withoutCard(board: BoardData, number: string): { board: BoardData; removed: BoardCardData | null } {
  let removed: BoardCardData | null = null;
  const columns = board.columns.map((col) => {
    const i = col.cards.findIndex((c) => c.number === number);
    if (i < 0) return col;
    removed = col.cards[i]!;
    return { ...col, total: Math.max(0, col.total - 1), cards: col.cards.filter((_, j) => j !== i) };
  });
  return { board: { ...board, columns }, removed };
}

function withCard(board: BoardData, card: BoardCardData): { board: BoardData; index: number; beyondCap: boolean } {
  let index = -1;
  let beyondCap = false;
  const columns = board.columns.map((col) => {
    if (col.status !== card.status) return col;
    const cards = [...col.cards, card].sort(compareBoardCards);
    index = cards.findIndex((c) => c.number === card.number);
    // §46.3: a read carries the first 100 — a card whose place lies beyond them is counted, not drawn.
    beyondCap = index >= IMPLEMENTATION_BOARD_COLUMN_MAX;
    return { ...col, total: col.total + 1, cards: beyondCap ? cards.filter((c) => c.number !== card.number) : cards };
  });
  return { board: { ...board, columns }, index, beyondCap };
}

/**
 * §46.7 While it is in flight: the card leaves its column and takes its place in the new one by the
 * column's order — a card that has just arrived — with no moves until the next read gives them (§46.6).
 * Returns null when the card is not on the board.
 */
export function moveCardLocally(
  board: BoardData,
  number: string,
  to: BoardColumn,
  now: Date,
): { board: BoardData; original: BoardCardData; index: number; beyondCap: boolean } | null {
  const { board: without, removed } = withoutCard(board, number);
  if (!removed) return null;
  const moved: BoardCardData = { ...removed, status: to, statusChangedAt: now.toISOString(), moves: [] };
  delete moved.moveMode;
  // §49.5: the old column's target does not apply in the new one; the next read sends the right one.
  delete moved.targetDays;
  const placed = withCard(without, moved);
  return { board: placed.board, original: removed, index: placed.index, beyondCap: placed.beyondCap };
}

/** §46.8: a refused move puts the card back where it was, as the last read gave it. `movedTo` is the
 *  column it was moved into, whose count drops even when the card was past the 100 and not drawn. */
export function restoreCard(board: BoardData, original: BoardCardData, movedTo?: BoardColumn): BoardData {
  const { board: without, removed } = withoutCard(board, original.number);
  const fixed =
    removed || !movedTo
      ? without
      : { ...without, columns: without.columns.map((c) => (c.status === movedTo ? { ...c, total: Math.max(0, c.total - 1) } : c)) };
  return withCard(fixed, original).board;
}

/** A card with no moves while its own move is in flight or until the read after it lands (§46.7). */
export function withoutMoves(board: BoardData, number: string): BoardData {
  return {
    ...board,
    columns: board.columns.map((col) => ({
      ...col,
      cards: col.cards.map((c) => (c.number === number ? { ...c, moves: [], moveMode: undefined } : c)),
    })),
  };
}

/**
 * §46.8 Which answer is applied: only the answer to the latest read the page sent, when none of the
 * viewer's moves was sent or answered after that read was sent, and nothing is being dragged and no
 * menu or confirmation is open. Any other answer is dropped.
 */
export function shouldApplyRead(input: {
  readSeq: number;
  latestReadSeq: number;
  moveEpochAtSend: number;
  moveEpochNow: number;
  movesInFlight: number;
  interacting: boolean;
}): boolean {
  return (
    input.readSeq === input.latestReadSeq &&
    input.moveEpochAtSend === input.moveEpochNow &&
    input.movesInFlight === 0 &&
    !input.interacting
  );
}

export function findCard(board: BoardData | null, number: string): BoardCardData | undefined {
  return board?.columns.flatMap((c) => c.cards).find((c) => c.number === number);
}

// ── The live refresh (§46.8) ─────────────────────────────────────────────────────────────

/** The part of a `fetch` answer the refresh reads. */
export interface BoardReadResponse {
  status: number;
  ok: boolean;
  json(): Promise<unknown>;
}

export interface BoardRefreshDeps<T> {
  /** Sends `GET /api/implementation-board` with this query string; rejects when the network fails. */
  fetchBoard: (query: string) => Promise<BoardReadResponse>;
  /** Whether the page's tab is visible. */
  isVisible: () => boolean;
  /** Calls `listener` whenever the tab's visibility changes; returns what stops it. */
  onVisibilityChange: (listener: () => void) => () => void;
  /** An answer the page applies (see `shouldApplyRead`), with the query it was read with. */
  apply: (board: T, query: string) => void;
  /** The latest read failed: the cards on show stay, and the next tick tries again. `appliedQuery` is
   *  the query the cards on show were read with — `null` before any read was applied — so the page can
   *  tell a failed filter change (§46.3) from a failed tick. */
  failed: (query: string, appliedQuery: string | null) => void;
  /** The latest read was sent (`true`) or answered (`false`). */
  reading: (on: boolean) => void;
}

/**
 * §46.8 Live refresh: while the tab is visible the board re-reads every
 * `IMPLEMENTATION_BOARD_REFRESH_MS`, pauses while it is hidden and reads at once when it is visible
 * again. A read is held back — and sent once when the last of them ends — while one of the viewer's
 * own moves is in flight, a card is dragged, or a Move to… menu or the confirmation is open. An
 * answer is applied only under `shouldApplyRead`; a failed read keeps the cards; a 401 stops it.
 */
export class BoardRefresher<T> {
  private latestSeq = 0;
  private moveEpoch = 0;
  private movesInFlight = 0;
  private interacting = false;
  private pending = false;
  private stopped = false;
  private query = "";
  private appliedQuery: string | null = null;

  constructor(private readonly deps: BoardRefreshDeps<T>) {}

  /** The page's current filters, as a query string; every read from now on is sent with it. */
  setQuery(query: string): void {
    this.query = query;
  }

  /** Starts the tick and the visibility listener; returns what stops both. */
  start(): () => void {
    const onTick = () => {
      if (this.deps.isVisible()) void this.read();
    };
    const tick = setInterval(onTick, IMPLEMENTATION_BOARD_REFRESH_MS);
    const offVisibility = this.deps.onVisibilityChange(onTick);
    return () => {
      clearInterval(tick);
      offVisibility();
    };
  }

  /** Reads now — or, while a move is in flight or the viewer is interacting, once that ends. */
  async read(): Promise<void> {
    if (this.stopped) return;
    if (this.movesInFlight > 0 || this.interacting) {
      this.pending = true;
      return;
    }
    this.pending = false;
    const seq = ++this.latestSeq;
    const epochAtSend = this.moveEpoch;
    const query = this.query;
    this.deps.reading(true);
    try {
      const res = await this.deps.fetchBoard(query);
      if (res.status === 401) {
        this.stopped = true;
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const board = (await res.json()) as T;
      const apply = shouldApplyRead({
        readSeq: seq,
        latestReadSeq: this.latestSeq,
        moveEpochAtSend: epochAtSend,
        moveEpochNow: this.moveEpoch,
        movesInFlight: this.movesInFlight,
        interacting: this.interacting,
      });
      if (!apply) {
        if (seq === this.latestSeq) this.pending = true;
        return;
      }
      this.appliedQuery = query;
      this.deps.apply(board, query);
    } catch {
      if (seq === this.latestSeq) this.deps.failed(query, this.appliedQuery);
    } finally {
      if (seq === this.latestSeq) this.deps.reading(false);
    }
  }

  /** A drag started, or a Move to… menu or the confirmation opened. */
  beginInteraction(): void {
    this.interacting = true;
  }

  /** That ended: one read if one was held back meanwhile, none otherwise. */
  endInteraction(): void {
    this.interacting = false;
    if (this.pending && this.movesInFlight === 0) void this.read();
  }

  /** One of the viewer's own moves was sent. */
  beginMove(): void {
    this.movesInFlight += 1;
    this.moveEpoch += 1;
  }

  /** That move was answered; `reread` when its answer asks the board to re-read at once. With
   *  several in flight, the one read comes after the last answer. */
  endMove(reread: boolean): void {
    this.movesInFlight -= 1;
    this.moveEpoch += 1;
    if (reread) this.pending = true;
    if (this.movesInFlight === 0 && this.pending && !this.interacting) void this.read();
  }

  /** The session ended (a 401 to a move): no further read. */
  stop(): void {
    this.stopped = true;
  }

  get isStopped(): boolean {
    return this.stopped;
  }
}

// ── Dragging (§46.7) ─────────────────────────────────────────────────────────────────────

/**
 * §46.7: a drag starts only in the five-column layout, from the main button of a press whose
 * `pointerType` is `"mouse"` — never a finger or a pen — on a card with moves and no move in flight,
 * and never from one of the card's controls (its title, a chip, a bubble or the menu button).
 */
export function canStartDrag(input: {
  stacked: boolean;
  pointerType: string;
  button: number;
  hasMoves: boolean;
  inFlight: boolean;
  onControl: boolean;
}): boolean {
  if (input.stacked || input.pointerType !== "mouse" || input.button !== 0) return false;
  if (!input.hasMoves || input.inFlight) return false;
  return !input.onControl;
}

// ── The address's filters (§46.5) ────────────────────────────────────────────────────────

export interface BoardNamespace {
  id: string;
  slug: string;
}

/** After the first read for an address: a `namespaceId` the answer's `namespaces` does not list is
 *  dropped — unless it is the one the viewer picked, whose last card has since left (it stays put). */
export function namespaceFilterToDrop(namespaceId: string | undefined, listed: readonly BoardNamespace[], keptId: string | undefined): boolean {
  if (!namespaceId) return false;
  return !listed.some((n) => n.id === namespaceId) && keptId !== namespaceId;
}

/** The Namespace select's options: the answer's, plus the picked namespace while it stays put. */
export function namespaceSelectOptions(listed: readonly BoardNamespace[], namespaceId: string | undefined, kept: BoardNamespace | null): BoardNamespace[] {
  if (namespaceId && !listed.some((n) => n.id === namespaceId) && kept?.id === namespaceId) return [...listed, kept];
  return [...listed];
}

/** Once the active impact areas have loaded (`null` until then): an id that is not among them is dropped. */
export function impactAreaFilterToDrop(impactAreaId: string | undefined, active: readonly { id: string }[] | null): boolean {
  if (!impactAreaId || !active) return false;
  return !active.some((a) => a.id === impactAreaId);
}

/** Once the active topics have loaded (`null` until then): a topic that is not among them is looked
 *  up, since it may be retired rather than unknown. */
export function topicFilterNeedsLookup(topicId: string | undefined, active: readonly { id: string }[] | null): boolean {
  if (!topicId || !active) return false;
  return !active.some((t) => t.id === topicId);
}

/** What the page does with the answer to `GET /api/topics/:id`: an unknown topic is dropped, a
 *  retired one stays as the filter, and any other answer leaves the address alone. */
export function topicLookupOutcome(status: number): "drop" | "retired" | "keep" {
  if (status === 404 || status === 400) return "drop";
  if (status >= 200 && status < 300) return "retired";
  return "keep";
}

/**
 * The Topic select: absent while no topic is active and no retired one is the filter; otherwise the
 * active topics, then — while it is the filter — the retired one as an extra option, "<Name> (retired)".
 */
export function topicSelectOptions(
  active: readonly { id: string; name: string }[] | null,
  retired: { id: string; name: string } | null,
  topicId: string | undefined,
): { show: boolean; options: { id: string; label: string }[] } {
  const options = (active ?? []).map((t) => ({ id: t.id, label: t.name }));
  if (retired && topicId === retired.id) options.push({ id: retired.id, label: retiredTopicOption(retired.name) });
  return { show: (active?.length ?? 0) > 0 || retired !== null, options };
}
