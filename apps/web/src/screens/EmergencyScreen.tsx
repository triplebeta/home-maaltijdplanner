import { useState } from "react";
import { euro, Overview } from "../api";
import type { Run } from "../App";
import { StockCount } from "./StockCount";

const SLOT_LABELS = { breakfast: "Ontbijt", lunch: "Lunch", dinner: "Diner" } as const;

export function EmergencyScreen({ overview, run }: { overview: Overview; run: Run }) {
  const { emergency } = overview;
  const sufficient = emergency.daysCovered >= emergency.requiredDays;
  const [countRequested, setCounting] = useState(false);
  const counting = countRequested && overview.stockCount.canManage;
  const stockCount = <StockCount overview={overview} run={run} counting={counting} setCounting={setCounting} />;
  if (counting) return <section>{stockCount}</section>;
  return (
    <section>
      <h2>Voorraad</h2>
      <div className={`card status ${sufficient ? "good" : "bad"}`}>
        <strong>{emergency.daysCovered} van {emergency.requiredDays} dagen gedekt</strong>
        <p>{sufficient ? "Genoeg voor drie dagen zonder stroom en water." : "Nog niet genoeg. Wat ontbreekt staat bij de boodschappen."}</p>
      </div>

      {emergency.expiringSoon.length > 0 && (
        <div className="card status bad">
          <strong>Binnenkort over datum</strong>
          <p>{emergency.expiringSoon.map((item) => `${item.name} (${item.bestBefore})`).join(", ")}</p>
        </div>
      )}

      <h3>Achter de hand</h3>
      {emergency.meals.map((meal) => (
        <article key={meal.id} className="card compact">
          <div>
            <strong>{meal.name}</strong>
            <p className="muted">{SLOT_LABELS[meal.slot]} · {euro(meal.estimatedTotalEuro)} voor twee</p>
          </div>
          <span className={meal.timesAvailable > 0 ? "count good" : "count bad"}>{meal.timesAvailable}×</span>
        </article>
      ))}

      {stockCount}
    </section>
  );
}
