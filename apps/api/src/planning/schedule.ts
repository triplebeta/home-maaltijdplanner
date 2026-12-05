import { DayPlan, DomainError, Member, MemberId, PlannerState, WorkLocation } from "./types";
import { findDay } from "./voting";

const CONTEXT_BY_LOCATION: Record<WorkLocation, string> = {
  home: "thuiswerkdag, eten 17:30",
  office: "kantoordag, eten 18:30, max 30 min",
  off: "vrije dag, tijd om uitgebreid te koken",
};

/** Work location of a day; days planned before this was stored derive it from their context text. */
export function workLocationOf(day: DayPlan): WorkLocation {
  if (day.workLocation) return day.workLocation;
  if (day.context.includes("kantoor")) return "office";
  if (day.context.includes("thuis")) return "home";
  return "off";
}

export function membersEating(day: DayPlan, members: Member[]): Member[] {
  const absent = day.absentMemberIds ?? [];
  return members.filter((member) => !absent.includes(member.id));
}

export function setDaySchedule(
  state: PlannerState,
  date: string,
  workLocation: WorkLocation,
  absentMemberIds: MemberId[],
): void {
  const day = findDay(state, date);
  const unknown = absentMemberIds.filter((memberId) => !state.members.some((member) => member.id === memberId));
  if (unknown.length > 0) throw new DomainError(`Unknown members: ${unknown.join(", ")}`, "invalid");
  if (workLocationOf(day) !== workLocation) day.context = CONTEXT_BY_LOCATION[workLocation];
  day.workLocation = workLocation;
  day.absentMemberIds = [...new Set(absentMemberIds)];
}
