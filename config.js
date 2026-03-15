export const PROVIDERS = {
  deepseek: {
    name: 'DeepSeek',
    baseURL: 'https://api.deepseek.com/v1',
    model: 'deepseek-chat',
    keyEnv: 'DEEPSEEK_API_KEY',
    signupURL: 'https://platform.deepseek.com',
  },
  qwen: {
    name: 'Qwen',
    baseURL: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    model: 'qwen-max',
    keyEnv: 'DASHSCOPE_API_KEY',
    signupURL: 'https://dashscope.console.aliyun.com',
  },
  glm: {
    name: 'Zhipu GLM',
    baseURL: 'https://open.bigmodel.cn/api/paas/v4',
    model: 'glm-4.7',
    keyEnv: 'ZHIPU_API_KEY',
    signupURL: 'https://open.bigmodel.cn/',
  },
  claude: {
    name: 'Claude',
    baseURL: 'https://api.anthropic.com/v1',
    model: 'claude-sonnet-4-20250514',
    keyEnv: 'ANTHROPIC_API_KEY',
    signupURL: 'https://console.anthropic.com',
  },
}

export function getProviderApiKey(provider) {
  return process.env.API_KEY || process.env[provider.keyEnv] || ''
}

export function getProviderModel(provider) {
  return process.env.MODEL || provider.model
}

export function getProviderBaseURL(provider) {
  return process.env.BASE_URL || provider.baseURL
}

export function getProvider() {
  const providerName = (process.env.PROVIDER || 'deepseek').toLowerCase()
  const provider = PROVIDERS[providerName]

  if (!provider) {
    throw new Error(
      `不支持的 PROVIDER="${providerName}"，可选值：${Object.keys(PROVIDERS).join(' | ')}`,
    )
  }

  return {
    ...provider,
    providerName,
    baseURL: getProviderBaseURL(provider),
    model: getProviderModel(provider),
  }
}
