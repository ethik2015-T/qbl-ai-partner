// 앱 설정: 바꿀 일이 있으면 이 파일 한 곳만 고친다.
export const CONFIG = {
  appName: '질문기반수업 AI 설계 파트너',
  padletUrl: 'https://padlet.com/504_20teacher31/padlet-s024aqwmhlpudib0yrzf',
  padletLabel: '성과나눔 체험부스 패들렛 열기 ↗',
  consoleKeyUrl: 'https://console.anthropic.com/settings/keys',

  models: [
    { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (기본 · 품질 최우선)' },
    { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (빠르고 비용이 절반)' },
    { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (가장 저렴 · 간단한 확인용)' },
  ],
  defaultModel: 'claude-opus-5-5',
  effort: 'medium',
  maxTokens: 32000,

  refsCharLimit: 45000,
  // 대화가 이만큼(글자 수) 길어지면 "확정된 내용 정리"를 권한다.
  longConversationChars: 400000,

  storageKey: 'qbl-partner-v2',
  settingsKey: 'qbl-partner-settings',
  apiKeyStorageKey: 'qbl-partner-api-key',

  greeting: '선생님, 수업을 설계하실 과목, 학년, 그리고 성취기준(또는 단원명)을 알려주세요!',

  quickReplies: ['이걸로 할게요', '확정', '이어서', '이전 단계로 돌아갈래요', '지금까지 확정된 내용 정리해 줘'],

  steps: [
    '성취기준 분석 · 핵심질문',
    '평가 방법 · 평가 개요',
    '수행과제(GRASPS)',
    '질문기반 수업 설계',
    '설계 확정',
    '배점 · 루브릭',
    '최종 통합 문서',
    '수업 지도안(세안)',
    'Word 저장 · 제출',
  ],
};
