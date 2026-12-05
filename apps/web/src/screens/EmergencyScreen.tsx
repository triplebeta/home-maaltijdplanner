import { useState } from "react";
import { api, euro, Overview } from "../api";
import type { Run } from "../App";

type StockRow = Overview["emergency"]["stock"][number];

const SLOT_LABELS = { breakfast: "Ontbijt", lunch: "Lunch", dinner: "Diner" } as const;

export function EmergencyScreen({ overview, run }: { overview: Overview; run: Run }) {
  const { emergency } = overview;
  const sufficient = emergency.daysCovered >= emergency.requiredDays;
  return (
    <section>
      <h2>Noodvoorraad</h2>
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

      <h3>Voorraad controleren</h3>
      {emergency.stock.map((item) => (
        <StockEditor key={item.id} item={item} run={run} />
      ))}
    </section>
  );
}

function StockEditor({ item, run }: { item: StockRow; run: Run }) {
  const [quantity, setQuantity] = useState(String(item.currentQuantity));
  const [bestBefore, setBestBefore] = useState(item.bestBefore ?? "");
  const changed = quantity !== String(item.currentQuantity) || bestBefore !== (item.bestBefore ?? "");
  const parsedQuantity = Number(quantity.replace(",", "."));

  return (
    <form
      className="card stock"
      onSubmit={(event) => {
        event.preventDefault();
        if (Number.isFinite(parsedQuantity)) void run(() => api.verifyStock(item.id, parsedQuantity, bestBefore || null));
      }}
    >
      <div>
        <strong>{item.name}</strong>
        <p className={item.shortfall > 0 ? "missing" : "ok"}>
          Doel {item.targetQuantity} {item.unit}
          {item.shortfall > 0 ? `, nog ${item.shortfall} nodig` : ", op peil"}
        </p>
        {item.note && <p className="muted">{item.note}</p>}
      </div>
      <div className="stock-inputs">
        <label>
          Aantal
          <input inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} />
        </label>
        <label>
          Houdbaar tot
          <input type="date" value={bestBefore} onChange={(event) => setBestBefore(event.target.value)} />
        </label>
        <button type="submit" className="primary" disabled={!changed}>Opslaan</button>
      </div>
    </form>
  );
}
