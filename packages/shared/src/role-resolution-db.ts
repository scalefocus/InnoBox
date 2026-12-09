// Role resolution in ONE statement (INNOBOX_SPEC.md §4.2 *Resolution*, ENTRA_AUTH_SPEC.md "Role
// staleness") — the SQL half, shared so the web tier (lib/role-resolution.ts, every request) and the
// worker (the §49.7 pulse recipients) resolve roles through the same statement. Roles come from
// SCIM-synced group membership + role_mappings, never from token claims (invariant 1); nothing here
// is cached.
import { buildRoleSet, type Role, type RoleGrant, type RoleSet } from "./rbac.js";
import type { DbClient } from "./email-graph.js";

type Db = DbClient;

/** The per-user role columns, correlated on `uid` (a uuid expression in the enclosing query).
 *  `$bootstrap` is the parameter holding INNOBOX_BOOTSTRAP_ADMIN_GROUP (null when unset). The
 *  global namespace is an uncorrelated scalar subquery — Postgres evaluates it once per statement. */
export function roleColumns(uid: string, bootstrap: string): string {
  return `
    coalesce((
      select json_agg(json_build_object('role', rm.role, 'namespace_id', rm.namespace_id))
        from group_members gm
        join groups g         on g.id = gm.group_id
        join role_mappings rm on rm.group_external_id = g.external_id
       where gm.user_id = ${uid}
    ), '[]'::json) as grants,
    (${bootstrap}::text is not null and exists (
      select 1 from group_members gm
        join groups g on g.id = gm.group_id
       where gm.user_id = ${uid} and g.external_id = ${bootstrap}::text
    )) as bootstrap_admin,
    coalesce((
      select array_agg(ca.challenge_id::text order by ca.challenge_id) from challenge_access ca where ca.user_id = ${uid}
    ), '{}'::text[]) as access,
    exists (select 1 from innovation_board_members ib where ib.user_id = ${uid}) as board_member,
    (select ns.id from namespaces ns where ns.slug = 'global') as global_namespace_id`;
}

export interface RoleRow {
  grants: { role: Role; namespace_id: string | null }[];
  bootstrap_admin: boolean;
  access: string[];
  /** §45: a row in `innovation_board_members` — a database grant, never a token claim. */
  board_member: boolean;
  global_namespace_id: string | null;
}

export function toRoleSet(row: RoleRow): RoleSet {
  if (!row.global_namespace_id) throw new Error("built-in 'global' namespace missing — are migrations applied?");
  const grants: RoleGrant[] = row.grants.map((g) => ({ role: g.role, namespaceId: g.namespace_id }));
  return buildRoleSet(grants, {
    bootstrapPlatformAdmin: row.bootstrap_admin,
    globalNamespaceId: row.global_namespace_id,
    accessListChallengeIds: row.access,
    innovationBoardMember: row.board_member,
  });
}

/** Resolves a RoleSet for each of many user ids in ONE statement, whatever the count — notification
 *  dispatch visibility-checks every candidate recipient of an event at once. Every id gets an entry
 *  (driven by the id list, not the users table); a user with no grants gets the implicit-member
 *  RoleSet. */
export async function resolveRoleSets(db: Db, userIds: readonly string[], bootstrapGroup: string | null): Promise<Map<string, RoleSet>> {
  const ids = [...new Set(userIds)];
  if (ids.length === 0) return new Map();
  const { rows } = await db.query<RoleRow & { user_id: string }>(
    `select ids.id::text as user_id, ${roleColumns("ids.id", "$2")}
       from unnest($1::uuid[]) as ids(id)`,
    [ids, bootstrapGroup],
  );
  return new Map(rows.map((r) => [r.user_id, toRoleSet(r)]));
}

