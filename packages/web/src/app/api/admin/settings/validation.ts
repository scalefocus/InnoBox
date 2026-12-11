// Pure request-shape parsing for /api/admin/settings (INNOBOX_SPEC.md §14.3).
import { isDateFormat, isSupportedCurrency, parseStatusTargets, validatePrivacyNotice, type StatusTargets } from "@innobox/shared";
import type { AttachmentLimits } from "./store";
import { parseFeaturedLimit } from "../../challenges/featured-rules";

/** `httpStatus` 422 marks a well-formed request whose values the settings refuse (§50.10). */
export type Parsed<T> = { ok: true; value: T } | { ok: false; error: string; httpStatus?: 422 };

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

export interface SettingsPatch {
  dateFormat?: "eu" | "us";
  attachmentLimits?: AttachmentLimits;
  /** §13.2/§14.3 Featured challenges cap (1–6). */
  featuredLimit?: number;
  /** §14.11 the feedback-survey platform switch. */
  surveyEnabled?: boolean;
  /** §13.10 the bug-report platform switch. */
  bugReportsEnabled?: boolean;
  /** §23.10 the gamification switch. */
  gamificationEnabled?: boolean;
  /** §26.8 the hype switch. */
  hypeEnabled?: boolean;
  /** §49.9 the year in review switch. */
  yearInReviewEnabled?: boolean;
  /** §38.11 the feature-ideas switch. */
  featureIdeasEnabled?: boolean;
  /** §48.10 the impact tracking switch. */
  impactEnabled?: boolean;
  /** §48.10 the platform currency — an ISO 4217 code. */
  impactCurrency?: string;
  /** §24.2 the public submissions card: the switch and/or the privacy notice. */
  publicSubmissions?: { enabled?: boolean; privacyNotice?: string };
  /** §50.4 the status targets — the whole set. */
  statusTargets?: StatusTargets;
  /** §50.4 the weekly stuck-items e-mail switch. */
  stuckReportEnabled?: boolean;
}

const MAX_ATTACHMENTS_PER_ITEM = 50;
const MAX_UPLOAD_SIZE_MB = 200;
// The chunk size (and hence the max-upload floor) is 5 MB — the S3/MinIO multipart part minimum
// (§11). Below 5 MB a non-final part would be rejected by the object store on assembly.
const MIN_UPLOAD_SIZE_MB = 5;
const MIN_CHUNK_SIZE_MB = 5;

