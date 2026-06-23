import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let cachedModelPrices = null;

function loadModelPrices() {
  if (cachedModelPrices) return cachedModelPrices;
  const pricesPath = path.join(__dirname, '..', 'data', 'model_prices.json');
  cachedModelPrices = JSON.parse(fs.readFileSync(pricesPath, 'utf8'));
  return cachedModelPrices;
}

export function getModelPrice(provider, model) {
  const providerName = String(provider ?? '').trim();
  const modelName = String(model ?? '').trim();
  if (!providerName || !modelName) return null;
  return loadModelPrices().find((item) => item.provider === providerName && item.model === modelName) ?? null;
}

export function listModelPrices() {
  return [...loadModelPrices()];
}
