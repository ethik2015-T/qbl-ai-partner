// 개발·시험용 가짜 응답. 주소에 ?mock=1 을 붙였을 때만 쓰인다. 실제 Claude는 부르지 않는다.
const STEP7_PART1 = `[STEP 7/9 · 최종 통합 문서 (1/2)]
# 질문기반 수업 설계 및 수행평가 계획: 시험 단원

## 1. 성취기준 및 핵심 아이디어

| 구분 | 내용 |
|---|---|
| 성취기준 | [시험01-01] 시험용 성취기준 문장입니다. |
| 공식 핵심 아이디어 | [확인 필요: 각론의 공식 핵심 아이디어 원문] |
| 핵심질문 | 우리는 **왜** 이 질문을 던져야 할까? |

- 지식·이해: 시험 내용 요소
  - 하위 항목 예시
- 과정·기능: *분석하다*, 평가하다

1. 첫째 차시
2. 둘째 차시

[선생님 차례]
1부를 출력했습니다. 이어서 2부를 출력할까요?`;

const STEP7_PART2 = `[STEP 7/9 · 최종 통합 문서 (2/2)]
## 2. 수행평가 세부 기준

| 평가 요소 | 배점 | 상 | 중 | 하 |
|---|---|---|---|---|
| 질문 생성 | 10 | 깊이 있는 질문 | 보통 질문 | [미확정] |
| 서술형 | 20 | 근거가 분명함 | 근거가 일부 | 근거 없음 |

> 기본점수: [확인 필요: 학업성적관리규정 조항]

작성일: 2026. 12. 13. / 작성 교사: (서명)

[선생님 차례]
최종 통합 문서를 확인해 주세요. 확정하시면 STEP 8로 넘어갑니다.`;

const STEP7_REVISED = `[STEP 7/9 · 최종 통합 문서 (수정본)]
# 질문기반 수업 설계 및 수행평가 계획: 수정본 단원

## 1. 성취기준 및 핵심 아이디어

| 구분 | 내용 |
|---|---|
| 성취기준 | [시험01-01] 수정된 성취기준 문장입니다. |
| 핵심질문 | 수정된 핵심질문은 무엇일까? |

## 2. 수행평가 세부 기준

| 평가 요소 | 배점 |
|---|---|
| 질문 생성 | 15 |
| 서술형 | 15 |

[선생님 차례]
수정본을 확인해 주세요.`;

const SCRIPT = [
  `[STEP 1/9 · 성취기준 분석]
성취기준을 받았습니다. 내용 요소를 아래처럼 추출했습니다.

| 구분 | 추출 내용 |
|---|---|
| 지식(명사형) | 시험 개념, 시험 원리 |
| 행동 동사 | 분석하다, 평가하다 |

공식 핵심 아이디어는 참고 자료에서 찾지 못했습니다. [확인 필요: 해당 영역 공식 핵심 아이디어]

[선생님 차례]
오른쪽 「참고 자료」 칸에 교육과정 각론 파일을 올려 주세요.`,
  `[STEP 2/9 · 평가 방법 선택]
평가 방법 후보를 세 가지 제안합니다.

1. 서술·논술형
2. 구술·발표
3. 프로젝트

[선생님 차례]
위 세 가지 중 어떤 평가 방법으로 할지 골라 주세요.`,
  `[STEP 3/9 · 수행과제(GRASPS)]
GRASPS 초안입니다.

| 요소 | 내용 |
|---|---|
| G | 목표 |
| R | 역할 |

[선생님 차례]
이 수행과제로 확정할까요?`,
  `[STEP 6/9 · 배점 · 루브릭]
루브릭 초안입니다. 아주 긴 표도 가로로 스크롤되는지 봅니다.

| 평가 요소 | 배점 | 매우 우수 | 우수 | 보통 | 미흡 | 매우 미흡 | 비고 |
|---|---|---|---|---|---|---|---|
| 질문 생성과 정교화 과정 | 10 | 아주 길게 쓴 기준 문장이 들어갑니다 | 길게 쓴 기준 | 기준 | 기준 | 기준 | 비고 |

[선생님 차례]
배점을 확정해 주세요.`,
  STEP7_PART1,
];

function pick(messages) {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const whole = typeof lastUser?.content === 'string' ? lastUser.content : lastUser?.content?.[0]?.text || '';
  const text = whole.split('\n\n').at(-1); // 합쳐진 메시지면 마지막 것만 본다
  const answered = messages.filter((m) => m.role === 'assistant').length;
  if (/오류(\d{3})/.test(text)) {
    const status = Number(text.match(/오류(\d{3})/)[1]);
    throw Object.assign(new Error(status === 400 ? 'Your credit balance is too low' : `mock error ${status}`), { status });
  }
  if (/부분오류/.test(text)) return { text: `[STEP 4/9 · 질문기반 수업 설계]\n여기까지 받은 뒤 연결이 끊깁니다.`, stop: 'end_turn', failStatus: 529 };
  if (/긴답변/.test(text)) return { text: `[STEP 4/9 · 질문기반 수업 설계]\n` + '긴 답변을 천천히 보여 줍니다. '.repeat(400), stop: 'end_turn' };
  if (/끊김/.test(text)) return { text: `[STEP 4/9 · 질문기반 수업 설계]\n답변이 중간에`, stop: 'max_tokens' };
  if (/수정/.test(text)) return { text: STEP7_REVISED, stop: 'end_turn' };
  if (/세안/.test(text)) return { text: `[STEP 8/9 · 수업 지도안(세안)]\n1차시 세안입니다.\n\n[선생님 차례]\n확인해 주세요.`, stop: 'end_turn' };
  if (/제출|마무리/.test(text)) {
    return {
      text: `[STEP 9/9 · Word 저장 · 제출]\n모든 단계를 마쳤습니다.\n\n[선생님 차례]\n오른쪽 '최종 통합 문서 Word로 저장' 버튼을 눌러 Word 파일로 저장해 내용을 확인해 주세요.`,
      stop: 'end_turn',
    };
  }
  if (/이어|계속/.test(text) && answered >= SCRIPT.length) return { text: STEP7_PART2, stop: 'end_turn' };
  return { text: SCRIPT[Math.min(answered, SCRIPT.length - 1)], stop: 'end_turn' };
}

export async function mockStream({ messages, signal, onText }) {
  globalThis.__mockRequests = [...(globalThis.__mockRequests || []), messages]; // 시험 확인용 기록
  const { text, stop, failStatus } = pick(messages);
  await new Promise((r) => setTimeout(r, 400)); // "생각하는 중" 표시 확인용
  for (let i = 0; i < text.length; i += 6) {
    if (signal?.aborted) throw Object.assign(new Error('aborted'), { name: 'AbortError' });
    onText(text.slice(i, i + 6));
    await new Promise((r) => setTimeout(r, 8));
  }
  if (failStatus) throw Object.assign(new Error(`mock error ${failStatus}`), { status: failStatus });
  return { stopReason: stop };
}
