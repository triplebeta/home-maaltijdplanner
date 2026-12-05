import { resolve } from "node:path";
import { createRouter } from "./http/router";
import { parseMemberEmails } from "./household/identity";
import { DisabledPushNotifier, PushNotifier, WebPushNotifier } from "./notifications/pushNotifier";
import { BlobRepository } from "./persistence/blobRepository";
import { JsonFileRepository } from "./persistence/jsonFileRepository";
import { PlannerStateRepository } from "./persistence/plannerStateRepository";
import { amsterdamClock, PlannerService } from "./planning/plannerService";
import { PlannerState } from "./planning/types";
import seed from "./seed/seed.json";

type Environment = Record<string, string | undefined>;

function createRepository(env: Environment): PlannerStateRepository {
  const seedState = seed as PlannerState;
  if (env.PLANNER_STORAGE_CONNECTION_STRING) {
    return new BlobRepository(env.PLANNER_STORAGE_CONNECTION_STRING, "maaltijdplanner", "state.json", seedState);
  }
  return new JsonFileRepository(resolve(env.STATE_FILE ?? ".data/state.json"), seedState);
}

function createNotifier(env: Environment): PushNotifier {
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT) {
    return new WebPushNotifier(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT);
  }
  return new DisabledPushNotifier();
}

/** Composition root: wires adapters to the application service based on configuration. */
export function createApi(env: Environment) {
  const service = new PlannerService(createRepository(env), createNotifier(env), amsterdamClock);
  return createRouter(service, {
    identity: { memberByEmail: parseMemberEmails(env.MEMBER_EMAILS), allowDevHeader: env.DEV_AUTH === "true" },
    jobSecret: env.JOB_SECRET ?? "",
  });
}
