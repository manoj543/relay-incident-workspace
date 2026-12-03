// Start both development processes and shut them down together on Ctrl+C.
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'

const windows = process.platform === 'win32'
const localPython = resolve(windows ? '.venv/Scripts/python.exe' : '.venv/bin/python')
const python =
  process.env.PYTHON || (existsSync(localPython) ? localPython : windows ? 'python' : 'python3')
const api = spawn(python, ['-m', 'uvicorn', 'backend.main:app', '--port', '8000'], {
  stdio: 'inherit',
})
const args = process.argv.slice(2)
if (process.env.PORT && !args.some((arg) => arg.startsWith('--port')))
  args.push('--port', process.env.PORT)
const ui = spawn(process.execPath, ['node_modules/vite/bin/vite.js', ...args], { stdio: 'inherit' })
let stopping = false
function stop(code) {
  if (stopping) return
  stopping = true
  ui.kill()
  api.kill()
  process.exitCode = code
}
for (const child of [ui, api]) {
  child.on('error', (error) => {
    console.error(error.message)
    stop(1)
  })
  child.on('exit', (code) => stop(code ?? 1))
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))
