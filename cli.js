#!/usr/bin/env node

import fs from 'fs'
import path from 'path'
import readline from 'readline'
import { fileURLToPath } from 'url'

import { runInteractiveAgent } from './agent.js'
import { getProvider, getProviderApiKey } from './config.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const color = {
  cyan: text => `\x1b[36m${text}\x1b[0m`,
  gray: text => `\x1b[90m${text}\x1b[0m`,
  green: text => `\x1b[32m${text}\x1b[0m`,
  red: text => `\x1b[31m${text}\x1b[0m`,
  yellow: text => `\x1b[33m${text}\x1b[0m`,
  bold: text => `\x1b[1m${text}\x1b[0m`,
}

const ACTION_PATTERNS = [/搭建|创建|新建|初始化|生成|做一个|帮我|我想/i]
const TARGET_PATTERNS = [/项目|系统|工程|脚手架|应用|app|前端|vue|react|nuxt|next/i]

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env')
  if (!fs.existsSync(envPath)) return

  const raw = fs.readFileSync(envPath, 'utf-8')
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue

    const equalIndex = trimmed.indexOf('=')
    if (equalIndex === -1) continue

    const key = trimmed.slice(0, equalIndex).trim()
    let value = trimmed.slice(equalIndex + 1).trim()
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1)
    }

    if (!(key in process.env)) {
      process.env[key] = value
    }
  }
}

function isTrigger(input) {
  return ACTION_PATTERNS.some(pattern => pattern.test(input)) &&
    TARGET_PATTERNS.some(pattern => pattern.test(input))
}

function createRL() {
  return readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  })
}

function ask(rl, question) {
  if (process.stdin.isTTY) {
    process.stdin.setRawMode(false)
  }
  process.stdin.resume()
  return new Promise(resolve => rl.question(question, resolve))
}

function renderOptions(options) {
  options.forEach((option, index) => {
    const skipText = option.skippable ? color.gray(' [可跳过]') : ''
    const descText = option.desc ? color.gray(` - ${option.desc}`) : ''
    console.log(`${color.cyan(`  ${index + 1}.`)} ${option.label}${descText}${skipText}`)
  })
}

function clearInteractiveBlock(lineCount) {
  for (let index = 0; index < lineCount; index += 1) {
    readline.moveCursor(process.stdout, 0, -1)
    readline.clearLine(process.stdout, 0)
  }
  readline.cursorTo(process.stdout, 0)
}

function buildPromptOptions(options, skippable, selectionType) {
  const list = Array.isArray(options) ? [...options] : []

  if (skippable && selectionType !== 'input') {
    list.push({
      label: '跳过此项',
      value: '__skip__',
      desc: '暂时不配置，继续下一步',
      skippable: true,
    })
  }

  return list
}

function renderInteractiveSelect(question, options, cursorIndex, selectedValues, isMultiple) {
  const lines = []
  lines.push('')
  lines.push(color.bold(`  ${question}`))
  lines.push(
    color.gray(
      isMultiple
        ? '  ↑/↓ 移动，空格切换选中，Enter 确认'
        : '  ↑/↓ 移动，Enter 确认',
    ),
  )

  options.forEach((option, index) => {
    const isActive = index === cursorIndex
    const prefix = isMultiple
      ? selectedValues.has(option.value) ? '[x]' : '[ ]'
      : isActive ? '(*)' : '( )'
    const pointer = isActive ? color.cyan('>') : ' '
    const desc = option.desc ? color.gray(` - ${option.desc}`) : ''
    const line = `${pointer} ${prefix} ${option.label}${desc}`
    lines.push(isActive ? color.cyan(line) : line)
  })

  return lines
}

function waitForSelection(question, options, selectionType) {
  return new Promise(resolve => {
    const isMultiple = selectionType === 'multiple'
    const selectedValues = new Set()
    let cursorIndex = 0
    let renderedLineCount = 0

    const render = () => {
      if (renderedLineCount > 0) {
        clearInteractiveBlock(renderedLineCount)
      }

      const lines = renderInteractiveSelect(
        question,
        options,
        cursorIndex,
        selectedValues,
        isMultiple,
      )

      renderedLineCount = lines.length
      process.stdout.write(`${lines.join('\n')}\n`)
    }

    const cleanup = value => {
      process.stdin.off('keypress', onKeypress)
      if (process.stdin.isTTY) {
        process.stdin.setRawMode(false)
      }
      resolve(value)
    }

    const onKeypress = (_str, key) => {
      if (!key) return

      if (key.name === 'up') {
        cursorIndex = cursorIndex > 0 ? cursorIndex - 1 : options.length - 1
        render()
        return
      }

      if (key.name === 'down') {
        cursorIndex = cursorIndex < options.length - 1 ? cursorIndex + 1 : 0
        render()
        return
      }

      if (isMultiple && key.name === 'space') {
        const current = options[cursorIndex]
        if (current.value === '__skip__') {
          if (selectedValues.has('__skip__')) {
            selectedValues.delete('__skip__')
          } else {
            selectedValues.clear()
            selectedValues.add('__skip__')
          }
        } else if (selectedValues.has(current.value)) {
          selectedValues.delete(current.value)
        } else {
          selectedValues.delete('__skip__')
          selectedValues.add(current.value)
        }
        render()
        return
      }

      if (key.name === 'return') {
        const current = options[cursorIndex]

        if (isMultiple) {
          if (current?.value === '__skip__' && selectedValues.has('__skip__')) {
            cleanup(null)
            return
          }

          const values = [...selectedValues].filter(value => value !== '__skip__')
          cleanup(values.length > 0 ? values : null)
          return
        }

        cleanup(current?.value === '__skip__' ? null : current?.value ?? null)
        return
      }

      if (key.ctrl && key.name === 'c') {
        process.stdout.write('\n')
        process.exit(0)
      }
    }

    readline.emitKeypressEvents(process.stdin)
    if (process.stdin.isTTY) {
      process.stdin.setRawMode(true)
    }
    process.stdin.resume()
    process.stdin.on('keypress', onKeypress)
    render()
  })
}

