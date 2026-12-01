# Skills

Personal skills for Codex and Claude Code. Install them with the [skills CLI](https://github.com/vercel-labs/skills), using either `bunx` or `npx`.

## Restore on a new computer

Clone this repository and run the installer with Bun.

```sh
git clone https://github.com/CyrusNuevoDia/skills.git
cd skills
bun run install.mjs
```

If you use Node.js and npm, run `node install.mjs` instead. Add `--dry-run` to see the install commands before running them. The installer uses the skills CLI to copy the packages into the global Codex and Claude Code skill directories. It installs every skill in [the catalog](catalog.json), including the third-party skills vendored in `upstream/`, so it needs no network beyond the skills CLI itself. Rerunning replaces copies of those skills, so save any edits you made to an installed copy first.

The installer adds the Scrawl skill when it detects the Hex app. If you install Hex later, rerun the installer to add the skill.

## Install selected custom skills

Use the Codex source for Codex and the Claude source for Claude-specific variants. Use `--copy` so the two agents can keep different versions of the same skill.

```sh
bunx skills add CyrusNuevoDia/skills/codex -g -a codex --skill coderlm --copy
bunx skills add CyrusNuevoDia/skills/claude -g -a claude-code --skill coderlm --copy
```

Replace `bunx` with `npx` to use npm. Use `--list` to preview a collection and `bunx skills ls -g` to inspect installed skills. The catalog lists the agents supported by each package.

Use the explicit `codex/` and `claude/` source paths. The CLI deduplicates skills by their frontmatter name, so a repository-root install keeps only one of two agent-specific variants. The `--agent` flag chooses the destination; it doesn't choose a source variant.

To pin a source revision, use a full Git commit SHA:

```sh
bunx skills add 'CyrusNuevoDia/skills/codex#COMMIT_SHA' -g -a codex
```

For a local checkout, replace the GitHub source with `./codex` or `./claude`. Each installed copy stays at the version you installed until you run the installer again.

## Install as a Claude Code plugin

The repository is also a Claude plugin marketplace. Its one plugin, `cy`, bundles the Claude Code skills from [the catalog](catalog.json), using the `claude/` variant where one exists. On claude.ai, add `CyrusNuevoDia/skills` as a marketplace and install `cy`. In Claude Code, run:

```sh
/plugin marketplace add CyrusNuevoDia/skills
/plugin install cy@cyrus-skills
```

From a shell, use `claude plugin marketplace add CyrusNuevoDia/skills` and `claude plugin install cy@cyrus-skills`. Plugin skills are namespaced, so `ceo` runs as `/cy:ceo`.

The plugin includes the vendored third-party skills. It leaves out Scrawl, which needs the Hex app on the same machine, and Codex-only skills.

The plugin's version ends in a hash of its skills, so it changes whenever a skill does. Auto-update is off by default for third-party marketplaces. Turn it on in `/plugin` under Marketplaces, or run `claude plugin marketplace update cyrus-skills` and then `claude plugin update cy@cyrus-skills`. Restart Claude Code to load the update.

A plugin installed this way stays on that machine. Cloud sessions, including Claude Code on the web, don't load plugins installed on your machine or ones a repository's `.claude/settings.json` turns on.

The plugin in `plugins/cy` and `.claude-plugin/marketplace.json` are generated from the catalog: don't edit them by hand. After you change a skill or `catalog.json`, run `bun run plugin.mjs` and commit the result. `bun run plugin.mjs --check` fails when the plugin is out of date. The script needs Bun, because it reads frontmatter with `Bun.YAML`.

claude.ai accepts only the frontmatter keys the skills spec allows (`name`, `description`, `license`, `allowed-tools`, `metadata`, `compatibility`), and no `<` or `>` in a description. The plugin's copy of each skill moves any other key into `metadata` as a string. Claude Code doesn't read keys there, so `disable-model-invocation` has no effect in the plugin's copy of `ui-prototype`.

## Third-party skills

[upstream.json](upstream.json) pins each third-party skill to a full Git commit. `upstream/<name>/` holds a copy of the skill at that commit, with the upstream repository's license file when the skill folder has none, and the catalog records its origin, commit and license. To add or update one, change its pin and run `bun run vendor.mjs`, then `bun run plugin.mjs`.

## Forked third-party skills

A fork is a third-party skill you edit as your own. [forks.json](forks.json) pins the upstream commit each fork is based on, and its copy lives in `codex/<name>/` like any custom skill, so you edit it (or its installed copy, then publish it with `create-skill`) freely. To take upstream changes, publish any local edits first, then run `bun run fork.mjs <name>`. It three-way merges everything upstream changed since the pinned commit into `codex/<name>/`, so your edits survive and only lines both sides changed conflict, then moves the pin, updates the catalog and regenerates the plugin. Pass a commit or branch to merge something other than the upstream default branch. If it reports conflicts, resolve the markers it names and run it again with the commit it printed. Copy the result back to your installed copy with `rsync -a --delete codex/<name>/ ~/.agents/skills/<name>/`.

`aeo` is a fork of [wespreadjam/openaeo](https://github.com/wespreadjam/openaeo) (MIT), changed to collect answers through the `gemini-cli`, `gpt-cli` and `claude-cli` skills.

## Attribution and licenses

The `wat` and `coderlm` packages retain their MIT license files and originate in [agent-wat](https://github.com/CyrusNuevoDia/agent-wat) and [coderlm](https://github.com/CyrusNuevoDia/coderlm). The installed agent-specific customizations are preserved here.

The `cli` package adapts Justin Poehnelt's [You Need to Rewrite Your CLI for AI Agents](https://justin.poehnelt.com/posts/rewrite-your-cli-for-ai-agents/) under CC BY-SA 4.0; its frontmatter and source notes retain that attribution. The `heartbeat-loop` package retains its source attribution in the skill. No repository-wide license overrides these package-specific terms. Vendored third-party skills keep their own license files, and the catalog names each one's license. `breadboarding` and `shaping` come from [rjs/shaping-skills](https://github.com/rjs/shaping-skills), which has no license file.
