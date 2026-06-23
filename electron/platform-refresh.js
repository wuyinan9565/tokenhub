import { refreshAllDeepSeekAccounts } from './deepseek-service.js';
import { refreshAllOpenAIAccounts } from './openai-service.js';
import { refreshAllOpenRouterAccounts } from './openrouter-service.js';

function withProvider(providerName, results) {
  return results.map((item) => ({ ...item, provider_name: providerName }));
}

export async function refreshAllSupportedAccounts(options = {}) {
  const [openai, openrouter, deepseek] = await Promise.all([
    refreshAllOpenAIAccounts(options),
    refreshAllOpenRouterAccounts(options),
    refreshAllDeepSeekAccounts(options),
  ]);

  return [
    ...withProvider('openai', openai),
    ...withProvider('openrouter', openrouter),
    ...withProvider('deepseek', deepseek),
  ];
}
