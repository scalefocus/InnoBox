// Unit tests for the §49.9 campaign sweep's pure halves: which notices a campaign is due at a given
// moment (event 34 at the first running pass, stamped silently when first seen closed; event 35 at
// 72 hours for a run of 7 days or more, never after End now; event 37 once closed), the payload and
// e-mail each notice carries, and the digest job's send-time campaign check. Live-DB behaviour is in
// sweep.dbtest.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRoleSet } from "@innobox/shared";
import { campaignAnnouncementDetail, campaignNoticePayload, planCampaignNotices, type SweepCampaign } from "./sweep.js";
import { composeOutboxEmail } from "../notifications/dispatch.js";
import { campaignHeldRowOk } from "../notifications/digest.js";

const DAY = 24 * 60 * 60 * 1000;
const T0 = new Date("2026-11-01T09:00:00Z");
const at = (days: number) => new Date(T0.getTime() + days * DAY);

const campaign = (over: Partial<SweepCampaign> = {}): SweepCampaign => ({
  id: "11111111-1111-1111-1111-111111111111",
  scope: "org",
  namespace_id: null,
  namespace_slug: null,
  title: "Cut cloud costs",
  summary: "Ideas to spend less on the cloud.",
  starts_at: T0,
  ends_at: at(29),
  created_by: "creator",
  ended_by: null,
  launch_notified_at: null,
  closing_notified_at: null,
  results_notified_at: null,
  ...over,
});

test("planCampaignNotices: nothing while scheduled", () => {
  assert.deepEqual(planCampaignNotices(campaign(), at(-1)), { launched: null, closing: null, results: null });
});

test("planCampaignNotices: event 34 at the first running pass, once", () => {
  assert.equal(planCampaignNotices(campaign(), at(0)).launched, "send");
  assert.equal(planCampaignNotices(campaign({ launch_notified_at: at(0) }), at(1)).launched, null);
});

test("planCampaignNotices: a campaign first seen closed stamps 34 and 35 silently and sends 37", () => {
  assert.deepEqual(planCampaignNotices(campaign(), at(30)), { launched: "stamp", closing: "stamp", results: "send" });
});

test("planCampaignNotices: event 35 at 72 hours left, for a run of 7 days or more", () => {
  const c = campaign({ launch_notified_at: T0 });
  assert.equal(planCampaignNotices(c, at(25.9)).closing, null, "more than 72 hours left");
  assert.equal(planCampaignNotices(c, at(26)).closing, "send", "exactly 72 hours left");
  assert.equal(planCampaignNotices(campaign({ launch_notified_at: T0, ends_at: at(6) }), at(4)).closing, null, "a run under 7 days never gets it");
  assert.equal(planCampaignNotices(campaign({ launch_notified_at: T0, closing_notified_at: at(26) }), at(27)).closing, null, "never twice");
});

test("planCampaignNotices: never event 35 after End now; event 37 then", () => {
  const ended = campaign({ launch_notified_at: T0, ends_at: at(10), ended_by: "manager" });
  const plan = planCampaignNotices(ended, at(10.5));
  assert.equal(plan.closing, "stamp");
  assert.equal(plan.results, "send");
  assert.equal(planCampaignNotices(campaign({ results_notified_at: at(30) }), at(31)).results, null, "event 37 once");
});

test("campaignAnnouncementDetail: summary, namespace for a namespace campaign, the end in UTC in the date order", () => {
  const org = campaign({ ends_at: new Date("2026-11-30T23:59:00Z") });
  assert.equal(campaignAnnouncementDetail(org, false), "Ideas to spend less on the cloud.\nOpen until 30/11/2026 23:59 UTC");
  const ns = campaign({ scope: "namespace", namespace_id: "n", namespace_slug: "finance", ends_at: new Date("2026-11-30T23:59:00Z") });
  assert.equal(campaignAnnouncementDetail(ns, true), "Ideas to spend less on the cloud.\nIn /finance\nOpen until 11/30/2026 23:59 UTC");
});

test("campaignNoticePayload + composeOutboxEmail: the three notices' e-mails", () => {
  const c = campaign({ ends_at: new Date("2026-11-30T23:59:00Z") });
  const base = "https://innobox.example";
  const launched = composeOutboxEmail({ recipient_email: null, payload: campaignNoticePayload(c, "launched", false) as never }, base);
  assert.equal(launched.subject, "New campaign: Cut cloud costs");
  assert.match(launched.body, /Open until 30\/11\/2026 23:59 UTC/);
  assert.match(launched.body, new RegExp(`${base}/campaigns/${c.id}`));
  assert.match(launched.body, /campaign announcements are on\. Turn them off in your profile: https:\/\/innobox\.example\/profile$/);

  const closing = composeOutboxEmail({ recipient_email: null, payload: campaignNoticePayload(c, "closing", false) as never }, base);
  assert.equal(closing.subject, "Cut cloud costs closes soon");

  const results = campaignNoticePayload(c, "results", false);
  const mail = composeOutboxEmail({ recipient_email: null, payload: results as never }, base);
  assert.equal(mail.subject, "Campaign closed: Cut cloud costs");
  assert.equal(mail.body, `Cut cloud costs has closed. See the results.\n\n${base}/campaigns/${c.id}`, "title and link, no figure, no preference note");
  assert.equal(results.campaignId, c.id, "the trigger derives notifications.campaign_id from it");
});

const GLOBAL = "00000000-0000-0000-0000-000000000001";
const NS = "00000000-0000-0000-0000-000000000002";
const member = buildRoleSet([{ role: "member", namespaceId: NS }], { globalNamespaceId: GLOBAL });
const outsider = buildRoleSet([], { globalNamespaceId: GLOBAL });

test("campaignHeldRowOk: a held row about a namespace campaign is dropped once the recipient left", () => {
  const facts = { kind: "campaign" as const, challengeNumber: "", challengeTitle: "", campaignId: "k", campaignTitle: "T", campaignEvent: "launched" as const };
  const ns = { scope: "namespace" as const, namespaceId: NS, startsAt: at(0), endsAt: at(20) };
  assert.equal(campaignHeldRowOk(facts, ns, member, at(1)), true);
  assert.equal(campaignHeldRowOk(facts, ns, outsider, at(1)), false);
  assert.equal(campaignHeldRowOk(facts, null, member, at(1)), false, "a deleted campaign");
});

test("campaignHeldRowOk: a held event 35 is dropped once the campaign has closed", () => {
  const facts = { kind: "campaign" as const, challengeNumber: "", challengeTitle: "", campaignId: "k", campaignTitle: "T", campaignEvent: "closing" as const };
  const org = { scope: "org" as const, namespaceId: null, startsAt: at(0), endsAt: at(20) };
  assert.equal(campaignHeldRowOk(facts, org, outsider, at(19)), true);
  assert.equal(campaignHeldRowOk(facts, org, outsider, at(21)), false);
  assert.equal(campaignHeldRowOk({ ...facts, campaignEvent: "results" }, org, outsider, at(21)), true, "the results notice stays");
});

test("campaignHeldRowOk: rows about no campaign pass", () => {
  assert.equal(campaignHeldRowOk({ kind: "status", challengeNumber: "1", challengeTitle: "T" }, null, outsider, at(1)), true);
});
