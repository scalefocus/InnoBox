"use client";
// A challenge's campaign as one chip (INNOBOX_SPEC.md §49.10): on the gallery cards after the topic
// chips, and in the detail page's Campaign row. Its title, linking to the campaign's page. The API
// sends `campaign` only to a viewer who can see the campaign (null otherwise), so nothing here
// decides visibility. Inside a card — itself a link — a nested anchor is invalid HTML, so there the
// chip is a link-role span that navigates on its own and keeps the click from opening the card.
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { KeyboardEvent, MouseEvent } from "react";
import type { CampaignRef } from "@innobox/shared/campaigns";

export function campaignHref(id: string): string {
  return `/campaigns/${encodeURIComponent(id)}`;
}

export function CampaignChip({ campaign, insideLink = false }: { campaign: CampaignRef | null | undefined; insideLink?: boolean }) {
  const router = useRouter();
  if (!campaign) return null;
  const href = campaignHref(campaign.id);
  const title = `Campaign: ${campaign.title}`;
  if (!insideLink) {
    return (
      <Link href={href} className="chip campaign-chip" title={title} data-testid="campaign-chip">
        {campaign.title}
      </Link>
    );
  }
  const go = (e: MouseEvent | KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    router.push(href);
  };
  return (
    <span
      role="link"
      tabIndex={0}
      className="chip campaign-chip"
      title={title}
      data-testid="campaign-chip"
      onClick={go}
      onKeyDown={(e) => {
        if (e.key === "Enter") go(e);
      }}
    >
      {campaign.title}
    </span>
  );
}
