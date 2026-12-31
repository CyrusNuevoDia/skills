# Hybrid AI System Principles

Whether the black box is a tiny convnet or a frontier coding agent, high-leverage AI systems alternate **white-box stripes** (deterministic math, rules, lookups, parsers, verifiers) with **black-box stripes** (learned weights, LLM calls, bounded agents).

## Vocabulary

- **White-box stripe:** exact, deterministic computation encoding known domain structure, invariants, or verification rules.
- **Black-box stripe:** probabilistic or learned inference reserved for the messy **residual** that exact logic cannot settle.
- **Cascade:** a sequence of stages ordered from cheapest to heaviest behind calibrated exit gates so easy inputs finish fast.
- **Assumption guard:** a cheap detector or upstream perturbation that catches when a white-box shortcut's assumptions fail.
- **Full-bill mean:** amortized cost and latency averaged across the real input distribution, charging every white-box and black-box step on the same bill.
- **Sealed holdout:** a locked test split never inspected during structure search, training, or threshold calibration.

## The seven principles

1. **Front-load settled structure; spend learned compute on the residual.**
   Never pay gradient descent or frontier tokens to re-discover symmetries, lookups, accounting identities, syntax rules, or signal statistics you already know how to compute deterministically. Strip out what is settled first so small or cheap black-box stages spend all their capacity on genuine ambiguity.

2. **Match compute to input difficulty.**
   Real input distributions are heavily skewed: most cases are obvious, and a small tail is hard. Uniform models pay worst-case cost on every example. Chain fast-to-heavy stages behind a calibrated confidence or risk gate so average cost tracks typical difficulty rather than peak difficulty.

3. **Guard every white-box assumption where it breaks.**
   Deterministic shortcuts are fast *because* they assume something about the input, which gives every shortcut a predictable failure mode. Pair each one with either a cheap detector that reroutes out-of-assumption inputs to a safer stage, or upstream perturbations that teach downstream black-box stages not to over-trust broken priors.

4. **Diversify views on escalation, not repeated samples.**
   When an input is hard enough to escalate, running a larger copy or extra random seed of the same representation repeats the same blind spot. Escalated stages earn their cost by consuming genuinely different projections or new evidence.

5. **Shift the stripe ratio with data scale.**
   When labeled data is scarce, high-capacity models memorize; lean heavily on white-box structure plus low-variance linear, retrieval, or rule heads. As verified data accumulates, shift capacity only where the residual justifies it — or compile recurring black-box wins back into deterministic stripes.

6. **Search structure against a metric instead of hand-engineering.**
   Human hand-engineering loses to search plus compute, but coding agents and programmatic optimizers can search *structural* choices — which white-box transforms, module decompositions, model tiers, and exit gates compose best. Keep humans on objectives, invariants, and verification; let search explore the topology.

7. **Audit on a full-bill, sealed harness with OOD and low-data probes.**
   Search loops will Goodhart any loose benchmark. Keep the final test set sealed, bill every deterministic and probabilistic step in the same cost metric, report the **full-bill mean**, and include out-of-distribution and few-shot slices. Genuine structural priors show up outside the training distribution; overfit tricks do not.

## When not to build a hybrid

Skip hybrid machinery and use a monolithic model (or plain code) when:

- **No cheap stable structure exists:** the domain lacks reliable invariants, deterministic filters, or verifiable constraints.
- **Difficulty is uniform:** nearly every input requires the heaviest stage anyway, so a cascade only adds routing overhead.
- **Budgets are slack:** a single strong model already clears accuracy, latency, and cost requirements with room to spare.
- **Maintenance exceeds savings:** keeping brittle deterministic rules alive costs more engineering time than the compute or error reduction they buy.

## Anti-patterns to reject

- **Unbilled preprocessing:** hiding deterministic feature extraction, static analysis, retrieval, or tool calls outside the reported cost and latency budget.
- **Median-only reporting:** quoting early-exit median latency or cost on a dynamic cascade while hiding the mean and tail.
- **Proxy optimization:** optimizing parameter count or prompt length instead of actual runtime, MACs, dollars, or error cost.
- **Holdout leakage:** tuning cascade exit thresholds, guard cutoffs, or routing policies on the test set.
- **Unguarded sharp priors:** shipping an aggressive deterministic transform or shortcut without testing what happens under noise, shift, or adversarial edge cases.
- **Seed-only escalation:** paying for multi-stage ensembles that all read the exact same input view.
