# scaffold-agent-v3

`scaffold-agent-v3` 是一个轻量级的 Node.js CLI 工具，用来通过大模型交互式生成前端项目脚手架。

你只需要用自然语言描述想创建的项目，CLI 会继续追问框架、语言、状态管理、UI 组件库和可选功能模块等信息，然后把生成结果写入你指定的目录。

## 功能特点

- 交互式前端脚手架生成流程
- 支持多个模型提供商：DeepSeek、Qwen、智谱 GLM、Claude
- 基于 tool calling 组织提问和文件生成流程
- 直接将生成文件写入指定输出目录
- 运行时零第三方依赖

## 支持的目标项目

- Vue 3
- React 18
- Nuxt 3
- Next.js 14

## 快速开始

### 1. 克隆仓库

```bash
git clone <你的仓库地址>
cd scaffold-agent-v3
```

### 2. 创建 `.env`

你可以复制 `.env.example` 为 `.env`，然后填写要使用的模型提供商和密钥。

macOS / Linux：

```bash
cp .env.example .env
```

Windows PowerShell：

```powershell
Copy-Item .env.example .env
```

示例：

```env
PROVIDER=deepseek
API_KEY=your_api_key_here
MODEL=deepseek-chat
```

如果你想使用智谱 GLM，也可以这样配置：

```env
PROVIDER=glm
API_KEY=your_api_key_here
MODEL=glm-4.7
```

推荐优先使用统一变量 `API_KEY`。为了兼容旧配置，`ZHIPU_API_KEY`、`DEEPSEEK_API_KEY` 这类按 provider 区分的变量名仍然可用。

### 3. 启动 CLI

```bash
npm start
```

## 示例提示词

```text
帮我创建一个 React 后台管理项目
```

CLI 会继续询问项目配置细节，然后将脚手架生成到你选择的目录中。

## 项目结构

```text
.
|-- agent.js
|-- cli.js
|-- config.js
|-- tools.js
|-- package.json
|-- README.md
`-- README.zh-CN.md
```

## 工作原理

- `cli.js`：处理终端交互和用户输入
- `agent.js`：管理大模型调用循环和工具调用流程
- `config.js`：选择模型提供商及其配置
- `tools.js`：实现本地工具，例如写文件

## 说明

- 推荐使用 Node.js 18 或更高版本
- 生成结果质量取决于所选模型
- 这个仓库本身是“脚手架生成器”，不是生成后的前端项目

## 许可证

MIT
