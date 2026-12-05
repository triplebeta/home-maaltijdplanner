import { useState } from "react";
import { api, DayOption, DayView } from "../api";
import type { Run } from "../App";
import { MealFacts } from "./SwipeDeck";

const EXTRA_PORTION_CHOICES = [1, 2, 3, 4];
const CONFETTI_PIECES = 14;

/** The meal everyone eating at home approved, with the choice to cook extra portions for the freezer. */
export function MatchCard({ day, option, celebrate, run }: { day: DayView; option: DayOption; celebrate: boolean; run: Run }) {
  return (
    <article className={`card decided match ${celebrate ? "celebrate" : ""}`}>
      {celebrate && (
        <div className="confetti" aria-hidden="true">
          {Array.from({ length: CONFETTI_PIECES }, (_, piece) => (
            <i key={piece} style={{ "--piece": piece } as React.CSSProperties} />
          ))}
        </div>
      )}
      <p className="badge match-badge">{day.peopleEating > 1 ? "♥ Match" : "♥ Gekozen"}</p>
      <h3>{option.meal.name}</h3>
      <MealFacts option={option} />
      <ExtraPortions day={day} option={option} run={run} />
      <button className="link again" onClick={() => run(() => api.resetSwipes(day.date))}>Toch opnieuw kiezen</button>
    </article>
  );
}

/** Cooking extra portions of the matched meal for the freezer, or eating it from the freezer. */
function ExtraPortions({ day, option, run }: { day: DayView; option: DayOption; run: Run }) {
  const mealId = option.meal.id;
  const extra = day.freezerBatch?.mealId === mealId ? day.freezerBatch.portions : 0;
  const fromFreezer = day.usedFreezerMealId === mealId;
  const [wantsExtra, setWantsExtra] = useState(extra > 0);

  return (
    <div className="freezer">
      {!fromFreezer && (
        <label className="switch">
          <input
            type="checkbox"
            role="switch"
            checked={wantsExtra}
            onChange={(event) => {
              setWantsExtra(event.target.checked);
              if (!event.target.checked && extra > 0) void run(() => api.setFreezerBatch(day.date, mealId, 0));
            }}
          />
          <span className="switch-track" aria-hidden="true" />
          We maken hiervan extra porties
        </label>
      )}
      {!fromFreezer && wantsExtra && (
        <div className="extra-portions">
          <span>Voor hoeveel personen extra?</span>
          <div className="segmented" role="group" aria-label="Aantal extra porties">
            {EXTRA_PORTION_CHOICES.map((portions) => (
              <button
                key={portions}
                className={portions === extra ? "on" : ""}
                aria-pressed={portions === extra}
                onClick={() => run(() => api.setFreezerBatch(day.date, mealId, portions))}
              >
                {portions}
              </button>
            ))}
          </div>
          {extra > 0 && (
            <small className="muted">
              {extra} {extra === 1 ? "portie gaat" : "porties gaan"} naar de vriezer; de boodschappen tellen mee.
            </small>
          )}
        </div>
      )}
      {(fromFreezer || (option.canEatFromFreezer && !wantsExtra)) && (
        <button className={fromFreezer ? "chip on" : "chip neutral"} aria-pressed={fromFreezer} onClick={() => run(() => api.eatFromFreezer(day.date, mealId, !fromFreezer))}>
          {fromFreezer ? "We eten deze uit de vriezer ✓" : "Eet deze uit de vriezer"}
        </button>
      )}
    </div>
  );
}
