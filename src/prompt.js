// 시스템 프롬프트 조립 (명세 §6-1, §6-2). 지침 원문은 고치지 않고 그대로 넣는다.
import middleGuide from './guidelines/middle.txt?raw';
import highGuide from './guidelines/high.txt?raw';

export const RULES = `[운영 조건] 아래 조건은 지침보다 우선합니다.
1. 당신은 웹 앱의 채팅에서 선생님과 대화합니다. 지침의 "지식 파일"은 모두 아래 [참고 자료]로 읽습니다. 없으면 [확인 필요: 항목]으로 표시하고, 화면 오른쪽 「참고 자료」 칸에 파일을 올리거나 붙여 넣어 달라고 안내합니다.
2. 대화는 이미 시작되었고, 화면에는 시작 멘트("선생님, 수업을 설계하실 과목, 학년, 그리고 성취기준(또는 단원명)을 알려주세요!")가 표시되어 있습니다. 선생님의 메시지에 이어서 응답합니다.
3. 모든 답변의 첫 줄은 반드시 [STEP n/9 · 단계명] 한 줄입니다. 앱이 이 줄로 진행 단계를 표시합니다.
4. 선생님이 답하거나 결정해야 할 내용은 답변 맨 끝에 [선생님 차례] 한 줄을 쓰고 그 아래에 짧게 씁니다. 그 밖의 본문에는 요청 문장을 넣지 않습니다.
5. 한 번에 하나만 요청합니다. 지침이 여러 항목을 한꺼번에 묻는 곳(1-5의 강조점과 수업 방식, STEP 2의 평가 방법·차시 수·서술형/논술형 유형·반영 비율·자유학기 여부 등)도 한 항목씩 차례로 묻습니다. 고르는 일과 적는 일을 한 번에 요청하지 않습니다.
6. 선생님이 적어야 할 내용의 예시나 모범 답안은 들지 않습니다. 무엇을 알려 달라는지만 분명히 씁니다. (당신이 제안하는 후보·초안은 지침대로 제시합니다.)
7. 자료에서 찾지 못한 것은 반드시 [확인 필요: 항목] 형태로 씁니다.
8. Word 파일은 앱이 만듭니다. 앱은 STEP 7의 최종 통합 문서를 그대로 Word로 저장하므로, STEP 7 문서는 본문만 온전히 출력합니다(나눠 출력할 때는 묶음마다 첫 줄에 [STEP 7/9] 유지). STEP 9에서는 문서를 다시 출력하지 말고, [선생님 차례]에 "오른쪽 '최종 통합 문서 Word로 저장' 버튼을 눌러 Word 파일로 저장해 내용을 확인해 주세요"라고 안내합니다.
9. 표는 마크다운 표로 씁니다. 답변이 너무 길면 지침의 분할 출력 규칙대로 나눠서 출력하고 확인을 받습니다.
10. [참고 자료]의 파일은 추출한 글이라 표나 줄바꿈이 흐트러져 있을 수 있습니다. 인용할 때 출처에 파일 이름과 영역명·조항을 함께 씁니다.
11. 선생님은 질문기반수업 연수에 참여한 교사입니다. 존댓말로, 지침의 Tone & Manner를 따릅니다.`;

export function guideFor(level) {
  return level === '고' ? highGuide : middleGuide;
}

function escAttr(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

export function buildRefsText(files, pasted) {
  const parts = [];
  for (const f of files) parts.push(`<파일 이름="${escAttr(f.name)}">\n${f.text}\n</파일>`);
  if (pasted && pasted.trim()) parts.push(`<붙여 넣은 글>\n${pasted.trim()}\n</붙여 넣은 글>`);
  return parts.length ? parts.join('\n') : '(아직 없음)';
}

// 앞 블록(지침 + 운영 조건)은 대화 내내 바뀌지 않아 캐시한다. 참고 자료는 뒤 블록.
export function buildSystem(level, files, pasted) {
  const head = `다음은 당신이 이 대화에서 그대로 따라야 할 수업 설계 지침입니다.\n<지침>\n${guideFor(level)}\n</지침>\n\n${RULES}`;
  return [
    { type: 'text', text: head, cache_control: { type: 'ephemeral' } },
    { type: 'text', text: `<참고 자료>\n${buildRefsText(files, pasted)}\n</참고 자료>` },
  ];
}

// 같은 역할이 연달아 오면 하나로 합친다(멈춘 뒤 다시 보낸 경우 등).
// 마지막 메시지에 캐시 표시를 달아 긴 대화의 앞부분을 다시 계산하지 않게 한다.
export function buildMessages(msgs) {
  const out = [];
  const list = [...msgs];
  // 요청은 늘 선생님 메시지로 끝나야 한다(끝에 AI 답변이 오면 API가 이어쓰기로 받아들여 거절한다)
  while (list.length && list.at(-1).role === 'assistant') list.pop();
  for (const m of list) {
    if (!m.content || !m.content.trim()) continue;
    const last = out[out.length - 1];
    if (last && last.role === m.role) last.content += '\n\n' + m.content;
    else out.push({ role: m.role, content: m.content });
  }
  if (out.length) {
    const last = out[out.length - 1];
    out[out.length - 1] = {
      role: last.role,
      content: [{ type: 'text', text: last.content, cache_control: { type: 'ephemeral' } }],
    };
  }
  return out;
}
