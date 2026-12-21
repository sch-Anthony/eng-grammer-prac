import { API_BASE } from "./config.js";

// 서버에 문장을 보내 정답(JSON)을 받아 온다. 실패하면 화면에 보여 줄 문구가 담긴 Error 를 던진다.
export async function fetchAnswer(sentence) {
  let res;
  try {
    res = await fetch(API_BASE + "/api/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sentence }),
      signal: AbortSignal.timeout(100000),
    });
  } catch {
    throw new Error("서버 연결 실패. 네트워크 확인 후 재시도");
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data || !data.answer) throw new Error((data && data.error) || "정답 불러오기 실패. 잠시 후 재시도");
  return data.answer;
}
