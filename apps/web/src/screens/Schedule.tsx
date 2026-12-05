import { api, DayView, Overview } from "../api";
import type { Run } from "../App";

const LOCATIONS: { id: DayView["workLocation"]; label: string }[] = [
  { id: "home", label: "Thuis" },
  { id: "office", label: "Kantoor" },
  { id: "off", label: "Vrij" },
];

function ScheduleControls({ overview, day, run }: { overview: Overview; day: DayView; run: Run }) {
  const toggleAbsent = (memberId: string) => {
    const absent = day.absentMemberIds.includes(memberId)
      ? day.absentMemberIds.filter((id) => id !== memberId)
      : [...day.absentMemberIds, memberId];
    void run(() => api.setSchedule(day.date, day.workLocation, absent));
  };
  return (
    <div className="schedule">
      <div className="segmented" role="group" aria-label="Werkdag">
        {LOCATIONS.map((location) => (
          <button
            key={location.id}
            className={day.workLocation === location.id ? "on" : ""}
            onClick={() => run(() => api.setSchedule(day.date, location.id, day.absentMemberIds))}
          >
            {location.label}
          </button>
        ))}
      </div>
      <div className="chips" role="group" aria-label="Wie eet mee">
        {overview.members.map((member) => {
          const eats = !day.absentMemberIds.includes(member.id);
          return (
            <button key={member.id} className={eats ? "chip on" : "chip"} aria-pressed={eats} onClick={() => toggleAbsent(member.id)}>
              {member.displayName} {eats ? "eet mee" : "eet niet mee"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Work location and who eats at home, for the day shown. */
export function DaySchedule(props: { overview: Overview; day: DayView; run: Run }) {
  return (
    <div className="card">
      <ScheduleControls {...props} />
      {props.day.peopleEating < props.overview.members.length && (
        <p className="muted">
          {props.day.peopleEating === 0 ? "Niemand eet thuis." : `Koken voor ${props.day.peopleEating} persoon.`}
        </p>
      )}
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
