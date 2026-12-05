import { api, Overview, Recipe } from "../api";
import type { Run } from "../App";

const STAR_VALUES = [1, 2, 3, 4, 5];

/** Star rating of a meal by the signed-in member, with the other member's rating as text. */
export function Stars({ overview, meal, run }: { overview: Overview; meal: Recipe; run: Run }) {
  const mine = meal.ratings?.[overview.me.id] ?? 0;
  const others = overview.members
    .filter((member) => member.id !== overview.me.id && meal.ratings?.[member.id])
    .map((member) => `${member.displayName}: ${meal.ratings?.[member.id]}`);
  return (
    <div className="stars">
      <div role="group" aria-label={`Hoe lekker was ${meal.name}`}>
        {STAR_VALUES.map((value) => (
          <button
            key={value}
            className={value <= mine ? "on" : ""}
            style={{ animationDelay: `${value * 30}ms` }}
            aria-label={value === mine ? "Waardering wissen" : `${value} ${value === 1 ? "ster" : "sterren"}`}
            aria-pressed={value === mine}
            onClick={() => run(() => (value === mine ? api.clearRating(meal.id) : api.rateMeal(meal.id, value)))}
          >
            ★
          </button>
        ))}
      </div>
      {others.length > 0 && <small>{others.join(", ")} ★</small>}
    </div>
  );
}
