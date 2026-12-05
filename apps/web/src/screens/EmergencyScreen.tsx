import { useState } from "react";
import { api, euro, Overview } from "../api";
import { RecipePicker } from "./RecipePicker";
import type { Run } from "../App";
import { EmergencyChoice } from "./EmergencyChoice";
import { StockCount } from "./StockCount";

const SLOT_LABELS = { breakfast: "Ontbijt", lunch: "Lunch", dinner: "Diner" } as const;

export function EmergencyScreen({ overview, run }: { overview: Overview; run: Run }) {
  const { emergency } = overview;
  const sufficient = emergency.daysCovered >= emergency.requiredDays;
  const [counting, setCounting] = useState(false);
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

      <h3>Porties in de vriezer</h3>
      <article className="card">
        {overview.freezer.length === 0 && <p className="muted">Nog geen zelfgekookte porties in de vriezer. Eén portie is genoeg voor één persoon.</p>}
        {overview.freezer.map((entry) => (
          <div key={entry.mealId} className="freezer-row">
            <span>{entry.name}</span>
            <div className="mini-stepper">
              <button aria-label={`Minder ${entry.name}`} onClick={() => run(() => api.setFreezerStock(entry.mealId, entry.portions - 1))}>−</button>
              <strong>{entry.portions}</strong>
              <button aria-label={`Meer ${entry.name}`} onClick={() => run(() => api.setFreezerStock(entry.mealId, entry.portions + 1))}>+</button>
            </div>
          </div>
        ))}
        <RecipePicker
          label="Gerecht toevoegen dat al in de vriezer ligt"
          recipes={overview.recipes}
          onPick={(recipe) => run(() => api.setFreezerStock(recipe.id, (overview.freezer.find((entry) => entry.mealId === recipe.id)?.portions ?? 0) + 1))}
        />
      </article>

      <h3>Jullie noodrecepten</h3>
      {overview.recipes.filter((recipe) => recipe.emergencyChoice).length === 0 && (
        <p className="muted">Nog geen recepten gekozen. Bij Recepten staat een label bij gerechten die geschikt zijn.</p>
      )}
      {overview.recipes
        .filter((recipe) => recipe.emergencyChoice)
        .map((recipe) => (
          <article key={recipe.id} className="card">
            <strong>{recipe.name}</strong>
            <p className="muted">{recipe.ingredients.map((ingredient) => ingredient.item).join(", ")}</p>
            <EmergencyChoice recipe={recipe} run={run} />
          </article>
        ))}

      {stockCount}
    </section>
  );
}
