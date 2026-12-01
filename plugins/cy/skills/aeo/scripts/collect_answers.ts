#!/usr/bin/env bun
// Asks each AI engine every prompt through its CLI and saves the answers, so nobody pastes anything.
//
// Usage: bun collect_answers.ts aeo [--engines chatgpt,gemini,claude] [--ids p01,p02] [--out aeo/answers]
//                                   [--model claude=claude-opus-5-5] [--effort chatgpt=medium] [--jobs 4] [--force]
//
// Reads aeo/prompts.md and writes aeo/answers/<engine>/<id>.md, one fresh API call with web search per answer.
// Engines run side by side, each with at most --jobs calls in flight, since every provider rate-limits on its
// own. Existing answers are kept unless --force, so a rerun only fills the gaps. Failures are listed at the end
// and make the script exit 1.
//
// Engines and the CLIs they need (each one's skill covers install and auth):
//   chatgpt  openai      (gpt-cli skill, OPENAI_API_KEY)
//   gemini   gemini-api  (gemini-cli skill)
//   claude   ant         (claude-cli skill, ANTHROPIC_API_KEY or `ant auth login`)
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

type Engine = 'chatgpt' | 'gemini' | 'claude';
type Job = { engine: Engine; id: string; prompt: string; path: string };

const SUFFIX = '\n\nAnswer as you would for a user asking this. Search the web if you would normally. End with the URLs you used.';
const MODELS: Record<Engine, string> = { chatgpt: 'gpt-6.2-sol', gemini: 'gemini-4-neon', claude: 'claude-sonnet-5-5' };
const EFFORTS: Record<Engine, string> = { chatgpt: 'low', gemini: 'low', claude: 'medium' };
const GEMINI_REDIRECT = /https:\/\/vertexaisearch\.cloud\.google\.com\/grounding-api-redirect\/[\w=-]+/g;

// Returns the argv and, when the CLI reads the prompt from stdin, the stdin text.
function command(engine: Engine, model: string, effort: string, promptFile: string, prompt: string) {
  switch (engine) {
    case 'chatgpt':
      return {
        argv: ['openai', 'responses', 'create', '--model', model, '--reasoning.effort', effort,
          '--tool', '{type: web_search}', '--input', '@-', '--answer-only'],
        stdin: prompt,
      };
    case 'gemini':
      return {
        argv: ['gemini-api', 'generate', '--stdin', '-m', model, '--body',
          JSON.stringify({ tools: [{ type: 'google_search' }], generation_config: { thinking_level: effort } })],
        stdin: prompt,
      };
    case 'claude':
      // ant reads stdin as the request body, not the prompt, so the prompt goes in through an @file reference.
      return {
        argv: ['ant', 'messages', 'create', '--model', model, '--max-tokens', '8000',
          '--thinking', '{type: adaptive}', '--output-config', JSON.stringify({ effort }),
          '--tool', '{type: web_search_20250305, name: web_search, max_uses: 5}',
          '--message', JSON.stringify({ role: 'user', content: `@${promptFile}` }), '--format', 'json'],
      };
  }
}

// A searched Claude answer arrives as many text blocks with citations attached, so join them and list the sources.
function claudeText(raw: string) {
  const blocks = (JSON.parse(raw).content ?? []).filter((block: { type: string }) => block.type === 'text');
  const text: string = blocks.map((block: { text: string }) => block.text).join('').trim();
  const urls = [...new Set<string>(blocks.flatMap((block: { citations?: { url?: string }[] }) =>
    (block.citations ?? []).map((citation) => citation.url ?? '')))].filter((url) => url && !text.includes(url));
  return urls.length ? `${text}\n\nSources cited:\n${urls.map((url) => `- ${url}`).join('\n')}` : text;
}

// Gemini cites through Google redirect links, which would hide every cited domain from the scorer.
async function resolveGeminiLinks(text: string) {
  const links = [...new Set(text.match(GEMINI_REDIRECT) ?? [])];
  const targets = await Promise.all(links.map((link) =>
    fetch(link, { method: 'HEAD', redirect: 'manual', signal: AbortSignal.timeout(15_000) })
      .then((response) => response.headers.get('location'))
      .catch(() => null)));
  return links.reduce((out, link, i) => (targets[i] ? out.replaceAll(link, targets[i]) : out), text);
}

