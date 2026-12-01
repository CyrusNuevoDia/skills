# Output, transforms, and errors

## Formats

- `--format auto` (default): pretty JSON for create/modify commands. List and retrieve commands open an
  interactive explorer TUI on a terminal and print pretty JSON when piped, so pass `--format` explicitly in scripts.
- `--format json|jsonl|yaml|pretty|raw|explore`. List endpoints auto-paginate and print one item at a time, so
  `jsonl` gives one compact object per line. `--max-items N` caps the total.
- `--transform EXPR` reshapes the response with a [GJSON path](https://github.com/tidwall/gjson/blob/master/SYNTAX.md).
  On list endpoints it runs against each item, not the envelope.
- `-r` / `--raw-output` prints a string result without quotes, like `jq -r`. It is different from `--format raw`,
  which prints the raw body without auto-paginating.
- `--debug` prints the full HTTP request and response to stderr with credentials redacted; use it to see exactly
  what body your flags and `@path` references produced.

## Message JSON shape

```json
{
  "id": "msg_…", "type": "message", "role": "assistant", "model": "claude-opus-5-5",
  "content": [
    {"type": "thinking", "thinking": "…", "signature": "…"},
    {"type": "text", "text": "…"},
    {"type": "tool_use", "id": "toolu_…", "name": "classify", "input": {"label": "bug"}}
  ],
  "stop_reason": "end_turn",
  "usage": {"input_tokens": 27, "output_tokens": 20}
}
```

Check `stop_reason`: `end_turn` is a normal finish, and `max_tokens` means the answer was cut off, so raise
`--max-tokens`.

## GJSON recipes

```bash
# First text block (skips thinking/tool_use blocks)
--transform 'content.#(type=="text").text' -r

# Every text block, as a JSON array
--transform 'content.#(type=="text")#.text'

# All text joined into one string: GJSON can't join, so hand off to jq
--format json | jq -r '[.content[] | select(.type=="text").text] | join("")'

# Forced tool call input, or structured-output text that is itself JSON
--transform 'content.#(type=="tool_use").input' --format json
--transform 'content.#(type=="text").text' -r | jq .

# Several fields
--transform '{stop_reason,usage}' --format yaml

# Batch results, one line per request
ant messages:batches results --message-batch-id "$B" --format jsonl \
  --transform '{custom_id,type:result.type,text:result.message.content.#(type=="text").text}'
```

A path that matches nothing prints the entire response rather than an empty string, so `content.0.text` on a
reply whose first block is `thinking` returns the whole object. Filter by `type` instead of indexing.
Multipaths must have no spaces: `{custom_id, type: result.type}` silently returns only `custom_id`.

## Errors and exit codes

Any failure exits 1: API errors (4xx/5xx), unknown flags, malformed YAML in a flag, and `@path` references to
missing files. On an API error the status line (`GET "…/v1/files/x": 404 Not Found`) goes to stderr and the error
body goes to stdout:

```json
{"type": "error", "error": {"type": "not_found_error", "message": "…"}, "request_id": "req_…"}
```

So check the exit code before trusting captured output. `--transform-error error.message --format-error yaml`
prints just the message (`-r` doesn't apply to errors). A 401 `authentication_error` means no usable credential,
so run `ant auth status`; retry only 429s and 5xx, with backoff, and fix the body on any other 4xx.
