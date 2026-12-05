import { api, Recipe } from "../api";
import type { Run } from "../App";

/** Shows whether a recipe suits an emergency and lets the household pick it as an emergency meal. */
export function EmergencyChoice({ recipe, run }: { recipe: Recipe; run: Run }) {
  const chosen = recipe.emergencyChoice === true;
  if (!recipe.emergency.suitable && !chosen) return null;
  return (
    <div className="emergency-choice">
      {recipe.emergency.suitable ? (
        <span className="pill today">Geschikt voor noodsituaties</span>
      ) : (
        <span className="pill warn">Niet in noodvoorraad: {recipe.emergency.notInStock.join(", ")}</span>
      )}
      <button className={chosen ? "chip on" : "chip neutral"} aria-pressed={chosen} onClick={() => run(() => api.chooseForEmergencies(recipe.id, !chosen))}>
        {chosen ? "Noodmaaltijd ✓" : "Kies als noodmaaltijd"}
      </button>
    </div>
  );
}
