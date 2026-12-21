// 모델이 돌려준 JSON 이 약속한 모양인지 검사하고, 범위 양끝의 구두점을 정리한다.
import { isPunct } from "../src/js/tokenize.js";

export type Range = { start: number; end: number };
export type Bracket = Range & { modifies: number; label: string };
export type Answer = {
  tokens: string[];
  subjects: Range[];
  verbs: Range[];
  objects: Range[];
  modifiers: Bracket[];
  adverbials: Bracket[];
  predicates: { verb: number; subject: [number, number] }[];
  translation_ko: string;
  explanation: string[];
};
type Result = { ok: true; answer: Answer } | { ok: false; error: string };

// 값이 0 이상 n 미만의 정수인지 확인한다
const isIndex = (v: unknown, n: number): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < n;

// 두 범위가 일부만 겹치는지(교차) 확인한다
const crosses = (a: Range, b: Range) => (a.start < b.start && b.start <= a.end && a.end < b.end) || (b.start < a.start && a.start <= b.end && b.end < a.end);

// 두 범위가 조금이라도 겹치는지 확인한다
const overlaps = (a: Range, b: Range) => a.start <= b.end && b.start <= a.end;

// 범위 양끝의 구두점을 뺀 범위를 돌려준다(전부 구두점이면 null)
function trim(tokens: string[], start: number, end: number): Range | null {
  while (start <= end && isPunct(tokens[start])) start++;
  while (end >= start && isPunct(tokens[end])) end--;
  return start <= end ? { start, end } : null;
}

// {start,end} 모양인지 확인하고 구두점을 정리한 범위를 돌려준다
function readRange(raw: any, tokens: string[], name: string): Range | string {
  if (!raw || !isIndex(raw.start, tokens.length) || !isIndex(raw.end, tokens.length) || raw.start > raw.end) return `${name}: start/end must be token indexes with start <= end`;
  return trim(tokens, raw.start, raw.end) ?? `${name}: range contains only punctuation`;
}

// 범위 목록(주어·동사)을 읽는다. 같은 종류끼리 겹치면 오류
function readRanges(list: unknown, tokens: string[], name: string): Range[] | string {
  if (!Array.isArray(list)) return `${name} must be an array`;
  const out: Range[] = [];
  for (const raw of list) {
    const r = readRange(raw, tokens, name);
    if (typeof r === "string") return r;
    if (out.some(o => overlaps(o, r))) return `${name}: ranges must not overlap each other`;
    out.push(r);
  }
  return out;
}

// 목적어 목록을 읽는다. 중첩은 허용하고 교차·중복은 오류
function readObjects(list: unknown, tokens: string[]): Range[] | string {
  if (!Array.isArray(list)) return "objects must be an array";
  const out: Range[] = [];
  for (const raw of list) {
    const r = readRange(raw, tokens, "objects");
    if (typeof r === "string") return r;
    if (out.some(o => o.start === r.start && o.end === r.end)) return "objects: duplicate range";
    if (out.some(o => crosses(o, r))) return "objects: ranges must not cross each other";
    out.push(r);
  }
  return out;
}

// 꾸미는 말·부사 역할 목록을 읽는다
function readBrackets(list: unknown, tokens: string[], name: string): Bracket[] | string {
  if (!Array.isArray(list)) return `${name} must be an array`;
  const out: Bracket[] = [];
  for (const raw of list as any[]) {
    const r = readRange(raw, tokens, name);
    if (typeof r === "string") return r;
    if (!isIndex(raw.modifies, tokens.length)) return `${name}: "modifies" must be a token index`;
    if (raw.modifies >= r.start && raw.modifies <= r.end) return `${name}: "modifies" must lie outside its own range`;
    out.push({ ...r, modifies: raw.modifies, label: typeof raw.label === "string" ? raw.label.slice(0, 30) : "" });
  }
  return out;
}

// 모델 응답(JSON 으로 읽은 값)을 검사해 정답 객체로 만든다
export function validateAnswer(raw: any, tokens: string[]): Result {
  const fail = (error: string): Result => ({ ok: false, error });
  if (!raw || typeof raw !== "object") return fail("top level must be a JSON object");

  const subjects = readRanges(raw.subjects, tokens, "subjects");
  if (typeof subjects === "string") return fail(subjects);
  const verbs = readRanges(raw.verbs, tokens, "verbs");
  if (typeof verbs === "string") return fail(verbs);
  const objects = readObjects(raw.objects ?? [], tokens);
  if (typeof objects === "string") return fail(objects);
  const modifiers = readBrackets(raw.modifiers, tokens, "modifiers");
  if (typeof modifiers === "string") return fail(modifiers);
  const adverbials = readBrackets(raw.adverbials, tokens, "adverbials");
  if (typeof adverbials === "string") return fail(adverbials);

  const all = [...modifiers.map(b => ({ ...b, kind: "mod" })), ...adverbials.map(b => ({ ...b, kind: "adv" })), ...objects.map(b => ({ ...b, kind: "obj" }))];
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      if (crosses(all[i], all[j])) return fail(`brackets [${all[i].start},${all[i].end}] and [${all[j].start},${all[j].end}] cross each other; nesting is allowed, crossing is not`);
      if (all[i].start === all[j].start && all[i].end === all[j].end && all[i].kind === all[j].kind) return fail("duplicate bracket range");
    }
  }

  if (!Array.isArray(raw.predicates)) return fail("predicates must be an array");
  const predicates: Answer["predicates"] = [];
  for (const p of raw.predicates) {
    if (!p || !isIndex(p.verb, tokens.length) || !Array.isArray(p.subject) || p.subject.length !== 2) return fail("predicates: each item needs verb (index) and subject [start,end]");
    const verbRange = verbs.find(v => v.start <= p.verb && p.verb <= v.end);
    if (!verbRange) return fail(`predicates: verb ${p.verb} is not inside any range of "verbs"`);
    const given = trim(tokens, Number(p.subject[0]), Number(p.subject[1]));
    const subject = given && subjects.find(s => s.start === given.start && s.end === given.end);
    if (!subject) return fail(`predicates: subject [${p.subject}] must be copied exactly from an entry of "subjects"`);
    predicates.push({ verb: p.verb, subject: [subject.start, subject.end] });
  }

  if (typeof raw.translation_ko !== "string" || !raw.translation_ko.trim()) return fail("translation_ko must be a non-empty string");
  if (!Array.isArray(raw.explanation) || raw.explanation.length === 0 || raw.explanation.some((x: unknown) => typeof x !== "string")) return fail("explanation must be a non-empty array of strings");

  return {
    ok: true,
    answer: {
      tokens,
      subjects,
      verbs,
      objects,
      modifiers,
      adverbials,
      predicates,
      translation_ko: raw.translation_ko.trim().slice(0, 600),
      explanation: raw.explanation.slice(0, 20).map((x: string) => x.trim().slice(0, 400)),
    },
  };
}
