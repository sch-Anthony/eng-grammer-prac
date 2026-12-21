// 학습자(또는 정답)가 붙인 표시를 다루는 순수 함수 모음. 화면은 건드리지 않는다.
// marks = { subjects:[{start,end}], verbs:[{start,end}], brackets:[{id,type,start,end,modifies,label}], predicates:[{verb,subject:[s,e]}] }

// 비어 있는 표시 묶음을 만든다
export function newMarks() {
  return { subjects: [], verbs: [], brackets: [], predicates: [], nextId: 1 };
}

// 서버가 준 정답(JSON)을 화면이 그릴 수 있는 표시 묶음으로 바꾼다
export function answerToMarks(answer) {
  const marks = newMarks();
  marks.subjects = answer.subjects.map(r => ({ start: r.start, end: r.end }));
  marks.verbs = answer.verbs.map(r => ({ start: r.start, end: r.end }));
  for (const m of answer.objects || []) marks.brackets.push({ id: marks.nextId++, type: "obj", start: m.start, end: m.end, modifies: null, label: "" });
  for (const m of answer.modifiers) marks.brackets.push({ id: marks.nextId++, type: "mod", start: m.start, end: m.end, modifies: m.modifies ?? null, label: m.label || "" });
  for (const m of answer.adverbials) marks.brackets.push({ id: marks.nextId++, type: "adv", start: m.start, end: m.end, modifies: m.modifies ?? null, label: m.label || "" });
  marks.predicates = answer.predicates.map(p => ({ verb: p.verb, subject: [p.subject[0], p.subject[1]] }));
  return marks;
}

// 번호 i 를 품고 있는 범위를 목록에서 찾는다(없으면 undefined)
export function rangeContaining(list, i) {
  return list.find(r => r.start <= i && i <= r.end);
}

// 두 범위가 일부만 겹치는지(교차) 확인한다. 한쪽이 다른 쪽을 완전히 품으면 교차가 아니다.
function crosses(a, b) {
  return (a.start < b.start && b.start <= a.end && a.end < b.end) || (b.start < a.start && a.start <= b.end && b.end < a.end);
}

const TYPE_RANK = { mod: 0, obj: 1, adv: 2 };

// 괄호를 바깥 → 안쪽 순서로 세우는 정렬 규칙
export function bracketOrder(a, b) {
  return a.start - b.start || b.end - a.end || (TYPE_RANK[a.type] - TYPE_RANK[b.type]) || a.id - b.id;
}

// 주어·동사 범위를 넣는다. 겹치는 같은 종류 범위는 새 범위로 바뀐다.
export function setRange(marks, kind, start, end) {
  const list = marks[kind].filter(r => r.end < start || r.start > end);
  list.push({ start, end });
  list.sort((a, b) => a.start - b.start);
  marks[kind] = list;
  cleanPredicates(marks);
}

// < > 또는 / / 괄호를 넣는다. 다른 괄호와 교차하면 거절한다.
export function addBracket(marks, type, start, end) {
  if (marks.brackets.some(b => b.type === type && b.start === start && b.end === end)) return { ok: false, message: "이미 있는 기호" };
  if (marks.brackets.some(b => crosses(b, { start, end }))) return { ok: false, message: "교차 불가: 안에 넣거나 바깥으로 감싸기" };
  const id = marks.nextId++;
  marks.brackets.push({ id, type, start, end, modifies: null, label: "" });
  return { ok: true, id };
}

// 괄호가 꾸미는 단어(피수식어)를 정한다. 괄호 안쪽 단어는 고를 수 없다.
export function setModifies(marks, id, target) {
  const b = marks.brackets.find(x => x.id === id);
  if (!b) return { ok: false, message: "삭제된 기호" };
  if (target >= b.start && target <= b.end) return { ok: false, message: "기호 바깥 단어 선택" };
  b.modifies = target;
  return { ok: true };
}

// 동사 → 주어 서술 연결을 넣는다. 같은 동사의 옛 연결은 바뀐다.
export function addPredicate(marks, verbIndex, subjectRange) {
  const verbRange = rangeContaining(marks.verbs, verbIndex);
  marks.predicates = marks.predicates.filter(p => rangeContaining(marks.verbs, p.verb) !== verbRange);
  marks.predicates.push({ verb: verbIndex, subject: [subjectRange.start, subjectRange.end] });
}

// 주어·동사 범위가 사라졌을 때 짝을 잃은 서술 연결을 정리한다
export function cleanPredicates(marks) {
  marks.predicates = marks.predicates.filter(p => rangeContaining(marks.verbs, p.verb) && marks.subjects.some(s => s.start === p.subject[0] && s.end === p.subject[1]));
}

// 단어 하나를 지운다: 그 단어가 들어 있는 주어·동사 범위를 지우고 개수를 돌려준다
export function eraseToken(marks, i) {
  const before = marks.subjects.length + marks.verbs.length;
  marks.subjects = marks.subjects.filter(r => !(r.start <= i && i <= r.end));
  marks.verbs = marks.verbs.filter(r => !(r.start <= i && i <= r.end));
  cleanPredicates(marks);
  return before - (marks.subjects.length + marks.verbs.length);
}

// 괄호 하나를 지운다(연결도 함께 사라진다)
export function removeBracket(marks, id) {
  marks.brackets = marks.brackets.filter(b => b.id !== id);
}

// 괄호의 꾸밈 화살표만 지운다
export function clearModifies(marks, id) {
  const b = marks.brackets.find(x => x.id === id);
  if (b) b.modifies = null;
}

// 서술 연결 하나를 지운다
export function removePredicate(marks, verb, subjectStart) {
  marks.predicates = marks.predicates.filter(p => !(p.verb === verb && p.subject[0] === subjectStart));
}

// 표시가 하나라도 있는지 알려 준다
export function hasAnyMark(marks) {
  return marks.subjects.length + marks.verbs.length + marks.brackets.length > 0;
}

// 표시 묶음을 통째로 복사한다(채점 결과에 상태를 덧붙일 때 쓴다)
export function cloneMarks(marks) {
  return JSON.parse(JSON.stringify(marks));
}
