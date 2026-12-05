import { useCallback, useEffect, useState } from "react";
import { api, devMember, Overview, setDevMember } from "./api";
import { enablePush } from "./push";
import { DayScreen } from "./screens/DayScreen";
import { EmergencyScreen } from "./screens/EmergencyScreen";
import { RecipesScreen } from "./screens/RecipesScreen";
import { ShoppingScreen } from "./screens/ShoppingScreen";

type Tab = "day" | "shopping" | "emergency" | "recipes";

const TABS: { id: Tab; label: string }[] = [
  { id: "day", label: "Eten" },
  { id: "shopping", label: "Boodschappen" },
  { id: "emergency", label: "Voorraad" },
  { id: "recipes", label: "Recepten" },
];

function initialTab(): Tab {
  const requested = new URLSearchParams(window.location.search).get("tab");
  return TABS.some((tab) => tab.id === requested) ? (requested as Tab) : "day";
}

export function App() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>(initialTab);

  /** Runs an API call and shows its resulting overview, or the error. */
  const run = useCallback(async (action: () => Promise<Overview>) => {
    try {
      setOverview(await action());
      setError(null);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Er ging iets mis.");
    }
  }, []);

  useEffect(() => {
    void run(api.overview);
    const refresh = () => document.visibilityState === "visible" && void run(api.overview);
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, [run]);

  if (!overview) return <main className="loading">{error ?? "Laden…"}</main>;

  return (
    <>
      <header className="topbar">
        <h1>Maaltijdplanner</h1>
        <div className="topbar-actions">
          {import.meta.env.DEV && (
            <select
              aria-label="Ontwikkelmodus: wie ben ik"
              value={devMember()}
              onChange={(event) => {
                setDevMember(event.target.value);
                void run(api.overview);
              }}
            >
              {overview.members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.displayName}
                </option>
              ))}
            </select>
          )}
          <button className="ghost" onClick={async () => setNotice(await enablePush().catch(() => "Meldingen aanzetten is mislukt."))}>
            Meldingen
          </button>
        </div>
      </header>
      {notice && <p className="notice" onClick={() => setNotice(null)}>{notice}</p>}
      {error && <p className="error">{error}</p>}
      <main>
        {tab === "day" && <DayScreen overview={overview} run={run} />}
        {tab === "shopping" && <ShoppingScreen overview={overview} />}
        {tab === "emergency" && <EmergencyScreen overview={overview} run={run} />}
        {tab === "recipes" && <RecipesScreen overview={overview} run={run} />}
      </main>
      <nav className="tabs">
        {TABS.map((item) => (
          <button key={item.id} className={item.id === tab ? "active" : ""} onClick={() => setTab(item.id)}>
            {item.label}
            {item.id === "emergency" && overview.emergency.daysCovered < overview.emergency.requiredDays && (
              <span className="dot" aria-label="onder de norm" />
            )}
          </button>
        ))}
      </nav>
    </>
  );
}

export type Run = (action: () => Promise<Overview>) => Promise<void>;
