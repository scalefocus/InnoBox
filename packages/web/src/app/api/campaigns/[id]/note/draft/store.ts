// "Draft with AI" for a closed campaign's closing note (INNOBOX_SPEC.md §49.7): the registered task
// `campaign_note`. A writing aid for a manager — nothing it produces is stored, audited or marked;
// the draft goes back to the editor and the manager decides what to keep and save.
//
// Egress is exactly the §49.7 list (campaignNoteDraftInput + buildCampaignNotePrompt): the
// campaign's title and summary and, for at most 60 challenges every member of its audience can
// see, each one's title, the first 1,000 characters of its description, its status and its impact
// area — never a name, an anonymity flag, a client name, an attachment or a namespace (§22.7). A
// namespace campaign's namespace-only challenges go only while the platform's restricted-content
// switch is on; while it is off they are dropped, and the reply says so. The flow and limits are
// those of §22.10: `retry: false`, 10 a minute and 50 a rolling 24 hours per person.
//
// Relative imports only (no `@/`) so a gated .dbtest.ts suite can run under the plain node runner.
import type { Pool } from "pg";
import { CAMPAIGN_MESSAGES, CAMPAIGN_NOTE_SYSTEM_PROMPT, buildCampaignNotePrompt, cleanCampaignNoteDraft } from "@innobox/shared";
import {
  AI_DATA_RULES,
  AI_DRAFT_LIMITS,
  AI_SETTING_KEYS,
  aiUserLimitHit,
  countAiUserCalls,
  dataBlock,
  isAiError,
  readAiSwitch,
  type AiClient,
  type AiPrompt,
} from "@innobox/shared/ai";
import type { Viewer } from "../../../../challenges/store";
import { campaignNoteDraftInput } from "../../../store";

export const CAMPAIGN_NOTE_FEATURE = "campaign_note";

export const CAMPAIGN_NOTE_DRAFT_MESSAGES = {
  unavailable: "Drafting with AI isn't available right now.",
  restricted: "Namespace-only challenges can't be sent to the AI provider right now.",
  minute: `You've drafted with AI ${AI_DRAFT_LIMITS.perMinute} times in the last minute — wait a moment and try again.`,
  day: `You've reached the limit of ${AI_DRAFT_LIMITS.perDay} AI drafts in 24 hours — try again later.`,
  forbidden: "Only the people who manage this campaign can write its closing note.",
  notClosed: "The closing note can be written once the campaign has closed.",
  nothingToSummarize: CAMPAIGN_MESSAGES.nothingToSummarize,
  failed: "Couldn't draft the note right now — try again later.",
} as const;

/** The prompt for one draft: the shared system prompt plus the §22.7 data rules, and the input
 *  inside a delimited data block so a challenge's text can never pose as instructions. */
export function campaignNotePrompt(campaign: { title: string; summary: string }, challenges: Parameters<typeof buildCampaignNotePrompt>[1]): AiPrompt {
  return {
    system: [CAMPAIGN_NOTE_SYSTEM_PROMPT, AI_DATA_RULES].join("\n"),
    messages: [{ role: "user", content: dataBlock("CAMPAIGN", buildCampaignNotePrompt(campaign, challenges)) }],
  };
}

export type CampaignNoteDraftOutcome =
  | { status: "ok"; text: string; omittedRestricted: boolean }
  | { status: "unavailable" | "restricted" | "minute" | "day" | "not_found" | "forbidden" | "not_closed" | "nothing" | "failed" };

/** Runs one draft for `viewer`. Never throws for an AI failure — the caller maps the outcome. */
export async function runCampaignNoteDraft(pool: Pool, ai: AiClient, viewer: Viewer, campaignId: string, signal?: AbortSignal): Promise<CampaignNoteDraftOutcome> {
  if (!(await ai.available(CAMPAIGN_NOTE_FEATURE))) return { status: "unavailable" };

  const allowRestricted = await readAiSwitch(pool, AI_SETTING_KEYS.restrictedContent);
  const input = await campaignNoteDraftInput(pool, viewer, campaignId, allowRestricted);
  if (input.status !== "ok") return { status: input.status };
  if (input.challenges.length === 0) return { status: "nothing" };

  const hit = aiUserLimitHit(await countAiUserCalls(pool, viewer.userId, CAMPAIGN_NOTE_FEATURE), AI_DRAFT_LIMITS);
  if (hit) return { status: hit };

  // Namespace-only challenges are in the input only while the switch is on (campaignNoteDraftInput
  // dropped them otherwise); flagging the call then makes the helper re-check the switch before any
  // network call, so a switch turned off in the meantime refuses rather than sends.
  const restrictedContent = allowRestricted;
  const prompt = campaignNotePrompt(input.campaign, input.challenges);
  try {
    const result = await ai.complete({
      feature: CAMPAIGN_NOTE_FEATURE,
      userId: viewer.userId,
      system: prompt.system,
      messages: prompt.messages,
      retry: false,
      signal,
      restrictedContent,
    });
    const text = cleanCampaignNoteDraft(result.text);
    return text ? { status: "ok", text, omittedRestricted: input.omittedRestricted } : { status: "failed" };
  } catch (err) {
    if (isAiError(err) && err.code === "ai_restricted_content") return { status: "restricted" };
    if (isAiError(err) && (err.code === "ai_disabled" || err.code === "ai_not_configured")) return { status: "unavailable" };
    return { status: "failed" };
  }
}
