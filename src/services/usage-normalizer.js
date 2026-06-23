function toNumber(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function safeText(value, fallback = 'unknown') {
  const text = String(value ?? '').trim();
  return text || fallback;
}

export function sanitizeRawPayload(value) {
  if (Array.isArray(value)) return value.map((item) => sanitizeRawPayload(item));
  if (!value || typeof value !== 'object') return value;

  const result = {};
  for (const [key, nestedValue] of Object.entries(value)) {
    if (/authorization|api[_-]?key|apikey/i.test(key)) continue;
    result[key] = sanitizeRawPayload(nestedValue);
  }
  return result;
}

export function normalizeUsage(record = {}) {
  const inputTokens = toNumber(record.input_tokens ?? record.inputTokens);
  const outputTokens = toNumber(record.output_tokens ?? record.outputTokens);
  const cachedTokens = toNumber(record.cached_tokens ?? record.input_cached_tokens ?? record.inputCachedTokens);
  const reasoningTokens = toNumber(record.reasoning_tokens ?? record.reasoningTokens);
  const totalTokens = toNumber(record.total_tokens ?? record.totalTokens, inputTokens + outputTokens);
  const costUsd = toNumber(record.cost_usd ?? record.cost ?? record.cost_amount);
  const rawUsage = record.raw_usage_json ?? record.rawUsageJson ?? record.raw ?? null;

  return {
    provider_name: safeText(record.provider_name ?? record.provider, 'unknown'),
    model: safeText(record.model, 'unknown'),
    source: safeText(record.source, 'official_api'),
    request_count: toNumber(record.request_count ?? record.num_model_requests ?? record.requestCount),
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cached_tokens: cachedTokens,
    reasoning_tokens: reasoningTokens,
    total_tokens: totalTokens,
    cost_usd: costUsd,
    cost_cny: toNumber(record.cost_cny),
    cost_amount: toNumber(record.cost_amount, costUsd),
    currency: safeText(record.currency, 'USD').toUpperCase(),
    raw_usage_json: rawUsage ? JSON.stringify(sanitizeRawPayload(rawUsage)) : null,
    recorded_at: record.recorded_at ?? record.recordedAt ?? new Date().toISOString(),
    occurred_at: record.occurred_at ?? record.occurredAt ?? record.recorded_at ?? new Date().toISOString(),
  };
}

export function normalizeOpenAIUsageItem(item = {}, context = {}) {
  return normalizeUsage({
    provider_name: 'openai',
    model: item.model ?? context.model ?? 'unknown',
    source: 'official_api',
    request_count: item.num_model_requests ?? item.request_count ?? 0,
    input_tokens: item.input_tokens ?? 0,
    output_tokens: item.output_tokens ?? 0,
    cached_tokens: item.input_cached_tokens ?? item.cached_tokens ?? 0,
    reasoning_tokens: item.reasoning_tokens ?? 0,
    total_tokens: item.total_tokens,
    cost_usd: item.cost_usd ?? 0,
    cost_cny: item.cost_cny ?? 0,
    currency: item.currency ?? 'USD',
    raw_usage_json: item,
    recorded_at: context.recorded_at,
    occurred_at: context.occurred_at,
  });
}

export function summarizeUsageRecords(records = []) {
  return records.reduce((summary, record) => {
    summary.request_count += toNumber(record.request_count);
    summary.input_tokens += toNumber(record.input_tokens);
    summary.output_tokens += toNumber(record.output_tokens);
    summary.cached_tokens += toNumber(record.cached_tokens);
    summary.reasoning_tokens += toNumber(record.reasoning_tokens);
    summary.total_tokens += toNumber(record.total_tokens, toNumber(record.input_tokens) + toNumber(record.output_tokens));
    summary.cost_usd += toNumber(record.cost_usd ?? record.cost_amount);
    summary.cost_cny += toNumber(record.cost_cny);
    return summary;
  }, {
    request_count: 0,
    input_tokens: 0,
    output_tokens: 0,
    cached_tokens: 0,
    reasoning_tokens: 0,
    total_tokens: 0,
    cost_usd: 0,
    cost_cny: 0,
  });
}
