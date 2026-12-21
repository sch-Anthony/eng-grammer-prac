// 학습자 표시와 정답을 비교해 항목별로 맞음/틀림/빠뜨림을 센다.
import { isPunct } from "./tokenize.js";
import { cloneMarks, rangeContaining } from "./marks.js";

// 범위 양끝의 구두점은 빼고 "시작-끝" 글자열로 만든다 (쉼표·마침표 포함 여부로 틀리지 않게)
function rangeKey(tokens, start, end) {
  while (start < end && isPunct(tokens[start])) start++;
  while (end > start && isPunct(tokens[end])) end--;
  return `${start}-${end}`;
}

// 동사가 속한 동사 범위의 키를 돌려준다(범위가 없으면 단어 번호)
function verbKey(tokens, marks, verbIndex) {
  const r = rangeContaining(marks.verbs, verbIndex);
  return r ? rangeKey(tokens, r.start, r.end) : "t" + verbIndex;
}

// 한 종류의 범위 목록을 채점한다: 내 항목에 status 를 달고, 못 찾은 정답 범위를 돌려준다
function gradeList(mine, answer, keyOf) {
  const answerKeys = new Map(answer.map(a => [keyOf(a), a]));
  let correct = 0;
  for (const m of mine) {
    const hit = answerKeys.has(keyOf(m));
    m.status = hit ? "ok" : "bad";
    if (hit) { correct++; answerKeys.delete(keyOf(m)); }
  }
  return { correct, total: answer.length, wrong: mine.length - correct, missed: [...answerKeys.values()] };
}

// 연결 항목(꾸밈 화살표, 서술 화살표)의 열쇠 목록을 만든다
function linkKeys(tokens, marks) {
  const keys = [];
  for (const b of marks.brackets) {
    if (b.modifies === null || b.modifies === undefined) continue;
    keys.push({ key: `m:${b.type}:${rangeKey(tokens, b.start, b.end)}>${b.modifies}`, item: b });
  }
  for (const p of marks.predicates) {
    keys.push({ key: `p:${verbKey(tokens, marks, p.verb)}>${rangeKey(tokens, p.subject[0], p.subject[1])}`, item: p });
  }
  return keys;
}

// 학습자 표시를 채점한다. 돌려주는 값: 상태가 붙은 표시 묶음, 항목별 점수, 정확도, 빠뜨린 범위
export function gradeMarks(tokens, mine, answer) {
  const marks = cloneMarks(mine);
  const plain = r => rangeKey(tokens, r.start, r.end);
  const bracketKey = b => b.type + ":" + plain(b);

  const subjects = gradeList(marks.subjects, answer.subjects, plain);
  const verbs = gradeList(marks.verbs, answer.verbs, plain);
  const objs = gradeList(marks.brackets.filter(b => b.type === "obj"), answer.brackets.filter(b => b.type === "obj"), bracketKey);
  const mods = gradeList(marks.brackets.filter(b => b.type === "mod"), answer.brackets.filter(b => b.type === "mod"), bracketKey);
  const advs = gradeList(marks.brackets.filter(b => b.type === "adv"), answer.brackets.filter(b => b.type === "adv"), bracketKey);

  const answerLinks = new Set(linkKeys(tokens, answer).map(x => x.key));
  const mineLinks = linkKeys(tokens, marks);
  let linkCorrect = 0;
  for (const { key, item } of mineLinks) {
    const hit = answerLinks.has(key);
    if (item.type) item.linkStatus = hit ? "ok" : "bad"; else item.status = hit ? "ok" : "bad";
    if (hit) linkCorrect++;
  }
  const links = { correct: linkCorrect, total: answerLinks.size, wrong: mineLinks.length - linkCorrect };

  const categories = { subjects, verbs, objs, mods, advs, links };
  const correct = Object.values(categories).reduce((sum, c) => sum + c.correct, 0);
  const answerTotal = Object.values(categories).reduce((sum, c) => sum + c.total, 0);
  const mineTotal = marks.subjects.length + marks.verbs.length + marks.brackets.length + mineLinks.length;
  const biggest = Math.max(answerTotal, mineTotal);
  const accuracy = biggest === 0 ? 0 : Math.round((100 * correct) / biggest);

  const missRanges = [...subjects.missed, ...verbs.missed, ...objs.missed, ...mods.missed, ...advs.missed].map(r => ({ start: r.start, end: r.end }));
  return { marks, categories, correct, answerTotal, mineTotal, accuracy, missRanges };
}
