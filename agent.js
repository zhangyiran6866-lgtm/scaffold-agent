import fs from 'fs'
import path from 'path'

import { getProvider, getProviderApiKey } from './config.js'
import { TOOLS as FILE_TOOLS, executeTool } from './tools.js'

const ASK_USER_TOOL = {
  type: 'function',
  function: {
    name: 'ask_user',
    description: '向用户提问，收集项目配置。支持单选、多选、可选跳过和文本输入。',
    parameters: {
      type: 'object',
      properties: {
        question: {
          type: 'string',
          description: '要向用户展示的问题文案。',
        },
        options: {
          type: 'array',
          description: '备选项列表；为空时表示文本输入。',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string', description: '展示给用户的选项名称。' },
              value: { type: 'string', description: '用户选中后的实际值。' },
              desc: { type: 'string', description: '选项补充说明。' },
              skippable: { type: 'boolean', description: '该选项是否表示可以跳过。' },
            },
            required: ['label', 'value'],
          },
        },
        skippable: {
          type: 'boolean',
          description: '整个问题是否允许跳过。',
        },
        selection_type: {
          type: 'string',
          description: '问题类型，可选值：single | multiple | input。',
        },
      },
      required: ['question'],
    },
  },
}

const ALL_TOOLS = [ASK_USER_TOOL, ...FILE_TOOLS]

const SYSTEM_PROMPT = `
你是一个前端脚手架生成 Agent，目标是先引导用户完成配置，再生成一个可直接启动的项目模板。

工作规则：
1. 通过 ask_user 工具逐步提问，每次只问一个问题。
2. 先问这些配置：框架、开发语言、构建工具、状态管理、UI 组件库、项目名、可选功能模块。
3. 问题顺序固定，但如果某个问题因框架不同而不适用，可以自动跳过。
4. 收集完必要信息后，先调用 analyze_stack，再逐个调用 generate_file 生成文件，最后调用 finish。
5. 每次 generate_file 只能生成一个文件，内容必须完整、可用，不能只写注释或伪代码。
6. ask_user 的 selection_type 规则：
   - 枚举单选题使用 single
   - 功能模块这类可多选题使用 multiple
   - 项目名称这类自由输入题使用 input
7. 如果问题允许跳过，设置 skippable=true，并在问题语义上允许用户不作选择。

框架与选项约束：
- 框架：Vue 3、React 18、Nuxt 3、Next.js 14
- 语言：TypeScript、JavaScript，优先推荐 TypeScript
- Vue/React 构建工具：Vite 或 Webpack
- Nuxt 默认使用 Vite，不需要额外提问
- Next.js 默认使用 Turbopack，不需要额外提问
- 状态管理：
  - Vue：Pinia、Vuex、none
  - React：Zustand、Redux Toolkit、Jotai、none
  - Nuxt：Pinia、none
  - Next.js：Zustand、Redux Toolkit、none
- UI 库：
  - Vue/Nuxt：Element Plus、Naive UI、Ant Design Vue、none
  - React/Next：Ant Design、shadcn/ui、MUI、none
- 可选功能模块：router、api、auth、eslint、dark-mode

至少需要生成这些文件：
- package.json
- tsconfig.json（如果使用 TypeScript）
- vite.config.ts 或 next.config.ts / next.config.mjs（按框架选择）
- src/main.ts / src/main.tsx 或框架对应入口
- src/App.vue / src/App.tsx 或框架对应首页
- README.md

按需生成这些文件：
- src/router/index.ts
- src/stores/user.ts 或 src/store/userStore.ts
- src/api/request.ts
- eslint.config.js
- .prettierrc

所有 TypeScript 代码要尽量避免 any。
生成完成后调用 finish，输出项目摘要和建议执行步骤。
`.trim()

