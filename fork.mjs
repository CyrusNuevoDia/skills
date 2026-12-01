import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

// Keeps a third-party skill as your own editable copy in codex/<name>/ while still taking upstream updates.
// forks.json pins the upstream commit your copy is based on. Running this for a fork merges every upstream
// change since that commit into codex/<name>/ with a three-way merge (git merge-file), so your edits survive
// and only lines both sides changed conflict. The first run, with no codex/<name>/ yet, copies the skill in.
//
// Usage: bun run fork.mjs <name> [<commit or branch>]   (default: the upstream default branch)
const usage = 'Usage: bun run fork.mjs <name> [<commit or branch>]';
const [name, wanted = 'HEAD'] = process.argv.slice(2);
if (!name || name === '--help' || process.argv.length > 4) {
  console[name === '--help' ? 'log' : 'error'](usage);
  process.exit(name === '--help' ? 0 : 1);
}

const root = fileURLToPath(new URL('./', import.meta.url));
const forksPath = join(root, 'forks.json');
const forks = JSON.parse(readFileSync(forksPath, 'utf8'));
const catalogPath = join(root, 'catalog.json');
const catalog = JSON.parse(readFileSync(catalogPath, 'utf8'));
const fork = forks.skills.find((skill) => skill.name === name);
const fail = (message) => {
  console.error(message);
  process.exit(1);
};
if (!fork) fail(`${name} is not in forks.json`);

const run = (cwd, command, ...args) => spawnSync(command, args, { cwd, encoding: 'utf8' });
const git = (cwd, ...args) => {
  const result = run(cwd, 'git', ...args);
  if (result.status !== 0) fail(`git ${args.join(' ')} failed in ${cwd}: ${result.stderr.trim()}`);
  return result.stdout.trim();
};
const files = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== '.DS_Store')
        .map((entry) => relative(dir, join(entry.parentPath, entry.name)))
        .sort()
    : [];

const [, owner, repo, path, base] = fork.source.match(/^([^/]+)\/([^/#]+)\/([^#]+)#([0-9a-f]{40})$/) ?? [];
if (!base) fail(`${name}: source must look like owner/repo/path#<40-character commit>`);

const temp = mkdtempSync(join(tmpdir(), 'skills-fork-'));
const target = join(root, 'codex', name);
const conflicts = [];
let head;
try {
  const checkout = join(temp, 'repo');
  git(temp, 'clone', '-q', '--filter=blob:none', '--no-checkout', `https://github.com/${owner}/${repo}.git`, checkout);
  head = git(checkout, 'rev-parse', `${wanted === 'HEAD' ? 'origin/HEAD' : wanted}^{commit}`);
  const snapshot = (ref) => {
    const dir = join(temp, ref);
    mkdirSync(dir);
    const archive = run(checkout, 'sh', '-c', `git archive ${ref}:${path} | tar -x -C "${dir}"`);
    if (archive.status !== 0) fail(`${name}: could not read ${path} at ${ref}: ${archive.stderr.trim()}`);
    return dir;
  };
  const theirs = snapshot(head);
  // The upstream LICENSE sits at the repository root, outside the skill folder, so bring it along.
  const license = git(checkout, 'ls-tree', '--name-only', head)
    .split('\n')
    .find((file) => /^(LICENSE|LICENCE|COPYING)(\.\w+)?$/i.test(file));
  if (license && !existsSync(join(theirs, license))) writeFileSync(join(theirs, license), `${git(checkout, 'show', `${head}:${license}`)}\n`);

  if (!existsSync(target)) {
    cpSync(theirs, target, { recursive: true });
    const skillMd = join(target, 'SKILL.md');
    writeFileSync(skillMd, readFileSync(skillMd, 'utf8').replace(/^name:.*$/m, `name: ${name}`));
    console.log(`${name}: copied ${owner}/${repo}/${path} at ${head.slice(0, 12)} into codex/${name}`);
  } else if (head === base) {
    console.log(`${name}: already based on ${head.slice(0, 12)}`);
  } else {
    const old = snapshot(base);
    if (license && !existsSync(join(old, license))) cpSync(join(theirs, license), join(old, license));
    for (const file of [...new Set([...files(old), ...files(theirs)])].sort()) {
      const [o, t, m] = [join(old, file), join(theirs, file), join(target, file)];
      if (!existsSync(t)) {
        // Upstream deleted it: drop it only if you never changed it.
        if (existsSync(m) && readFileSync(m).equals(readFileSync(o))) rmSync(m);
        else if (existsSync(m)) conflicts.push(`${file} (deleted upstream, changed here)`);
        continue;
      }
      if (!existsSync(m)) {
        if (!existsSync(o)) {
          mkdirSync(dirname(m), { recursive: true });
          cpSync(t, m);
        }
        continue; // Deleted here on purpose: keep it deleted.
      }
      if (!existsSync(o)) {
        if (!readFileSync(m).equals(readFileSync(t))) conflicts.push(`${file} (added on both sides)`);
        continue;
      }
      const merge = run(root, 'git', 'merge-file', '-L', 'yours', '-L', base.slice(0, 12), '-L', head.slice(0, 12), m, o, t);
      if (merge.status !== 0) conflicts.push(file);
    }
    console.log(`${name}: merged ${owner}/${repo} ${base.slice(0, 12)}..${head.slice(0, 12)} into codex/${name}`);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}

fork.source = `${owner}/${repo}/${path}#${head}`;
writeFileSync(forksPath, `${JSON.stringify(forks, null, 2)}\n`);

const hashes = Object.fromEntries(
  files(target).map((file) => [file, createHash('sha256').update(readFileSync(join(target, file))).digest('hex')]),
);
const entry = catalog.skills.find((skill) => skill.source === `codex/${name}`) ?? { name, source: `codex/${name}` };
Object.assign(entry, {
  agents: fork.agents,
  origin: `https://github.com/${owner}/${repo}/tree/${head}/${path}`,
  upstreamRef: head,
  ...(fork.license ? { license: fork.license } : {}),
  files: hashes,
});
const vendored = catalog.skills.filter(({ source }) => source.startsWith('upstream/'));
const custom = [...catalog.skills.filter((skill) => skill !== entry && !skill.source.startsWith('upstream/')), entry];
custom.sort((a, b) => a.name.localeCompare(b.name) || a.source.localeCompare(b.source));
catalog.skills = [...custom, ...vendored];
writeFileSync(catalogPath, `${JSON.stringify(catalog, null, 2)}\n`);

if (conflicts.length) {
  fail(`Resolve the conflict markers in codex/${name}/ (${conflicts.join(', ')}), then run bun run fork.mjs ${name} ${head} again to rehash`);
}
const plugin = run(root, 'bun', 'run', 'plugin.mjs');
if (plugin.status !== 0) fail(plugin.stderr || plugin.stdout);
console.log(`Copy it to your installed copy with: rsync -a --delete codex/${name}/ ~/.agents/skills/${name}/`);
