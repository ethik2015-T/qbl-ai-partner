# 질문기반수업 AI 설계 파트너

교사가 자기 Anthropic API 키를 넣어 쓰는 서버 없는 정적 웹앱(Vite + 바닐라 JS). 키는 교사 브라우저에만 저장된다.

## 이 프로젝트의 주소 (다른 프로젝트와 헷갈리지 않기)
- 저장소: https://github.com/ethik2015-T/qbl-ai-partner (공개, 기본 브랜치 main)
- 배포: GitHub Pages — https://ethik2015-t.github.io/qbl-ai-partner/
  - main에 push하면 `.github/workflows/pages.yml`이 빌드·배포한다.
- Supabase: 쓰지 않음
- Vercel: 쓰지 않음

## 지켜야 할 것
- `src/guidelines/middle.txt`, `src/guidelines/high.txt`는 선생님의 지침 원문이다. 절대 고치지 않는다.
- 기본 모델은 `src/config.js`의 `defaultModel`(현재 claude-sonnet-5-5).
- API 키·비밀값을 코드, 백업 파일, Git에 넣지 않는다.
- `docs/참고_Word출력예시.docx`는 공개 저장소에 올리지 않는다(.gitignore).
- 배포 전에는 dorms-check 코드 점검(`scan --code-only`), 배포 뒤에는 공개 주소 점검을 한다.
  - 설정은 `dorms-check.config.json`, 결과는 `.dorms-check/`(Git 제외).

## 개발·확인
- `npm run dev` → http://localhost:5173/?mock=1 로 열면 실제 API 없이 가짜 답변으로 시험한다(`src/mock.js`).
- `npm run build` → `dist/` (빌드할 때만 CSP 메타 태그가 들어간다, `vite.config.js`).
- 명세서: `docs/개발명세서_질문기반수업_AI설계파트너.md`
