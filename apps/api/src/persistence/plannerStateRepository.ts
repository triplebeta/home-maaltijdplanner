import { PlannerState } from "../planning/types";

export interface LoadedState {
  state: PlannerState;
  /** Opaque version used for optimistic concurrency. */
  version: string;
}

export class ConcurrentUpdateError extends Error {}

export interface PlannerStateRepository {
  load(): Promise<LoadedState>;
  /** Throws ConcurrentUpdateError when the stored state changed since `version` was loaded. */
  save(state: PlannerState, version: string): Promise<void>;
}
