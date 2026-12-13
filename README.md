# 질문기반수업 AI 설계 파트너

교사가 AI와 한 단계씩 대화하며 「질문기반수업 통합 설계 지침」 STEP 1~9를 따라 수업을 설계하고,
STEP 7 최종 통합 문서를 Word(.docx) 파일로 저장하는 정적 웹앱입니다.

- 서버 없음. 각 교사가 자기 Anthropic API 키를 넣어 쓰고, 키는 그 브라우저에만 저장됩니다.
- 대화는 브라우저에 자동 저장되며, 백업 파일(.json)로 저장·불러오기 할 수 있습니다.
- 요구사항: [docs/개발명세서_질문기반수업_AI설계파트너.md](docs/개발명세서_질문기반수업_AI설계파트너.md)
- 지침 원문: `src/guidelines/middle.txt`(중학교판), `src/guidelines/high.txt`(고등학교판) — 고치지 않고 그대로 씁니다.
- 바꿀 수 있는 설정(모델, 패들렛 주소, 글자 상한): `src/config.js`

## 개발

```
npm install
npm run dev        # http://localhost:5173  (?mock=1 을 붙이면 가짜 응답 시험 모드)
npm run build      # dist/ 에 배포용 파일
node tests/make-fixtures.mjs     # 첨부 시험용 파일 만들기
node tests/word-test.mjs <폴더>   # Word 변환 시험 문서 만들기
```

`main` 브랜치에 올리면 GitHub Actions가 GitHub Pages로 자동 배포합니다.
