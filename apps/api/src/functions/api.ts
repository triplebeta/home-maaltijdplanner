import { app, HttpRequest, HttpResponseInit } from "@azure/functions";
import { createApi } from "../composition";

const handle = createApi(process.env);

app.http("api", {
  route: "{*path}",
  methods: ["GET", "POST", "PUT", "DELETE"],
  authLevel: "anonymous",
  handler: async (request: HttpRequest): Promise<HttpResponseInit> => {
    const body = request.method === "GET" ? null : await request.json().catch(() => null);
    const response = await handle({
      method: request.method,
      path: request.params.path ?? "",
      headers: Object.fromEntries(request.headers.entries()),
      body,
    });
    return { status: response.status, jsonBody: response.body ?? undefined };
  },
});
