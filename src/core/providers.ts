export interface ProviderConfig {
  name: string;
  chatUrl: string | null;
  embedUrl: string | null;
  modelsUrl: string | null;
  headers: (apiKey: string) => Record<string, string>;
  format: "openai" | "anthropic" | "ollama";
  apiKeyRequired: boolean;
}

export const PROVIDERS: Record<string, ProviderConfig> = {
  openrouter: {
    name: "OpenRouter",
    chatUrl: "https://openrouter.ai/api/v1/chat/completions",
    embedUrl: "https://openrouter.ai/api/v1/embeddings",
    modelsUrl: "https://openrouter.ai/api/v1/models",
    headers: (key) => ({
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": "https://ntox.ai",
      "X-Title": "Ntox Agent",
    }),
    format: "openai",
    apiKeyRequired: true,
  },
  openai: {
    name: "OpenAI",
    chatUrl: "https://api.openai.com/v1/chat/completions",
    embedUrl: "https://api.openai.com/v1/embeddings",
    modelsUrl: "https://api.openai.com/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    format: "openai",
    apiKeyRequired: true,
  },
  groq: {
    name: "Groq",
    chatUrl: "https://api.groq.com/openai/v1/chat/completions",
    embedUrl: null,
    modelsUrl: "https://api.groq.com/openai/v1/models",
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    format: "openai",
    apiKeyRequired: true,
  },
  deepseek: {
    name: "DeepSeek",
    chatUrl: "https://api.deepseek.com/v1/chat/completions",
    embedUrl: null,
    modelsUrl: null,
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    format: "openai",
    apiKeyRequired: true,
  },
  together: {
    name: "Together AI",
    chatUrl: "https://api.together.xyz/v1/chat/completions",
    embedUrl: null,
    modelsUrl: null,
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    format: "openai",
    apiKeyRequired: true,
  },
  mistral: {
    name: "Mistral AI",
    chatUrl: "https://api.mistral.ai/v1/chat/completions",
    embedUrl: null,
    modelsUrl: null,
    headers: (key) => ({ Authorization: `Bearer ${key}` }),
    format: "openai",
    apiKeyRequired: true,
  },
  anthropic: {
    name: "Anthropic",
    chatUrl: "https://api.anthropic.com/v1/messages",
    embedUrl: null,
    modelsUrl: null,
    headers: (key) => ({
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "Content-Type": "application/json",
    }),
    format: "anthropic",
    apiKeyRequired: true,
  },
  "openai-compatible": {
    name: "OpenAI Compatible",
    chatUrl: null,
    embedUrl: null,
    modelsUrl: null,
    headers: (key): Record<string, string> => (key ? { Authorization: `Bearer ${key}` } : {}),
    format: "openai",
    apiKeyRequired: false,
  },
  ollama: {
    name: "Ollama",
    chatUrl: "http://localhost:11434/api/chat",
    embedUrl: "http://localhost:11434/api/embeddings",
    modelsUrl: "http://localhost:11434/api/tags",
    headers: () => ({}),
    format: "ollama",
    apiKeyRequired: false,
  },
  lmstudio: {
    name: "LM Studio",
    chatUrl: "http://localhost:1234/v1/chat/completions",
    embedUrl: "http://localhost:1234/v1/embeddings",
    modelsUrl: "http://localhost:1234/v1/models",
    headers: () => ({}),
    format: "openai",
    apiKeyRequired: false,
  },
};

export const PROVIDER_LIST = Object.keys(PROVIDERS);

export function stripPrefix(modelId: string, provider: string): string {
  return modelId.startsWith(provider + "/") ? modelId.slice(provider.length + 1) : modelId;
}

export function getProviderConfig(provider: string): ProviderConfig | undefined {
  return PROVIDERS[provider];
}

export function resolveProvider(configuredProvider: string, modelId: string): string {
  const local = ["ollama", "lmstudio"].find((p) => modelId.startsWith(p + "/"));
  if (local) return local;
  if (configuredProvider && PROVIDERS[configuredProvider]) return configuredProvider;
  return PROVIDER_LIST.find((p) => modelId.startsWith(p + "/")) ?? "openrouter";
}
