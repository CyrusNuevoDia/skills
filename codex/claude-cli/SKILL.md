---
name: claude-cli
description: |
  Use the `ant` CLI (anthropics/anthropic-cli) to call the Claude API from the shell. Use when the task needs a
  separate Claude call rather than the current agent's own thinking: a fresh-context second opinion or review,
  a specific model (Fable, Opus, Sonnet, Haiku) or effort level, schema-valid JSON via structured output or strict
  tool use, a PDF or image question from a script, token counting, cheap bulk work through Message Batches, or
  Files API uploads; also when calling Claude from Codex, a script, or CI. Triggers include "ask Claude",
  "ask Opus/Sonnet/Haiku/Fable", "use the Anthropic API", "call the Claude API", "second opinion from Claude",
  "run this as a batch", "count tokens", "upload to the Files API", "ant messages create", and explicit `/claude-cli`.
---

# claude

`ant` is Anthropic's official Go CLI over the Claude API: every API resource is a `resource action` subcommand
(`ant messages create`, `ant messages:batches results`, `ant files upload`). Each call is one stateless HTTP
request, so you pick the model, supply every turn of context, and keep whatever IDs (`msgbatch_…`, `file_…`) you
want to reuse. It isn't an agent: the model it calls has no tools, no file access, and no loop unless you build one.

## When to shell out instead of thinking

If you're already Claude, most tasks are cheaper and better done in your own context. Call `ant` when the
separate call is the point:

- **Fresh context.** A reviewer that hasn't seen your reasoning can't be anchored by it, so send the diff or plan
  alone and ask for problems, not agreement.
- **A specific model or effort.** Haiku for cheap classification at volume, Fable or Opus at `max` effort for a
  hard sub-question, or the same prompt across models to compare.
- **Machine-checkable output.** An `--output-config` JSON schema or a forced `strict` tool call returns JSON that
  matches your schema, so a script can consume it directly.
- **Volume.** Message Batches run thousands of independent prompts asynchronously at half price.
- **No Claude in the loop.** Codex, a shell script, a cron job, or CI that needs one Claude answer.

## Setup check

Install: `brew install anthropics/tap/ant` (macOS), or
`go install github.com/anthropics/anthropic-cli/v2/cmd/ant@latest`; Linux release tarballs are on the GitHub
releases page. `ant --version` to confirm.

Auth resolves from `ANTHROPIC_API_KEY` / `ANTHROPIC_AUTH_TOKEN` first, then the active profile written by
`ant auth login` (OAuth, stored under `~/.config/anthropic`). Run `ant auth status` to see which source is
`(active)`; it reports status rather than health-checking, so don't script against its exit code. If nothing is
configured, ask the user to run `! ant auth login` (or `ant auth login --no-browser` on a remote host). Never echo,
paste, or write a key, and never run `ant auth print-credentials`, since it prints the live token.

## Rules

1. **Discover from the binary.** `ant --help` lists every resource; `ant messages create --help` lists every
   body field as a flag. Dotted sub-flags exist for nested fields (`--thinking.type adaptive`,
   `--output-config.effort high`). Check `ant models list --transform id -r` before hard-coding a model ID.
2. **`--model` and `--max-tokens` are required** on `messages create`. Thinking tokens count against
   `--max-tokens`, so give adaptive-thinking calls room (4096+).
3. **Structured values are relaxed YAML.** `--message '{role: user, content: "Hi"}'` needs no quoted keys.
   Repeat `--message`, `--tool`, `--request` to build arrays. Quote any string containing `:`, `,`, `{`, or `#`.
4. **Put file contents in with `@path`, not shell interpolation.** A string value of `"@./file"` is replaced
   with the file's contents: text inline, binary (PNG, PDF) as base64. It works in `--system`, inside
   `--message`, and in stdin bodies. Text you interpolate yourself must be YAML-escaped, which `@path` avoids.
5. **Untrusted text that starts with `@` gets read as a file.** `"@notes.txt"` reads `./notes.txt` if it exists,
   and `"@./missing"` fails with exit 1. When passing someone else's text, write it to a file and reference that
   file, or escape the leading `@` inside single-quoted YAML (`'\@handle'`).
6. **Stdin is the request body, not a prompt.** A JSON or YAML document on stdin supplies the whole body and
   merges with flags (flags win). `git diff | ant messages create` doesn't send the diff; write it to a file and
   use `@path`. `--api-key-stdin` consumes stdin, so the body must then come from flags.
7. **Always set `--format` in scripts.** List and retrieve commands open an interactive explorer TUI when stdout
   is a terminal. `--format json|jsonl|yaml` (or piping) avoids it.
8. **`--transform` is GJSON, not jq, and a miss returns the whole response.** `content.0.text` silently prints
   the full message when block 0 is a `thinking` block. Use `content.#(type=="text").text` (first text block) and
   add `-r` for a bare string. Write multipaths without spaces (`{id,name}`): a space after a comma silently
   drops the later fields. See `references/output.md`.
9. **Errors print the JSON body to stdout** and the status line to stderr, with exit 1. `X=$(ant …)` captures
   the error, so check `$?` before using the result. Bad flags and missing `@` files also exit 1.
