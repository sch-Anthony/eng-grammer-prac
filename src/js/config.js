// 화면이 부를 서버 주소. github.io 에서 열면 BAZE 에 게시한 서버를, 그 밖에는 같은 주소(/api)를 쓴다.
const REMOTE_SERVER = "https://eng-grammer-prac.baze.cloud";

export const API_BASE = location.hostname.endsWith(".github.io") ? REMOTE_SERVER : "";
