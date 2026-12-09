// The §48.10 platform settings for impact tracking (INNOBOX_SPEC.md §48.10): the switch, on by
// default, and the one platform currency (migration 0067). Read on every impact surface; written
// only by the admin settings store, which audits the change.
// Relative imports only (no `@/`) so the gated dbtests can load it.
import type { Pool, PoolClient } from "pg";
import { IMPACT_CURRENCY_KEY, IMPACT_ENABLED_KEY, currencyFromSetting } from "@innobox/shared";

export interface ImpactSettings {
  enabled: boolean;
  currency: string;
}

/** On unless the stored value is exactly `false` — the feature ships on, so a missing row is on. */
export function impactEnabledFromSetting(value: unknown): boolean {
  return value !== false;
}

export async function getImpactSettings(db: Pool | PoolClient): Promise<ImpactSettings> {
  const { rows } = await db.query<{ key: string; value: unknown }>(`select key, value from platform_settings where key = any($1::text[])`, [
    [IMPACT_ENABLED_KEY, IMPACT_CURRENCY_KEY],
  ]);
  const byKey = new Map(rows.map((r) => [r.key, r.value]));
  return { enabled: impactEnabledFromSetting(byKey.get(IMPACT_ENABLED_KEY)), currency: currencyFromSetting(byKey.get(IMPACT_CURRENCY_KEY)) };
}

export async function getImpactEnabled(db: Pool | PoolClient): Promise<boolean> {
  return (await getImpactSettings(db)).enabled;
}
