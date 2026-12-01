# Commands (ant 2.14.1)

Ground truth is always `ant <resource> <action> --help`. Every command also takes the globals in `output.md`
(`--format`, `--transform`, `-r`, `--debug`, `--profile`, `--workspace-id`, `--base-url`). Resources follow
`ant <resource>[:<subresource>] <action>`; beta resources live under `beta:` and send their own `anthropic-beta`
header automatically.

## messages create — one Messages API call

Required: `--model`, `--max-tokens`, at least one `--message`. Returns the full message object.

- `--message '{role: user|assistant, content: …}'` (repeatable). `content` is a string or a list of blocks:
  `{type: text, text: …}`, `{type: image, source: …}`, `{type: document, source: …}`. A final `assistant` turn is
  a prefill, which some models reject with a 400.
- `--system "…"` or `--system "@./prompt.txt"`.
- `--thinking '{type: adaptive}'` lets the model decide how much to think; `{type: enabled, budget_tokens: N}`
  sets a fixed budget (N ≥ 1024 and below `--max-tokens`). Add `display: omitted` to drop thinking text from the
  response. Accepted types vary by model.
- `--output-config '{effort: low|medium|high|xhigh|max}'` sets how hard the model works;
  `--output-config '{format: {type: json_schema, schema: {…}}}'` constrains the text reply to a JSON schema. Both
  keys can share one value, and dotted flags (`--output-config.effort high`) work too. The JSON comes back in the
  text block. Every object in the schema needs `additionalProperties: false`, and `oneOf`, recursion, and
  numeric or string-length constraints are rejected with a 400.
- `--tool '{name, description, input_schema, strict: true}'` (repeatable) and
  `--tool-choice '{type: auto|any|tool|none, name: …, disable_parallel_tool_use: true}'`. `strict: true`
  guarantees the tool input validates against the schema; forcing that tool gives you JSON in
  `content.#(type=="tool_use").input`.
- `--stop-sequence S` (repeatable), `--metadata '{user_id: …}'`, `--service-tier`, `--speed fast`,
  `--inference-geo`, `--cache-control '{type: ephemeral, ttl: 5m|1h}'` (caches the last cacheable block).
- `--stream` emits server-sent events; skip it in scripts, since the non-streamed object is easier to transform.

### Images and PDFs

`@path` inside a `data` field base64-encodes binary files, so inline media needs no `base64` step:

```bash
--message '{role: user, content: [
  {type: image, source: {type: base64, media_type: image/png, data: "@./shot.png"}},
  {type: text, text: "What is wrong with this layout?"}]}'

--message '{role: user, content: [
  {type: document, source: {type: base64, media_type: application/pdf, data: "@./scan.pdf"}},
  {type: text, text: "Extract the totals."}]}'
```

`media_type` is yours to set correctly (`image/jpeg|png|gif|webp`, `application/pdf`). `@file://path` forces text
and `@data://path` forces base64. For large files or reuse across calls, upload once and reference the
`file_id` (see `files`).

## messages count-tokens

Same body flags as `create` minus `--max-tokens`; returns `{"input_tokens": N}`.

```bash
ant messages count-tokens --model claude-opus-5-5 \
  --message '{role: user, content: "@./big.txt"}' --transform input_tokens -r
```

## messages:batches — asynchronous bulk Messages at 50% off

- `create --request '{custom_id: ID, params: {model, max_tokens, messages, …}}'` (repeatable), or pipe
  `requests: [...]` as YAML on stdin for many. `custom_id` must be unique in the batch; results come back out of
  order, so it's your join key. `@path` works inside `params`.
- `retrieve --message-batch-id ID` → `processing_status` is `in_progress`, `canceling`, or `ended`;
  `request_counts` has `processing/succeeded/errored/canceled/expired`.
- `results --message-batch-id ID --format jsonl` streams one `{custom_id, result: {type, message|error}}` per line;
  `result.type` is `succeeded`, `errored`, `canceled`, or `expired`.
- `list`, `cancel --message-batch-id ID`, `delete --message-batch-id ID` (confirm with the user first).

Limits: 100,000 requests or 256 MB per batch; most finish within an hour, and unfinished requests expire after 24
hours; results stay downloadable for 29 days.

```bash
ant messages:batches create --transform id -r <<'YAML'
requests:
  - custom_id: doc-1
    params: {model: claude-haiku-5-5, max_tokens: 512, messages: [{role: user, content: "@./docs/1.md"}]}
  - custom_id: doc-2
    params: {model: claude-haiku-5-5, max_tokens: 512, messages: [{role: user, content: "@./docs/2.md"}]}
YAML
```

## files — upload once, reference by ID

- `upload --file PATH [--expires-in-seconds 3600..7776000]` → file object; `--transform id -r` for the bare ID.
  Max 500 MB per file. Files are visible to the whole workspace and live until deleted or expired.
- Reference: `{type: document, source: {type: file, file_id: …}}` for PDF and plain text,
  `{type: image, source: {type: file, file_id: …}}` for images. Works on plain `messages create`, no beta flag.
- `list [--limit N] [--id ID …]`, `retrieve-metadata --file-id ID`, `delete --file-id ID` (confirm first).
- `download --file-id ID -o PATH` only works for files Claude created (code execution, skills); downloading your
  own upload returns 400.

## models

- `ant models list --transform id -r` — IDs this credential can reach.
- `ant models retrieve --model-id ID --format yaml` — display name and metadata.

## beta:messages create

Same as `messages create` plus beta-only fields: `--mcp-server`, `--context-management`, `--compaction`,
`--fallbacks`, `--thread '{type: create}'` (server-held conversation state), and `--beta NAME` to opt into a
specific beta header. Reach for it only when a feature you need is beta-only.

## Auth and profiles

- `ant auth status` — which credential, profile, and workspace are active. Don't script on its exit code.
- `ant auth login [--no-browser] [--profile NAME] [--workspace-id wrkspc_…]` — interactive OAuth; the user runs it.
- `ant profile list | activate NAME | get | set KEY VALUE`; `ant --profile NAME …` or `ANTHROPIC_PROFILE=NAME`
  for one command.
- An `ANTHROPIC_API_KEY` or `ANTHROPIC_AUTH_TOKEN` in the environment beats every profile.
- `ANTHROPIC_WORKSPACE_ID` / `--workspace-id` is needed only for organization-scoped keys.
- Cloud platforms: `--aws-*`, `--google-cloud-*`, and `--foundry-*` globals route through Claude Platform on
  AWS, Google Cloud, or Microsoft Foundry; see `ant --help`.

## Everything else

`ant --help` also lists `skills`, `user-profiles`, the managed-agent resources (`beta:agents`, `beta:sessions`,
`beta:environments`, `beta:vaults`, `beta:memory-stores`, …), `apply` (sync agent/environment files to the API),
and the `organization:*` Admin API. These mutate shared workspace or organization state, so use them only when the
user asks, and confirm creates and deletes.
