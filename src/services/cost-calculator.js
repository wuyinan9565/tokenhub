import { getModelPrice } from './model-prices.js';

function toNumber(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
}

export function calculateCost({ inputTokens = 0, outputTokens = 0, inputPrice = 0, outputPrice = 0 }) {
  const inputCost = (toNumber(inputTokens) / 1_000_000) * toNumber(inputPrice);
  const outputCost = (toNumber(outputTokens) / 1_000_000) * toNumber(outputPrice);
  return Number((inputCost + outputCost).toFixed(8));
}

export function estimateModelCost({ provider, model, input_tokens = 0, output_tokens = 0 }) {
  const price = getModelPrice(provider, model);
  if (!price) {
    return {
      cost_usd: null,
      cost_cny: null,
      currency: 'USD',
      price_unknown: true,
      message: '当前模型没有配置价格，已记录 token，但无法估算费用。',
      price,
    };
  }

  const amount = calculateCost({
    inputTokens: input_tokens,
    outputTokens: output_tokens,
    inputPrice: price.input_price_per_1m,
    outputPrice: price.output_price_per_1m,
  });

  return {
    cost_usd: price.currency === 'USD' ? amount : null,
    cost_cny: price.currency === 'CNY' ? amount : null,
    currency: price.currency,
    price_unknown: false,
    message: null,
    price,
  };
}
