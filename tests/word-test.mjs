// Word 변환 시험: node tests/word-test.mjs <출력폴더>
// 분할된 STEP 7 + 수정본이 섞인 대화에서 문서를 찾아 docx 로 만든다.
import fs from 'fs';
import path from 'path';
import { findStep7, makeDocx, firstTitle, safeFileName } from '../src/word.js';

const part1 = `[STEP 7/9 · 최종 통합 문서 (1/2)]
# 질문기반 수업 설계 및 수행평가 계획: 폭력 판단에서 캠페인까지

## 1. 성취기준 및 핵심 아이디어

| 구분 | 내용 |
|---|---|
| 성취기준 | [9도02-05] 갈등 상황을 평화적으로 해결 & 폭력 <대처> 능력 |
| 공식 핵심 아이디어 | [확인 필요: 각론의 공식 핵심 아이디어 원문] |
| 핵심질문 | 폭력이 **왜** 일어나는지 아는 것만으로 멈출 수 있을까? |

- 지식·이해: 갈등, 폭력의 유형
  - 하위 항목: *원인*과 결과
- 과정·기능: 분석하다

1. 첫째 차시
2. 둘째 차시

> 출처: 2022 개정 도덕과 교육과정 각론 [확인 필요: 쪽수]

[선생님 차례]
이어서 2부를 출력할까요?`;

const part2 = `[STEP 7/9 · 최종 통합 문서 (2/2)]
## 6. 수행평가 세부 기준

| 평가 요소 | 배점 | 매우 우수 | 우수 | 보통 | 미흡 | 매우 미흡 | 비고 |
|---|---|---|---|---|---|---|---|
| 질문 생성 과정 | 10 | 깊이 있는 질문을 스스로 정교화함 | 질문을 정교화함 | 질문을 만듦 | 일부 | [미확정] | 과정평가 |
| 서술형 | 20 | 근거 분명 | 근거 일부 | 주장만 |  |  |  |

---

작성일: 2026. 12. 13.
작성 교사: (서명)

[선생님 차례]
확정하시면 STEP 8로 넘어갑니다.`;

const msgs = [
  { role: 'user', content: '도덕 중2 [9도02-05]' },
  { role: 'assistant', content: '[STEP 6/9 · 루브릭]\n앞 단계' },
  { role: 'user', content: '확정' },
  { role: 'assistant', content: part1 },
  { role: 'user', content: '이어서' },
  { role: 'assistant', content: part2 },
  { role: 'user', content: '세안 보여 주세요' },
  { role: 'assistant', content: '[STEP 8/9 · 세안]\n세안 내용' },
];

const md = findStep7(msgs);
const checks = {
  merged: md.includes('1. 성취기준') && md.includes('6. 수행평가'),
  noStepLine: !/\[STEP/.test(md),
  noTurn: !md.includes('선생님 차례') && !md.includes('이어서 2부'),
  noStep8: !md.includes('세안 내용'),
};
const blob = await makeDocx(md);
const out = process.argv[2] || '.';
const file = path.join(out, `질문기반수업_${safeFileName(firstTitle(md))}.docx`);
fs.writeFileSync(file, Buffer.from(await blob.arrayBuffer()));
console.log(JSON.stringify({ checks, file }, null, 1));
