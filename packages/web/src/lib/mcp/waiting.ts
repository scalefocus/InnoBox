// Who is waiting for approval, and the two notices about it (INNOBOX_SPEC.md §47.16, §12.1 events 29
// and 30), written by the web tier. Two refusals of §47.5 are ones a platform admin can resolve: an
// identity URL with no client (`unknown_url`), which joins the waiting list, and an older
// registration no admin approved (`unreviewed`), whose own row is the entry. The first person
// refused is recorded once as "first opened by"; the platform admins are told ONCE per entry or
// client (event 29); and that first person is told when an admin approves it (event 30).
//
// Neither notice carries the tool's name, its identity URL, a host or a return address — all text
// the caller chose; the payload holds row ids and nothing the caller sent. The identity URL is
// stored as sent and never fetched: fetching stays an admin's action.
// Relative imports only (no `@/`) so the gated .dbtest.ts suites run under the plain node runner.
import type { Pool, PoolClient } from "pg";
import {
  AGENTS_LINK,
  CLIENT_APPROVED_MESSAGE,
  CLIENT_APPROVED_SUBJECT,
  CLIENT_WAITING_SUBJECT,
  MCP_CARD_LINK,
  clientWaitingEmailText,
  clientWaitingMessage,
} from "@innobox/shared";
import { inTransaction } from "../db";
import { dispatchAdminAttention, getPlatformAdminUserIds } from "../notify";
import { takeToken } from "../rate-limit";
import { checkIdentityUrl } from "./clients";
import type { WaitingOutcome } from "./consent-page";
import { addClientRequest, claimHoldNotice, claimRequestNotice, hasLiveGrantOn, stampFirstRequested, touchClientRequest, type OauthClient } from "./store";

/** What a person was refused for: an identity URL with no client, or an unreviewed client. */
export type Refused =
  | { kind: "url"; clientId: string }
  | { kind: "client"; client: Pick<OauthClient, "id" | "firstRequestedBy" | "holdNotified"> };

export interface RefusedPerson {
  id: string;
  displayName: string;
}

/**
 * Records a refusal a platform admin can resolve, and tells the admins about it once. Returns the
 * refusal page's closing line:
 *
 * - `notice` — event 29 has been written (now or earlier) and this person is the first opener, so
 *   event 30 will tell them when it is approved;
 * - `told` — event 29 has been written, and someone else is the first opener;
 * - `ask` — no event 29 has been written: a cap, no other admin to tell, or a malformed URL.
 *
 * Caps. A request that ADDS an entry or CAUSES event 29 takes one token from the person's bucket of
 * 3 in 24 hours (in memory per instance, §2.4); past it nothing is recorded or sent, and the stamp
 * stays null so the next person refused can still cause the notice. The list holds at most 100
 * entries. A repeat request for a URL already waiting moves `last_requested_at` and nothing else.
 */
export async function noteRefusal(pool: Pool, refused: Refused, person: RefusedPerson, now: Date = new Date()): Promise<WaitingOutcome> {
  if (refused.kind === "url") return noteUrlRefusal(pool, refused.clientId, person, now);
  const { client } = refused;
  // First opened by: this person, if nobody was refused for this client before.
  const stamped = await stampFirstRequested(pool, client.id, person.id);
  const firstOpener = stamped ? person.id : client.firstRequestedBy;
  if (client.holdNotified) return closingLine(true, firstOpener, person.id);
  if (!takeToken(person.id, "mcp-waiting-notice", now.getTime()).ok) return "ask";
  const told = await tellAdmins(pool, person, now, { clientRowId: client.id }, (tx) => claimHoldNotice(tx, client.id));
  return closingLine(told, firstOpener, person.id);
}

async function noteUrlRefusal(pool: Pool, clientId: string, person: RefusedPerson, now: Date): Promise<WaitingOutcome> {
  // Only a URL that passes the identity-URL rules exactly as sent joins the list.
  const checked = checkIdentityUrl(clientId);
  if (!checked.ok || checked.url !== clientId) return "ask";
  let entry = await touchClientRequest(pool, clientId);
  if (entry?.notified) return closingLine(true, entry.firstRequestedBy, person.id);
  // From here the request adds an entry or causes event 29: one token either way.
  if (!takeToken(person.id, "mcp-waiting-notice", now.getTime()).ok) return "ask";
  entry ??= await addClientRequest(pool, clientId, person.id);
  if (!entry) return "ask"; // The list is full.
  if (entry.notified) return closingLine(true, entry.firstRequestedBy, person.id);
  const requestId = entry.id;
  const told = await tellAdmins(pool, person, now, { requestId }, (tx) => claimRequestNotice(tx, requestId));
  return closingLine(told, entry.firstRequestedBy, person.id);
}

function closingLine(told: boolean, firstOpener: string | null, personId: string): WaitingOutcome {
  if (!told) return "ask";
  return firstOpener === personId ? "notice" : "told";
}

/**
 * Event 29 — "AI tool waiting for approval". Every platform admin is told except the person who was
 * refused; when that leaves nobody, nothing is claimed or written. The claim and the rows are one
 * transaction, so two requests at once tell the admins once and a failed write releases the claim.
 * Never muted, never digested (`dispatchAdminAttention` holds nothing back), and the row names no
 * item, so no read-time gate touches it. Returns whether the admins have been told (by this call or
 * by a request that won the claim a moment earlier).
 */
async function tellAdmins(
  pool: Pool,
  person: RefusedPerson,
  now: Date,
  subject: { clientRowId: string } | { requestId: string },
  claim: (tx: PoolClient) => Promise<boolean>,
): Promise<boolean> {
  return inTransaction(pool, async (tx) => {
    const admins = (await getPlatformAdminUserIds(tx)).filter((id) => id !== person.id);
    if (admins.length === 0) return false;
    // Lost to a request that arrived at the same moment: the admins are being told by it.
    if (!(await claim(tx))) return true;
    await dispatchAdminAttention(tx, admins, "mcp_client_waiting", {
      message: clientWaitingMessage(person.displayName),
      subject: CLIENT_WAITING_SUBJECT,
      emailText: clientWaitingEmailText(person.displayName, now),
      link: MCP_CARD_LINK,
      openedById: person.id,
      ...subject,
    });
    return true;
  });
}

/**
 * Event 30 — "AI tool approved". Called after an approval committed — an Approve of an unreviewed
 * client, or a create of a `metadata` client whose identity URL was waiting — with the first opener
 * the store reported. They are told only while they are active, hold no live grant on that client
 * and are not the admin who approved it. Nobody else who was refused is told: their page promised
 * no notice. Returns whether a row was written.
 */
export async function notifyClientApproved(pool: Pool, clientRowId: string, firstOpener: string | null, approvedBy: string): Promise<boolean> {
  if (!firstOpener || firstOpener === approvedBy) return false;
  const { rows } = await pool.query(`select 1 from users where id = $1 and active and scrubbed_at is null`, [firstOpener]);
  if (rows.length === 0) return false;
  if (await hasLiveGrantOn(pool, firstOpener, clientRowId)) return false;
  // The plain two-row write (inbox + outbox): no item, so no visibility scope; no preference.
  await dispatchAdminAttention(pool, [firstOpener], "mcp_client_verified", {
    message: CLIENT_APPROVED_MESSAGE,
    subject: CLIENT_APPROVED_SUBJECT,
    link: AGENTS_LINK,
    clientRowId,
  });
  return true;
}