export function parseSettingsPatch(body: unknown): Parsed<SettingsPatch> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const rec = body as Record<string, unknown>;
  const value: SettingsPatch = {};

  if (rec.dateFormat !== undefined) {
    if (typeof rec.dateFormat !== "string" || !isDateFormat(rec.dateFormat)) return fail("dateFormat must be 'eu' or 'us'");
    value.dateFormat = rec.dateFormat;
  }

  if (rec.attachmentLimits !== undefined) {
    const limits = rec.attachmentLimits;
    if (typeof limits !== "object" || limits === null) return fail("attachmentLimits must be an object");
    const l = limits as Record<string, unknown>;
    if (typeof l.maxPerItem !== "number" || !Number.isInteger(l.maxPerItem) || l.maxPerItem < 1 || l.maxPerItem > MAX_ATTACHMENTS_PER_ITEM) {
      return fail(`maxPerItem must be an integer between 1 and ${MAX_ATTACHMENTS_PER_ITEM}`);
    }
    if (
      typeof l.maxUploadSizeMb !== "number" ||
      !Number.isInteger(l.maxUploadSizeMb) ||
      l.maxUploadSizeMb < MIN_UPLOAD_SIZE_MB ||
      l.maxUploadSizeMb > MAX_UPLOAD_SIZE_MB
    ) {
      return fail(`maxUploadSizeMb must be an integer between ${MIN_UPLOAD_SIZE_MB} and ${MAX_UPLOAD_SIZE_MB}`);
    }
    // chunkSizeMb (§11): 5 MB floor (S3 multipart part minimum) and never larger than the max
    // upload size (otherwise chunking could never trigger). Together these keep the two settings
    // jointly satisfiable — which is why the max-upload floor is also 5 MB.
    if (
      typeof l.chunkSizeMb !== "number" ||
      !Number.isInteger(l.chunkSizeMb) ||
      l.chunkSizeMb < MIN_CHUNK_SIZE_MB ||
      l.chunkSizeMb > l.maxUploadSizeMb
    ) {
      return fail(`chunkSizeMb must be an integer between ${MIN_CHUNK_SIZE_MB} and the max upload size (${l.maxUploadSizeMb} MB)`);
    }
    value.attachmentLimits = { maxPerItem: l.maxPerItem, maxUploadSizeMb: l.maxUploadSizeMb, chunkSizeMb: l.chunkSizeMb };
  }

  if (rec.featuredLimit !== undefined) {
    const limit = parseFeaturedLimit(rec.featuredLimit);
    if (!limit.ok) return fail(limit.error);
    value.featuredLimit = limit.value;
  }

  if (rec.surveyEnabled !== undefined) {
    if (typeof rec.surveyEnabled !== "boolean") return fail("surveyEnabled must be a boolean");
    value.surveyEnabled = rec.surveyEnabled;
  }

  if (rec.bugReportsEnabled !== undefined) {
    if (typeof rec.bugReportsEnabled !== "boolean") return fail("bugReportsEnabled must be a boolean");
    value.bugReportsEnabled = rec.bugReportsEnabled;
  }

  if (rec.gamificationEnabled !== undefined) {
    if (typeof rec.gamificationEnabled !== "boolean") return fail("gamificationEnabled must be a boolean");
    value.gamificationEnabled = rec.gamificationEnabled;
  }

  if (rec.hypeEnabled !== undefined) {
    if (typeof rec.hypeEnabled !== "boolean") return fail("hypeEnabled must be a boolean");
    value.hypeEnabled = rec.hypeEnabled;
  }

  if (rec.yearInReviewEnabled !== undefined) {
    if (typeof rec.yearInReviewEnabled !== "boolean") return fail("yearInReviewEnabled must be a boolean");
    value.yearInReviewEnabled = rec.yearInReviewEnabled;
  }

  if (rec.featureIdeasEnabled !== undefined) {
    if (typeof rec.featureIdeasEnabled !== "boolean") return fail("featureIdeasEnabled must be a boolean");
    value.featureIdeasEnabled = rec.featureIdeasEnabled;
  }

  if (rec.impactEnabled !== undefined) {
    if (typeof rec.impactEnabled !== "boolean") return fail("impactEnabled must be a boolean");
    value.impactEnabled = rec.impactEnabled;
  }

  if (rec.impactCurrency !== undefined) {
    if (!isSupportedCurrency(rec.impactCurrency)) return fail("impactCurrency must be a three-letter currency code");
    value.impactCurrency = rec.impactCurrency;
  }

  if (rec.publicSubmissions !== undefined) {
    const ps = rec.publicSubmissions;
    if (typeof ps !== "object" || ps === null || Array.isArray(ps)) return fail("publicSubmissions must be an object");
    const p = ps as Record<string, unknown>;
    const out: { enabled?: boolean; privacyNotice?: string } = {};
    if (p.enabled !== undefined) {
      if (typeof p.enabled !== "boolean") return fail("publicSubmissions.enabled must be a boolean");
      out.enabled = p.enabled;
    }
    if (p.privacyNotice !== undefined) {
      const notice = validatePrivacyNotice(p.privacyNotice);
      if (!notice.ok) return fail(notice.error);
      out.privacyNotice = notice.value;
    }
    if (out.enabled === undefined && out.privacyNotice === undefined) return fail("publicSubmissions must include enabled and/or privacyNotice");
    value.publicSubmissions = out;
  }

  if (rec.statusTargets !== undefined) {
    const targets = parseStatusTargets(rec.statusTargets);
    if (!targets.ok) return { ok: false, error: targets.error, httpStatus: 422 };
    value.statusTargets = targets.value;
  }

  if (rec.stuckReportEnabled !== undefined) {
    if (typeof rec.stuckReportEnabled !== "boolean") return fail("stuckReportEnabled must be a boolean");
    value.stuckReportEnabled = rec.stuckReportEnabled;
  }

  if (
    value.dateFormat === undefined &&
    value.attachmentLimits === undefined &&
    value.featuredLimit === undefined &&
    value.surveyEnabled === undefined &&
    value.bugReportsEnabled === undefined &&
    value.gamificationEnabled === undefined &&
    value.hypeEnabled === undefined &&
    value.yearInReviewEnabled === undefined &&
    value.featureIdeasEnabled === undefined &&
    value.impactEnabled === undefined &&
    value.impactCurrency === undefined &&
    value.publicSubmissions === undefined &&
    value.statusTargets === undefined &&
    value.stuckReportEnabled === undefined
  ) {
    return fail(
      "request must include at least one of: dateFormat, attachmentLimits, featuredLimit, surveyEnabled, bugReportsEnabled, gamificationEnabled, hypeEnabled, yearInReviewEnabled, featureIdeasEnabled, impactEnabled, impactCurrency, publicSubmissions, statusTargets, stuckReportEnabled",
    );
  }

  return { ok: true, value };
}

export function parseImpactAreaCreate(body: unknown): Parsed<{ name: string }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const name = (body as Record<string, unknown>).name;
  if (typeof name !== "string" || name.trim() === "") return fail("name is required");
  if (name.trim().length > 60) return fail("name must be at most 60 characters");
  return { ok: true, value: { name: name.trim() } };
}

export function parseImpactAreaPatch(body: unknown): Parsed<{ name?: string; active?: boolean }> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("request body must be a JSON object");
  const rec = body as Record<string, unknown>;
  const value: { name?: string; active?: boolean } = {};
  if (rec.name !== undefined) {
    if (typeof rec.name !== "string" || rec.name.trim() === "") return fail("name must be a non-blank string");
    if (rec.name.trim().length > 60) return fail("name must be at most 60 characters");
    value.name = rec.name.trim();
  }
  if (rec.active !== undefined) {
    if (typeof rec.active !== "boolean") return fail("active must be a boolean");
    value.active = rec.active;
  }
  if (value.name === undefined && value.active === undefined) return fail("request must include name and/or active");
  return { ok: true, value };
}
