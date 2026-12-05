import { useRef, useState } from "react";
import { DayOption, euro, ingredientLine } from "../api";

const DECIDE_THRESHOLD_PX = 90;
const FLY_OUT_MS = 200;

/** What a proposal costs in time, money and shopping; shared by the swipe card and the matched meal. */
export function MealFacts({ option }: { option: DayOption }) {
  const missing = option.meal.ingredients.filter((ingredient) => ingredient.missing);
  const stores = [...new Set(missing.map((ingredient) => ingredient.store))];
  return (
    <>
      <p className="muted">
        {option.minutes} min · {option.meal.estimatedTotalEuro > 0 ? `${euro(option.meal.estimatedTotalEuro)} totaal` : "prijs onbekend"}
        {option.meal.vegetarian ? " · vega" : ""}
      </p>
      {(option.frozenPortions > 0 || !option.fitsCookingTime) && (
        <p>
          {option.frozenPortions > 0 && (
            <span className="pill frozen">
              {option.frozenPortions} {option.frozenPortions === 1 ? "portie" : "porties"} in de vriezer
            </span>
          )}
          {!option.fitsCookingTime && <span className="pill warn">Duurt langer dan de kooktijd</span>}
        </p>
      )}
      {option.meal.note && <p className="muted">{option.meal.note}</p>}
      {option.meal.ingredients.length > 0 && (
        <>
          <p className="ingredients-title">Ingrediënten voor 2 personen</p>
          <ul className="ingredients">
            {option.meal.ingredients.map((ingredient) => (
              <li key={ingredient.item} className={ingredient.missing ? "to-buy" : ""}>{ingredientLine(ingredient)}</li>
            ))}
          </ul>
        </>
      )}
      {missing.length === 0 ? (
        <p className="ok">Alles is in huis</p>
      ) : (
        <p className="missing">
          Rood is nog te halen bij {stores.join(", ")}{option.missingEuro > 0 ? ` (${euro(option.missingEuro)})` : ""}
        </p>
      )}
    </>
  );
}

/**
 * One proposal that is dragged or tapped away: to the right approves it, to the left rejects it.
 * Give it the meal id as key, so every proposal starts in the middle.
 */
export function SwipeCard({
  option,
  position,
  onDecide,
}: {
  option: DayOption;
  position: string;
  onDecide: (approved: boolean) => Promise<void>;
}) {
  const [offset, setOffset] = useState(0);
  const [leaving, setLeaving] = useState<boolean | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartX = useRef<number | null>(null);

  const decide = (approved: boolean) => {
    if (leaving !== null) return;
    setLeaving(approved);
    window.setTimeout(() => {
      // When saving fails the card comes back, so the member can try again.
      void onDecide(approved).finally(() => {
        setLeaving(null);
        setOffset(0);
      });
    }, FLY_OUT_MS);
  };

  const shift = leaving === null ? offset : leaving ? 520 : -520;
  const leaning = leaving ?? (Math.abs(offset) > 24 ? offset > 0 : null);

  return (
    <div className="swipe">
      <article
        className={`card swipe-card ${dragging ? "" : "settling"}`}
        style={{ transform: `translateX(${shift}px) rotate(${shift / 28}deg)`, opacity: leaving === null ? 1 : 0 }}
        onPointerDown={(event) => {
          if (leaving !== null) return;
          dragStartX.current = event.clientX;
          setDragging(true);
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (dragStartX.current !== null) setOffset(event.clientX - dragStartX.current);
        }}
        onPointerUp={() => {
          if (dragStartX.current === null) return;
          dragStartX.current = null;
          setDragging(false);
          if (Math.abs(offset) >= DECIDE_THRESHOLD_PX) decide(offset > 0);
          else setOffset(0);
        }}
        onPointerCancel={() => {
          dragStartX.current = null;
          setDragging(false);
          setOffset(0);
        }}
      >
        {leaning !== null && <span className={`stamp ${leaning ? "yes" : "no"}`}>{leaning ? "Ja" : "Nee"}</span>}
        <p className="swipe-top">
          {option.meal.category && <span className="pill category">{option.meal.category}</span>}
          <span className="muted">{position}</span>
        </p>
        <h3>{option.meal.name}</h3>
        <MealFacts option={option} />
      </article>
      <div className="swipe-actions">
        <button className="swipe-button no" aria-label={`Nee, geen ${option.meal.name}`} onClick={() => decide(false)}>✕</button>
        <span className="muted">Swipe naar links voor nee, naar rechts voor ja</span>
        <button className="swipe-button yes" aria-label={`Ja, ${option.meal.name}`} onClick={() => decide(true)}>♥</button>
      </div>
    </div>
  );
}
