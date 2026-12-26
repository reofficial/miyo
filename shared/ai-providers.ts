/**
 * AI provider catalogue shared by the main process, settings UI and docs.
 * Every built-in provider speaks the OpenAI Chat Completions protocol, so
 * switching provider only changes the endpoint, key and default model.
 */

export type ProviderId =
  | 'deepseek'
  | 'openai'
  | 'openrouter'
  | 'gemini'
  | 'groq'
  | 'mistral'
  | 'xai'
  | 'custom';

export interface AiModelOption {
  id: string;
  label: string;
  note?: string;
}

export interface AiProvider {
  id: ProviderId;
  label: string;
  /** OpenAI-compatible base URL; /chat/completions is appended when calling. */
  baseUrl: string;
  defaultModel: string;
  models: AiModelOption[];
  /** Where the user can create an API key; null for custom endpoints. */
  keyUrl: string | null;
  description: string;
}

export const CUSTOM_PROVIDER_ID: ProviderId = 'custom';
export const CUSTOM_MODEL_VALUE = '__custom_model__';
export const DEFAULT_AI_PROVIDER: ProviderId = 'deepseek';
export const MODEL_ID_RE = /^[\w.\-:/@+]{1,120}$/;

export const AI_PROVIDERS: AiProvider[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com',
    defaultModel: 'deepseek-chat',
    keyUrl: 'https://platform.deepseek.com/api_keys',
    description: 'DeepSeek’s API — low-cost and strong at Japanese.',
    models: [
      { id: 'deepseek-chat', label: 'DeepSeek Chat', note: 'Recommended · fast and strong at Japanese' },
      { id: 'deepseek-reasoner', label: 'DeepSeek Reasoner', note: 'Deeper reasoning · slower and more verbose' },
    ],
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    keyUrl: 'https://platform.openai.com/api-keys',
    description: 'OpenAI models through the Chat Completions API.',
    models: [
      { id: 'gpt-4.1-mini', label: 'GPT-4.1 mini', note: 'Recommended · fast and lower cost' },
      { id: 'gpt-4.1', label: 'GPT-4.1', note: 'Higher quality, slower' },
      { id: 'gpt-4o-mini', label: 'GPT-4o mini', note: 'Fast, low cost' },
      { id: 'gpt-4o', label: 'GPT-4o', note: 'Higher quality, higher cost' },
    ],
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'openai/gpt-4o-mini',
    keyUrl: 'https://openrouter.ai/keys',
    description: 'One key for many models. Pick a listed model or enter any OpenRouter model ID.',
    models: [
      { id: 'openai/gpt-4o-mini', label: 'OpenAI · GPT-4o mini', note: 'Recommended · low cost' },
      { id: 'openai/gpt-4.1-mini', label: 'OpenAI · GPT-4.1 mini', note: 'Fast, strong instruction following' },
      { id: 'google/gemini-2.5-flash', label: 'Google · Gemini 2.5 Flash', note: 'Fast, generous context' },
      { id: 'anthropic/claude-3.7-sonnet', label: 'Anthropic · Claude 3.7 Sonnet', note: 'Strong nuance explanations' },
      { id: 'openrouter/auto', label: 'OpenRouter Auto', note: 'Let OpenRouter choose a model' },
    ],
  },
  {
    id: 'gemini',
    label: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    keyUrl: 'https://aistudio.google.com/app/apikey',
    description: 'Gemini through Google’s OpenAI-compatible endpoint.',
    models: [
      { id: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash', note: 'Recommended · fast' },
      { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro', note: 'Higher quality, slower' },
    ],
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    keyUrl: 'https://console.groq.com/keys',
    description: 'Fast hosted open models on Groq.',
    models: [
      { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', note: 'Recommended · fast and capable' },
      { id: 'llama-3.1-8b-instant', label: 'Llama 3.1 8B', note: 'Fastest, lighter answers' },
    ],
  },
  {
    id: 'mistral',
    label: 'Mistral',
    baseUrl: 'https://api.mistral.ai/v1',
    defaultModel: 'mistral-small-latest',
    keyUrl: 'https://console.mistral.ai/api-keys',
    description: 'Mistral’s chat models.',
    models: [
      { id: 'mistral-small-latest', label: 'Mistral Small', note: 'Recommended · fast' },
      { id: 'mistral-medium-latest', label: 'Mistral Medium', note: 'Balanced' },
      { id: 'mistral-large-latest', label: 'Mistral Large', note: 'Higher quality, slower' },
    ],
  },
  {
    id: 'xai',
    label: 'xAI',
    baseUrl: 'https://api.x.ai/v1',
    defaultModel: 'grok-3-mini',
    keyUrl: 'https://console.x.ai/',
    description: 'Grok models from xAI.',
    models: [
      { id: 'grok-3-mini', label: 'Grok 3 mini', note: 'Recommended · fast' },
      { id: 'grok-3', label: 'Grok 3', note: 'Higher quality, slower' },
    ],
  },
  {
    id: 'custom',
    label: 'Custom (OpenAI-compatible)',
    baseUrl: '',
    defaultModel: '',
    keyUrl: null,
    description:
      'Any endpoint that speaks the OpenAI Chat Completions API, including proxies and local servers.',
    models: [],
  },
];

const MODEL_ID_MAX = 120;

export function isProviderId(value: unknown): value is ProviderId {
  return typeof value === 'string' && AI_PROVIDERS.some((provider) => provider.id === value);
}

export function getProvider(id: ProviderId): AiProvider {
  return AI_PROVIDERS.find((provider) => provider.id === id) ?? AI_PROVIDERS[0];
}

/** Compare URLs loosely enough to catch pasted /v1 or trailing-slash variants. */
function comparableUrl(value: string): string {
  return value
    .trim()
    .replace(/\/+$/, '')
    .replace(/\/chat\/completions$/i, '')
    .toLowerCase();
}

function hostnameOf(value: string): string {
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return '';
  }
}

/**
 * Map a legacy base URL (configs written before providers existed, or an
 * explicit custom override) to a provider. Unknown hosts become 'custom'.
 */
export function inferProvider(baseUrl: string): ProviderId {
  const normalized = comparableUrl(baseUrl);
  if (!normalized) return CUSTOM_PROVIDER_ID;
  const exact = AI_PROVIDERS.find(
    (provider) => provider.id !== 'custom' && comparableUrl(provider.baseUrl) === normalized,
  );
  if (exact) return exact.id;
  const host = hostnameOf(baseUrl);
  if (host) {
    const byHost = AI_PROVIDERS.find((provider) => {
      if (provider.id === 'custom') return false;
      return hostnameOf(provider.baseUrl) === host;
    });
    if (byHost) return byHost.id;
  }
  return CUSTOM_PROVIDER_ID;
}

/** Sentence-subject name for error and status copy. */
export function providerSubject(id: ProviderId): string {
  return id === 'custom' ? 'Your AI provider' : getProvider(id).label;
}

/** Environment variable names consulted for a provider's key, in order. */
export function envKeyCandidates(id: ProviderId): string[] {
  const generic = ['MIYO_API_KEY', 'LLM_API_KEY'];
  const specific: Record<ProviderId, string[]> = {
    deepseek: ['DEEPSEEK_API_KEY'],
    openai: ['OPENAI_API_KEY'],
    openrouter: ['OPENROUTER_API_KEY'],
    gemini: ['GEMINI_API_KEY', 'GOOGLE_API_KEY'],
    groq: ['GROQ_API_KEY'],
    mistral: ['MISTRAL_API_KEY'],
    xai: ['XAI_API_KEY'],
    custom: [],
  };
  return [...generic, ...specific[id]];
}

export function isValidModelId(value: string): boolean {
  return MODEL_ID_RE.test(value.trim()) && value.trim().length <= MODEL_ID_MAX;
}
