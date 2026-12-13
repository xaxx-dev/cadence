// Claude Code hook (PostToolUse on Edit|Write).
// Claude Code sends JSON describing the tool call on stdin; we format the file it just touched
// with Prettier, so AI-written code always matches the project style.
// Any failure is swallowed: a formatting hiccup must never block the agent.
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const projectDir =
  process.env.CLAUDE_PROJECT_DIR ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const prettier = path.join(projectDir, 'node_modules', 'prettier', 'bin', 'prettier.cjs')
const FORMATTABLE = /\.(ts|tsx|js|mjs|cjs|css|json|md|html|ya?ml)$/i

let input = ''
process.stdin.on('data', (chunk) => (input += chunk))
process.stdin.on('end', () => {
  try {
    const file = JSON.parse(input)?.tool_input?.file_path
    if (!file || !FORMATTABLE.test(file) || !existsSync(prettier)) return
    execFileSync(process.execPath, [prettier, '--write', '--ignore-unknown', '--log-level', 'silent', file], {
      cwd: projectDir,
      stdio: 'ignore',
    })
  } catch {
    // ignore
  }
})
