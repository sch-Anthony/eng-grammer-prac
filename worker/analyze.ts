// POST /api/analyze : 문장을 받아 정답(JSON)을 돌려준다. 캐시 → 모델 호출 순서.
import type { Context } from "hono";
import { cleanSentence, checkSentence, tokenize } from "../src/js/tokenize.js";
import { type Bindings, bad, rateLimited, sha256 } from "./lib";
import { SYSTEM_PROMPT, userMessage } from "./prompt";
import { type Answer, validateAnswer } from "./validate";

const MODEL = "claude-sonnet-5-5";
type Message = { role: "system" | "user" | "assistant"; content: string };

// 모델 답변 글에서 JSON 부분만 잘라 읽는다(코드 울타리가 붙어도 처리)
function parseJson(text: string): unknown {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < start) throw new Error("no JSON object in the reply");
  return JSON.parse(text.slice(start, end + 1));
}

// BAZE 게이트웨이의 채팅 모델을 한 번 부른다
async function askModel(env: Bindings, messages: Message[]): Promise<string> {
  if (!env.BAZE_API_KEY || !env.BAZE_API_BASE) throw new Error("AI key is not configured");
  const res = await fetch(`${env.BAZE_API_BASE.replace(/\/$/, "")}/chat/completions`, {
    method: "POST",
    headers: { authorization: `Bearer ${env.BAZE_API_KEY}`, "content-type": "application/json" },
    body: JSON.stringify({ model: MODEL, messages, max_tokens: 4000, temperature: 0 }),
  });
  if (!res.ok) throw new Error(`gateway answered ${res.status}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? "";
}

// 모델에게 분석을 시킨다. 검사에 실패하면 이유를 알려 주고 1번만 다시 시킨다.
async function analyzeWithModel(env: Bindings, tokens: string[]): Promise<Answer> {
  const messages: Message[] = [{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: userMessage(tokens) }];
  let lastError = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await askModel(env, messages);
    try {
      const checked = validateAnswer(parseJson(reply), tokens);
      if (checked.ok) return checked.answer;
      lastError = checked.error;
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
    messages.push({ role: "assistant", content: reply }, { role: "user", content: `That JSON was rejected: ${lastError}. Return the corrected JSON object only.` });
  }
  throw new Error("model answer failed validation: " + lastError);
}

// 분석 요청을 처리한다
export async function analyzeRoute(c: Context<{ Bindings: Bindings }>) {
  const body = (await c.req.json().catch(() => ({}))) as { sentence?: unknown };
  const sentence = cleanSentence(body.sentence);
  const problem = checkSentence(sentence);
  if (problem) return bad(c, problem);
  const tokens = tokenize(sentence);

  const key = await sha256("v2 " + tokens.join(" "));
  const hit = await c.env.DB.prepare("SELECT result FROM analysis_cache WHERE key = ?").bind(key).first<{ result: string }>();
  if (hit) return c.json({ answer: JSON.parse(hit.result), cached: true });

  if (await rateLimited(c, "analyze", 20, 600)) return bad(c, "요청 과다. 몇 분 후 재시도", 429);
  try {
    const answer = await analyzeWithModel(c.env, tokens);
    await c.env.DB.prepare("INSERT OR REPLACE INTO analysis_cache (key, sentence, result) VALUES (?, ?, ?)").bind(key, sentence, JSON.stringify(answer)).run();
    return c.json({ answer, cached: false });
  } catch (err) {
    console.error("[analyze] " + (err instanceof Error ? err.message : String(err)));
    return c.json({ error: "정답 생성 실패. 잠시 후 재시도" }, 502);
  }
}
