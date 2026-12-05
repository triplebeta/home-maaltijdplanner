import { api, CookingTime, DayView, Overview } from "../api";
import type { Run } from "../App";

const COOKING_TIMES: { id: CookingTime; label: string }[] = [
  { id: "little", label: "Weinig" },
  { id: "normal", label: "Normaal" },
  { id: "much", label: "Veel" },
];

export const COOKING_TIME_TEXT: Record<CookingTime, string> = {
  little: "weinig kooktijd, tot 20 min",
  normal: "normale kooktijd, tot 35 min",
  much: "veel kooktijd",
};

function ScheduleControls({ overview, day, run }: { overview: Overview; day: DayView; run: Run }) {
  const toggleAbsent = (memberId: string) => {
    const absent = day.absentMemberIds.includes(memberId)
      ? day.absentMemberIds.filter((id) => id !== memberId)
      : [...day.absentMemberIds, memberId];
    void run(() => api.setSchedule(day.date, {}, absent));
  };
  return (
    <div className="schedule">
      {overview.members.map((member) => {
        const eats = !day.absentMemberIds.includes(member.id);
        return (
          <div key={member.id} className="member-row">
            <button className={eats ? "chip on" : "chip"} aria-pressed={eats} onClick={() => toggleAbsent(member.id)}>
              {member.displayName} {eats ? "eet mee" : "eet niet mee"}
            </button>
            <div className={eats ? "segmented" : "segmented dimmed"} role="group" aria-label={`Kooktijd van ${member.displayName}`}>
              {COOKING_TIMES.map((time) => (
                <button
                  key={time.id}
                  className={day.cookingTime[member.id] === time.id ? "on" : ""}
                  onClick={() => run(() => api.setSchedule(day.date, { [member.id]: time.id }, day.absentMemberIds))}
                >
                  {time.label}
                </button>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Who eats at home and how much cooking time each member has, for the day shown. */
export function DaySchedule(props: { overview: Overview; day: DayView; run: Run }) {
  return (
    <div className="card">
      <p className="muted schedule-title">Tijd om te koken</p>
      <ScheduleControls {...props} />
    </div>
  );
}

/** The same controls for every planned day, to set up the week in one go. */
export function WeekSchedule({ overview, run }: { overview: Overview; run: Run }) {
  return (
    <div className="card">
      {overview.days
        .filter((day) => day.date >= overview.today)
        .map((day) => (
          <div key={day.date} className="week-row">
            <strong>{new Date(`${day.date}T12:00:00`).toLocaleDateString("nl-NL", { weekday: "long", day: "numeric", month: "short" })}</strong>
            <ScheduleControls overview={overview} day={day} run={run} />
          </div>
        ))}
    </div>
  );
}
