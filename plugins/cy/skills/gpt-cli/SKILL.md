---
name: gpt-cli
description: |
  Use the official `openai` CLI (openai/openai-cli) to call OpenAI models directly from the shell.
  Use when the task needs something GPT does well or Claude can't do natively: generating or editing images
  with GPT Image (logos, mascots, heroes, transparent PNGs); speech (TTS) and voiceovers; transcribing audio;
  embeddings; asking a GPT model a question or for a second opinion; structured JSON extraction over files;
  or GPT with web search. Triggers include "use GPT", "ask GPT", "gpt-image", "OpenAI image", "make a
  voiceover with OpenAI", "transcribe with OpenAI", "embed this", and explicit `/gpt-cli`. For handing a GPT
  model a coding task to carry out in a repo, use gpt-codex instead; this skill makes single API calls.
---

# gpt-cli

`openai` is a Go binary generated over the OpenAI API, with hand-written shortcuts on top (`speak`, `transcribe`,
image saving, `--answer-only`). Each command maps to one API call: you pick the model, supply the context, and
keep whatever IDs (`resp_…`, `file-…`) you want to reuse.

## Setup check

The key comes from `OPENAI_API_KEY` (or `--api-key`), and `openai help setup` only explains how to export it.
If a call prints `No API key is configured`, ask the user to export one in the shell that launches the agent.
Never echo or paste the key. Install if missing: `brew install openai/tools/openai`, or
`go install 'github.com/openai/openai-cli/cmd/openai@latest'`. If `openai --version` doesn't report the Go CLI, an
old Python SDK's `openai` command is shadowing it on `PATH`.

## Rules

1. **Discover from the binary, not memory.** `openai COMMAND --help` for common flags,
   `openai help --all COMMAND SUB` for every flag, `openai explore WORDS` to search commands offline. Help needs no
   key or network. The web docs lag the binary, so trust `--help` where they disagree.
2. **Always pass the required flags.** Bare `openai images generate`, `openai speak`, `openai tokenizer` and
   `openai explore` open interactive pickers that block an agent.
3. **Pull out only what you need.** `responses create --answer-only` prints just the assistant text. Elsewhere use
   `--transform PATH -r` (a GJSON path, not jq). An unmatched path silently prints the whole object, so check the
   path against `--format json` output once. The default `--format auto` prints a readable summary, even in a
   pipe, so ask for `--format json` or `jsonl` whenever a script parses the result.
4. **Text that looks like YAML is safe in a flag but not in a body.** `--input` and `--instructions` are literal
   text. In a `--request-file -` body, put prompts under `input: |` so `key: value` or `{}` inside them stays text.
5. **Write media into the project deliberately.** Images save to `~/Downloads/gpt-images/` unless you pass
   `--output-dir` (which must already exist) and `--name`. A taken name gets `-2`, `-3`, so read the saved path
   from stdout instead of assuming it. Audio needs `--output PATH`, and the extension doesn't pick the format:
   pass `--response-format` to match it.
6. **Exit codes are 0 or 1.** Bad flags, a missing key and API errors all exit 1. Read stderr, and add
   `--format-error json` to see the API's `message`/`type`/`code`. Don't retry a usage or `model_not_found` error
   unchanged.

## Pick a model

| Model | Use it for |
|---|---|
| `gpt-6.2-astra` | Hardest reasoning, reviews, second opinions that need to be right |
| `gpt-6.2-sol` (CLI default) | General work: analysis, extraction, writing |
| `gpt-6.1-terra` | Cheap, high-volume, mechanical batch jobs |
| `gpt-image-2.6-sunburst` (save default), `gpt-image-2.6-flare` | Images; `openai images models` checks which your key can see |
| `gpt-realtime-2.1-mini` (`speak` default), `gpt-4o-mini-tts` | Speech; the latter is deprecated and shuts down 2027-01-06 |
| `gpt-transcribe` | Transcription; `whisper-1` only for SRT/VTT or word timestamps, shuts down 2027-02-26 |
| `text-embedding-3-small`, `text-embedding-3-large` | Embeddings |

Set reasoning depth with `--reasoning.effort LEVEL` (for example `low` or `high`). `openai models list --transform id -r`
shows what this key can reach; check it before hard-coding a name in a script.

## Pick a command

| Need | Command |
|---|---|
| Text answer / second opinion | `openai responses create --model M --input "…" [--instructions "…"] --answer-only` |
| Question about a PDF or image | `openai files upload F --purpose user_data`, then an `input_file` body (see `requests.md`) |
| Structured JSON | `responses create … --text.format "$(cat schema.json)" --answer-only` |
| Web-grounded answer | `responses create … --tool '{type: web_search}' --answer-only` |
| Image (new) | `openai images generate --prompt "…" [--size 1536x1024] [--quality low] --output-dir D --name N` |
| Image (edit) | `openai images edit --image in.png [--image ref2.png] --prompt "…" --output-dir D --name N` |
| Voiceover | `openai speak --model gpt-realtime-2.1-mini --voice marin --input "…" [--instructions "…"] --output out.wav` |
| Transcript | `openai transcribe --file a.mp3 --model gpt-transcribe --transform text -r` |
| Embeddings | `openai embeddings create --model text-embedding-3-small --input "…" --format json --transform data.0.embedding` |
| Count tokens offline | `openai tokenizer count -n --text "…"` (or `--file F`) |
| Video | `openai videos create --prompt "…"`, poll `videos retrieve`, then `videos download-content ID -o clip.mp4` |

## Core patterns

```bash
# Plain answer text, nothing else on stdout
openai responses create --model gpt-6.2-sol --input "Critique this API design: …" --answer-only

# Pipe a diff or file in as the prompt (@- reads one field from stdin)
git diff | openai responses create --model gpt-6.2-astra \
  --instructions "Review this diff for bugs. Be terse." --input @- --answer-only

# Multi-line prompt plus settings in one YAML body
openai responses create --answer-only --request-file - <<'YAML'
model: gpt-6.2-sol
reasoning: {effort: low}
instructions: Return exactly one sentence.
input: |
  Summarize this note: …
YAML

# Image, then edit it; capture the real saved path
P=$(openai images generate --prompt "Flat vector mascot, no text" --output-dir ./assets --name mascot \
  | sed -E 's/^Saved image: "(.*)"$/\1/')
openai images edit --image "$P" --prompt "Same mascot waving" --output-dir ./assets --name mascot-wave

# Multi-turn: keep the response ID and continue from it
ID=$(openai responses create --model gpt-6.2-sol --input "Propose 3 indexing strategies for a log table" \
  --format json --transform id -r)
openai responses create --previous-response-id "$ID" --input "Compare #2 and #3 for write-heavy loads" --answer-only
```

Image generation at high quality and video can take a minute or more: run them with `run_in_background` rather
than holding a foreground shell open.

## References

Read these only when the task needs the detail:

- `references/commands.md` — flags, defaults and gotchas for images, speech, transcription, embeddings, files,
  video and tokens.
- `references/requests.md` — YAML/JSON request bodies, structured output, JSONL batch extraction, file and image
  inputs, tools, and multi-turn.
