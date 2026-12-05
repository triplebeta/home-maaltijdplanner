import { timingSafeEqual } from "node:crypto";
import { z, ZodError } from "zod";
import { IdentityConfig, RequestHeaders, resolveMember } from "../household/identity";
import { PlannerService } from "../planning/plannerService";
import { DomainError, Member } from "../planning/types";

export interface ApiRequest {
  method: string;
  /** Path below /api, for example "days/2026-12-07/vote". */
  path: string;
  headers: RequestHeaders;
  body: unknown;
}

export interface ApiResponse {
  status: number;
  body: unknown;
}

export interface RouterConfig {
  identity: IdentityConfig;
  /** Shared secret for scheduled jobs; jobs are disabled when empty. */
  jobSecret: string;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const voteBody = z.object({ mealId: z.string().min(1).max(40) });
const overrideBody = z.object({
  description: z.string().trim().min(1).max(200),
  emergencyMealIds: z.array(z.string().max(40)).max(10).default([]),
});
const stockBody = z.object({
  currentQuantity: z.number().min(0).max(1000),
  bestBefore: isoDate.nullable(),
});
const subscriptionBody = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(200) }),
});

function secretsMatch(provided: string | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createRouter(service: PlannerService, config: RouterConfig) {
  async function routeForMember(me: Member, method: string, segments: string[], body: unknown): Promise<ApiResponse> {
    const [resource, id, action] = segments;
    const route = `${method} ${resource ?? ""}${id ? "/:id" : ""}${action ? `/${action}` : ""}`;
    switch (route) {
      case "GET overview":
        return { status: 200, body: await service.overview(me) };
      case "PUT days/:id/vote":
        return { status: 200, body: await service.vote(me, isoDate.parse(id), voteBody.parse(body).mealId) };
      case "DELETE days/:id/vote":
        return { status: 200, body: await service.retractVote(me, isoDate.parse(id)) };
      case "PUT days/:id/override": {
        const input = overrideBody.parse(body);
        return {
          status: 200,
          body: await service.eatSomethingElse(me, isoDate.parse(id), input.description, input.emergencyMealIds),
        };
      }
      case "DELETE days/:id/override":
        return { status: 200, body: await service.backToOptions(me, isoDate.parse(id)) };
      case "PUT stock/:id": {
        const input = stockBody.parse(body);
        return { status: 200, body: await service.verifyStock(me, id ?? "", input.currentQuantity, input.bestBefore) };
      }
      case "GET push/:id":
        if (id !== "public-key") break;
        return { status: 200, body: { publicKey: service.pushPublicKey } };
      case "POST push/:id":
        if (id !== "subscriptions") break;
        await service.subscribeToPush({ memberId: me.id, ...subscriptionBody.parse(body) });
        return { status: 204, body: null };
    }
    return { status: 404, body: { error: `No route for ${method} /api/${segments.join("/")}` } };
  }

  return async function handle(request: ApiRequest): Promise<ApiResponse> {
    const segments = request.path.split("/").filter(Boolean);
    try {
      if (request.method === "POST" && segments.join("/") === "jobs/daily-reminder") {
        if (!secretsMatch(request.headers["x-job-secret"], config.jobSecret)) {
          return { status: 401, body: { error: "Missing or invalid job secret" } };
        }
        return { status: 200, body: { remindersSent: await service.sendDailyReminders() } };
      }
      const me = resolveMember(request.headers, await service.members(), config.identity);
      if (!me) return { status: 403, body: { error: "Signed-in account is not a member of this household" } };
      return await routeForMember(me, request.method, segments, request.body);
    } catch (error) {
      if (error instanceof ZodError) {
        return { status: 400, body: { error: "Invalid request", details: error.issues.map((issue) => issue.message) } };
      }
      if (error instanceof DomainError) {
        return { status: error.kind === "not_found" ? 404 : 400, body: { error: error.message } };
      }
      console.error("Unhandled error while handling API request", request.method, request.path, error);
      return { status: 500, body: { error: "Unexpected server error" } };
    }
  };
}
