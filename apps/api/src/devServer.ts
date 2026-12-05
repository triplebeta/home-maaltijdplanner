import { createServer } from "node:http";
import { createApi } from "./composition";

const port = Number(process.env.PORT ?? 7071);
const handle = createApi(process.env);

createServer(async (request, response) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const text = Buffer.concat(chunks).toString("utf8");
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  const url = new URL(request.url ?? "/", "http://localhost");
  const result = await handle({
    method: request.method ?? "GET",
    path: url.pathname.replace(/^\/api\/?/, ""),
    headers: Object.fromEntries(Object.entries(request.headers).map(([name, value]) => [name, String(value)])),
    body,
  });
  response.writeHead(result.status, { "content-type": "application/json" });
  response.end(result.body === null ? "" : JSON.stringify(result.body));
}).listen(port, () => console.log(`Development API listening on http://localhost:${port}/api`));