async function ask(job: Job, model: string, effort: string) {
  const clean = await mkdtemp(join(tmpdir(), 'aeo-'));
  try {
    const prompt = job.prompt + SUFFIX;
    const promptFile = join(clean, 'prompt.txt');
    await Bun.write(promptFile, prompt);
    const { argv, stdin } = command(job.engine, model, effort, promptFile, prompt);
    const child = Bun.spawn(argv, {
      cwd: clean,
      stdin: stdin === undefined ? 'ignore' : new Blob([stdin]),
      stdout: 'pipe',
      stderr: 'pipe',
      timeout: 600_000,
    });
    const [stdout, stderr, code] = await Promise.all([
      new Response(child.stdout).text(), new Response(child.stderr).text(), child.exited]);
    if (code !== 0 || !stdout.trim()) throw new Error((stderr || stdout).trim().slice(0, 500) || `exit ${code}`);
    let text = job.engine === 'claude' ? claudeText(stdout) : stdout.trim();
    if (job.engine === 'gemini') text = await resolveGeminiLinks(text);
    await mkdir(dirname(job.path), { recursive: true });
    await Bun.write(job.path, `${text}\n`);
  } finally {
    await rm(clean, { recursive: true, force: true });
  }
}

// Same table format score_answers.py reads: | id | prompt | type | words |, with ids like p01 or b01.
async function loadPrompts(path: string) {
  const file = Bun.file(path);
  if (!(await file.exists())) return new Map<string, string>();
  return new Map((await file.text()).split('\n').flatMap((line) => {
    const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
    return cells.length >= 2 && /^[pb]\d+$/.test(cells[0]) ? [[cells[0], cells[1]] as const] : [];
  }));
}

const pairs = (values: string[]) => Object.fromEntries(values.map((pair) => pair.split(/=(.*)/s).slice(0, 2)));
const fail = (message: string): never => {
  console.error(message);
  process.exit(1);
};

const { values: args, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    engines: { type: 'string', default: 'chatgpt,gemini,claude' },
    ids: { type: 'string' },
    out: { type: 'string' },
    model: { type: 'string', multiple: true, default: [] },
    effort: { type: 'string', multiple: true, default: [] },
    jobs: { type: 'string', default: '4' },
    force: { type: 'boolean', default: false },
  },
});
const folder = positionals[0] ?? fail('Usage: bun collect_answers.ts <aeo folder> [options]; see the top of this file');
const prompts = await loadPrompts(join(folder, 'prompts.md'));
if (!prompts.size) fail(`No prompts found in ${folder}/prompts.md`);
const ids = args.ids?.split(',') ?? [...prompts.keys()].sort();
const unknown = ids.filter((id) => !prompts.has(id));
if (unknown.length) fail(`Unknown prompt ids: ${unknown.join(', ')}`);
const engines = args.engines.split(',') as Engine[];
if (engines.some((engine) => !(engine in MODELS))) fail(`Engines must be among ${Object.keys(MODELS).join(', ')}`);
const models: Record<Engine, string> = { ...MODELS, ...pairs(args.model) };
const efforts: Record<Engine, string> = { ...EFFORTS, ...pairs(args.effort) };
const limit = Number(args.jobs);
const out = args.out ?? join(folder, 'answers');

const jobs = (await Promise.all(engines.flatMap((engine) => ids.map(async (id): Promise<Job | null> => {
  const path = join(out, engine, `${id}.md`);
  return args.force || !(await Bun.file(path).exists()) ? { engine, id, prompt: prompts.get(id)!, path } : null;
})))).filter((job) => job !== null);
console.error(`Asking ${jobs.length} questions (${engines.map((e) => `${e}: ${models[e]} ${efforts[e]}`).join(', ')})`);

const failures: string[] = [];
// Each engine drains its own queue with `limit` workers; the engines run concurrently with each other.
await Promise.all(engines.map(async (engine) => {
  const queue = jobs.filter((job) => job.engine === engine);
  await Promise.all(Array.from({ length: Math.min(limit, queue.length) }, async () => {
    for (let job = queue.shift(); job; job = queue.shift()) {
      try {
        await ask(job, models[engine], efforts[engine]);
        console.error(`ok    ${engine}/${job.id}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        failures.push(`${engine}/${job.id}`);
        console.error(`FAIL  ${engine}/${job.id}: ${message.split('\n')[0]}`);
      }
    }
  }));
}));
if (failures.length) fail(`\n${failures.length} of ${jobs.length} failed; rerun the same command to retry only those.`);
