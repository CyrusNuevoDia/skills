# Commands (openai 1.58.3)

Ground truth is always `openai help --all COMMAND SUB`. Every command takes the globals: `--format`,
`--transform`, `-r/--raw-output`, `--format-error`, `--quiet`, `--debug [--debug-body]`, `--base-url`,
`--project`, `-H 'Name: Value'`.

## responses create — text, files, tools

Default model `gpt-6.2-sol` on OpenAI's own endpoints; the CLI omits `model` from the request when you don't pass
it, so pass `--model` whenever you point `--base-url` elsewhere. Responses are stored server-side for 30 days by
default; pass `--store=false` for sensitive content you won't continue from.

- `--input` and `--instructions` are literal text; `@-` reads the field from stdin; `--input-structured @file.yaml`
  takes a structured input array
- `--answer-only` writes only the assistant text, including when streaming
- `--reasoning.effort LEVEL`, `--max-output-tokens N` (counts reasoning tokens too), `--temperature`, `--top-p`
- `--text.format "$(cat schema.json)"` for structured output (also `--text '{format: …}'`)
- `--tool '{type: web_search}'` (repeatable), `--tool-choice`, `--include '[web_search_call.action.sources]'`
- `--background=true` for long runs; poll `openai responses retrieve ID`, stop with `responses cancel ID`
- `--stream` and `--background` take an explicit boolean (`--stream=true`); a bare flag swallows the next
  argument as its value
- `--include` is repeatable, but a single value is sent as a string, so write `--include '[a, b]'`
- `--request-file PATH|-` takes a whole JSON or YAML request; explicit flags override matching fields
- `openai responses input-tokens count` takes the same flags and returns the server-side token count

`chat completions create --model M --message '{role: user, content: Hi}'` exists for Chat Completions, but
prefer Responses.

## images generate / images edit

With `--output-dir`/`--name`, the CLI saves the image and prints `Saved image: "<abs path>"` on stdout. Without
them it saves to `~/Downloads/gpt-images/`. For raw API JSON instead, pass `--format json` and neither saving
flag (the two modes can't be combined), then decode `data.0.b64_json` yourself.

- When saving without `--model`, the CLI defaults to `gpt-image-2.6-sunburst` and fills in `size auto`,
  `quality auto`, `output_format png`
- `--size 1024x1024|1536x1024|1024x1536|auto`, or any `WxH` on gpt-image-2 and later (both sides divisible by 16,
  aspect between 1:3 and 3:1, max 3840x2160, above 2560x1440 is experimental)
- `--quality low|medium|high|auto` (2.5 models add `xhigh`, `max`); use `low` for drafts and tests
- `--background transparent` needs `--output-format png` or `webp`, not `jpeg`
- `-n 1..10`, `--output-compression 0-100` for webp/jpeg, `--moderation low|auto`
- `--output-format gif --frame-count 2..16` and `svg` exist behind preview access
- `images edit`: `--image` repeatable (up to 16 png/webp/jpg under 50 MB), `--mask m.png` (transparent pixels mark
  the edit area, same size as the first image), `--markup m.png` for 2.5/2.6 models. Omit `--input-fidelity` on
  gpt-image-2 and later.
- `openai images models` checks which image models your key can see; `--offline` lists known names without a key
- `openai images preview FILE` renders a saved image in the terminal (no API call)

## speak — text to speech

Shortcut for `audio speak`. Direct output requires `--input`, `--model` and `--voice`; only the interactive
composer has a default (`gpt-realtime-2.1-mini`). Realtime models write `wav` (default) or `pcm`. Passing a Speech API model (`gpt-4o-mini-tts`, `tts-1`, `tts-1-hd`) switches to the Speech
endpoint, which writes `mp3` (default), `opus`, `aac`, `flac`, `wav` or `pcm`. `gpt-4o-mini-tts` shuts down on
2027-01-06.

- `--voice alloy|ash|ballad|coral|echo|fable|onyx|nova|sage|shimmer|verse|marin|cedar`, or
  `--voice-structured '{id: voice_…}'` for a custom voice
- `--input` is spoken verbatim (Speech API limit 4096 characters), so put delivery direction in
  `--instructions "warm, unhurried, for a product demo"`; tts-1 models ignore instructions
- `--speed` 0.25–1.5 on Realtime, 0.25–4 on the Speech API
- `--output PATH` (or `-o -` for stdout); it prints `Wrote output to: PATH`. The extension doesn't set the
  format, so `--output x.wav` with a Speech API model still writes MP3 unless you add `--response-format wav`
- Run without flags, it opens a composer and keeps private local history (`audio history|play|export`)

## transcribe — audio to text

Shortcut for `audio transcribe`. Requires `--file` and `--model`. Accepts flac, mp3, mp4, mpeg, mpga, m4a, ogg,
wav, webm; keep the real extension, since the CLI sends the content type from it.

- `gpt-transcribe` is the current model: `--keyword TERM` (repeatable) for vocabulary, `--languages en`, plain
  `--transform text -r` for the text
- Subtitles or timestamps need `whisper-1` (shuts down 2027-02-26): `--response-format srt|vtt`, or
  `verbose_json --timestamp-granularity word`
- Speaker labels: `--model gpt-4o-transcribe-diarize --response-format diarized_json` (same shutdown date), with
  `--chunking-strategy auto` for audio over 30 s
- `openai translate --file F --model whisper-1` translates speech into English text (whisper-1 is its only model)

## embeddings create

`--model text-embedding-3-small|large`, `--input "text"` or `--input-structured '["a","b"]'` for a batch (up to
2048 inputs, 8192 tokens each, 300k tokens total), `--dimensions N` to shorten vectors. `--transform
'data.#.embedding'` returns every vector as one array.

## files

- `openai files upload PATH --purpose user_data|vision|batch|assistants|evals` uploads; add
  `--transform id -r` to get just `file-…`. `files create --file PATH --purpose …` is the generated equivalent.
- `files get ID`, `files list`, `files download ID --output PATH`, `files delete ID` (IDs are positional)
- Files up to 512 MB; they persist until deleted (batch files expire after 30 days), so delete one-off uploads

## videos

`openai videos create --prompt "…" [--model M] [--seconds 4|8|12] [--size 1280x720|720x1280|1792x1024|1024x1792]
[--input-reference …]` starts a job and returns a video object with an `id`; poll `videos retrieve ID --format
json` until its status reports done, then `videos download-content ID --output clip.mp4`. Also `remix`, `extend`, `edit`, `delete`. Slow
and expensive, so confirm with the user before running one.

## tokenizer — local, no key

`openai tokenizer count -n --text "…"` prints just the count; `--file F` or stdin for longer text;
`--encoding o200k_base` (default) or `cl100k_base`. Counts plain text only, not request overhead; use
`responses input-tokens count` for that.

## models

`openai models list --transform id -r` lists every model ID the key can reach; `openai models retrieve ID`
inspects one. On paginated lists like this and `files list`, `--transform` applies to each item, and
`--format jsonl` prints one item per line.
