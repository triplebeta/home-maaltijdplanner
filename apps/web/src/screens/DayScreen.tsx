import { useRef, useState } from "react";
import { api, DayView, euro, Overview } from "../api";
import type { Run } from "../App";
import { DaySchedule, WeekSchedule } from "./Schedule";
import { RecipePicker } from "./RecipePicker";
import { Stars } from "./Stars";

const SWIPE_THRESHOLD_PX = 60;

/** Today when it is planned, otherwise the first planned day after today, otherwise the last planned day. */
function startIndex(overview: Overview): number {
  const upcoming = overview.days.findIndex((day) => day.date >= overview.today);
  return upcoming === -1 ? overview.days.length - 1 : upcoming;
}

function dayTitle(day: DayView, today: string): string {
  const date = new Date(`${day.date}T12:00:00`);
  const label = date.toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "long" });
  return day.date === today ? `Vandaag, ${label}` : label;
}

export function DayScreen({ overview, run }: { overview: Overview; run: Run }) {
  const [index, setIndex] = useState(() => startIndex(overview));
  const touchStartX = useRef<number | null>(null);
  const [showWeek, setShowWeek] = useState(false);
  const day = overview.days[index];
  if (!day) return <p className="empty">Er is nog geen weekmenu.</p>;

  const move = (step: number) => setIndex((current) => Math.min(overview.days.length - 1, Math.max(0, current + step)));
  const name = (memberId: string) => overview.members.find((member) => member.id === memberId)?.displayName ?? memberId;
  const agreed = day.options.find((option) => option.meal.id === day.agreedMealId);

  return (
    <section
      onTouchStart={(event) => (touchStartX.current = event.touches[0]?.clientX ?? null)}
      onTouchEnd={(event) => {
        const endX = event.changedTouches[0]?.clientX;
        if (touchStartX.current === null || endX === undefined) return;
        const distance = endX - touchStartX.current;
        if (Math.abs(distance) > SWIPE_THRESHOLD_PX) move(distance < 0 ? 1 : -1);
        touchStartX.current = null;
      }}
    >
      <div className="day-nav">
        <button aria-label="Vorige dag" disabled={index === 0} onClick={() => move(-1)}>‹</button>
        <div>
          <h2>{dayTitle(day, overview.today)}</h2>
          <p className="muted">{day.context}</p>
        </div>
        <button aria-label="Volgende dag" disabled={index === overview.days.length - 1} onClick={() => move(1)}>›</button>
      </div>

      <div key={day.date} className="day-content">
      <DaySchedule overview={overview} day={day} run={run} />
      <button className="link" onClick={() => setShowWeek((shown) => !shown)}>
        {showWeek ? "Weekrooster sluiten" : "Weekrooster aanpassen"}
      </button>
      {showWeek && <WeekSchedule overview={overview} run={run} />}

      {day.override ? (
        <div className="card decided">
          <p className="badge">Iets anders</p>
          <h3>{day.override.description}</h3>
          <p className="muted">Doorgegeven door {name(day.override.recordedBy)}</p>
          <button className="ghost" onClick={() => run(() => api.backToOptions(day.date))}>Toch kiezen uit de opties</button>
        </div>
      ) : (
        <>
          {agreed && <p className="agreed">Jullie zijn het eens: {agreed.meal.name}</p>}
          {day.options.map((option) => {
            const mine = option.votedBy.includes(overview.me.id);
            const missing = option.meal.ingredients.filter((ingredient) => ingredient.missing);
            const stores = [...new Set(missing.map((ingredient) => ingredient.store))];
            return (
              <article key={option.meal.id} className={`card ${option.meal.id === day.agreedMealId ? "decided" : ""}`}>
                <h3>{option.meal.name}</h3>
                <p className="muted">
                  {option.meal.minutes} min · {option.meal.estimatedTotalEuro > 0 ? `${euro(option.meal.estimatedTotalEuro)} totaal` : "prijs onbekend"}
                  {option.meal.vegetarian ? " · vega" : ""}
                </p>
                {missing.length === 0 ? (
                  <p className="ok">Alles is in huis</p>
                ) : (
                  <p className="missing">
                    Nog halen bij {stores.join(", ")}{option.missingEuro > 0 ? ` (${euro(option.missingEuro)})` : ""}: {missing.map((ingredient) => ingredient.item).join(", ")}
                  </p>
                )}
                {option.meal.note && <p className="muted">{option.meal.note}</p>}
                <div className="vote-row">
                  <Stars overview={overview} meal={option.meal} run={run} />
                  <button
                    className={mine ? "primary active" : "primary"}
                    onClick={() => run(() => (mine ? api.retractVote(day.date) : api.vote(day.date, option.meal.id)))}
                  >
                    {mine ? "Mijn keuze ✓" : "Kies deze"}
                  </button>
                </div>
                <div className="card-footer">
                  <button className="link remove" onClick={() => run(() => api.removeOption(day.date, option.meal.id))}>
                    Verwijder dit maaltijdvoorstel
                  </button>
                  {option.votedBy.length > 0 && <span className="voters">Gekozen door {option.votedBy.map(name).join(" en ")}</span>}
                </div>
              </article>
            );
          })}
          <div className="card">
            <RecipePicker
              label="Zelf een gerecht plannen"
              recipes={overview.recipes}
              onPick={(recipe) => run(() => api.planMeal(day.date, recipe.id))}
            />
          </div>
          <OtherMealForm overview={overview} day={day} run={run} />
        </>
      )}
      </div>
    </section>
  );
}

function OtherMealForm({ overview, day, run }: { overview: Overview; day: DayView; run: Run }) {
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState("");
  const [usedMealIds, setUsedMealIds] = useState<string[]>([]);
  const availableMeals = overview.emergency.meals.filter((meal) => meal.timesAvailable > 0);

  if (!open) {
    return <button className="ghost wide" onClick={() => setOpen(true)}>We eten iets anders</button>;
  }
  const toggle = (mealId: string) =>
    setUsedMealIds((current) => (current.includes(mealId) ? current.filter((id) => id !== mealId) : [...current, mealId]));

  return (
    <form
      className="card"
      onSubmit={(event) => {
        event.preventDefault();
        void run(() => api.eatSomethingElse(day.date, description, usedMealIds)).then(() => setOpen(false));
      }}
    >
      <label>
        Wat eten jullie?
        <input value={description} maxLength={200} required placeholder="Bijv. uit eten bij Tassos" onChange={(event) => setDescription(event.target.value)} />
      </label>
      {availableMeals.length > 0 && (
        <fieldset>
          <legend>Gebruikt uit de noodvoorraad</legend>
          {availableMeals.map((meal) => (
            <label key={meal.id} className="check">
              <input type="checkbox" checked={usedMealIds.includes(meal.id)} onChange={() => toggle(meal.id)} />
              {meal.name}
            </label>
          ))}
        </fieldset>
      )}
      <div className="vote-row">
        <button type="button" className="ghost" onClick={() => setOpen(false)}>Annuleren</button>
        <button type="submit" className="primary">Opslaan</button>
      </div>
    </form>
  );
}
