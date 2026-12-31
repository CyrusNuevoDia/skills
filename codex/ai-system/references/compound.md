# Compound AI Systems (Macro Scale)

Apply this reference when building semantic, LLM, or agent pipelines (e.g. transaction categorization, code review, extraction, triage, coding agents) where deterministic code alternates with LLM calls and tools, and the cost currency is **$/task**, latency (mean and p95), and error asymmetry.

## Stripe design

- **White-box pre-passes:** normalize inputs, resolve exact deterministic cases, strip noise, and compute structured context before any LLM sees a token (e.g. ledger/vendor lookups, balance rules, parsers, linters, typecheckers, AST/call-graph diffs, generated-file filters).
- **Typed black-box modules:** decompose residual judgment into small, bounded LLM or agent calls with explicit typed inputs and outputs (DSPy-style modules), rather than one monolithic prompt carrying unrelated jobs.
- **Distinct evidence per escalation tier:** when a cheap triage model escalates to a heavier model or tool-using agent, attach new evidence the cheaper tier did not see (e.g. receipt OCR, merchant web lookup, git history, runtime test execution) rather than retrying the same context.

## Downstream white-box verification (macro superpower)

Unlike a raw classifier, compound systems emit structured artifacts (code, SQL, journal entries, JSON, review comments) that deterministic code can check **after** the black box runs:

- Validate schemas, types, citations, line references, accounting balance invariants, or test suites deterministically.
- Use failed checks to either **prune** ungrounded outputs (protecting precision and user trust) or feed the exact error into a **bounded repair loop** with a strict retry cap.

## Cascades, guards, and human escalation

- **Model-tier cascades:** route easy residual cases to small/fast models (or tiny trained classifiers) and reserve frontier reasoning models or multi-turn agents for uncertain or high-stakes cases.
- **Risk and anomaly guards:** deterministic rules and cheap triage models fail silently on high-impact edge cases (e.g. multi-category merchants, outlier dollar amounts, 1-line edits inside auth or billing paths, deleted test assertions). Add cheap deterministic guards (category entropy, amount z-score, sensitive-path or AST rules) that force escalation regardless of Stage-1 confidence.
- **Human-in-the-loop as the final stage:** treat human review as an uncertainty- and stakes-gated final tier, not an out-of-band patch.
- **Feedback compilation:** systematically compile resolved edge cases and human approvals back into deterministic lookup tables, rules, or lightweight classifiers so the white-box share grows and mean cost drops over time.

## Optimization and accounting

- **Optimize the program, not just prose:** search over module decomposition, context projections, few-shot demonstrations, routing thresholds, and model tiers (DSPy-style) against a metric instead of hand-tweaking a single prompt.
- **Full-bill accounting:** measure **mean $/task**, total tokens (input, cached, output), deterministic/tool wall-clock, and **p95/p99 tail latency** across the full distribution.
- **Measure asymmetric error cost:** track precision and false-positive rate explicitly alongside recall; in workflows like code review or alerting, noisy false positives destroy trust faster than missed edge cases.
- **Time-split or domain-split holdouts:** evaluate on future time windows, unseen customers/vendors, or unseen repositories so memorized entities cannot inflate dev scores.
