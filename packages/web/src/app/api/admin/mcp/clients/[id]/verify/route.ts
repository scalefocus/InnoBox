// POST /api/admin/mcp/clients/:id/verify (INNOBOX_SPEC.md §25.14): a platform admin vouches for one
// registration — the consent page's "Unverified application" notice goes, and the Unverified
// applications setting no longer holds it back. One row, never a name or a host; idempotent.
// Platform admin only; audited `mcp.client_verified`.
import { verifyRoute } from "../verify-route";

export const dynamic = "force-dynamic";

export const POST = verifyRoute(true);
