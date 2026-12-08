#!/usr/bin/env node
// Starts Ask AI's two free local models with llama.cpp's llama-server (first run downloads them, about 5 GB):
//   chat:      Qwen2.5 7B Instruct (Q4_K_M) on 127.0.0.1:8090
//   embedding: EmbeddingGemma 300M          on 127.0.0.1:8091
// Install llama.cpp first: `brew install llama.cpp` (macOS) or see https://github.com/ggml-org/llama.cpp.
// Then build the index once: `pnpm ai:index` (and again after the catalogue changes, or from the admin route).
import { spawn, spawnSync } from 'node:child_process';

if (spawnSync('llama-server', ['--version'], { stdio: 'ignore' }).error) {
  console.error('llama-server not found. Install llama.cpp first (macOS: brew install llama.cpp).');
  process.exit(1);
}

const servers = [
  ['chat', ['-hf', 'Qwen/Qwen2.5-7B-Instruct-GGUF:Q4_K_M', '--port', '8090', '--host', '127.0.0.1', '-c', '8192', '--jinja']],
  ['embedding', ['-hf', 'ggml-org/embeddinggemma-300M-GGUF', '--embeddings', '--pooling', 'mean', '--port', '8091', '--host', '127.0.0.1', '-c', '2048', '-b', '2048', '-ub', '2048']],
];
const children = servers.map(([name, args]) => {
  const child = spawn('llama-server', args, { stdio: ['ignore', 'pipe', 'pipe'] });
  const show = (chunk) => {
    for (const line of String(chunk).split('\n')) if (/listening|error|failed|download/i.test(line)) console.log(`[${name}] ${line.trim()}`);
  };
  child.stdout.on('data', show);
  child.stderr.on('data', show);
  child.on('exit', (code) => console.log(`[${name}] stopped (${code})`));
  return child;
});
const stop = () => children.forEach((c) => c.kill('SIGTERM'));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
