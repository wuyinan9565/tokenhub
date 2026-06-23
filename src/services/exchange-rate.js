const DEFAULT_RATES = Object.freeze({ USD_CNY: 1 });

export function getExchangeRate(pair = 'USD_CNY') {
  // 阶段 1 使用占位值，不进行联网查询。
  return DEFAULT_RATES[pair] ?? 1;
}