async function callOpenAICompatible(messages, provider, apiKey) {
  const response = await fetch(`${provider.baseURL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: provider.model,
      messages,
      tools: ALL_TOOLS,
      tool_choice: 'auto',
      max_tokens: 8192,
    }),
  })

  if (!response.ok) {
    throw new Error(`${provider.name} API 错误 ${response.status}: ${await response.text()}`)
  }

  const data = await response.json()
  const message = data.choices?.[0]?.message ?? {}
  const toolCalls = message.tool_calls ?? []

  return {
    stopReason: toolCalls.length > 0 ? 'tool_use' : 'end_turn',
    text: message.content ?? '',
    toolCalls: toolCalls.map(call => ({
      id: call.id,
      name: call.function.name,
      input: safeJSON(call.function.arguments),
    })),
    rawMessage: message,
  }
}

async function callClaude(messages, provider, apiKey) {
  const response = await fetch(`${provider.baseURL}/messages`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: provider.model,
      max_tokens: 8192,
      system: SYSTEM_PROMPT,
      tools: ALL_TOOLS.map(tool => ({
        name: tool.function.name,
        description: tool.function.description,
        input_schema: tool.function.parameters,
      })),
      messages,
    }),
  })

  if (!response.ok) {
    throw new Error(`Claude API 错误 ${response.status}: ${await response.text()}`)
  }

  const data = await response.json()
  const content = data.content ?? []
  const toolBlocks = content.filter(block => block.type === 'tool_use')
  const textBlock = content.find(block => block.type === 'text')

  return {
    stopReason: data.stop_reason === 'tool_use' ? 'tool_use' : 'end_turn',
    text: textBlock?.text ?? '',
    toolCalls: toolBlocks.map(block => ({
      id: block.id,
      name: block.name,
      input: block.input,
    })),
    rawMessage: { role: 'assistant', content },
  }
}

function safeJSON(input) {
  if (typeof input !== 'string') return input

  try {
    return JSON.parse(input)
  } catch {
    const normalized = input
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
      .trim()
    return JSON.parse(normalized)
  }
}

function slugifyProjectName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fa5\s-_]/g, '')
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

function createFallbackProjectName(initialInput) {
  const normalized = slugifyProjectName(initialInput).slice(0, 32)
  if (normalized) {
    return `project-${normalized}`
  }
  return `project-${Date.now()}`
}

function resolveUniqueProjectDir(baseOutputDir, requestedName, initialInput) {
  const baseName = slugifyProjectName(requestedName) || createFallbackProjectName(initialInput)
  let finalName = baseName
  let counter = 2

  while (fs.existsSync(path.join(baseOutputDir, finalName))) {
    finalName = `${baseName}-${counter}`
    counter += 1
  }

  const fullPath = path.join(baseOutputDir, finalName)
  fs.mkdirSync(fullPath, { recursive: true })

  return {
    projectName: finalName,
    outputDir: fullPath,
  }
}

export async function runInteractiveAgent({ initialInput, outputDir, userAnswerFn, onToolCall }) {
  const provider = getProvider()
  const apiKey = getProviderApiKey(provider)

  if (!apiKey) {
    throw new Error(`缺少 API_KEY 或 ${provider.keyEnv}，请检查 .env 配置`)
  }

  const isClaude = provider.providerName === 'claude'
  const messages = isClaude
    ? [{ role: 'user', content: initialInput }]
    : [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: initialInput },
      ]

  let finalResult = null
  let resolvedProject = null

  for (let round = 0; round < 60; round += 1) {
    const response = isClaude
      ? await callClaude(messages, provider, apiKey)
      : await callOpenAICompatible(messages, provider, apiKey)

    messages.push(response.rawMessage)

    if (response.stopReason === 'end_turn' || response.toolCalls.length === 0) {
      break
    }

    const toolResults = []

    for (const call of response.toolCalls) {
      onToolCall?.(call.name, call.input)

      let result
      if (call.name === 'ask_user') {
        const answer = await userAnswerFn(
          call.input.question,
          call.input.options ?? [],
          call.input.selection_type ?? (call.input.options?.length ? 'single' : 'input'),
          Boolean(call.input.skippable),
        )
        result = {
          answered: answer !== null,
          answer: answer ?? 'skip',
          skipped: answer === null,
        }
      } else {
        if (call.name === 'analyze_stack' && !resolvedProject) {
          resolvedProject = resolveUniqueProjectDir(outputDir, call.input.project_name, initialInput)
          call.input.project_name = resolvedProject.projectName
        }

        const effectiveOutputDir = resolvedProject?.outputDir ?? outputDir
        result = executeTool(call.name, call.input, effectiveOutputDir)

        if (call.name === 'finish') {
          finalResult = {
            ...result,
            output_dir: resolvedProject?.outputDir ?? outputDir,
            project_name: resolvedProject?.projectName ?? result.project_name,
          }
        }
      }

      toolResults.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(result),
      })
    }

    if (isClaude) {
      messages.push({
        role: 'user',
        content: toolResults.map(result => ({
          type: 'tool_result',
          tool_use_id: result.tool_call_id,
          content: result.content,
        })),
      })
    } else {
      messages.push(...toolResults)
    }
  }

  return finalResult
}
