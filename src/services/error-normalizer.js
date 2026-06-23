export class TokenHubApiError extends Error {
  constructor(message, options = {}) {
    super(message);
    this.name = 'TokenHubApiError';
    this.status = options.status ?? null;
    this.code = options.code ?? null;
    this.kind = options.kind ?? 'unknown';
  }
}

const OPENAI_STATUS_MESSAGES = new Map([
  [401, 'API Key 无效，请检查是否复制完整。'],
  [403, '这个 Key 没有查询组织用量的权限。OpenAI 用量查询通常需要 Admin API Key。'],
  [429, '请求过于频繁，请稍后再试。'],
]);

const PROVIDER_ERROR_MESSAGES = {
  openai: {
    status: OPENAI_STATUS_MESSAGES,
    network: '无法连接 OpenAI，请检查网络、代理或平台是否可访问。',
    unknown: 'OpenAI 查询失败，请稍后重试。',
    empty: '当前时间段暂无用量数据。',
  },
  openrouter: {
    status: new Map([
      [401, 'OpenRouter Key 无效，请检查是否复制完整。'],
      [403, '这个 OpenRouter Key 没有查询额度的权限，请检查是否使用了正确的 Key。'],
      [429, 'OpenRouter 请求过于频繁，请稍后再试。'],
    ]),
    network: '无法连接 OpenRouter，请检查网络、代理或平台是否可访问。',
    unknown: 'OpenRouter 查询失败，请稍后重试。',
    empty: '暂无额度数据。',
  },
  deepseek: {
    status: new Map([
      [401, 'DeepSeek Key 无效，请检查是否复制完整。'],
      [429, 'DeepSeek 请求过于频繁，请稍后再试。'],
    ]),
    network: '无法连接 DeepSeek，请检查网络、代理或平台是否可访问。',
    unknown: 'DeepSeek 查询失败，请稍后重试。',
    empty: '暂无余额数据。',
    balanceUnavailable: 'DeepSeek 账户余额可能不足，请登录 DeepSeek 平台检查充值状态。',
  },
};

export function sanitizeErrorForStorage(error) {
  if (!error || typeof error !== 'object') return error;
  const plain = {};
  for (const [key, value] of Object.entries(error)) {
    if (/authorization|api[_-]?key|apikey/i.test(key)) continue;
    if (value && typeof value === 'object') plain[key] = sanitizeErrorForStorage(value);
    else plain[key] = value;
  }
  return plain;
}

function isNetworkError(error, message) {
  return (
    error?.name === 'AbortError'
    || error?.code === 'ENOTFOUND'
    || error?.code === 'ECONNRESET'
    || error?.code === 'ETIMEDOUT'
    || /fetch failed|network|timeout|socket|ECONN/i.test(message)
  );
}

export function normalizeProviderError(error, providerName = 'openai') {
  if (error instanceof TokenHubApiError) return error;

  const config = PROVIDER_ERROR_MESSAGES[providerName] ?? PROVIDER_ERROR_MESSAGES.openai;
  const status = Number(error?.status ?? error?.response?.status ?? 0) || null;
  if (config.status.has(status)) {
    return new TokenHubApiError(config.status.get(status), { status, kind: 'http' });
  }

  const message = String(error?.message ?? '');
  if (isNetworkError(error, message)) {
    return new TokenHubApiError(config.network, {
      status,
      kind: 'network',
    });
  }

  if (error?.kind === 'empty') {
    return new TokenHubApiError(config.empty, { status, kind: 'empty' });
  }

  if (error?.kind === 'balance_unavailable') {
    return new TokenHubApiError(
      config.balanceUnavailable ?? config.unknown,
      { status, kind: 'balance_unavailable' },
    );
  }

  if (/[\u3400-\u9fff]/u.test(message)) {
    return new TokenHubApiError(message, { status, kind: 'local' });
  }

  return new TokenHubApiError(config.unknown, { status, kind: 'unknown' });
}

export function normalizeOpenAIError(error) {
  return normalizeProviderError(error, 'openai');
}

export function normalizeOpenRouterError(error) {
  return normalizeProviderError(error, 'openrouter');
}

export function normalizeDeepSeekError(error) {
  return normalizeProviderError(error, 'deepseek');
}

export function emptyOpenAIDataError() {
  return new TokenHubApiError('当前时间段暂无用量数据。', { kind: 'empty' });
}

export function deepSeekBalanceUnavailableError() {
  return new TokenHubApiError(
    PROVIDER_ERROR_MESSAGES.deepseek.balanceUnavailable,
    { kind: 'balance_unavailable' },
  );
}
