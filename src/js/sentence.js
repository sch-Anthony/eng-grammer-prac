// 단어 블록 한 줄(여러 줄)을 그린다. 연습 화면과 결과 화면이 함께 쓴다.
import { isPunct } from "./tokenize.js";
import { bracketOrder, rangeContaining } from "./marks.js";
import { drawArrows } from "./arrows.js";

const OPEN = { obj: "(", mod: "<", adv: "/" };
const CLOSE = { obj: ")", mod: ">", adv: "/" };
const NAMES = { obj: "목적어", mod: "수식어", adv: "부사어" };

// 범위 목록 중 i 를 품은 범위들의 채점 상태("ok"/"bad")를 합쳐 하나로 돌려준다
function statusOf(i, marks) {
  const found = [rangeContaining(marks.subjects, i), rangeContaining(marks.verbs, i)].filter(Boolean).map(r => r.status);
  return found.includes("bad") ? "bad" : found.includes("ok") ? "ok" : "";
}

// 단어 블록 하나를 만든다
function makeTile(i, o) {
  const tile = document.createElement(o.interactive ? "button" : "span");
  if (o.interactive) tile.type = "button";
  tile.dataset.i = i;
  tile.textContent = o.tokens[i];
  const classes = ["tok"];
  if (isPunct(o.tokens[i])) classes.push("is-punct");
  if (rangeContaining(o.marks.subjects, i)) classes.push("is-sub");
  if (rangeContaining(o.marks.verbs, i)) classes.push("is-verb");
  const st = statusOf(i, o.marks);
  if (st) classes.push("st-" + st);
  if ((o.missRanges || []).some(r => r.start <= i && i <= r.end)) classes.push("is-miss");
  if (o.pendingStart === i) classes.push("is-start");
  if (o.linkFrom && o.linkFrom.kind === "predicate" && o.linkFrom.verb === i) classes.push("is-start");
  tile.className = classes.join(" ");
  return tile;
}

// 괄호 기호 하나( < > / / )를 만든다
function makeGlyph(b, side, o) {
  const glyph = document.createElement(o.interactive ? "button" : "span");
  if (o.interactive) glyph.type = "button";
  glyph.dataset.id = b.id;
  glyph.dataset.side = side;
  glyph.textContent = (side === "open" ? OPEN : CLOSE)[b.type];
  const classes = ["br", "br-" + b.type];
  if (b.status) classes.push("st-" + b.status);
  if (o.linkFrom && o.linkFrom.kind === "modify" && o.linkFrom.id === b.id) classes.push("is-start");
  glyph.className = classes.join(" ");
  if (o.interactive) glyph.setAttribute("aria-label", `${NAMES[b.type]} 기호 ${side === "open" ? "시작" : "끝"}`);
  return glyph;
}

// 상자 안을 새로 그린다. o = { tokens, marks, interactive, pendingStart, linkFrom, missRanges, showLabels }
export function renderSentence(box, o) {
  box.innerHTML = "";
  box.classList.toggle("is-interactive", !!o.interactive);
  const brackets = [...o.marks.brackets].sort(bracketOrder);
  for (let i = 0; i < o.tokens.length; i++) {
    const unit = document.createElement("span");
    unit.className = "unit";
    for (const b of brackets.filter(x => x.start === i)) unit.appendChild(makeGlyph(b, "open", o));
    unit.appendChild(makeTile(i, o));
    for (const b of brackets.filter(x => x.end === i).reverse()) unit.appendChild(makeGlyph(b, "close", o));
    box.appendChild(unit);
  }
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("class", "arrows");
  svg.setAttribute("aria-hidden", "true");
  box.appendChild(svg);

  box._drawOptions = o;
  if (!box._observer) {
    box._observer = new ResizeObserver(() => drawArrows(box, box._drawOptions));
    box._observer.observe(box);
  }
  drawArrows(box, o);
}
