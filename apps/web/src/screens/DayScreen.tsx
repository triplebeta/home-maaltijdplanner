import { useEffect, useRef, useState } from "react";
import { api, DayView, Overview } from "../api";
import type { Run } from "../App";
import { MatchCard } from "./MatchCard";
import { COOKING_TIME_TEXT, DaySchedule, WeekSchedule } from "./Schedule";
import { RecipePicker } from "./RecipePicker";
import { SwipeCard } from "./SwipeDeck";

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

/** True from the moment a day gets its match while it is on screen, so only a fresh match is celebrated. */
function useFreshMatch(day: DayView | undefined): boolean {
  const seen = useRef<{ date: string; matched: boolean } | null>(null);
  const [freshOn, setFreshOn] = useState<string | null>(null);
  useEffect(() => {
    if (!day) return;
    const matched = day.agreedMealId !== null;
    const before = seen.current;
    if (before?.date === day.date && !before.matched && matched) setFreshOn(day.date);
    if (!matched) setFreshOn(null);
    seen.current = { date: day.date, matched };
  }, [day?.date, day?.agreedMealId]);
  return day !== undefined && freshOn === day.date;
}

export function DayScreen({ overview, run }: { overview: Overview; run: Run }) {
  const [index, setIndex] = useState(() => startIndex(overview));
  const [showWeek, setShowWeek] = useState(false);
  const day = overview.days[index];
  const freshMatch = useFreshMatch(day);
  if (!day) return <p className="empty">Er is nog geen weekmenu.</p>;

  const move = (step: number) => setIndex((current) => Math.min(overview.days.length - 1, Math.max(0, current + step)));
  const name = (memberId: string) => overview.members.find((member) => member.id === memberId)?.displayName ?? memberId;
  const agreed = day.options.find((option) => option.meal.id === day.agreedMealId);
  const next = day.options.find((option) => option.mySwipe === null);
  const seenCount = day.options.filter((option) => option.mySwipe !== null).length;

  return (
    <section>
      <div className="day-nav">
        <button aria-label="Vorige dag" disabled={index === 0} onClick={() => move(-1)}>‹</button>
        <div>
          <h2>{dayTitle(day, overview.today)}</h2>
          <p className="muted">{COOKING_TIME_TEXT[day.availableCookingTime]}</p>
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
            <button className="ghost" onClick={() => run(() => api.backToOptions(day.date))}>Toch kiezen uit de voorstellen</button>
          </div>
        ) : agreed ? (
          <MatchCard day={day} option={agreed} celebrate={freshMatch} run={run} />
        ) : (
          <>
            {next ? (
              <SwipeCard
                key={next.meal.id}
                option={next}
                position={`Voorstel ${seenCount + 1} van ${day.options.length}`}
                onDecide={(approved) => run(() => api.swipe(day.date, next.meal.id, approved))}
              />
            ) : (
              <AllSeen overview={overview} day={day} run={run} />
            )}
            <div className="card">
              <RecipePicker
                label="Zelf een gerecht voorstellen"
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

/** Shown when the member swiped every proposal of a day and there is no match (yet). */
function AllSeen({ overview, day, run }: { overview: Overview; day: DayView; run: Run }) {
  const approved = day.options.filter((option) => option.mySwipe).map((option) => option.meal.name);
  const waitingFor = day.stillSwipingMemberIds
    .filter((memberId) => memberId !== overview.me.id)
    .map((memberId) => overview.members.find((member) => member.id === memberId)?.displayName ?? memberId);
  return (
    <div className="card all-seen">
      <h3>{day.options.length === 0 ? "Er zijn geen voorstellen voor deze dag" : "Je hebt alle voorstellen gezien"}</h3>
      {approved.length > 0 && <p className="muted">Jouw ja: {approved.join(", ")}</p>}
      {day.options.length > 0 && (
        <p>
          {waitingFor.length > 0
            ? `Nog geen match. ${waitingFor.join(" en ")} is nog aan het kiezen.`
            : "Geen match deze keer. Swipe opnieuw of stel zelf een gerecht voor."}
        </p>
      )}
      {day.options.length > 0 && <button className="primary" onClick={() => run(() => api.resetSwipes(day.date))}>Opnieuw swipen</button>}
    </div>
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
