// The §25.3 consent page, the forwarding page that answers it, and the non-redirecting OAuth error
// page (INNOBOX_SPEC.md): standalone HTML outside AppShell, on the §2.2 tokens (light and dark
// follow the OS). No script at all — the only interactive part is one form POST to /oauth/consent
// that carries the pending-authorization handle, the choice and the "I started this connection"
// confirmation, nothing else. Every interpolated value is HTML-escaped. Pure, so the unit tests
// render it directly.
//
// The forwarding page is how Approve and Deny reach the client: a 200 page that sends the browser
// on, never a redirect. A browser applies the page's CSP form-action to every redirect that
// follows a form submission, so a 303 to the client's origin is blocked by any policy that does
// not name that origin (a proxy's, say) — after the code is already minted. A page that forwards
// starts a new navigation, which no CSP directive governs.
//
// Against consent phishing (§25.3): registration is open, so a look-alike client_name costs an
// attacker nothing. The page therefore makes the DESTINATION the thing the person reads — the
// heading names where the access code goes (this computer / a host / a custom scheme) with the
// host as the most prominent text; a client no platform admin has verified carries an "Unverified
// application" notice (§25.14 — only a verification removes it; one person's approval and a day's
// wait no longer do); and Approve stays secondary-styled until the person ticks the confirmation
// (pure CSS — the checkbox is a sibling of the buttons).
//
// The waiting page (§25.14) is what a HELD client gets instead of the consent page: 403, nothing to
// approve, and no link or redirect to anything the client registered.
import { clientDestinations, destinationOf, destinationPhrase, type Destination } from "./verification";

