import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Toaster } from "@/components/ui/sonner";
import { useAppData } from "@/lib/app-data";
import { AppShell, type TabId } from "@/components/life/AppShell";
import { ProductTour } from "@/components/life/ProductTour";
import { TourReplayCard } from "@/components/life/TourReplayCard";
import { z } from "zod";
import { Dashboard } from "@/components/life/Dashboard";
import { Today } from "@/components/life/Today";
import { Goals } from "@/components/life/Goals";
import { Tasks } from "@/components/life/Tasks";
import { BucketList } from "@/components/life/BucketList";
import { Skills } from "@/components/life/Skills";
import { DueBanner } from "@/components/life/DueBanner";
import { Overview } from "@/components/life/Overview";
import { Onboarding } from "@/components/life/Onboarding";
import { LifeGraphSteps } from "@/components/life/LifeGraphSteps";
import { CalendarView } from "@/components/life/CalendarView";
import { SettingsView } from "@/components/life/Settings";
import { GoalMarketplace } from "@/components/life/GoalMarketplace";
import { PluginsView } from "@/components/life/plugins/PluginsView";
import { JournalView } from "@/components/life/plugins/JournalView";
import { BooksView } from "@/components/life/plugins/BooksView";
import { IqView } from "@/components/life/plugins/IqView";
import { useAppSettingsEffects } from "@/hooks/use-app-settings";
import { APP_NAME } from "@/lib/site";
import { BookFinderReturn } from "@/components/life/plugins/BookFinderReturn";
import { AssistantFloater, AssistantSettingsCard, AssistantToolsCard } from "@/components/life/AssistantFloater";

export const Route = createFileRoute("/app")({
  validateSearch: z.object({
    onboarding: z.number().optional(),
  }),
  component: AppRoute,
  head: () => ({
    meta: [
      { title: `Your workspace — ${APP_NAME}` },
      {
        name: "description",
        content:
          `The ${APP_NAME} workspace: organize goals by skill, track milestones, manage tasks and schedule everything on your calendar.`,
      },
      { property: "og:title", content: `Your workspace — ${APP_NAME}` },
      { property: "og:description", content: "Goals, calendars, books, journaling and Think practice in your private workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
});

function AppRoute() {
  return (
    <>
      <Shell />
      <Toaster />
    </>
  );
}

function Shell() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const [tab, setTab] = useState<TabId>("dashboard");
  const [overviewView, setOverviewView] = useState<"tree" | "map">("tree");
  const [lifeGraphDone, setLifeGraphDone] = useState(false);
  const { goals, tasks, bucketList, settings, importMarketplaceGoal } = useAppData();
  useAppSettingsEffects();
  const stats = {
    goals: goals.filter((g) => g.status !== "completed").length,
    tasks: tasks.filter((t) => !t.done).length,
    bucket: bucketList.filter((b) => !b.achieved).length,
  };

  const needsOnboarding = search.onboarding === 1 || !settings.onboardedAt;
  const needsLifeGraph = needsOnboarding && !settings.jobRole && !lifeGraphDone;

  if (needsLifeGraph) {
    return <LifeGraphSteps onDone={() => setLifeGraphDone(true)} />;
  }

  if (needsOnboarding) {
    return (
      <Onboarding onFinish={() => navigate({ to: "/app", search: { onboarding: undefined } })} />
    );
  }

  return (
    <AppShell
      tab={tab}
      onTab={setTab}
      stats={stats}
      onHome={() => navigate({ to: "/" })}
      onSurvival={() => navigate({ to: "/survival" })}
    >
      <DueBanner onGoTasks={() => setTab("tasks")} />
      {tab === "dashboard" && <Dashboard />}
      {tab === "today" && (
        <Today
          onGoTasks={() => setTab("tasks")}
          onGoGoals={() => setTab("goals")}
          onGoCalendar={() => setTab("calendar")}
        />
      )}
      {tab === "calendar" && <CalendarView onGoTasks={() => setTab("tasks")} />}
      {tab === "overview" && <Overview view={overviewView} onViewChange={setOverviewView} />}
      {tab === "goals" && <Goals onGoMarketplace={() => setTab("marketplace")} />}
      {tab === "tasks" && <Tasks />}
      {tab === "bucket" && <BucketList />}
      {tab === "skills" && <Skills />}
      {tab === "plugins" && (
        <PluginsView
          onOpenBooks={() => setTab("books")}
          onOpenJournal={() => setTab("journal")}
          onOpenIq={() => setTab("iq")}
        />
      )}
      {tab === "books" && <BooksView />}
      {tab === "journal" && <JournalView />}
      {tab === "iq" && <IqView />}
      {tab === "settings" && (
        <>
          <TourReplayCard />
          <AssistantSettingsCard />
          <AssistantToolsCard />
          <SettingsView />
        </>
      )}
      {tab === "marketplace" && (
        <GoalMarketplace
          onImport={(t, opts) => {
            importMarketplaceGoal(t, opts);
            setTab("goals");
          }}
        />
      )}
      <AssistantFloater />
      <BookFinderReturn />
      <ProductTour tab={tab} onTab={setTab} onOverviewView={setOverviewView} />
    </AppShell>
  );
}
