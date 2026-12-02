// Unit tests for the §2.4 per-user token buckets (INNOBOX_SPEC.md).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MCP_CLIENT_SHARE, RATE_LIMITS, effectiveLimit, rateLimit, rateLimitWarning, resetRateLimits, takeMcpToken, takeToken } from "./rate-limit";

test("a bucket allows exactly its limit, then refuses with a Retry-After", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  for (let i = 0; i < RATE_LIMITS.create.limit; i++) {
    assert.deepEqual(takeToken("u1", "create", t0), { ok: true }, `request ${i + 1} allowed`);
  }
  const refused = takeToken("u1", "create", t0);
  assert.equal(refused.ok, false);
  // 30/hour refills one token every 120 s.
  if (!refused.ok) assert.equal(refused.retryAfterSeconds, 120);
});

test("tokens refill continuously over the window", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  for (let i = 0; i < RATE_LIMITS.mutation.limit; i++) takeToken("u1", "mutation", t0);
  assert.equal(takeToken("u1", "mutation", t0).ok, false);
  // 120/min = one token every 500 ms.
  assert.equal(takeToken("u1", "mutation", t0 + 500).ok, true);
  assert.equal(takeToken("u1", "mutation", t0 + 500).ok, false);
});

test("buckets are per user and per bucket", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  for (let i = 0; i < RATE_LIMITS.comment.limit; i++) takeToken("u1", "comment", t0);
  assert.equal(takeToken("u1", "comment", t0).ok, false);
  assert.equal(takeToken("u2", "comment", t0).ok, true, "another user is unaffected");
  assert.equal(takeToken("u1", "upload", t0).ok, true, "another bucket is unaffected");
});

test("rateLimit returns null when allowed and a 429 with Retry-After when not", async () => {
  resetRateLimits();
  const original = console.warn;
  console.warn = () => {};
  try {
    for (let i = 0; i < RATE_LIMITS.upload.limit; i++) assert.equal(rateLimit("u1", "upload"), null);
    const res = rateLimit("u1", "upload");
    assert.ok(res);
    assert.equal(res.status, 429);
    assert.ok(Number(res.headers.get("retry-after")) >= 1);
    assert.match(((await res.json()) as { error: string }).error, /too many requests/i);
  } finally {
    console.warn = original;
  }
});

test("search and download are the limited reads: 120 per minute each, their own buckets", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  assert.deepEqual(RATE_LIMITS.search, { limit: 120, windowMs: 60_000 });
  for (let i = 0; i < 120; i++) assert.equal(takeToken("u1", "search", t0, 1).ok, true);
  assert.equal(takeToken("u1", "search", t0, 1).ok, false);
  assert.equal(takeToken("u1", "mutation", t0, 1).ok, true, "search does not drain the mutation bucket");
  // §11: the attachment download gateway — every denial is an audit row, so a loop over made-up
  // ids is bounded here rather than in the audit log.
  assert.deepEqual(RATE_LIMITS.download, { limit: 120, windowMs: 60_000 });
  for (let i = 0; i < 120; i++) assert.equal(takeToken("u1", "download", t0, 1).ok, true);
  assert.equal(takeToken("u1", "download", t0, 1).ok, false);
  assert.equal(takeToken("u1", "search", t0 + 1, 1).ok, false, "download does not refill search");
  assert.equal(takeToken("u2", "download", t0, 1).ok, true, "per user");
});

test("RATE_LIMIT_MULTIPLIER scales every bucket's limit", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  assert.equal(effectiveLimit("create", 50), 1_500);
  assert.equal(effectiveLimit("create", 1), RATE_LIMITS.create.limit);
  for (let i = 0; i < RATE_LIMITS.create.limit * 2; i++) assert.equal(takeToken("u1", "create", t0, 2).ok, true);
  assert.equal(takeToken("u1", "create", t0, 2).ok, false);
});

test("survey: its own 10-per-minute bucket (§13.10)", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  assert.deepEqual(RATE_LIMITS.survey, { limit: 10, windowMs: 60_000 });
  // §24.4: the public submission routes, per client IP.
  assert.deepEqual(RATE_LIMITS["public-read"], { limit: 30, windowMs: 60_000 });
  assert.deepEqual(RATE_LIMITS["public-submit"], { limit: 5, windowMs: 3_600_000 });
  assert.deepEqual(RATE_LIMITS["public-confirm"], { limit: 20, windowMs: 3_600_000 });
  for (let i = 0; i < 10; i++) assert.equal(takeToken("u1", "survey", t0, 1).ok, true);
  assert.equal(takeToken("u1", "survey", t0, 1).ok, false);
  assert.equal(takeToken("u1", "mutation", t0, 1).ok, true, "the survey bucket does not drain mutation");
});

test("bug reports: 3 a minute and 20 a day, apart from the survey bucket (§13.10)", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  assert.deepEqual(RATE_LIMITS.bug_report, { limit: 3, windowMs: 60_000 });
  assert.deepEqual(RATE_LIMITS.bug_report_day, { limit: 20, windowMs: 86_400_000 });
  for (let i = 0; i < 3; i++) assert.equal(takeToken("u1", "bug_report", t0, 1).ok, true);
  assert.equal(takeToken("u1", "bug_report", t0, 1).ok, false, "the 4th in a minute is refused");
  assert.equal(takeToken("u1", "bug_report", t0 + 20_000, 1).ok, true, "one token back after 20 s");
  assert.equal(takeToken("u1", "survey", t0, 1).ok, true, "the bug bucket does not drain the survey bucket");
  // The day bucket: 20, then nothing until it refills (~72 minutes per report).
  for (let i = 0; i < 20; i++) assert.equal(takeToken("u2", "bug_report_day", t0, 1).ok, true);
  assert.equal(takeToken("u2", "bug_report_day", t0 + 60 * 60_000, 1).ok, false);
});

