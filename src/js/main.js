// 입력 → 연습 → 결과 세 단계를 이어 주는 시작 파일
import { state, startSentence, clearPractice } from "./state.js";
import { answerToMarks } from "./marks.js";
import { tokenize, cleanSentence, checkSentence } from "./tokenize.js";
import { fetchAnswer } from "./api.js";
import { gradeMarks } from "./grade.js";
import { initPractice, renderPractice } from "./practice.js";
import { initResult, renderResult } from "./result.js";

const form = document.getElementById("input-form");
const textarea = document.getElementById("sentence");
const msg = document.getElementById("input-msg");

// 미리보기 화면이 페이지 목록을 읽을 수 있게 알려 준다(한 페이지짜리 앱)
window.__baze = { ...window.__baze, routes: [{ id: "home", path: "/" }] };

// 단계 화면 하나만 보이게 하고 위쪽 단계 표시를 바꾼다
function showStage(name) {
  state.stage = name;
  for (const section of document.querySelectorAll(".stage")) section.hidden = section.id !== "stage-" + name;
  for (const step of document.querySelectorAll(".step")) step.classList.toggle("is-now", step.dataset.step === name);
  window.scrollTo(0, 0);
}

// 서버에서 정답을 받아 온다. 문장을 바꿔 시작한 뒤에 늦게 온 응답은 버린다.
async function loadAnswer() {
  const id = ++state.requestId;
  state.answerStatus = "loading";
  state.answerError = "";
  if (state.stage === "practice") renderPractice();
  try {
    const answer = await fetchAnswer(state.sentence);
    if (id !== state.requestId) return;
    state.answer = answer;
    state.answerMarks = answerToMarks(answer);
    state.answerStatus = "ready";
  } catch (err) {
    if (id !== state.requestId) return;
    state.answerStatus = "error";
    state.answerError = err.message;
  }
  if (state.stage === "practice") renderPractice();
}

// 입력 문장을 검사하고 연습 단계로 넘어간다
function onSubmit(e) {
  e.preventDefault();
  const sentence = cleanSentence(textarea.value);
  const problem = checkSentence(sentence);
  msg.textContent = problem;
  if (problem) return;
  startSentence(sentence, tokenize(sentence));
  showStage("practice");
  renderPractice();
  loadAnswer();
}

// 채점하고 결과 단계로 넘어간다
function onGrade() {
  if (state.answerStatus !== "ready") return;
  state.grade = gradeMarks(state.tokens, state.marks, state.answerMarks);
  state.revealed = false;
  state.view = "mine";
  showStage("result");
  renderResult();
}

// 같은 문장을 표시 없이 다시 푼다
function onAgain() {
  clearPractice();
  showStage("practice");
  renderPractice();
}

// 새 문장을 입력하는 첫 화면으로 돌아간다
function onNew() {
  state.requestId++;
  showStage("input");
  textarea.focus();
}

form.addEventListener("submit", onSubmit);
textarea.addEventListener("keydown", e => { if (e.key === "Enter" && !e.shiftKey) form.requestSubmit(); });
initPractice({ onGrade, onBack: onNew, onRetryAnswer: loadAnswer });
initResult({ onAgain, onNew });
