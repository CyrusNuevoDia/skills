# Models

Snapshot from the Claude API docs, Nov 2026. Run `ant models list --transform id -r` before hard-coding a name,
since it shows what this credential can actually reach.

| Model ID | Use it for |
|---|---|
| `claude-fable-5-2` | The hardest reasoning, architecture, and review where a wrong answer is expensive |
| `claude-opus-5-5` | Strong default for second opinions, code review, and judgment-heavy extraction |
| `claude-sonnet-5-5` | Fast, capable general work; good for bulk extraction and drafting |
| `claude-haiku-5-5` | Cheap and fast: classification, routing, short summaries, smoke tests, big batches |

Older IDs (`claude-opus-5`, `claude-sonnet-5`, `claude-opus-4-8`, `claude-haiku-4-5-20251001`, …) still appear
in the docs' support tables; prefer the current ones unless the user pins a version.

## Knobs that matter more than the model

- `--output-config '{effort: low|medium|high|xhigh|max}'` trades latency and cost for thoroughness on the same
  model. Try a higher effort before jumping to a bigger model.
- `--thinking '{type: adaptive}'` lets the model think when it helps. Thinking tokens count against
  `--max-tokens`.
- Batches halve the price of any model, so when nobody is waiting on the answer, batch it.

## Picking for a fresh-context review

Send the reviewer the artifact (diff, plan, spec) and not your conclusions, so it can't just agree with you. For
code that ships, use Opus or Fable at `high` effort; for quick sanity checks, Sonnet.
