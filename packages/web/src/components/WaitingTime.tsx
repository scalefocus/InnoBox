"use client";
// Stuck-item alerts (INNOBOX_SPEC.md §52.5): the waiting time and the over-target chip, as every
// surface shows them — a table cell (short form + "5 over"), a line under a status (long form + "5
// days over target") and the chip alone (the implementation board, the Over target tab). The words
// carry the meaning; the red is never the only signal, and the clock glyph is aria-hidden. Only
// ever rendered from a `waiting` the API sent, which it sends to an item's reviewers alone.
import {
  overTargetCellText,
  overTargetChipText,
  targetTitle,
  waitingAccessibleName,
  waitingLongText,
  waitingShortText,
  STATUS_TARGETS_COPY,
  type StatusTargetKind,
  type Waiting,
} from "@innobox/shared/status-targets";
import { useDateFmt } from "@/components/DateFormat";

interface ChipProps {
  daysOver: number;
  targetDays: number | null;
  kind: StatusTargetKind;
  status: string;
  /** The table cell's "5 over" rather than "5 days over target". */
  compact?: boolean;
  /** Overrides the chip's words — the Over target tab's "16 days". */
  text?: string;
}

/** The over-target chip: `--danger` on `--danger-soft`, the target named in its `title`. */
export function OverTargetChip({ daysOver, targetDays, kind, status, compact, text }: ChipProps) {
  return (
    <span
      className="over-target-chip"
      title={targetDays !== null ? targetTitle(kind, status, targetDays) : undefined}
      data-testid="over-target-chip"
    >
      <span aria-hidden="true">◷</span>
      {text ?? (compact ? overTargetCellText(daysOver) : overTargetChipText(daysOver))}
    </span>
  );
}

/** A table cell: the short form, the compact chip when over target, a muted "—" with no waiting time. */
export function WaitingCell({ waiting, statusChangedAt, kind, status }: { waiting?: Waiting; statusChangedAt?: string; kind: StatusTargetKind; status: string }) {
  const fmt = useDateFmt();
  if (!waiting) {
    return (
      <span className="sub muted waiting-cell" aria-label="No waiting time">
        {STATUS_TARGETS_COPY.noWaitingTime}
      </span>
    );
  }
  return (
    <span className="sub waiting-cell" aria-label={waitingAccessibleName(waiting)} data-testid="waiting-cell">
      <span className="mono" title={statusChangedAt ? fmt.dateTime(statusChangedAt) : undefined} aria-hidden="true">
        {waitingShortText(waiting.days)}
      </span>
      {waiting.daysOver > 0 && (
        <span aria-hidden="true">
          <OverTargetChip daysOver={waiting.daysOver} targetDays={waiting.targetDays} kind={kind} status={status} compact />
        </span>
      )}
    </span>
  );
}

/** Under a status on the detail page: the long form in muted text, then the chip when over target. */
export function WaitingLine({ waiting, statusChangedAt, kind, status }: { waiting?: Waiting; statusChangedAt?: string; kind: StatusTargetKind; status: string }) {
  const fmt = useDateFmt();
  if (!waiting) return null;
  return (
    <span className="waiting-line" data-testid="waiting-line">
      <span className="muted" title={statusChangedAt ? fmt.dateTime(statusChangedAt) : undefined}>
        {waitingLongText(waiting.days)}
      </span>
      {waiting.daysOver > 0 && <OverTargetChip daysOver={waiting.daysOver} targetDays={waiting.targetDays} kind={kind} status={status} />}
    </span>
  );
}
