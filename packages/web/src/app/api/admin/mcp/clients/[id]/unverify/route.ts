// POST /api/admin/mcp/clients/:id/unverify (INNOBOX_SPEC.md §25.14): removes a client's
// verification — the consent notice returns and the client may be held again; its live connections
// are untouched (Block is what stops a client that is in use). Idempotent. Platform admin only;
// audited `mcp.client_unverified`.
import { verifyRoute } from "../verify-route";

export const dynamic = "force-dynamic";

export const POST = verifyRoute(false);
