import { RankIcon } from "@/components/life/RankIcon";
import { getOverallRank } from "@/lib/rank";
import { IQ_SECTIONS } from "@/lib/iq-levels";
import type { IqSectionProgress } from "@/lib/iq.functions";

export function IqStats({
  sections,
  history,
}: {
  sections: IqSectionProgress[];
  history: { section: string; level: number; date: string }[];
}) {
  const totalAnswered = sections.reduce((s, x) => s + x.totalAnswered, 0);
  const totalCorrect = sections.reduce((s, x) => s + x.totalCorrect, 0);
  const overallAccuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Questions answered</div>
          <div className="mt-1 font-display text-2xl font-semibold">{totalAnswered}</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Overall accuracy</div>
          <div className="mt-1 font-display text-2xl font-semibold">{overallAccuracy}%</div>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <div className="text-xs text-muted-foreground">Highest section level</div>
          <div className="mt-1 font-display text-2xl font-semibold">
            Level {Math.max(1, ...sections.map((s) => s.level))}
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-3 font-medium">Section</th>
              <th className="px-4 py-3 font-medium">Level</th>
              <th className="px-4 py-3 font-medium">Accuracy</th>
              <th className="px-4 py-3 font-medium">Avg. time</th>
              <th className="px-4 py-3 font-medium text-right">Think rank & pts</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {sections.map((row) => {
              const meta = IQ_SECTIONS.find((s) => s.id === row.section);
              const acc =
                row.totalAnswered > 0
                  ? `${Math.round((row.totalCorrect / row.totalAnswered) * 100)}%`
                  : "—";
              const avgTime = row.avgTimeMs != null ? `${(row.avgTimeMs / 1000).toFixed(1)}s` : "—";
              const rankName = getOverallRank(row.points);
              return (
                <tr key={row.section}>
                  <td className="px-4 py-3 font-medium">{meta?.name ?? row.section}</td>
                  <td className="px-4 py-3">Level {row.level}</td>
                  <td className="px-4 py-3">{acc}</td>
                  <td className="px-4 py-3">{avgTime}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-2">
                      <RankIcon rank={rankName} className="h-5 w-5" />
                      <span className="text-xs text-muted-foreground">{rankName}</span>
                      <span className="font-display font-semibold">
                        {row.points.toLocaleString("en-US")}
                      </span>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {history.length > 0 && (
        <section className="border-t border-border pt-4">
          <h2 className="mb-3 font-display font-semibold">Recent rounds</h2>
          <ul className="divide-y divide-border">
            {history.map((r, i) => (
              <li key={`${r.date}-${i}`} className="flex justify-between gap-3 py-2 text-sm">
                <span>
                  {IQ_SECTIONS.find((s) => s.id === r.section)?.shortName ?? r.section} · Level{" "}
                  {r.level}
                </span>
                <time className="text-muted-foreground" dateTime={r.date}>
                  {new Date(r.date).toLocaleDateString("en-GB")}
                </time>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
