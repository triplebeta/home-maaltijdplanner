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
const cookingTimeValue = z.enum(["little", "normal", "much"]);
const freezerBatchBody = z.object({ mealId: z.string().min(1).max(60), meals: z.number().int().min(0).max(20) });
const fromFreezerBody = z.object({ mealId: z.string().min(1).max(60), used: z.boolean() });
const freezerStockBody = z.object({ meals: z.number().int().min(0).max(50) });
const scheduleBody = z.object({
  cookingTime: z.record(z.string().max(40), cookingTimeValue),
  absentMemberIds: z.array(z.string().max(40)).max(10),
});
const plannedMealBody = z.object({ mealId: z.string().min(1).max(60) });
const recipeBody = z.object({
  name: z.string().trim().min(2).max(80),
  minutes: z.number().int().min(0).max(600),
  vegetarian: z.boolean(),
  note: z.string().trim().max(300),
  ingredients: z.array(z.string().trim().min(1).max(80)).max(40),
});
const ratingBody = z.object({ stars: z.number().int().min(1).max(5) });
const stockTargetBody = z.object({
  name: z.string().trim().min(2).max(80),
  unit: z.string().trim().min(1).max(20),
  targetQuantity: z.number().positive().max(1000),
});
const emergencyChoiceBody = z.object({ chosen: z.boolean() });
const pantryBody = z.object({ inStock: z.boolean() });
const subscriptionBody = z.object({
  endpoint: z.string().url().max(1000),
  keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(200) }),
});

const shortText = z.string().trim().min(1).max(200);
const mealId = z.string().regex(/^[a-z0-9-]{1,60}$/);
const weekBody = z.object({
  meals: z
    .array(
      z.object({
        id: mealId,
        name: shortText,
        tags: z.array(z.string().max(40)).max(10),
        minutes: z.number().int().min(0).max(600),
        vegetarian: z.boolean(),
        note: z.string().max(300),
        estimatedTotalEuro: z.number().min(0).max(500),
        ingredients: z
          .array(
            z.object({
              item: shortText,
              estimatedEuro: z.number().min(0).max(500),
              store: z.string().trim().min(1).max(40),
              missing: z.boolean(),
            }),
          )
          .max(40),
      }),
    )
    .max(60),
  days: z
    .array(
      z.object({
        date: isoDate,
        weekday: z.string().trim().min(1).max(20),
        context: z.string().max(200),
        optionMealIds: z.array(mealId).min(1).max(3),
        cookingTime: z.record(z.string().max(40), cookingTimeValue).optional(),
      }),
    )
    .min(1)
    .max(14),
});

function secretsMatch(provided: string | undefined, expected: string): boolean {
  if (!provided || !expected) return false;
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createRouter(service: PlannerService, config: RouterConfig) {
  async function routeForMember(me: Member, method: string, segments: string[], body: unknown): Promise<ApiResponse> {
    const [resource, id, action, subId] = segments;
    if (method === "DELETE" && resource === "days" && action === "options" && subId) {
      return { status: 200, body: await service.removeOption(me, isoDate.parse(id), plannedMealBody.parse({ mealId: subId }).mealId) };
    }
    if (segments.length > 3) return { status: 404, body: { error: `No route for ${method} /api/${segments.join("/")}` } };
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
      case "PUT days/:id/schedule": {
        const input = scheduleBody.parse(body);
        return {
          status: 200,
          body: await service.setDaySchedule(me, isoDate.parse(id), input.cookingTime, input.absentMemberIds),
        };
      }
      case "PUT days/:id/freezer-batch": {
        const input = freezerBatchBody.parse(body);
        return { status: 200, body: await service.setFreezerBatch(me, isoDate.parse(id), input.mealId, input.meals) };
      }
      case "PUT days/:id/from-freezer": {
        const input = fromFreezerBody.parse(body);
        return { status: 200, body: await service.eatFromFreezer(me, isoDate.parse(id), input.mealId, input.used) };
      }
      case "PUT freezer/:id":
        return { status: 200, body: await service.setFreezerStock(me, id ?? "", freezerStockBody.parse(body).meals) };
      case "PUT days/:id/planned-meal":
        return { status: 200, body: await service.planMeal(me, isoDate.parse(id), plannedMealBody.parse(body).mealId) };
      case "POST recipes":
        return { status: 200, body: await service.saveRecipe(me, recipeBody.parse(body)) };
      case "PUT recipes/:id":
        return { status: 200, body: await service.saveRecipe(me, recipeBody.parse(body), id) };
      case "PUT recipes/:id/rating":
        return { status: 200, body: await service.rateMeal(me, id ?? "", ratingBody.parse(body).stars) };
      case "PUT recipes/:id/emergency":
        return { status: 200, body: await service.chooseForEmergencies(me, id ?? "", emergencyChoiceBody.parse(body).chosen) };
      case "DELETE recipes/:id/rating":
        return { status: 200, body: await service.clearRating(me, id ?? "") };
      case "POST stock":
        return { status: 200, body: await service.addStockItem(me, stockTargetBody.parse(body)) };
      case "PUT stock/:id/target":
        return { status: 200, body: await service.changeStockTarget(me, id ?? "", stockTargetBody.parse(body)) };
      case "PUT pantry/:id":
        return { status: 200, body: await service.setPantryItem(me, id ?? "", pantryBody.parse(body).inStock) };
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
      if (segments[0] === "jobs") {
        if (!secretsMatch(request.headers["x-job-secret"], config.jobSecret)) {
          return { status: 401, body: { error: "Missing or invalid job secret" } };
        }
        switch (`${request.method} ${segments[1] ?? ""}`) {
          case "POST daily-reminder":
            return { status: 200, body: { remindersSent: await service.sendDailyReminders() } };
          case "GET state":
            return { status: 200, body: await service.exportState() };
          case "POST week":
            return { status: 200, body: { daysImported: await service.importWeek(weekBody.parse(request.body)) } };
        }
        return { status: 404, body: { error: `No job route for ${request.method} /api/${segments.join("/")}` } };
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
