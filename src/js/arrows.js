// 단어 블록 위·아래에 화살표를 그린다. 꾸밈 화살표는 위쪽 실선, 서술(동사→주어) 화살표는 아래쪽 점선.
const NS = "http://www.w3.org/2000/svg";
const COLORS = { mod: "#1f5fd6", adv: "#7a35d8", pred: "#c0268f", ok: "#15803d", bad: "#d92d2d" };

// SVG 요소를 속성과 함께 만든다
function make(name, attrs) {
  const el = document.createElementNS(NS, name);
  for (const key in attrs) el.setAttribute(key, attrs[key]);
  return el;
}

// 색마다 화살촉 모양을 정의한다
function addHeads(svg, prefix) {
  const defs = make("defs", {});
  for (const name in COLORS) {
    const marker = make("marker", { id: `${prefix}-${name}`, viewBox: "0 0 10 10", refX: "8", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto" });
    marker.appendChild(make("path", { d: "M0,0 L10,5 L0,10 z", fill: COLORS[name] }));
    defs.appendChild(marker);
  }
  svg.appendChild(defs);
}

// 같은 단어로 모이는 화살표가 겹치지 않도록 가로 위치를 조금씩 벌린다
function spread(index, count) {
  return (index - (count - 1) / 2) * 9;
}

// 화살표 한 줄(선, 누르기용 굵은 선, 이름표)을 svg 에 더한다
function addPath(svg, d, color, headName, dashed, hit, label, lx, ly) {
  svg.appendChild(make("path", { d, fill: "none", stroke: COLORS[color] || color, "stroke-width": "2.2", "stroke-linecap": "round", "stroke-dasharray": dashed ? "6 5" : "0", "marker-end": `url(#${headName})` }));
  const hitPath = make("path", { d, fill: "none", stroke: "transparent", "stroke-width": "16", class: "arrow-hit" });
  for (const key in hit) hitPath.setAttribute("data-" + key, hit[key]);
  svg.appendChild(hitPath);
  if (label) {
    const text = make("text", { x: lx, y: ly, class: "arrow-label", "text-anchor": "middle" });
    text.textContent = label;
    svg.appendChild(text);
  }
}

// 상자 안의 모든 화살표를 다시 그린다
export function drawArrows(box, o) {
  const svg = box.querySelector("svg.arrows");
  const boxRect = box.getBoundingClientRect();
  if (!svg || boxRect.width === 0) return;
  svg.replaceChildren();
  svg.setAttribute("width", box.clientWidth);
  svg.setAttribute("height", box.clientHeight);
  const prefix = (box.id || "box") + "-head";
  addHeads(svg, prefix);

  // 요소의 위치를 상자 기준 좌표로 바꾼다
  const rel = el => {
    const r = el.getBoundingClientRect();
    return { l: r.left - boxRect.left, r: r.right - boxRect.left, t: r.top - boxRect.top, b: r.bottom - boxRect.top };
  };
  const tile = i => box.querySelector(`.tok[data-i="${i}"]`);

  // 꾸밈 화살표: 여는 기호 → 꾸밈을 받는 단어. 같은 줄이면 위쪽 호, 다른 줄이면 줄 사이 빈 틈으로 지나간다.
  const linked = o.marks.brackets.filter(b => b.modifies !== null && b.modifies !== undefined);
  for (const b of linked) {
    const glyph = box.querySelector(`.br[data-id="${b.id}"][data-side="open"]`);
    const target = tile(b.modifies);
    if (!glyph || !target) continue;
    const g = rel(glyph), t = rel(target);
    const sameTarget = linked.filter(x => x.modifies === b.modifies);
    const sx = (g.l + g.r) / 2;
    const ex = (t.l + t.r) / 2 + spread(sameTarget.indexOf(b), sameTarget.length);
    const color = b.linkStatus || b.type;
    const label = o.showLabels ? b.label : "";
    const line = curve(sx, g, ex, t, "up");
    addPath(svg, line.d, color, `${prefix}-${color}`, false, { kind: "mod", id: b.id }, label, line.lx, line.ly);
  }

  // 서술 화살표: 동사 → 주어. 같은 줄이면 아래쪽 점선 호.
  for (const p of o.marks.predicates) {
    const verb = tile(p.verb), first = tile(p.subject[0]), last = tile(p.subject[1]);
    if (!verb || !first || !last) continue;
    const v = rel(verb), a = rel(first), z = rel(last);
    const sameRow = Math.abs(a.t - z.t) < 10;
    const ex = sameRow ? (a.l + z.r) / 2 : (z.l + z.r) / 2;
    const color = p.status || "pred";
    const line = curve((v.l + v.r) / 2, v, ex, z, "down");
    addPath(svg, line.d, color, `${prefix}-${color}`, true, { kind: "pred", verb: p.verb, subject: p.subject[0] }, o.showLabels ? "서술" : "", line.lx, line.ly);
  }
}

// 출발 블록(from)에서 도착 블록(to)까지의 곡선 경로와 이름표 위치를 만든다. bend 는 같은 줄일 때 휘는 쪽("up"|"down").
function curve(sx, from, ex, to, bend) {
  const dy = to.t - from.t;
  if (Math.abs(dy) < 20) {
    const dir = bend === "up" ? -1 : 1;
    const sy = bend === "up" ? from.t + 2 : from.b + 3;
    const ey = bend === "up" ? to.t - 3 : to.b + 6;
    const lift = (bend === "up" ? 26 : 22) + Math.min(Math.abs(ex - sx) * 0.22, 56);
    return { d: `M${sx},${sy} C${sx},${sy + dir * lift} ${ex},${ey + dir * lift} ${ex},${ey}`, lx: (sx + ex) / 2, ly: sy + dir * (lift * 0.75 + (bend === "up" ? 4 : 12)) };
  }
  const goingUp = dy < 0;
  const sy = goingUp ? from.t + 2 : from.b - 2;
  const ey = goingUp ? to.b + 5 : to.t - 4;
  const lift = Math.min(30, Math.abs(ey - sy) / 2.5);
  const dir = goingUp ? -1 : 1;
  return { d: `M${sx},${sy} C${sx},${sy + dir * lift} ${ex},${ey - dir * lift} ${ex},${ey}`, lx: (sx + ex) / 2, ly: (sy + ey) / 2 };
}

// 글꼴이 늦게 로드되어 단어 폭이 바뀌어도 화살표 위치가 맞도록 한 번 더 그린다
export function redrawAfterFonts(box) {
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => box._drawOptions && drawArrows(box, box._drawOptions));
}
