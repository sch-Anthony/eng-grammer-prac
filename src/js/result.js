// 3단계: 결과 화면. 채점 점수, 내 답안 비교, 정답+해석 공개.
import { state } from "./state.js";
import { renderSentence } from "./sentence.js";
import { redrawAfterFonts } from "./arrows.js";

const view = document.getElementById("result-view");
const scoreBox = document.getElementById("score-box");
const toggle = document.getElementById("view-toggle");
const explainBox = document.getElementById("explain-box");
const revealBtn = document.getElementById("reveal-btn");
const statusLegend = document.getElementById("status-legend");

const ROWS = [
  ["subjects", "주어"],
  ["verbs", "동사"],
  ["objs", "목적어 ( )"],
  ["mods", "수식어 < >"],
  ["advs", "부사어 / /"],
  ["links", "연결"],
];

// 점수 상자(정확도와 항목별 정답 개수)를 만든다
function renderScore() {
  const g = state.grade;
  scoreBox.innerHTML = "";
  const big = document.createElement("div");
  big.className = "score-big";
  big.innerHTML = `<b>${g.accuracy}%</b><span>정확도</span>`;
  const list = document.createElement("dl");
  list.className = "score-list";
  for (const [key, label] of ROWS) {
    const c = g.categories[key];
    const row = document.createElement("div");
    const extra = c.wrong ? `<em>오답 ${c.wrong}</em>` : "";
    row.innerHTML = `<dt>${label}</dt><dd><b>${c.correct}</b> / ${c.total}${extra}</dd>`;
    list.appendChild(row);
  }
  scoreBox.append(big, list);
}

// 정답 해석(한국어 번역과 구조 설명)을 공개 영역에 채운다
function renderExplain() {
  const a = state.answer;
  explainBox.innerHTML = "";
  const h = document.createElement("h3");
  h.textContent = "해석";
  const tr = document.createElement("p");
  tr.className = "translation";
  tr.textContent = a.translation_ko;
  const h2 = document.createElement("h3");
  h2.textContent = "구조 설명";
  const ul = document.createElement("ul");
  for (const line of a.explanation) {
    const li = document.createElement("li");
    li.textContent = line;
    ul.appendChild(li);
  }
  explainBox.append(h, tr, h2, ul);
}

// 결과 화면 전체를 현재 상태(내 답안/정답, 공개 여부)에 맞게 그린다
export function renderResult() {
  renderScore();
  const showAnswer = state.revealed && state.view === "answer";
  const o = showAnswer
    ? { tokens: state.tokens, marks: state.answerMarks, interactive: false, showLabels: true }
    : { tokens: state.tokens, marks: state.grade.marks, interactive: false, missRanges: state.revealed ? [] : state.grade.missRanges };
  renderSentence(view, o);

  revealBtn.hidden = state.revealed;
  toggle.hidden = !state.revealed;
  explainBox.hidden = !state.revealed;
  statusLegend.hidden = showAnswer;
  for (const btn of toggle.querySelectorAll("button")) btn.setAttribute("aria-pressed", String(btn.dataset.view === state.view));
  if (state.revealed) renderExplain();
}

// 결과 화면의 버튼을 한 번만 연결한다
export function initResult(handlers) {
  revealBtn.addEventListener("click", () => {
    state.revealed = true;
    state.view = "answer";
    renderResult();
  });
  toggle.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.view = btn.dataset.view;
    renderResult();
  });
  document.getElementById("again-btn").addEventListener("click", () => handlers.onAgain());
  document.getElementById("new-btn").addEventListener("click", () => handlers.onNew());
  redrawAfterFonts(view);
}