10. **Confirm before mutating shared state.** `files delete`, `messages:batches delete`, everything under
    `organization:*`, and the managed-agent `beta:*` resources (agents, sessions, environments, vaults) change
    the user's workspace.

## Pick a command

| Need | Command |
|---|---|
| One answer | `ant messages create --model M --max-tokens N --message '{role: user, content: "…"}'` |
| Review a file or diff | `… --system "@./reviewer.txt" --message '{role: user, content: "@./diff.txt"}'` |
| Image or PDF question | `… --message '{role: user, content: [{type: image, source: {type: base64, media_type: image/png, data: "@./shot.png"}}, {type: text, text: "…"}]}'` |
| Schema-valid JSON | `--output-config '{format: {type: json_schema, schema: …}}'` (JSON in the text block), or `--tool '{name: …, strict: true, input_schema: …}' --tool-choice '{type: tool, name: …}'` |
| Web-grounded answer | `--tool '{type: web_search_20250305, name: web_search, max_uses: 5}' --format json`, then `jq -r '[.content[] \| select(.type=="text") \| .text] \| join("")'`: a searched answer is split across many text blocks, so the first one is only a fragment |
| Deeper reasoning | `--thinking '{type: adaptive}' --output-config '{effort: high}'` |
| Token count | `ant messages count-tokens --model M --message … --transform input_tokens -r` |
| Many prompts, cheaply | `ant messages:batches create --request '{custom_id: a, params: {…}}' …` then `retrieve` / `results` |
| Reuse a big file | `ant files upload --file ./big.pdf --transform id -r`, then `{type: document, source: {type: file, file_id: …}}` |
| Models | `ant models list --transform id -r` |

## Core patterns

```bash
# Plain text answer, first text block only
ant messages create --model claude-sonnet-5-5 --max-tokens 1024 \
  --message '{role: user, content: "Name three risks of optimistic locking."}' \
  --transform 'content.#(type=="text").text' -r

# Fresh-context review of a diff, at high effort
git diff > /tmp/review.diff
ant messages create --model claude-opus-5-5 --max-tokens 8000 \
  --thinking '{type: adaptive}' --output-config '{effort: high}' \
  --system "You are reviewing a diff you did not write. Report concrete bugs with file:line; say 'none' if none." \
  --message '{role: user, content: "@/tmp/review.diff"}' \
  --transform 'content.#(type=="text").text' -r

# Structured output: the text block is JSON matching the schema (objects need additionalProperties: false)
ant messages create --model claude-sonnet-5-5 --max-tokens 1024 \
  --output-config '{format: {type: json_schema, schema: {type: object, properties: {risks: {type: array, items: {type: string}}}, required: [risks], additionalProperties: false}}}' \
  --message '{role: user, content: "@./plan.md"}' \
  --transform 'content.#(type=="text").text' -r | jq .

# Forced strict tool call: the tool's input is your JSON
ant messages create --model claude-haiku-5-5 --max-tokens 512 \
  --tool '{name: classify, description: Record the label, strict: true, input_schema: {type: object, properties: {label: {type: string, enum: [bug, feature, question]}}, required: [label], additionalProperties: false}}' \
  --tool-choice '{type: tool, name: classify}' \
  --message '{role: user, content: "@./issue.txt"}' \
  --transform 'content.#(type=="tool_use").input' --format json

# Multiline or nested body: heredoc on stdin, flags still apply
ant messages create --model claude-sonnet-5-5 --max-tokens 2048 <<'YAML'
system: "@./prompts/editor.txt"
messages:
  - role: user
    content:
      - {type: document, source: {type: base64, media_type: application/pdf, data: "@./spec.pdf"}}
      - {type: text, text: "List every requirement that lacks an acceptance test."}
YAML

# Batch: submit, poll, read results (one JSON object per line)
B=$(ant messages:batches create \
  --request '{custom_id: a, params: {model: claude-haiku-5-5, max_tokens: 256, messages: [{role: user, content: "@./a.txt"}]}}' \
  --request '{custom_id: b, params: {model: claude-haiku-5-5, max_tokens: 256, messages: [{role: user, content: "@./b.txt"}]}}' \
  --transform id -r)
ant messages:batches retrieve --message-batch-id "$B" --transform processing_status -r   # in_progress | canceling | ended
ant messages:batches results --message-batch-id "$B" --format jsonl \
  --transform '{custom_id,type:result.type,text:result.message.content.#(type=="text").text}'
```

Multi-turn is up to you: repeat `--message` with alternating `user` and `assistant` turns, carrying the earlier
answers forward. Batches usually finish within an hour but can take up to 24, so poll from a background shell on a
slow cadence rather than holding a foreground call open.

## References

Read these only when the task needs the detail:

- `references/commands.md` — flags for `messages create`, `count-tokens`, `messages:batches`, `files`, `models`,
  `beta:messages`, and auth/profile commands, with limits and gotchas.
- `references/models.md` — current model IDs and which one to pick for which job.
- `references/output.md` — output formats, GJSON transform recipes, response and batch-result shapes, errors.
