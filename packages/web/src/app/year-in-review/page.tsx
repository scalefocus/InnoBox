"use client";
// /year-in-review (INNOBOX_SPEC.md §49.4): opens the caller's latest year. While they have none it
// says when the year in review opens; while the feature is off it shows the not-found state.
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { YIR_COPY, yearPath } from "@innobox/shared/year-in-review";
import { cachedGet } from "@/lib/ui";

export default function YearInReviewIndex() {
  const router = useRouter();
  const [state, setState] = useState<"loading" | "none" | "off">("loading");

  useEffect(() => {
    cachedGet<{ yearInReview?: { year: number | null } | null }>("/api/me")
      .then((me) => {
        const yir = me.yearInReview;
        if (!yir) return setState("off");
        if (yir.year === null) return setState("none");
        router.replace(yearPath(yir.year));
      })
      .catch(() => setState("off"));
  }, [router]);

  if (state === "loading") return null;
  return (
    <div className="card card-pad empty reveal" data-testid="yir-index">
      <div className="ico">{state === "none" ? "🗓️" : "🔍"}</div>
      <p className="muted" style={{ margin: 0 }}>
        {state === "none" ? YIR_COPY.notOpenYet : "That page doesn't exist."}
      </p>
    </div>
  );
}
