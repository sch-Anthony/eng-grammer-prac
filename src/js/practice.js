// 2단계: 연습 화면. 도구를 고르고 단어 블록을 눌러(또는 끌어서) 기호를 붙인다.
import { state } from "./state.js";
import * as M from "./marks.js";
import { renderSentence } from "./sentence.js";
import { redrawAfterFonts } from "./arrows.js";

const view = document.getElementById("practice-view");
const palette = document.getElementById("palette");
const hint = document.getElementById("tool-hint");
const banner = document.getElementById("practice-banner");
const bannerText = document.getElementById("banner-text");
const cancelBtn = document.getElementById("cancel-btn");
const answerLine = document.getElementById("answer-line");
const gradeBtn = document.getElementById("grade-btn");
const retryBtn = document.getElementById("retry-answer-btn");

const HINTS = {
  subject: "시작 단어 → 끝 단어 순서로 탭 (드래그 가능). 한 단어는 같은 단어를 두 번 탭.",
  verb: "정동사 범위 지정. have been처럼 붙은 동사는 함께 묶기.",
  obj: "목적어 범위 지정. 전치사의 목적어는 제외.",
  mod: "수식어 범위 지정 → 꾸밈받는 단어 탭 (화살표).",
  adv: "부사어 범위 지정 → 꾸밈받는 단어 탭 (화살표).",
  link: "동사 탭 → 그 동사의 주어 탭. (주어·동사 먼저 표시)",
  eraser: "지울 단어·기호·화살표 탭.",
};

let drag = null;
let ignoreNextClick = false;   // 단어를 누른 직후 따라오는 click 은 이미 처리했으니 무시한다
let onGrade = () => {};

// 안내 문구를 바꾼다
function say(text, isError) {
  state.message = text || "";
  state.messageError = !!isError;
}

// 범위를 끌어서 지정할 수 있는 상태인지 알려 준다
function canDrag() {
  return ["subject", "verb", "obj", "mod", "adv"].includes(state.tool) && !state.linkFrom;
}

// 화면 좌표 아래에 있는 단어 블록의 번호를 찾는다
function indexAt(x, y) {
  const el = document.elementFromPoint(x, y);
  const tile = el && el.closest ? el.closest(".tok") : null;
  return tile && view.contains(tile) ? Number(tile.dataset.i) : null;
}

// 끌고 있는 동안 지나간 단어에 미리보기 테두리를 준다
function showPicking(a, b) {
  for (const tile of view.querySelectorAll(".tok")) {
    const i = Number(tile.dataset.i);
    tile.classList.toggle("is-picking", i >= a && i <= b);
  }
}

// 미리보기 테두리를 모두 지운다
function clearPicking() {
  for (const tile of view.querySelectorAll(".is-picking")) tile.classList.remove("is-picking");
}

// 연습 화면 전체(블록, 팔레트, 안내, 버튼)를 현재 상태에 맞게 그린다
export function renderPractice() {
  view.dataset.tool = state.tool;
  renderSentence(view, { tokens: state.tokens, marks: state.marks, interactive: true, pendingStart: state.pendingStart, linkFrom: state.linkFrom });
  for (const btn of palette.querySelectorAll(".tool")) btn.setAttribute("aria-pressed", String(btn.dataset.tool === state.tool));
  hint.textContent = HINTS[state.tool];
  bannerText.textContent = state.message;
  banner.hidden = !state.message;
  banner.classList.toggle("is-error", state.messageError);
  cancelBtn.hidden = !(state.linkFrom || state.pendingStart !== null);
  renderAnswerLine();
}

// 정답 준비 상태에 맞춰 안내 줄과 채점 버튼을 바꾼다
function renderAnswerLine() {
  const s = state.answerStatus;
  retryBtn.hidden = s !== "error";
  gradeBtn.disabled = s !== "ready";
  gradeBtn.textContent = s === "ready" ? "채점하기" : "정답 준비 중…";
  answerLine.classList.toggle("is-error", s === "error");
  answerLine.textContent = s === "ready" ? "정답 준비 완료" : s === "error" ? state.answerError : "정답 분석 중 (10~20초)";
}

// 단어 하나를 눌렀을 때 도구에 맞게 처리한다
function handleTap(i) {
  if (state.linkFrom) return completeLink(i);
  if (state.tool === "eraser") return eraseWord(i);
  if (state.tool === "link") return startPredicate(i);
  if (state.pendingStart === null) {
    state.pendingStart = i;
    say("끝 단어 선택 (한 단어면 같은 단어 재탭)");
  } else {
    const a = state.pendingStart;
    finishRange(Math.min(a, i), Math.max(a, i));
    return;
  }
  renderPractice();
}

// 정해진 범위에 현재 도구의 기호를 붙인다
function finishRange(start, end) {
  state.pendingStart = null;
  say("");
  if (state.tool === "subject" || state.tool === "verb") {
    M.setRange(state.marks, state.tool === "subject" ? "subjects" : "verbs", start, end);
  } else {
    const result = M.addBracket(state.marks, state.tool, start, end);
    if (!result.ok) say(result.message, true);
    else if (state.tool !== "obj") {
      state.linkFrom = { kind: "modify", id: result.id };
      say("꾸밈받는 단어 선택 (연결 없이 끝내려면 취소)");
    }
  }
  renderPractice();
}