export function escapeHtml(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

const STYLE = `
:root{--paper:#f1f2f2;--surface:#fff;--ink:#1a1a1a;--muted:#58595b;--line:#e2e3e4;--anchor:#082773;--accent:#14abe3;--accent-ink:#fff;--danger:#e5343d;--warn:#c97a1f;--warn-soft:#ffedd9;--radius:14px;--radius-sm:9px;
--font-display:"Montserrat Variable","Montserrat",Arial,sans-serif;--font-body:"Open Sans Variable","Open Sans",Arial,sans-serif;--shadow:0 1px 2px rgba(8,39,115,.05),0 14px 34px -18px rgba(8,39,115,.25)}
@media (prefers-color-scheme:dark){:root{--paper:#1a1a1a;--surface:#232529;--ink:#f1f2f2;--muted:#a7a9ac;--line:#303236;--anchor:#9db4e8;--accent:#2fbcf0;--accent-ink:#06202c;--danger:#ff5860;--warn:#ffa652;--warn-soft:#2e2214}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:16px;background:var(--paper);color:var(--ink);font:15px/1.55 var(--font-body)}
main{width:100%;max-width:520px;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);box-shadow:var(--shadow);padding:28px}
.brand{font:700 13px var(--font-display);letter-spacing:.08em;text-transform:uppercase;color:var(--anchor);margin:0 0 14px}
h1{font:600 19px/1.4 var(--font-display);margin:0 0 6px;overflow-wrap:anywhere}
.destination{display:inline-block;font:800 30px/1.15 var(--font-display);color:var(--anchor);overflow-wrap:anywhere}
.lead{margin:0 0 14px;font-size:15px}
.muted{color:var(--muted);margin:0 0 18px;font-size:14px}
ul{margin:0 0 18px;padding-left:20px}li{margin:6px 0}
.note{border-left:3px solid var(--accent);padding:8px 12px;margin:0 0 18px;font-size:14px}
.warn{background:var(--warn-soft);border:1px solid var(--warn);border-radius:var(--radius-sm);padding:10px 12px;margin:0 0 18px;font-size:14px}
.warn strong{color:var(--warn);display:block;margin-bottom:2px}
form.consent{display:grid;grid-template-columns:auto 1fr;gap:14px 10px;align-items:start}
#confirm{margin:3px 0 0;width:18px;height:18px;accent-color:var(--accent);cursor:pointer}
.confirm{cursor:pointer;font-weight:600}
.actions{grid-column:1/-1;display:flex;gap:10px;flex-wrap:wrap}
button{font:600 15px var(--font-display);border-radius:var(--radius-sm);padding:10px 18px;cursor:pointer;border:1px solid var(--line);background:var(--surface);color:var(--ink)}
#confirm:checked~.actions .primary{background:var(--accent);border-color:var(--accent);color:var(--accent-ink)}
a{color:var(--anchor)}
a.go{display:inline-block;font:600 15px var(--font-display);border-radius:var(--radius-sm);padding:10px 18px;background:var(--accent);border:1px solid var(--accent);color:var(--accent-ink);text-decoration:none}
.error{color:var(--danger);font-weight:600}
`;

/** §25.3: the referrer policy of all three pages. The approval is a plain form POST — a
 *  navigation — and for a navigation a browser derives `Origin` from the page's referrer policy:
 *  under `no-referrer` it sends `Origin: null`, which the §2.4 check on POST /oauth/consent refuses
 *  with 403 (the page shipped that way from v1.6 and no browser could approve). `same-origin` sends
 *  the real Origin on the POST to InnoBox and still no Referer on the forwarding page's navigation
 *  to the client's redirect URI, so nothing about the authorization request reaches another origin
 *  through it. Never `no-referrer`. */
export const REFERRER_POLICY = "same-origin";

/** The shared shell. `head` is extra, already-escaped markup for the document head. */
function page(title: string, body: string, head = ""): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="${REFERRER_POLICY}">${head}<title>${escapeHtml(title)}</title><style>${STYLE}</style></head><body><main><p class="brand">InnoBox</p>${body}</main></body></html>`;
}

export interface ConsentPageInput {
  clientName: string;
  /** The validated redirect URI the approval sends the person to — the page names its destination. */
  redirectUri: string;
  personName: string;
  /** The `oauth_pending_authorizations` id — the only thing the form carries besides the choice. */
  requestId: string;
  /** §25.5: whether namespace-restricted content is shared over MCP. */
  restrictedShared: boolean;
  /** §25.14: whether a platform admin has verified this client. Unverified shows the notice. */
  verified: boolean;
  /** Whether any person has ever approved this client (an `oauth_grants` row, revoked or not). */
  everApproved: boolean;
  /** How long ago the client registered. Under 24 hours adds a line to the notice. */
  registeredMinutesAgo: number;
}

/** A client registered less than this long ago has its age stated in the unverified notice. */
export const UNVERIFIED_CLIENT_MINUTES = 24 * 60;

/** Where the access code goes, in the words the heading and the warning sentence use. */
export function describeDestination(redirectUri: string): Destination {
  return destinationOf(redirectUri);
}

function registeredAgo(minutes: number): string {
  const m = Math.max(0, Math.floor(minutes));
  if (m < 60) return `${m} minute${m === 1 ? "" : "s"} ago`;
  const h = Math.floor(m / 60);
  return `${h} hour${h === 1 ? "" : "s"} ago`;
}

export function renderConsentPage(input: ConsentPageInput): string {
  const client = escapeHtml(input.clientName);
  const destination = describeDestination(input.redirectUri);
  const target = `<span class="destination">${escapeHtml(destination.label)}</span>`;
  const heading = destination.kind === "loopback" ? `Connect ${client} on ${target}?` : `Connect ${client} at ${target}?`;
  const sends =
    destination.kind === "loopback"
      ? "Approving sends an access code to an application on this computer."
      : `Approving sends an access code to ${escapeHtml(destination.label)}.`;
  // §25.14: shown for every client no platform admin has verified, whatever its age and however
  // many people approved it before — and never for a verified one.
  const unverified: string[] = [];
  if (!input.verified) {
    unverified.push("An administrator has not verified this application.");
    if (!input.everApproved) unverified.push("Nobody in your organization has connected it before.");
    if (input.registeredMinutesAgo < UNVERIFIED_CLIENT_MINUTES) unverified.push(`It was registered ${registeredAgo(input.registeredMinutesAgo)}.`);
  }
  const notice = unverified.length ? `<div class="warn" role="note"><strong>Unverified application</strong>${unverified.join(" ")}</div>` : "";
  const restricted = input.restrictedShared ? "" : `<p class="note">Namespace-restricted challenges are not shared with agents.</p>`;
  return page(
    `Connect ${input.clientName} to InnoBox`,
    `<h1>${heading}</h1>
<p class="lead">${sends} Only approve a connection you started from your own AI tool.</p>
<p class="muted">Signed in as <strong>${escapeHtml(input.personName)}</strong>.</p>
<p>This AI agent will be able to:</p>
<ul>
<li>Read the challenges, solutions and comments you can see.</li>
<li>Submit challenges, propose solutions, edit and resubmit your own items, comment and follow — as you, marked 'via agent'.</li>
</ul>
<p>It cannot like, change a status, assign, triage or administer.</p>
${restricted}<p class="muted">You can revoke this connection at any time on <a href="/agents">AI agents</a>.</p>
${notice}<form method="post" action="/oauth/consent" class="consent">
<input type="hidden" name="request_id" value="${escapeHtml(input.requestId)}">
<input type="checkbox" id="confirm" name="confirm" value="1" required>
<label for="confirm" class="confirm">I started this connection from my own AI tool</label>
<div class="actions">
<button type="submit" name="decision" value="approve" class="primary">Approve</button>
<button type="submit" name="decision" value="deny" formnovalidate>Deny</button>
</div>
</form>`,
  );
}

export interface ForwardPageInput {
  outcome: "approved" | "denied";
  /** The validated redirect URI from the pending row — the page names its destination. */
  redirectUri: string;
  /** That redirect URI with the answer's parameters: where the page sends the browser. */
  target: string;
}

/**
 * §25.3: the answer to Approve and Deny. It forwards at once with a declarative refresh — which
 * replaces this page in the session history, so Back from the client returns to the consent page —
 * and carries a Continue link to the same URL for a browser that does not move on its own (a
 * custom-scheme target that wants a click, a browser set to block refreshes). The refresh URL
 * starts with the redirect URI's scheme, never a quote, so the refresh parser reads all of it.
 */
export function renderForwardPage(input: ForwardPageInput): string {
  const destination = describeDestination(input.redirectUri);
  const target = escapeHtml(input.target);
  const verdict = input.outcome === "approved" ? "Approved" : "Declined";
  return page(
    `Returning to ${destination.label}`,
    `<h1>${verdict}. Returning to <span class="destination">${escapeHtml(destination.label)}</span>…</h1>
<p class="muted">If nothing happens, select Continue.</p>
<p><a class="go" href="${target}">Continue</a></p>`,
    `<meta http-equiv="refresh" content="0;url=${target}">`,
  );
}

/** §25.14: which closing line the waiting page carries. `notice` — the admins have been told and
 *  this person, the first to open the application, will hear when it is verified (event 30); `told`
 *  — the admins have been told, and nobody promised this person a notice; `ask` — no event 29 has
 *  been written for the application (the per-person cap), so the person has to ask. */
export type WaitingOutcome = "notice" | "told" | "ask";

const WAITING_LINE: Record<WaitingOutcome, string> = {
  notice: "The administrators have been told. You'll get a notice when it is verified — then start the connection again from your AI tool.",
  told: "The administrators have been told. Start the connection again from your AI tool once it is verified.",
  ask: "Ask a platform administrator to verify it on Platform settings.",
};

export interface WaitingPageInput {
  clientName: string;
  /** Every redirect URI the client REGISTERED — the hold is decided before anything about the
   *  request is validated, so the page words the client's destinations, not the request's. */
  redirectUris: readonly string[];
  outcome: WaitingOutcome;
}

/**
 * §25.14: what a held client gets at /oauth/authorize instead of the consent page. It names the
 * application and where it would send the person, says an administrator has to verify it, and
 * carries no form, no script and no link to anything the client registered — the browser is never
 * sent to a held client's redirect URI, with a code or with an error.
 */
export function renderWaitingPage(input: WaitingPageInput): string {
  const client = escapeHtml(input.clientName);
  const where = clientDestinations(input.redirectUris)
    .map((d) => {
      const phrase = destinationPhrase(d);
      const lead = phrase.slice(0, phrase.length - d.label.length);
      return `${lead}<span class="destination">${escapeHtml(d.label)}</span>`;
    })
    .join(" and ");
  return page(
    `${input.clientName} is waiting for an administrator`,
    `<h1>${client} ${where} is waiting for an administrator</h1>
<p class="lead">An administrator has to verify this application before anyone can connect it.</p>
<p>${WAITING_LINE[input.outcome]}</p>
<p class="muted">If you did not start this from your own AI tool, close this page. Your connections are listed on <a href="/agents">AI agents</a>.</p>`,
  );
}

/** The non-redirecting error page: shown when the request cannot be trusted to name where to go
 *  back to (a duplicated parameter, an unknown client, an unregistered redirect URI), or when a
 *  consent cannot be completed. */
export function renderErrorPage(message: string): string {
  return page(
    "InnoBox — can't connect",
    `<h1>This connection can't be completed</h1><p class="error">${escapeHtml(message)}</p><p class="muted">Start the connection again from your AI agent. Your connections are listed on <a href="/agents">AI agents</a>.</p>`,
  );
}

export function htmlResponse(html: string, status = 200): Response {
  return new Response(html, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" } });
}
