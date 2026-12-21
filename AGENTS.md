# 구문 연습장

## 이 앱
- 영어 문장을 넣으면 단어 블록으로 나누고, 학생이 주어(밑줄)·동사(형광펜)·목적어 `( )`·수식어 `< >`·부사어 `/ /`·화살표를 직접 표시한 뒤 정답과 비교하는 한 페이지 앱. 세 단계: 입력 → 연습 → 결과.
- 화면은 React 없이 순수 HTML/CSS/JS(`index.html`, `src/styles/*.css`, `src/js/*.js`). 사용자가 코드를 읽을 수 있게 단순하게 쓰고 함수마다 한 줄 주석을 단다(사용자 요청).
- 상태는 `src/js/state.js` 의 객체 하나. 표시 규칙·편집은 `marks.js`, 채점은 `grade.js`, 블록 그리기는 `sentence.js`, 화살표는 `arrows.js`.
- 정답은 서버(`worker/analyze.ts`)가 BAZE 모델(claude-sonnet-5-5)에 물어 JSON 으로 받고 `worker/validate.ts` 로 검사한다. 실패하면 1번 다시 묻는다. 키는 서버에만 있다.
- 토큰 나누기(`src/js/tokenize.js`)는 화면과 서버가 같은 파일을 쓴다(번호가 어긋나지 않게).
- 저장하는 것은 분석 결과 캐시(`analysis_cache`)와 호출 횟수 제한(`rate_limit`)뿐. 사용자가 적은 내용은 저장하지 않는다.
- 예시 문장·입력 안내문·단어 수 표시는 사용자 요청으로 모두 뺐다. 정답 캐시 키는 `v2` 접두(목적어 추가 전 결과를 버리기 위해). 바꾸면 올릴 것.

## 표시 규칙(사용자와 정한 것)
- 버튼(.btn, .tool, 보기 전환)과 단계 표시는 모서리 없는 사각형(border-radius 0). 새 버튼도 같게. 단어 블록·카드는 둥글게 그대로.
- 목적어 `( )`: 동사(준동사 포함)의 직접·간접 목적어, 관계대명사 목적어는 한 단어로. 전치사 목적어·보어는 제외. 화살표 없음, 다른 기호와 중첩 가능·교차 불가.
- 화면 문구는 간결한 단답형("정답"/"오답"/"누락", "수식어"/"부사어"). 해석의 구조 설명도 "표현: 역할" 한 줄씩(문장형 금지). 새 문구도 이 문체로.
- 동사는 정동사만(준동사 제외). 명사 앞 한 단어 형용사(a famous author 의 famous)와 정도부사(very)는 표시하지 않는다.
- 꾸미는 `< >`/`/ /` 는 중첩 가능, 교차 불가. 수식어·부사어는 범위를 정하면 곧바로 "꾸밈받는 단어"를 누르게 해서 화살표를 그린다.
- 채점: 범위 양끝의 쉼표·마침표는 무시. 정확도 = 맞은 개수 ÷ (정답 개수와 내 표시 개수 중 큰 쪽).
- 정답+해석은 [정답 + 해석 보기]를 누르기 전에는 화면에 만들지 않는다. 채점 결과에서는 빠뜨린 자리를 주황 점선으로만 알려 준다.
- 미리보기 서버(`scripts/dev.mjs`)는 모델 호출용 BAZE_API_KEY·BAZE_API_BASE 를 환경에서 읽어 Worker 에 넘긴다(값은 /tmp 에만 쓴다). 화살표는 같은 줄이면 위(꾸밈)·아래(서술) 호, 다른 줄이면 줄 사이 틈으로 지나간다.

## 배포(사용자와 정한 것)
- 서버 겸 화면은 BAZE 에 `eng-grammer-prac` 이름으로 게시한다(주소 `eng-grammer-prac.baze.cloud`). 코드는 GitHub `sch-Anthony/eng-grammer-prac`(공개). 화면은 GitHub Pages `https://sch-anthony.github.io/eng-grammer-prac/`(`gh-pages` 브랜치).
- github.io 화면은 정적 파일만이라 AI 분석을 위 BAZE 서버에 부른다: `src/js/config.js` 가 github.io 에서만 서버 주소를 붙이고, `worker/index.ts` 의 CORS 는 `wrangler.jsonc` 의 `PAGES_ORIGIN`(`https://sch-anthony.github.io`)만 허용한다. 키는 서버에만.
- Pages 용 빌드는 `npm run build:pages`(상대 경로, `dist-pages`). 결과물은 `gh-pages` 브랜치에 올린다. 화면 코드를 바꾸면 두 곳 모두 다시 올릴 것.
