// 앱의 모든 상태를 한 객체에 모아 둔다: 입력 문장, 학습자 표시, 정답, 채점 결과
import { newMarks } from "./marks.js";

export const state = {
  stage: "input",          // 지금 단계: "input" | "practice" | "result"
  sentence: "",            // 입력한 문장
  tokens: [],              // 단어·구두점 조각 목록

  tool: "subject",         // 팔레트에서 고른 도구
  pendingStart: null,      // 탭 두 번 방식에서 첫 번째로 누른 단어 번호
  linkFrom: null,          // 연결 중인 출발점: { kind:"modify", id } 또는 { kind:"predicate", verb }
  message: "",             // 연습 화면 안내 문구
  messageError: false,     // 안내 문구가 오류인지

  marks: newMarks(),       // 학습자 표시

  answer: null,            // 서버에서 받은 정답 JSON
  answerMarks: null,       // 정답을 표시 묶음으로 바꾼 것
  answerStatus: "idle",    // "idle" | "loading" | "ready" | "error"
  answerError: "",
  requestId: 0,            // 오래된 응답을 버리기 위한 번호

  grade: null,             // 채점 결과
  revealed: false,         // 정답+해석을 공개했는지
  view: "mine",            // 결과 화면에서 보는 쪽: "mine" | "answer"
};

// 새 문장으로 상태를 처음부터 채운다
export function startSentence(sentence, tokens) {
  state.sentence = sentence;
  state.tokens = tokens;
  state.answer = null;
  state.answerMarks = null;
  state.answerStatus = "idle";
  state.answerError = "";
  clearPractice();
}

// 같은 문장으로 표시와 채점 결과만 지우고 다시 풀 준비를 한다
export function clearPractice() {
  state.tool = "subject";
  state.pendingStart = null;
  state.linkFrom = null;
  state.message = "";
  state.messageError = false;
  state.marks = newMarks();
  state.grade = null;
  state.revealed = false;
  state.view = "mine";
}
