/**
 * Minimal client for Google's Gemini Interactions API.
 * The key is read from the server environment and never reaches the browser.
 * Docs: https://ai.google.dev/gemini-api/docs/structured-output
 */
const ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export const primaryModel = () => process.env.GEMINI_MODEL || 'gemini-helium';
const fallbackModel = () => process.env.GEMINI_FALLBACK_MODEL || 'gemini-3.5-flash-lite';
export const isConfigured = () => Boolean(process.env.GEMINI_API_KEY);

export class AiError extends Error {
  constructor(message, code, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function outputText(interaction) {
  const step = (interaction.steps || []).filter((s) => s.type === 'model_output').at(-1);
  return (step?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
}

async function call(model, { system, input, schema }) {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Api-Revision': '2026-05-20',
      'x-goog-api-key': process.env.GEMINI_API_KEY,
    },
    body: JSON.stringify({
      model,
      system_instruction: system,
      input,
      store: false,
      generation_config: { thinking_level: 'low', max_output_tokens: 8192 },
      response_format: { type: 'text', mime_type: 'application/json', schema },
    }),
    signal: AbortSignal.timeout(14000),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => null);
    const err = new Error(detail?.error?.message || `HTTP ${res.status}`);
    err.httpStatus = res.status;
    throw err;
  }
  const text = outputText(await res.json());
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('The model returned an incomplete answer.');
  }
}

/** Ask Gemini for JSON matching `schema`. Falls back to a lighter model if the first is busy. */
export async function generateJson(request) {
  if (!isConfigured()) {
    throw new AiError('The AI service is not configured yet. Set GEMINI_API_KEY on the server.', 'AI_NOT_CONFIGURED', 503);
  }
  let last;
  for (const model of [...new Set([primaryModel(), fallbackModel()])]) {
    try {
      return { data: await call(model, request), model };
    } catch (e) {
      last = e;
      console.error('gemini', model, e.httpStatus ?? '', e.message);
      if ([401, 403].includes(e.httpStatus) || /api key/i.test(e.message)) {
        throw new AiError('The AI service rejected the server API key.', 'AI_AUTH', 502);
      }
    }
  }
  if (last.httpStatus === 429) {
    throw new AiError('The free AI quota is used up for the moment. Please try again in a minute.', 'AI_BUSY', 429);
  }
  throw new AiError('The AI model did not respond correctly. Please try again.', 'AI_FAILED', 502);
}