test("feature-idea proposals: 2 a minute and 5 a day, and the warning names the user (§38.4)", () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  assert.deepEqual(RATE_LIMITS.feature_idea, { limit: 2, windowMs: 60_000 });
  assert.deepEqual(RATE_LIMITS.feature_idea_day, { limit: 5, windowMs: 86_400_000 });
  for (let i = 0; i < 2; i++) assert.equal(takeToken("u1", "feature_idea", t0, 1).ok, true);
  assert.equal(takeToken("u1", "feature_idea", t0, 1).ok, false, "the 3rd in a minute is refused");
  assert.equal(takeToken("u1", "mutation", t0, 1).ok, true, "proposing does not drain the mutation bucket");
  for (let i = 0; i < 5; i++) assert.equal(takeToken("u2", "feature_idea_day", t0, 1).ok, true);
  assert.equal(takeToken("u2", "feature_idea_day", t0 + 60 * 60_000, 1).ok, false, "the 6th in a day is refused");
  assert.equal(rateLimitWarning("u1", "feature_idea").userId, "u1");
});

test("the survey routes' rate-limit warning omits the user id (§13.10)", () => {
  assert.deepEqual(rateLimitWarning("u1", "survey", true), { level: "warn", msg: "rate limit exceeded", bucket: "survey" });
  assert.equal(rateLimitWarning("u1", "mutation").userId, "u1", "every other route still names the user");
  resetRateLimits();
  const original = console.warn;
  const lines: string[] = [];
  console.warn = (line: string) => lines.push(line);
  try {
    for (let i = 0; i <= effectiveLimit("survey"); i++) rateLimit("u-survey", "survey", { anonymous: true });
    assert.equal(lines.length, 1);
    assert.ok(!lines[0]!.includes("u-survey"), "no user id in the warning");
  } finally {
    console.warn = original;
  }
});

test("§25.11: an MCP call takes the person's bucket and a smaller (person, client) bucket", () => {
  resetRateLimits();
  const now = 1_000_000;
  const clientLimit = Math.ceil(RATE_LIMITS.mutation.limit * MCP_CLIENT_SHARE);
  for (let i = 0; i < clientLimit; i++) assert.equal(takeMcpToken("u-mcp", "client-a", "mutation", now).ok, true, `call ${i}`);
  const refused = takeMcpToken("u-mcp", "client-a", "mutation", now);
  assert.equal(refused.ok, false, "one runaway agent stops at its own share");
  assert.equal(takeMcpToken("u-mcp", "client-b", "mutation", now).ok, true, "another client of the same person still works");
  // The person's own bucket was drawn on by every call — an agent gets no more than the person.
  let personLeft = 0;
  while (takeToken("u-mcp", "mutation", now).ok) personLeft++;
  assert.equal(personLeft, RATE_LIMITS.mutation.limit - clientLimit - 2);
  resetRateLimits();
});

test("§25.11 per-IP bucket: token + unauthenticated /mcp 60/minute; no registration bucket (§47.2)", () => {
  assert.deepEqual(RATE_LIMITS["mcp-ip"], { limit: 60, windowMs: 60 * 1000 });
  assert.equal("mcp-register" in RATE_LIMITS, false);
});

test("§47.11 a platform admin's identity-document fetches: 30/minute", () => {
  assert.deepEqual(RATE_LIMITS["mcp-client-fetch"], { limit: 30, windowMs: 60 * 1000 });
});

test("the bucket store is bounded: a new key beyond the cap evicts the least recently used one", async () => {
  const { MAX_TRACKED, trackedBucketCount } = await import("./rate-limit");
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  // The first key spends its whole allowance, then every other key arrives.
  for (let i = 0; i < 5; i++) takeToken("first", "public-submit", t0, 1);
  assert.equal(takeToken("first", "public-submit", t0, 1).ok, false);
  takeToken("kept", "public-submit", t0, 1);
  for (let i = 0; i < MAX_TRACKED - 2; i++) takeToken(`ip-${i}`, "public-read", t0, 1);
  assert.equal(trackedBucketCount(), MAX_TRACKED);
  // Using "kept" again makes "first" the least recently used.
  takeToken("kept", "public-submit", t0, 1);
  takeToken("one-more", "public-read", t0, 1);
  assert.equal(trackedBucketCount(), MAX_TRACKED, "the cap holds");
  // "first" was forgotten — a fresh allowance, never a refusal; "kept" still remembers its two.
  assert.equal(takeToken("first", "public-submit", t0, 1).ok, true);
  for (let i = 0; i < 3; i++) assert.equal(takeToken("kept", "public-submit", t0, 1).ok, true);
  assert.equal(takeToken("kept", "public-submit", t0, 1).ok, false);
});

test("a flood of new keys stays cheap: no request scans the whole store", async () => {
  resetRateLimits();
  const t0 = 1_800_000_000_000;
  const started = performance.now();
  for (let i = 0; i < 200_000; i++) takeToken(`flood-${i}`, "public-read", t0, 1);
  // A per-request scan of 50 000 entries would take minutes here; constant-time eviction, well under that.
  assert.ok(performance.now() - started < 5_000);
});
