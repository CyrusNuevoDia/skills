---
name: ai-system
description: Design, audit, or optimize hybrid AI systems that alternate deterministic code or math (white-box stripes) with learned models or LLM/agent calls (black-box stripes).
metadata:
  disable-model-invocation: "true"
---

# AI System

Design, audit, or optimize a hybrid AI system — alternating deterministic **white-box stripes** with probabilistic **black-box stripes** across micro learned models (Zebra) and macro LLM/agent pipelines (Compound).

## 1. Run the monolithic gate

Read [`references/principles.md`](references/principles.md) first, especially **When not to build a hybrid**. If a single model or plain deterministic script already clears the accuracy, latency, and cost bar, stop and recommend the simpler system instead of adding hybrid machinery.

Completion criterion: you can state in one sentence why a monolithic model or pure deterministic baseline misses the target Pareto frontier.

## 2. Select the scale and load its reference

Choose the branch that matches the system's black-box unit and read its reference before designing:

- **Micro (numeric, signal, or custom learned models; sub-ms to ms; MACs and latency budgets):** read [`references/zebra.md`](references/zebra.md).
- **Macro (semantic, LLM, or agent pipelines; ms to minutes; code + model/tool calls; DSPy-style programs):** read [`references/compound.md`](references/compound.md).
- **Mixed (e.g. a small trained classifier inside an LLM/agent pipeline):** read both.

Completion criterion: every scale-specific constraint (cost currency, verification path, optimization surface) is in view before sketching the architecture.

## 3. Map the stripes and failure modes

Before writing implementation code, produce a concise stripe map covering:

1. **White-box pre-passes** — what settled structure, invariants, lookups, or filters run before any learned or LLM step.
2. **Black-box residual stages** — ordered from cheapest to heaviest, each with a typed input/output contract and the distinct view or evidence it receives.
3. **Cascade gates** — the calibrated confidence or risk signal that lets easy inputs exit early.
4. **Assumption guards** — for every white-box shortcut, the concrete condition that breaks it and the cheap detector or training perturbation that catches it.
5. **Downstream verifiers** (whenever outputs are checkable artifacts) — deterministic checks that validate, prune, or drive bounded repair after a black-box stage.

Completion criterion: no black-box stage exists without stating what settled structure was stripped out ahead of it, and no white-box shortcut exists without a named failure mode and guard.

## 4. Lock the full-bill evaluation harness

Before searching architectures, training weights, or tuning prompts and routing thresholds, lock:

- A **sealed holdout** (never opened during search or threshold selection), plus at least one **out-of-distribution** or **low-data** slice.
- The **primary quality metric** (including false-positive or error-asymmetry cost where relevant).
- A **full-bill mean** cost and latency metric that charges every white-box and black-box step on the same bill across the real input distribution.

Completion criterion: one runnable command evaluates a candidate end-to-end on the dev split and prints quality alongside full-bill mean cost, while the sealed holdout remains untouched until final audit.

## 5. Search structure first, optimize implementation second

Run bounded search over topology, representations, model tiers, and cascade thresholds against the locked harness before hand-polishing prompts or writing low-level kernels. Prune any stripe whose removal does not hurt the locked Pareto frontier.

Completion criterion: every surviving stripe has an ablation or audit number proving its net gain on the locked dev/holdout bill, and no anti-pattern from [`references/principles.md`](references/principles.md) remains.
