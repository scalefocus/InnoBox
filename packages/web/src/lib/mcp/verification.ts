// Verified, held, waiting (INNOBOX_SPEC.md §25.14) — the pure rules. Registration is open, so the
// gate is not at /oauth/register but where a person meets the application: a platform admin
// verifies ONE registration, and the `mcp_unverified_clients` setting decides which unverified ones
// may ask a person for a connection at all. Pure and dependency-free beyond the redirect-URI rules,
// so the admin card (a client component) and the unit tests share it.
import type { McpUnverifiedClients } from "@innobox/shared/mcp";
import { classifyRedirectUri } from "./redirect-uris";

/** What the rules need to know about a client. */
export interface HoldSubject {
  verified: boolean;
  redirectUris: readonly string[];
}

/**
 * Whether the setting holds an unverified client back. It is a property of the client and the
 * setting, never of one request: under `loopback` a client that registered ANY redirect URI that is
 * not a loopback address is held, whichever one it asks with — otherwise a look-alike would register
 * a loopback URI beside its real one and ask with the loopback one. With PKCE, a code sent to a
 * loopback address reaches only software already running on that person's machine; an `https` or
 * custom-scheme destination is where a look-alike can collect one.
 */
export function isClientHeld(setting: McpUnverifiedClients, client: HoldSubject): boolean {
  if (client.verified || setting === "any") return false;
  if (setting === "none") return true;
  return client.redirectUris.some((uri) => classifyRedirectUri(uri) !== "loopback");
}

/** The one chip the registered clients list shows per client. */
export type ClientState = "blocked" | "verified" | "waiting" | "unverified";

export const CLIENT_STATE_LABEL: Record<ClientState, string> = {
  blocked: "Blocked",
  verified: "Verified",
  waiting: "Waiting for verification",
  unverified: "Unverified",
};

/**
 * Blocked wins: a blocked client is never shown as held or waiting, verified or not. A client is
 * waiting when it is held and a person has tried to connect it; everything else unverified —
 * including a held client nobody has tried yet — is plain "unverified".
 */
export function clientState(setting: McpUnverifiedClients, client: HoldSubject & { blocked: boolean; firstRequested: boolean }): ClientState {
  if (client.blocked) return "blocked";
  if (client.verified) return "verified";
  return isClientHeld(setting, client) && client.firstRequested ? "waiting" : "unverified";
}

export interface Destination {
  kind: "loopback" | "https" | "custom";
  /** "this computer", the host of an `https` URI, or `<scheme>://` for a custom scheme. */
  label: string;
}

/** Where one redirect URI sends a person, in the words the consent page uses. A URI registration
 *  would not accept (none is ever stored) reads as a custom destination, never as this computer. */
export function destinationOf(redirectUri: string): Destination {
  const kind = classifyRedirectUri(redirectUri);
  if (kind === "loopback") return { kind, label: "this computer" };
  let url: URL;
  try {
    url = new URL(redirectUri);
  } catch {
    return { kind: "custom", label: "an unknown address" };
  }
  if (kind === "https") return { kind, label: url.host };
  return { kind: "custom", label: `${url.protocol}//` };
}

/** A client's distinct destinations, in registration order — one per distinct redirect target. */
export function clientDestinations(redirectUris: readonly string[]): Destination[] {
  const seen = new Set<string>();
  const out: Destination[] = [];
  for (const uri of redirectUris) {
    const d = destinationOf(uri);
    const key = `${d.kind}\u0000${d.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(d);
  }
  return out;
}

/** The registered clients list's wording: "This computer", a host, `<scheme>://`. */
export function destinationLabels(redirectUris: readonly string[]): string[] {
  return clientDestinations(redirectUris).map((d) => (d.kind === "loopback" ? "This computer" : d.label));
}

function joinList(parts: readonly string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/** One destination as a sentence uses it: "on this computer", "at claude.ai", "at cursor://". */
export function destinationPhrase(d: Destination): string {
  return d.kind === "loopback" ? "on this computer" : `at ${d.label}`;
}

/** Every destination of a client in one phrase: "on this computer and at claude.ai". */
export function destinationsPhrase(redirectUris: readonly string[]): string {
  return joinList(clientDestinations(redirectUris).map(destinationPhrase));
}

/** The same phrase from the list's labels, for the card, which holds the labels and not the URIs. */
export function destinationsPhraseFromLabels(labels: readonly string[]): string {
  return joinList(labels.map((label) => (label === "This computer" ? "on this computer" : `at ${label}`)));
}

/** The question Verify asks: it names what the admin is vouching for — the destinations. */
export function verifyConfirmText(clientName: string, labels: readonly string[]): string {
  return `Verify ${clientName}? People will be able to connect it ${destinationsPhraseFromLabels(labels)} without a warning.`;
}