async function promptUser(rl, question, options = [], selectionType = 'input', skippable = false) {
  const normalizedSelectionType = options.length === 0 ? 'input' : selectionType
  const promptOptions = buildPromptOptions(options, skippable, normalizedSelectionType)

  if (normalizedSelectionType === 'single' || normalizedSelectionType === 'multiple') {
    const answer = await waitForSelection(question, promptOptions, normalizedSelectionType)
    console.log('')
    return answer
  }

  console.log('')
  console.log(color.bold(`  ${question}`))
  console.log(color.gray(`  直接输入内容${skippable ? '，也可以直接回车跳过' : ''}`))
  const raw = (await ask(rl, color.cyan('\n  > '))).trim()
  console.log('')

  return raw || null
}

function checkConfig() {
  try {
    const provider = getProvider()
    if (!getProviderApiKey(provider)) {
      console.error(color.red(`\n缺少 API_KEY 或 ${provider.keyEnv}`))
      console.error(color.gray(`请在 .env 中配置：API_KEY=你的密钥`))
      console.error(color.gray(`也兼容旧写法：${provider.keyEnv}=你的密钥`))
      console.error(color.gray(`申请地址：${provider.signupURL}\n`))
      process.exit(1)
    }
    return provider
  } catch (error) {
    console.error(color.red(`\n${error.message}\n`))
    process.exit(1)
  }
}

async function startAgentFlow(initialInput) {
  const rl = createRL()

  console.log(color.bold('  项目生成到哪里？'))
  console.log(color.gray('  直接回车则生成到当前目录下的 ./output'))
  const rawOutputDir = (await ask(rl, color.cyan('  路径 > '))).trim()
  const outputDir = rawOutputDir ? path.resolve(rawOutputDir) : path.resolve('./output')

  const generatedFiles = []

  try {
    const result = await runInteractiveAgent({
      initialInput,
      outputDir,
      userAnswerFn: (question, options, selectionType, skippable) =>
        promptUser(rl, question, options, selectionType, skippable),
      onToolCall: (name, input) => {
        if (name === 'generate_file') {
          generatedFiles.push(input.file_path)
          console.log(color.gray(`  写入 ${input.file_path}`))
        } else if (name !== 'ask_user') {
          console.log(color.gray(`  执行 ${name}`))
        }
      },
    })

    rl.close()

    console.log('')
    console.log(color.green(`完成，共生成 ${generatedFiles.length} 个文件。`))

    if (generatedFiles.length > 0) {
      console.log('')
      console.log(color.bold('  文件列表'))
      for (const file of generatedFiles) {
        console.log(`  - ${file}`)
      }
    }

    if (result?.next_steps?.length) {
      console.log('')
      console.log(color.bold('  下一步'))
      result.next_steps.forEach((step, index) => {
        console.log(`  ${index + 1}. ${step}`)
      })
    }

    const finalOutputDir = result?.output_dir || outputDir
    const relativeOutputDir = path.relative(process.cwd(), finalOutputDir) || '.'
    console.log('')
    console.log(color.bold('  输出目录'))
    console.log(`  ${finalOutputDir}`)
    console.log('')
    console.log(color.bold('  常用命令'))
    console.log(`  ${color.gray('$')} ${color.yellow(`cd ${relativeOutputDir}`)}`)
    console.log(`  ${color.gray('$')} ${color.yellow('npm install')}`)
    console.log(`  ${color.gray('$')} ${color.yellow('npm run dev')}`)
    console.log('')
  } catch (error) {
    rl.close()
    console.error(color.red(`\n生成失败：${error.message}\n`))
    process.exit(1)
  }
}

async function main() {
  loadEnvFile()
  const provider = checkConfig()
  const rl = createRL()

  console.clear()
  console.log('')
  console.log(`${color.bold(color.cyan('  scaffold-agent'))} ${color.gray('v3')}`)
  console.log(color.gray('  ----------------------------------------'))
  console.log('  告诉我你想创建什么前端项目，我会一步步引导你完成配置。')
  console.log('')
  console.log(color.gray('  示例：'))
  console.log(color.gray('  - 帮我搭建一个 React 后台管理系统'))
  console.log(color.gray('  - 我想创建一个 Vue 项目'))
  console.log(color.gray('  - 新建一个 Next.js 电商前端'))
  console.log('')
  console.log(color.gray(`  当前模型提供商：${provider.name}，输入 exit 退出`))
  console.log('')

  while (true) {
    const input = (await ask(rl, color.cyan('  > '))).trim()
    if (!input) continue

    if (input === 'exit' || input === 'quit') {
      console.log(color.gray('\n  已退出。\n'))
      rl.close()
      process.exit(0)
    }

    if (!isTrigger(input)) {
      console.log(color.gray('  这个 CLI 目前专注于生成前端项目，可以试试“帮我创建一个 React 项目”。'))
      continue
    }

    rl.close()
    await startAgentFlow(input)
    return
  }
}

main()
