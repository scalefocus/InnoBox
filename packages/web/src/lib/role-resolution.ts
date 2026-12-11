// Role resolution in ONE statement (INNOBOX_SPEC.md §4.2 *Resolution*, ENTRA_AUTH_SPEC.md "Role
// staleness"). Roles come from SCIM-synced group membership + role_mappings on every request, never
// from token claims (invariant 1), and nothing here is cached across requests. What this module
// bounds is the cost: the grants, the bootstrap-group implicit mapping, the §4.3 `people` access
// list, the §45 innovation board membership and the built-in `global` namespace id are read in a
// single round trip — as arrays (and one boolean) on one row per user — where they used to be
// three or four sequential queries.
//
// Kept free of next/* and next-auth so the gated `.dbtest.ts` suites can run it under the plain
// node test runner; lib/auth.ts is the session-facing wrapper.
import type { Pool, PoolClient } from "pg";
import { resolveRoleSets, roleColumns, toRoleSet, type RoleRow, type RoleSet } from "@innobox/shared";

type Db = Pool | PoolClient;

export { resolveRoleSets };

/** The session-facing user row, before the active / revocation checks lib/auth.ts applies. */
export interface SessionRow {
  id: string;
  externalId: string;
  userName: string;
  email: string | null;
  displayName: string;
  active: boolean;
  sessionsValidFrom: Date | null;
  emailNotificationsEnabled: boolean;
  quickStartSeenAt: Date | null;
  whatsNewSeenVersion: string | null;
  whatsNewSinceDate: string | null;
  roles: RoleSet;
}

/** The user row by Entra `oid` AND its roles, in one statement (§4.2). Null when no row exists. */
export async function loadSessionRow(db: Db, oid: string, bootstrapGroup: string | null): Promise<SessionRow | null> {
  const { rows } = await db.query<
    RoleRow & {
      id: string;
      external_id: string;
      user_name: string;
      email: string | null;
      display_name: string;
      active: boolean;
      sessions_valid_from: Date | null;
      email_notifications_enabled: boolean;
      quick_start_seen_at: Date | null;
      whats_new_seen_version: string | null;
      whats_new_since_date: string | null;
    }
  >(
    // The rollout boundary is a bare calendar date: read it as text, never through a JS Date,
    // which would shift it by the server's offset.
    `select u.id, u.external_id, u.user_name, u.email, u.display_name, u.active, u.sessions_valid_from,
            u.email_notifications_enabled, u.quick_start_seen_at, u.whats_new_seen_version,
            to_char(u.whats_new_since_date, 'YYYY-MM-DD') as whats_new_since_date,
            ${roleColumns("u.id", "$2")}
       from users u
      where u.external_id = $1`,
    [oid, bootstrapGroup],
  );
  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    externalId: row.external_id,
    userName: row.user_name,
    email: row.email,
    displayName: row.display_name,
    active: row.active,
    sessionsValidFrom: row.sessions_valid_from,
    emailNotificationsEnabled: row.email_notifications_enabled,
    quickStartSeenAt: row.quick_start_seen_at,
    whatsNewSeenVersion: row.whats_new_seen_version,
    whatsNewSinceDate: row.whats_new_since_date,
    roles: toRoleSet(row),
  };
}

/** INNOBOX_BOOTSTRAP_ADMIN_GROUP, or null when unset/blank — read per call, like before. */
export function bootstrapAdminGroup(env: Record<string, string | undefined> = process.env): string | null {
  const v = env.INNOBOX_BOOTSTRAP_ADMIN_GROUP;
  return v ? v : null;
}
