# Request bodies, structured output, inputs and tools

## Flags vs bodies

Flags cover scalar fields, and nested fields take dotted flags (`--reasoning.effort low`, `--text.format …`) or a
YAML/JSON value (`--reasoning '{effort: low}'`, `--tool '{type: web_search}'`). For anything multi-line or
nested, send the whole request as YAML on stdin with `--request-file -`; flags you also pass override matching
fields. Use a quoted heredoc (`<<'YAML'`) unless you need shell variables expanded, and keep prompts under
`input: |` so their colons and braces stay text.

```bash
openai responses create --answer-only --request-file - <<'YAML'
model: gpt-6.2-sol
instructions: Return exactly one sentence.
max_output_tokens: 400
input: |
  Summarize this release note: key: value {braces stay literal}
YAML
```

To splice a file into the prompt, indent it under the block scalar:

```bash
{ printf 'model: gpt-6.2-sol\ninput: |\n  Summarize this note.\n  <note>\n'
  sed 's/^/  /' note.md
  printf '  </note>\n'; } | openai responses create --request-file - --answer-only
```

For short files, `--input "Summarize: $(cat note.md)"` also works, since flag text is literal.

## Structured output

Save the schema once and pass it with `--text.format`. The answer comes back as a JSON string, so `--answer-only`
prints parseable JSON.

```json
{"type": "json_schema", "name": "fact", "strict": true,
 "schema": {"type": "object", "additionalProperties": false,
            "properties": {"person": {"type": "string"}, "topic": {"type": "string"}},
            "required": ["person", "topic"]}}
```

```bash
openai responses create --model gpt-6.2-sol \
  --instructions "Extract the person and topic." \
  --input "Ada Lovelace wrote notes about the Analytical Engine." \
  --text.format "$(cat schema.json)" --answer-only | jq .
```

Strict schemas need `additionalProperties: false` and every property listed in `required`.

### Batch extraction to JSONL

Wrap the records in an `items` array in the schema, then flatten one line per record so later shell steps can
stream them:

```bash
: > records.jsonl
for f in notes/*.md; do
  openai responses create --model gpt-6.1-terra --text.format "$(cat records-schema.json)" --answer-only \
    --input "$(cat "$f")" \
  | jq -c --arg source "$f" '.items[]? + {source: $source}' >> records.jsonl
done
```

## File and image inputs

PDFs and other documents: upload, then reference the ID in a content array.

```bash
FILE_ID=$(openai files upload brief.pdf --purpose user_data --transform id -r)
openai responses create --model gpt-6.2-sol --answer-only --request-file - <<YAML
input:
  - role: user
    content:
      - type: input_text
        text: Summarize this brief and list three risks.
      - type: input_file
        file_id: ${FILE_ID}
YAML
openai files delete "$FILE_ID"
```

Small images can go inline as a data URL:

```bash
IMG=$(base64 -i shot.png | tr -d '\n')
openai responses create --model gpt-6.2-sol --answer-only --request-file - <<YAML
input:
  - role: user
    content:
      - type: input_text
        text: What's wrong with this layout?
      - type: input_image
        image_url: data:image/png;base64,${IMG}
YAML
```

## Tools

```bash
openai responses create --model gpt-6.2-sol --tool '{type: web_search}' \
  --input "Latest stable release of Postgres, with sources" --answer-only
```

Add `--include '[web_search_call.action.sources]'` with `--format json` to get the source list. Other hosted tools
(`file_search` over a vector store, `code_interpreter`, `mcp`, function tools) take the same `--tool` shape; check
the API reference for each one's extra fields before using it.

## Multi-turn and long runs

Responses are stored by default, so you can continue one by ID with `--previous-response-id`. Instructions don't
carry over between turns, so resend them if they still apply. For a durable thread, `openai conversations` manages
server-side conversations you pass with `--conversation ID`.

For long reasoning runs, `--background=true --format json --transform id -r` returns the ID immediately; poll
`openai responses retrieve ID --format json --transform status -r` until it reads `completed`, then
`openai responses retrieve ID --format json --transform 'output.#(type=="message").content.0.text' -r`.

## Response shape

```json
{"id": "resp_…", "object": "response", "status": "completed", "model": "…",
 "output": [{"type": "reasoning", …},
            {"type": "message", "role": "assistant",
             "content": [{"type": "output_text", "text": "…", "annotations": []}]}],
 "usage": {"input_tokens": 12, "output_tokens": 6, "total_tokens": 18}}
```

Reasoning items can come before the message, so select by type rather than `output.0`:
`--transform 'output.#(type=="message").content.0.text' -r`. `--answer-only` does this for you.
