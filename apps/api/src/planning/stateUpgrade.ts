import seed from "../seed/seed.json";
import { PlannerState } from "./types";

/** Fills in parts of the state that were introduced after the stored state was first written. */
export function upgradeState(state: PlannerState): PlannerState {
  const defaults = seed as PlannerState;
  state.pantry ??= structuredClone(defaults.pantry);
  state.freezer ??= {};
  return state;
}
