// /api 는 여기서 처리하고, 나머지 화면은 정적 파일(ASSETS)이 맡는다.
import { Hono } from "hono";
import { cors } from "hono/cors";
import { analyzeRoute } from "./analyze";
import { type Bindings, describeError } from "./lib";

const app = new Hono<{ Bindings: Bindings }>().basePath("/api");

// github.io 화면(PAGES_ORIGIN)에서 오는 요청만 허용한다
app.use("*", cors({ origin: (origin, c) => (origin === c.env.PAGES_ORIGIN ? origin : null), allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type"], maxAge: 86400 }));

app.use("*", async (c, next) => {
  await next();
  c.header("cache-control", "no-store");
});

app.get("/health", c => c.json({ ok: true }));
app.post("/analyze", analyzeRoute);

app.notFound(c => c.json({ error: "not found" }, 404));
app.onError((err, c) => {
  console.error(`[api] ${c.req.method} ${c.req.path} 500\n${describeError(err)}`);
  return c.json({ error: "잠시 후 재시도" }, 500);
});

export default app;
