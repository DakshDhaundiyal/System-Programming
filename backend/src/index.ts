import express from 'express';
import cors from 'cors';
import { spawn } from 'child_process';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 3001;

const INTERPRETER_PATH = path.resolve(__dirname, '../../interpreter/build/minilang.exe');

const MAX_SOURCE_SIZE = 100 * 1024; // 100KB
const MAX_OUTPUT_SIZE = 4 * 1024 * 1024; // 4MB
const EXECUTION_TIMEOUT = 4000; // 4 seconds

app.use(cors());
app.use(express.json({ limit: '200kb' }));

function makeErrorPayload(type: string, message: string, executionTimeMs = 0) {
  return {
    success: false,
    output: [],
    macros: null,
    tokens: [],
    ast: null,
    ir: null,
    symbols: [],
    trace: [],
    traceTruncated: false,
    maxCallDepth: 1,
    errors: [{ phase: 'api', type, message, line: 0, col: 0 }],
    warnings: [],
    phases: {
      macro: 'skipped',
      lexer: 'skipped',
      parser: 'skipped',
      semantic: 'skipped',
      ir: 'skipped',
      runtime: 'skipped',
    },
    executionTimeMs,
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', version: '2.0.0', interpreter: INTERPRETER_PATH });
});

app.post('/api/execute', (req, res) => {
  const { source } = req.body;

  if (typeof source !== 'string') {
    res.status(400).json(makeErrorPayload('bad_request', 'Missing or invalid "source" field'));
    return;
  }

  if (Buffer.byteLength(source, 'utf8') > MAX_SOURCE_SIZE) {
    res.status(413).json(
      makeErrorPayload('source_too_large', `Source code exceeds ${MAX_SOURCE_SIZE / 1024}KB limit`)
    );
    return;
  }

  const child = spawn(INTERPRETER_PATH, [], {
    stdio: ['pipe', 'pipe', 'pipe'],
    shell: false,
    timeout: EXECUTION_TIMEOUT,
  });

  let stdout = '';
  let stderr = '';
  let killed = false;

  const timer = setTimeout(() => {
    killed = true;
    child.kill('SIGKILL');
  }, EXECUTION_TIMEOUT);

  child.stdout.on('data', (data: Buffer) => {
    stdout += data.toString();
    if (stdout.length > MAX_OUTPUT_SIZE) {
      killed = true;
      child.kill('SIGKILL');
    }
  });

  child.stderr.on('data', (data: Buffer) => {
    stderr += data.toString();
  });

  child.on('close', () => {
    clearTimeout(timer);

    if (killed) {
      res.status(408).json(
        makeErrorPayload('timeout', `Execution timed out (${EXECUTION_TIMEOUT / 1000}s limit)`, EXECUTION_TIMEOUT)
      );
      return;
    }

    try {
      const result = JSON.parse(stdout);
      res.json(result);
    } catch {
      res.status(500).json(
        makeErrorPayload('parse_error', `Failed to parse interpreter output: ${stderr || 'Unknown error'}`)
      );
    }
  });

  child.on('error', (err) => {
    clearTimeout(timer);
    res.status(500).json(
      makeErrorPayload('spawn_error', `Failed to start interpreter: ${err.message}`)
    );
  });

  child.stdin.write(source);
  child.stdin.end();
});

app.listen(PORT, () => {
  console.log(`MiniLang API server running on http://localhost:${PORT}`);
  console.log(`Interpreter: ${INTERPRETER_PATH}`);
});
