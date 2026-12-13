// Anthropic API 호출 (교사 본인 키, 브라우저에서 직접). 키는 api.anthropic.com 외 어디로도 보내지 않는다.
import Anthropic from '@anthropic-ai/sdk';
import { CONFIG } from './config.js';
import { mockStream } from './mock.js';

function client(apiKey) {
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });
}

// 키 확인: 모델 목록을 한 번 읽는다(사용료 없음).
export async function checkKey(apiKey) {
  await client(apiKey).models.list({ limit: 1 });
}

// 스트리밍 답변. onText(조각)으로 글자를 넘기고, 끝나면 { stopReason } 을 돌려준다.
export async function streamReply({ apiKey, model, system, messages, signal, onText, mock }) {
  if (mock) return mockStream({ messages, signal, onText });

  const params = {
    model,
    max_tokens: CONFIG.maxTokens,
    system,
    messages,
    output_config: { effort: CONFIG.effort },
  };
  // 안전 분류기가 답을 거절하면 서버가 다른 모델로 이어서 답하게 한다(Haiku는 지원하지 않음).
  if (model !== 'claude-haiku-5-5') {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }

  const stream = client(apiKey).beta.messages.stream(params, { signal });
  for await (const ev of stream) {
    if (ev.type === 'content_block_delta' && ev.delta.type === 'text_delta') onText(ev.delta.text);
  }
  const final = await stream.finalMessage();
  return { stopReason: final.stop_reason };
}

export function isAbort(err) {
  return err instanceof Anthropic.APIUserAbortError || err?.name === 'AbortError';
}

// 실제 오류 코드에 근거해서만, 선생님 말로 바꿔 안내한다(명세 §4, §10-2).
export function friendlyError(err) {
  const status = err?.status;
  const msg = String(err?.error?.error?.message || err?.message || '');
  if (err instanceof Anthropic.APIConnectionError || (!status && /fetch|network|Failed/i.test(msg))) {
    return '인터넷 연결이 끊겼거나 연결이 막혔습니다. 연결을 확인한 뒤 「다시 보내기」를 눌러 주세요.';
  }
  if (status === 401) return 'API 키가 틀렸거나 지워졌습니다. 오른쪽 위 「설정」에서 키를 지우고 다시 넣어 주세요.';
  if (status === 402 || /credit|billing|balance/i.test(msg)) {
    return '크레딧(사용 금액)이 부족합니다. console.anthropic.com 의 결제(Billing) 화면에서 결제 수단과 크레딧을 확인해 주세요.';
  }
  if (status === 403) return '이 키로는 이 모델을 쓸 권한이 없습니다. 「설정」에서 다른 모델을 골라 보거나 콘솔에서 키 권한을 확인해 주세요.';
  if (status === 404) return '선택한 모델을 찾지 못했습니다. 「설정」에서 다른 모델을 골라 주세요.';
  if (status === 413 || /too long|too many tokens|context/i.test(msg)) {
    return '대화와 참고 자료가 너무 길어 보낼 수 없습니다. 「지금까지 확정된 내용 정리해 줘」로 정리한 뒤 새 대화에 붙여 넣거나, 참고 자료를 줄여 주세요.';
  }
  if (status === 429) return '사용 한도나 속도 제한에 걸렸습니다. 1분쯤 기다린 뒤 「다시 보내기」를 눌러 주세요.';
  if (status === 529 || (status >= 500 && status < 600)) return 'Claude가 잠시 붐빕니다. 잠시 뒤 「다시 보내기」를 눌러 주세요.';
  if (status === 400) return `요청을 처리하지 못했습니다. (${msg.slice(0, 160)})`;
  return `알 수 없는 오류가 났습니다. 「다시 보내기」를 눌러 주세요. (${msg.slice(0, 160)})`;
}
