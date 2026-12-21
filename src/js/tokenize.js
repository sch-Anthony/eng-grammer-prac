// 문장을 단어와 구두점 조각(토큰)으로 나누는 규칙. 화면과 서버가 같은 파일을 써서 번호가 어긋나지 않는다.
export const MAX_WORDS = 40;
const MAX_CHARS = 600;

// 문장을 단어와 구두점 조각(토큰)으로 나눈다
export function tokenize(sentence) {
  return sentence.match(/\d+(?:[.,]\d+)*|\p{L}+(?:['’-]\p{L}+)*|[^\s]/gu) || [];
}

// 토큰이 구두점(글자도 숫자도 없는 조각)인지 알려 준다
export function isPunct(token) {
  return !/[\p{L}\d]/u.test(token);
}

// 줄바꿈과 연속 공백을 한 칸으로 줄이고 앞뒤 공백을 지운다
export function cleanSentence(text) {
  return String(text ?? "").replace(/\s+/g, " ").trim();
}

// 입력 문장을 검사해서 문제가 있으면 안내 문구를, 괜찮으면 빈 문자열을 돌려준다
export function checkSentence(sentence) {
  if (!sentence) return "문장 입력 필요";
  const latin = (sentence.match(/[A-Za-z]/g) || []).length;
  const letters = (sentence.match(/\p{L}/gu) || []).length;
  if (latin === 0 || latin < letters * 0.8) return "영어 문장만 입력 가능";
  const words = tokenize(sentence).filter(t => !isPunct(t)).length;
  if (words > MAX_WORDS || sentence.length > MAX_CHARS) return `${MAX_WORDS}단어 초과 (현재 ${words}단어)`;
  return "";
}