// 연결 중일 때 도착점 단어를 눌렀을 때 화살표를 완성한다
function completeLink(i) {
  const from = state.linkFrom;
  if (from.kind === "modify") {
    const result = M.setModifies(state.marks, from.id, i);
    if (!result.ok) { say(result.message, true); return renderPractice(); }
  } else {
    const subject = M.rangeContaining(state.marks.subjects, i);
    if (!subject) { say("주어로 표시한 단어 선택", true); return renderPractice(); }
    M.addPredicate(state.marks, from.verb, subject);
  }
  state.linkFrom = null;
  say("");
  renderPractice();
}

// 서술 연결 도구로 동사를 눌렀을 때 연결을 시작한다
function startPredicate(i) {
  if (!M.rangeContaining(state.marks.verbs, i)) {
    say("동사로 표시한 단어 선택", true);
  } else {
    state.linkFrom = { kind: "predicate", verb: i };
    say("그 동사의 주어 선택");
  }
  renderPractice();
}

// 지우개로 단어를 눌렀을 때 그 단어의 주어·동사 표시를 지운다
function eraseWord(i) {
  const count = M.eraseToken(state.marks, i);
  say(count ? "" : "지울 주어·동사 표시 없음 (기호·화살표는 직접 탭)", !count);
  renderPractice();
}

// 괄호 기호를 눌렀을 때: 지우개면 지우고, 아니면 그 기호의 꾸밈 연결을 새로 시작한다
function handleGlyph(id) {
  if (state.tool === "eraser") {
    M.removeBracket(state.marks, id);
    say("");
  } else if (state.marks.brackets.find(b => b.id === id).type !== "obj") {
    state.pendingStart = null;
    state.linkFrom = { kind: "modify", id };
    say("꾸밈받는 단어 선택");
  }
  renderPractice();
}

// 지우개로 화살표를 눌렀을 때 그 화살표만 지운다
function handleArrow(hit) {
  if (state.tool !== "eraser") return;
  if (hit.dataset.kind === "mod") M.clearModifies(state.marks, Number(hit.dataset.id));
  else M.removePredicate(state.marks, Number(hit.dataset.verb), Number(hit.dataset.subject));
  renderPractice();
}

// 진행 중인 범위 지정·연결을 취소한다
function cancelPending() {
  state.pendingStart = null;
  state.linkFrom = null;
  say("");
  renderPractice();
}

// 연습 화면의 버튼과 포인터 이벤트를 한 번만 연결한다
export function initPractice(handlers) {
  onGrade = handlers.onGrade;

  palette.addEventListener("click", e => {
    const btn = e.target.closest(".tool");
    if (!btn) return;
    state.tool = btn.dataset.tool;
    state.pendingStart = null;
    state.linkFrom = null;
    say("");
    renderPractice();
  });

  document.getElementById("reset-btn").addEventListener("click", () => {
    if (!M.hasAnyMark(state.marks) || window.confirm("전체 초기화?")) {
      state.marks = M.newMarks();
      state.pendingStart = null;
      state.linkFrom = null;
      say("");
      renderPractice();
    }
  });
  cancelBtn.addEventListener("click", cancelPending);
  gradeBtn.addEventListener("click", () => onGrade());
  retryBtn.addEventListener("click", () => handlers.onRetryAnswer());
  document.getElementById("back-btn").addEventListener("click", () => handlers.onBack());
  document.addEventListener("keydown", e => { if (e.key === "Escape" && state.stage === "practice") cancelPending(); });

  // 마우스·터치로 단어 블록을 누르기 시작한 자리를 기억한다
  view.addEventListener("pointerdown", e => {
    const tile = e.target.closest(".tok");
    if (!tile || (e.pointerType === "mouse" && e.button !== 0)) return;
    const i = Number(tile.dataset.i);
    drag = { start: i, end: i, moved: false };
  });

  // 끌어서 지나가는 단어에 미리보기를 보여 준다
  view.addEventListener("pointermove", e => {
    if (!drag || !canDrag()) return;
    const i = indexAt(e.clientX, e.clientY);
    if (i === null || i === drag.end) return;
    drag.end = i;
    if (i !== drag.start) drag.moved = true;
    showPicking(Math.min(drag.start, i), Math.max(drag.start, i));
  });

  // 손을 뗀 자리가 다르면 범위 지정, 같으면 한 번 누른 것으로 처리한다
  document.addEventListener("pointerup", e => {
    if (!drag) return;
    const d = drag;
    drag = null;
    clearPicking();
    if (state.stage !== "practice") return;
    ignoreNextClick = true;
    setTimeout(() => { ignoreNextClick = false; }, 500);
    const upIndex = indexAt(e.clientX, e.clientY);
    const end = upIndex === null ? d.end : upIndex;
    if (d.moved && canDrag() && end !== d.start) finishRange(Math.min(d.start, end), Math.max(d.start, end));
    else handleTap(d.start);
  });
  document.addEventListener("pointercancel", () => { drag = null; clearPicking(); });

  // 기호·화살표 누르기, 그리고 키보드(Enter·Space)로 단어 누르기
  view.addEventListener("click", e => {
    if (ignoreNextClick && e.detail !== 0) { ignoreNextClick = false; return; }
    const glyph = e.target.closest(".br");
    const hit = e.target.closest(".arrow-hit");
    const tile = e.target.closest(".tok");
    if (glyph) handleGlyph(Number(glyph.dataset.id));
    else if (hit) handleArrow(hit);
    else if (tile && e.detail === 0) handleTap(Number(tile.dataset.i));
  });

  redrawAfterFonts(view);
}
