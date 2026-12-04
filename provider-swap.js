// Auto-switch stand-in models: when a provider hits its cap, its model maps to the peer's equivalent tier.
// Codex tiers: GPT-6.1 Sol = top, GPT-6 Luna = mid, GPT-6 Astra = low (fallback order; the Codex model list gives no tier order). Editable: settings.providerSwap overrides entries.
const DEFAULT = {
  'claude-opus-5-5': 'gpt-6.1-sol', 'claude-sonnet-5-5': 'gpt-6-luna', 'claude-haiku-5-5': 'gpt-6-astra',
  'gpt-6.1-sol': 'claude-opus-5-5', 'gpt-6-luna': 'claude-sonnet-5-5', 'gpt-6-astra': 'claude-haiku-5-5',
};
const swapFor = (model, overrides) => ({ ...DEFAULT, ...(overrides || {}) })[model] || null;
module.exports = { DEFAULT, swapFor };
