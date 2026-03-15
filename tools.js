import fs from 'fs'
import path from 'path'

export const TOOLS = [
  {
    type: 'function',
    function: {
      name: 'analyze_stack',
      description: '分析用户需求，整理最终技术栈和待生成文件计划。',
      parameters: {
        type: 'object',
        properties: {
          framework: { type: 'string', description: 'vue3 | react | nuxt | nextjs' },
          language: { type: 'string', description: 'typescript | javascript' },
          state: { type: 'string', description: 'pinia | vuex | zustand | redux | jotai | none' },
          ui_lib: { type: 'string', description: 'element-plus | antd | naive-ui | shadcn | mui | none' },
          build_tool: { type: 'string', description: 'vite | webpack | turbopack' },
          project_name: { type: 'string', description: '项目名称，推荐 kebab-case' },
          features: {
            type: 'array',
            items: { type: 'string' },
            description: '功能模块，如 ["router", "api", "auth"]',
          },
        },
        required: ['framework', 'language', 'project_name', 'features'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'generate_file',
      description: '向输出目录写入一个完整文件，每次只生成一个文件。',
      parameters: {
        type: 'object',
        properties: {
          file_path: { type: 'string', description: '相对输出目录的文件路径，例如 src/main.ts' },
          content: { type: 'string', description: '文件完整内容。' },
          description: { type: 'string', description: '文件用途说明。' },
        },
        required: ['file_path', 'content'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'finish',
      description: '全部生成结束后调用，返回项目摘要与建议操作步骤。',
      parameters: {
        type: 'object',
        properties: {
          project_name: { type: 'string' },
          summary: { type: 'string', description: '对项目的简洁描述。' },
          next_steps: {
            type: 'array',
            items: { type: 'string' },
            description: '接下来建议执行的命令或动作。',
          },
        },
        required: ['project_name', 'next_steps'],
      },
    },
  },
]

export function executeTool(name, args, outputDir) {
  switch (name) {
    case 'analyze_stack':
      return {
        ok: true,
        plan: args,
        message: `已确认技术栈：${args.framework} + ${args.language}`,
      }

    case 'generate_file': {
      const fullPath = path.join(outputDir, args.file_path)
      fs.mkdirSync(path.dirname(fullPath), { recursive: true })
      fs.writeFileSync(fullPath, args.content, 'utf-8')
      return { ok: true, written: args.file_path }
    }

    case 'finish':
      return { ok: true, ...args }

    default:
      return { ok: false, error: `未知工具：${name}` }
  }
}
