import { useCallback, useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { BarChart3, Brain, Globe, Play, UserCog } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { RankIcon } from "@/components/life/RankIcon";
import { getOverallRank, getRankProgress } from "@/lib/rank";
import {
  COUNTRY_OPTIONS,
  IQ_SECTIONS,
  PASSES_TO_LEVEL_UP,
  countryFlag,
  type ClientQuestion,
  type IqSectionId,
} from "@/lib/iq-levels";
import {
  getIqDashboard,
  saveIqPlayer,
  startIqRound,
  type IqDashboardData,
} from "@/lib/iq.functions";
import { IqRound } from "./IqRound";
import { IqLeaderboard } from "./IqLeaderboard";
import { IqStats } from "./IqStats";

type SubTab = "practice" | "leaderboard" | "stats";

interface ActiveRound {
  roundId: string;
  section: IqSectionId;
  level: number;
  questions: ClientQuestion[];
  aiFallbackNotice?: string;
}

export function IqView() {
  const loadDashboard = useServerFn(getIqDashboard);
  const savePlayerFn = useServerFn(saveIqPlayer);
  const startRoundFn = useServerFn(startIqRound);

  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [data, setData] = useState<IqDashboardData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<SubTab>("practice");
  const [startingSection, setStartingSection] = useState<IqSectionId | null>(null);
  const [activeRound, setActiveRound] = useState<ActiveRound | null>(null);

  // Profile editor state
  const [editingProfile, setEditingProfile] = useState(false);
  const [displayName, setDisplayName] = useState("");
  const [country, setCountry] = useState("");
  const [showOnLeaderboard, setShowOnLeaderboard] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const res = await loadDashboard();
      setData(res);
      if (res.player) {
        setDisplayName(res.player.displayName);
        setCountry(res.player.country);
        setShowOnLeaderboard(res.player.showOnLeaderboard);
      } else {
        setEditingProfile(true);
      }
    } catch (err) {
      setLoadError(true);
      toast.error(err instanceof Error ? err.message : "Could not load Think progress");
    } finally {
      setLoading(false);
    }
  }, [loadDashboard]);

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data: u }) => {
      if (!mounted) return;
      const ok = Boolean(u.user);
      setSignedIn(ok);
      if (ok) {
        refresh();
      } else {
        setLoading(false);
      }
    });
    return () => {
      mounted = false;
    };
  }, [refresh]);

  const handleSaveProfile = async () => {
    const trimmed = displayName.trim();
    if (trimmed.length < 2) {
      toast.error("Please choose a display name (at least 2 characters).");
      return;
    }
    setSavingProfile(true);
    try {
      const player = await savePlayerFn({
        data: { displayName: trimmed, country, showOnLeaderboard },
      });
      setData((prev) => (prev ? { ...prev, player } : prev));
      setEditingProfile(false);
      toast.success("Thinker profile saved");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleStartRound = async (section: IqSectionId) => {
    setStartingSection(section);
    try {
      const res = await startRoundFn({ data: { section } });
      setActiveRound(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not start round");
    } finally {
      setStartingSection(null);
    }
  };

  if (signedIn === false) {
    return (
      <div className="mx-auto max-w-lg rounded-lg border border-border bg-card p-6 text-center space-y-3">
        <Brain className="mx-auto h-8 w-8 text-primary" />
        <h1 className="font-display text-xl font-semibold">Sign in to play Think</h1>
        <p className="text-sm text-muted-foreground">
          Think saves your levels, timing stats, and worldwide leaderboard score to your account.
          Open Settings to sign in first.
        </p>
      </div>
    );
  }

  if (activeRound) {
    return (
      <IqRound
        key={activeRound.roundId}
        roundId={activeRound.roundId}
        section={activeRound.section}
        level={activeRound.level}
        questions={activeRound.questions}
        aiFallbackNotice={activeRound.aiFallbackNotice}
        onExit={(shouldRefresh) => {
          setActiveRound(null);
          if (shouldRefresh) refresh();
        }}
        onPlayAgain={(sec) => {
          setActiveRound(null);
          handleStartRound(sec);
        }}
      />
    );
  }

  const totalPoints = data?.player?.totalPoints ?? 0;
  const rankProgress = getRankProgress(totalPoints);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold">Think</h1>
          <p className="mt-1 text-sm text-muted-foreground">Thinking practice · No time limit</p>
        </div>

        <div className="flex items-center gap-3 rounded-lg border border-border bg-card px-4 py-2.5">
          <RankIcon rank={rankProgress.rank} className="h-9 w-9" />
          <div>
            <div className="text-xs text-muted-foreground">Thinker rank</div>
            <div className="font-display text-sm font-semibold">
              {rankProgress.rank} · {totalPoints.toLocaleString("en-US")} pts
            </div>
            {rankProgress.nextRank && (
              <div className="text-[11px] text-muted-foreground">
                {rankProgress.pointsToNext.toLocaleString("en-US")} pts to {rankProgress.nextRank}
              </div>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setEditingProfile((v) => !v)}
            aria-label="Edit Thinker profile"
            title="Edit Thinker profile"
          >
            <UserCog className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {editingProfile && (
        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-sm font-semibold">Your Thinker profile</h2>
            {data?.player && (
              <Button variant="ghost" size="sm" onClick={() => setEditingProfile(false)}>
                Close
              </Button>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                className="text-xs font-medium text-muted-foreground"
                htmlFor="iq-display-name"
              >
                Display name
              </label>
              <Input
                id="iq-display-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Amara, Kwame, Ada"
                maxLength={40}
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-medium text-muted-foreground" htmlFor="iq-country">
                Country
              </label>
              <select
                id="iq-country"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                {COUNTRY_OPTIONS.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code ? `${countryFlag(c.code)} ${c.name}` : c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs text-muted-foreground">
              <Switch checked={showOnLeaderboard} onCheckedChange={setShowOnLeaderboard} />
              Show me on the worldwide leaderboard
            </label>
            <Button size="sm" onClick={handleSaveProfile} disabled={savingProfile}>
              {savingProfile ? "Saving…" : "Save profile"}
            </Button>
          </div>
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        Practice scores are not a clinical IQ measurement.
      </p>
      <div className="flex flex-wrap gap-2 border-b border-border pb-3">
        <Button
          size="sm"
          variant={subTab === "practice" ? "default" : "ghost"}
          onClick={() => setSubTab("practice")}
        >
          <Brain className="h-4 w-4" />
          Practice
        </Button>
        <Button
          size="sm"
          variant={subTab === "leaderboard" ? "default" : "ghost"}
          onClick={() => setSubTab("leaderboard")}
        >
          <Globe className="h-4 w-4" />
          Leaderboard
        </Button>
        <Button
          size="sm"
          variant={subTab === "stats" ? "default" : "ghost"}
          onClick={() => setSubTab("stats")}
        >
          <BarChart3 className="h-4 w-4" />
          My stats
        </Button>
      </div>

      {loadError ? (
        <div role="alert">
          <p>Think couldn’t load your progress.</p>
          <Button onClick={refresh}>Try again</Button>
        </div>
      ) : loading && !data ? (
        <div className="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground">
          Loading Think…
        </div>
      ) : subTab === "practice" ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {IQ_SECTIONS.map((sec) => {
            const prog = data?.sections.find((s) => s.section === sec.id);
            const lvl = prog?.level ?? 1;
            const pts = prog?.points ?? 0;
            const secRank = getOverallRank(pts);
            const acc =
              prog && prog.totalAnswered > 0
                ? `${Math.round((prog.totalCorrect / prog.totalAnswered) * 100)}%`
                : "New";
            const busy = startingSection === sec.id;
            return (
              <div
                key={sec.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-border bg-card p-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-semibold">{sec.name}</h2>
                    <span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">
                      Level {lvl}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-muted-foreground">{sec.description}</p>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5">
                      <RankIcon rank={secRank} className="h-4 w-4" />
                      {secRank} · {pts.toLocaleString("en-US")} pts
                    </span>
                    <span>
                      {acc} · {prog?.consecutivePasses ?? 0}/{PASSES_TO_LEVEL_UP} to lvl {lvl + 1}
                    </span>
                  </div>
                  <Button
                    className="w-full"
                    size="sm"
                    disabled={startingSection !== null || !data?.player || editingProfile}
                    onClick={() => handleStartRound(sec.id)}
                  >
                    <Play className="h-3.5 w-3.5" />
                    {busy ? "Preparing round…" : "Start 10-question round"}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      ) : subTab === "leaderboard" ? (
        <IqLeaderboard />
      ) : (
        <IqStats sections={data?.sections ?? []} history={data?.history ?? []} />
      )}
    </div>
  );
}
