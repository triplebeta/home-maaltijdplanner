import { expiringItems, stockCountIsDue } from "../emergencyStock/stock";
import { agreedMealId, membersWithoutVote } from "../planning/voting";
import { MemberId, PlannerState } from "../planning/types";
import { PushMessage } from "./pushNotifier";

export interface AddressedMessage {
  memberId: MemberId;
  message: PushMessage;
}

const EXPIRY_REMINDER_DAYS = 14;

/** Daily reminders: vote for today's dinner and use emergency stock that expires soon. */
export function dailyReminders(state: PlannerState, today: string): AddressedMessage[] {
  const reminders: AddressedMessage[] = [];
  const day = state.days.find((candidate) => candidate.date === today);
  if (day && !day.override && !agreedMealId(day, state.members)) {
    for (const member of membersWithoutVote(day, state.members)) {
      reminders.push({
        memberId: member.id,
        message: { title: "Wat eten we vandaag?", body: "Kies een van de drie opties.", url: "/" },
      });
    }
  }
  const expiring = expiringItems(state.emergencyStock, today, EXPIRY_REMINDER_DAYS);
  if (expiring.length > 0) {
    const names = expiring.map((item) => item.name).join(", ");
    for (const member of state.members) {
      reminders.push({
        memberId: member.id,
        message: { title: "Noodvoorraad bijna over datum", body: names, url: "/?tab=emergency" },
      });
    }
  }
  // Once a week at most, so an overdue count does not nag every day.
  if (stockCountIsDue(state, today) && new Date(`${today}T00:00:00Z`).getUTCDay() === 6) {
    for (const member of state.members) {
      reminders.push({
        memberId: member.id,
        message: { title: "Tijd voor de voorraadtelling", body: "Loop de voorraad even na in de app.", url: "/?tab=emergency" },
      });
    }
  }
  return reminders;
}

export function voteCastMessage(voterName: string, mealName: string, weekday: string, agreed: boolean): PushMessage {
  const title = agreed ? `Afgesproken voor ${weekday}` : `${voterName} heeft gekozen voor ${weekday}`;
  const body = agreed ? mealName : `${mealName}. Kies jij ook?`;
  return { title, body, url: "/" };
}
