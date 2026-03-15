# scaffold-agent-v3

`scaffold-agent-v3` is a lightweight Node.js CLI that uses an LLM to guide users through frontend project setup and generate a scaffold into a target directory.

You describe the project in natural language, the CLI asks follow-up questions such as framework, language, state management, UI library, and optional modules, then writes the generated files for you.

## Features

- Interactive CLI flow for frontend scaffold generation
- Supports multiple model providers: DeepSeek, Qwen, Zhipu GLM, Claude
- Uses tool calling to structure the question-and-generation workflow
- Writes generated files directly to a chosen output directory
- No third-party runtime dependencies

## Supported Targets

- Vue 3
- React 18
- Nuxt 3
- Next.js 14

## Quick Start

### 1. Clone the repository

```bash
git clone <your-repo-url>
cd scaffold-agent-v3
```

### 2. Create `.env`

You can copy from `.env.example` and then fill in the provider and API key you want to use.

macOS / Linux:

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Example:

```env
PROVIDER=deepseek
API_KEY=your_api_key_here
MODEL=deepseek-chat
```

Use GLM if you prefer:

```env
PROVIDER=glm
API_KEY=your_api_key_here
MODEL=glm-4.7
```

`API_KEY` is the recommended config. Legacy provider-specific variables such as `ZHIPU_API_KEY` and `DEEPSEEK_API_KEY` are still supported for backward compatibility.

### 3. Start the CLI

```bash
npm start
```

## Example Prompt

```text
Create a React admin dashboard project
```

The CLI will continue asking for configuration details and then generate the scaffold in the directory you choose.

## Project Structure

```text
.
|-- agent.js
|-- cli.js
|-- config.js
|-- tools.js
|-- package.json
`-- README.md
```

## How It Works

- `cli.js`: handles terminal interaction and user prompts
- `agent.js`: manages the LLM loop and tool-calling workflow
- `config.js`: selects the model provider and API configuration
- `tools.js`: implements local tools such as file generation

## Notes

- Node.js 18 or newer is recommended
- Generated project quality depends on the selected model
- This repository is the generator itself, not a generated frontend app

## License

MIT
