import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Globe, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { RankIcon } from "@/components/life/RankIcon";
import { getOverallRank } from "@/lib/rank";
import { countryFlag, IQ_SECTIONS, type IqSectionId } from "@/lib/iq-levels";
import { getIqLeaderboard, type LeaderboardEntry } from "@/lib/iq.functions";
import { cn } from "@/lib/utils";

export function IqLeaderboard() {
  const fetchLeaderboard = useServerFn(getIqLeaderboard);
  const [section, setSection] = useState<"all" | IqSectionId>("all");
  const [period, setPeriod] = useState<"all" | "week">("all");
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    fetchLeaderboard({ data: { section, period } })
      .then((res) => {
        if (active) setEntries(res.entries);
      })
      .catch(() => {
        if (active) setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [section, period, fetchLeaderboard, retry]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={section === "all" ? "default" : "outline"}
            onClick={() => setSection("all")}
          >
            Overall
          </Button>
          {IQ_SECTIONS.map((s) => (
            <Button
              key={s.id}
              size="sm"
              variant={section === s.id ? "default" : "outline"}
              onClick={() => setSection(s.id)}
            >
              {s.shortName}
            </Button>
          ))}
        </div>

        <div className="flex gap-1.5">
          <Button
            size="sm"
            variant={period === "all" ? "secondary" : "ghost"}
            onClick={() => setPeriod("all")}
          >
            All time
          </Button>
          <Button
            size="sm"
            variant={period === "week" ? "secondary" : "ghost"}
            onClick={() => setPeriod("week")}
          >
            This week
          </Button>
        </div>
      </div>

      {error ? (
        <div role="alert" className="py-6">
          <p>Rankings couldn’t load.</p>
          <Button variant="outline" onClick={() => setRetry((r) => r + 1)}>
            Try again
          </Button>
        </div>
      ) : loading ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Loading worldwide rankings…
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center space-y-2">
          <Globe className="mx-auto h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium">No rankings yet for this view</p>
          <p className="text-xs text-muted-foreground">
            Complete a round and keep "Show me on the leaderboard" enabled to claim the top spot.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <div className="divide-y divide-border">
            {entries.map((entry) => {
              const rankName = getOverallRank(entry.points);
              return (
                <div
                  key={`${entry.rank}-${entry.displayName}`}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 text-sm",
                    entry.isMe && "bg-primary/5",
                  )}
                >
                  <span className="w-7 shrink-0 text-center font-display font-semibold text-muted-foreground">
                    {entry.rank <= 3 ? (
                      <Trophy className="mx-auto h-4 w-4 text-primary" />
                    ) : (
                      `#${entry.rank}`
                    )}
                  </span>
                  <span className="text-base leading-none" aria-hidden="true">
                    {countryFlag(entry.country)}
                  </span>
                  <RankIcon rank={rankName} className="h-6 w-6 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">
                      {entry.displayName}
                      {entry.isMe && (
                        <span className="ml-1.5 text-xs font-normal text-muted-foreground">
                          (You)
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground">{rankName}</div>
                  </div>
                  <div className="shrink-0 text-right font-display font-semibold">
                    {entry.points.toLocaleString("en-US")} pts
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
