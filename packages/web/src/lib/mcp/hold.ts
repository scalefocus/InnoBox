// The two notices of the hold (INNOBOX_SPEC.md §25.14, §12.1 events 29 and 30), written by the web
// tier: platform admins are told ONCE per held application that a person ran into the hold, and the
// first person who tried is told when an admin verifies it. Neither row carries the application's
// name, its destination, its `client_uri` or its `software_id` — all text an anonymous registrant
// chose (decision 6); the payload holds the client's row id and nothing it sent.
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import type { Pool } from "pg";
import {
  AGENTS_LINK,
  CLIENT_VERIFIED_MESSAGE,
  CLIENT_VERIFIED_SUBJECT,
  CLIENT_WAITING_SUBJECT,
  MCP_CARD_LINK,
  clientWaitingEmailText,
  clientWaitingMessage,
} from "@innobox/shared";
import { inTransaction } from "../db";
import { dispatchAdminAttention, getPlatformAdminUserIds } from "../notify";
import { takeToken } from "../rate-limit";
import { claimHoldNotice, hasLiveGrantOn, type OauthClient } from "./store";

/**
 * Event 29 — "AI application waiting for verification". Returns whether the platform admins have
 * been told about this client, now or earlier; the waiting page words its closing line by it.
 *
 * Once per client, ever: the claim (`hold_notified_at`) and the rows are written in one
 * transaction, so two requests at once tell the admins once, and a failed write releases the claim.
 * One person can cause three in 24 hours (an in-memory bucket per instance, §2.4): past that
 * nothing is written and the claim is not made, so the next person to try can still cause the
 * notice. Every platform admin is told except the person who ran into the hold; when that leaves
 * nobody, nothing is claimed either. Never muted, never digested (`dispatchAdminAttention` holds
 * nothing back), and the row names no item, so no read-time gate touches it.
 */
export async function noteHeld(pool: Pool, client: Pick<OauthClient, "id" | "holdNotified">, person: { id: string; displayName: string }, now: Date = new Date()): Promise<boolean> {
  if (client.holdNotified) return true;
  if (!takeToken(person.id, "mcp-hold-notice", now.getTime()).ok) return false;
  return inTransaction(pool, async (tx) => {
    const admins = (await getPlatformAdminUserIds(tx)).filter((id) => id !== person.id);
    if (admins.length === 0) return false;
    // Lost to a request that arrived at the same moment: the admins are being told by it.
    if (!(await claimHoldNotice(tx, client.id))) return true;
    await dispatchAdminAttention(tx, admins, "mcp_client_waiting", {
      message: clientWaitingMessage(person.displayName),
      subject: CLIENT_WAITING_SUBJECT,
      emailText: clientWaitingEmailText(person.displayName, now),
      link: MCP_CARD_LINK,
      clientRowId: client.id,
      openedById: person.id,
    });
    return true;
  });
}

/**
 * Event 30 — "AI application verified". Called after the Verify committed, with the person the
 * store reported the verification released (the *first opened by* of a client that was held just
 * before it). They are told only while they are active, hold no live grant on that client (they are
 * not connected through it) and are not the admin who verified it. Nobody else who ran into the
 * hold is told: the waiting page did not promise them a notice. Returns whether a row was written.
 */
export async function notifyClientVerified(pool: Pool, clientRowId: string, releasedFor: string | null, verifiedBy: string): Promise<boolean> {
  if (!releasedFor || releasedFor === verifiedBy) return false;
  const { rows } = await pool.query(`select 1 from users where id = $1 and active and scrubbed_at is null`, [releasedFor]);
  if (rows.length === 0) return false;
  if (await hasLiveGrantOn(pool, releasedFor, clientRowId)) return false;
  // The plain two-row write (inbox + outbox): no item, so no visibility scope; no preference.
  await dispatchAdminAttention(pool, [releasedFor], "mcp_client_verified", {
    message: CLIENT_VERIFIED_MESSAGE,
    subject: CLIENT_VERIFIED_SUBJECT,
    link: AGENTS_LINK,
    clientRowId,
  });
  return true;
}
