// Worker 공통 도구
import type { Context } from "hono";

export type Bindings = { DB: D1Database; ASSETS: Fetcher; BAZE_API_KEY?: string; BAZE_API_BASE?: string; PAGES_ORIGIN?: string };

// 오류 응답을 한 줄로 만든다
export const bad = (c: Context, message: string, status: 400 | 429 = 400) => c.json({ error: message }, status);

// 서버 오류를 로그 한 덩어리(메시지, stack, cause)로 만든다
export function describeError(err: unknown): string {
  const parts: string[] = [];
  let current: unknown = err;
  for (let depth = 0; depth < 5 && current != null; depth++) {
    if (!(current instanceof Error)) {
      parts.push(String(current));
      break;
    }
    parts.push((depth ? "caused by: " : "") + (current.stack ?? `${current.name}: ${current.message}`));
    current = (current as Error & { cause?: unknown }).cause;
  }
  return parts.join("\n").slice(0, 8000);
}

// 글자열의 SHA-256 을 16진수로 돌려준다
export async function sha256(text: string) {
  const bytes = new TextEncoder().encode(text);
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(hash)].map(b => b.toString(16).padStart(2, "0")).join("");
}

// 같은 접속자가 시간당 너무 많이 부르는지 센다(넘으면 true)
export async function rateLimited(c: Context<{ Bindings: Bindings }>, bucket: string, limit: number, windowSec: number) {
  const ip = c.req.header("cf-connecting-ip") ?? "local";
  const key = `${bucket}:${await sha256(ip)}`;
  const now = Math.floor(Date.now() / 1000);
  const row = await c.env.DB.prepare("SELECT count, window_start FROM rate_limit WHERE key = ?").bind(key).first<{ count: number; window_start: number }>();
  if (!row || now - row.window_start >= windowSec) {
    await c.env.DB.prepare("INSERT INTO rate_limit (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start").bind(key, now).run();
    return false;
  }
  if (row.count >= limit) return true;
  await c.env.DB.prepare("UPDATE rate_limit SET count = count + 1 WHERE key = ?").bind(key).run();
  return false;
}
