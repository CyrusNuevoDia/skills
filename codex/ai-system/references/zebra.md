# Zebra Systems (Micro Scale)

Apply this reference when building learned models over numeric, visual, audio, sensor, or structured tensor inputs where the operating envelope is sub-millisecond to milliseconds and the cost currency is exact compute (**MACs**) and hardware latency.

## Stripe design

- **White-box front-ends:** extract domain invariants before the first learned layer — canonicalization, decorrelation, multi-scale spectral or geometric projections, local normalization, or closed-form signal descriptors. Avoid prescribing one transform up front; let search compare candidates against the locked dev metric.
- **Black-box residual nets:** prefer short, hardware-friendly architectures (wide dense ops over deep fragmented graphs) sized to the residual left by the white-box front-end. Parameter count alone is a poor speed proxy: narrow, deep graphs with small weight files often lose badly on real CPU latency due to activation memory traffic and kernel overhead.
- **Multi-view experts:** when cascading past Stage 1, give each heavier expert a distinct mathematical front-end rather than another seed of the same input representation.

## Routing and guards

- **Calibrated margin cascades:** route between stages using a simple, fast confidence measure (such as the top-1 minus top-2 logit gap) calibrated strictly on a locked validation split. Sweep operating points to trace a full Pareto curve rather than tuning a single brittle threshold.
- **Upstream failure perturbations:** during training, perturb raw inputs *before* white-box extraction wherever real-world artifacts break the prior, so downstream weights learn when to discount corrupted white-box channels.
- **Zero-cost shift guards:** when a fast front-end amplifies a specific corruption (e.g. sharpening amplifying high-frequency noise), place a tiny deterministic check ahead of Stage 1 calibrated on clean training statistics so it fires near zero times in-distribution and routes corrupted inputs directly to a noise-safe expert.

## Low-data regimes

- When labeled examples are tiny (e.g. 10–100 per class), skip gradient-based deep nets. Combine fixed white-box features or unsupervised patch/prototype dictionaries with a closed-form linear, kernel, or ridge head fit directly on the labeled slice.

## Accounting and verification

- **Count every op in MACs:** bill every white-box transform (filtering, projections, tensors, wavelets, guards) alongside learned layers in exact multiply-accumulate operations (`1 MAC = 2 FLOPs`). Never call MACs "FLOPs" without converting.
- **Measure real single-core latency:** benchmark live `batch_size=1` on a pinned single CPU core (or the actual deployment target) and report **mean** (amortized) latency alongside median and p95.
- **Prove architecture before kernels:** verify the model beats baselines in the plain ML framework (e.g. PyTorch) *before* writing C99, SIMD, or BLAS kernels. Once fused, enforce strict numerical parity (`0` prediction disagreements and `0` routing disagreements against the reference implementation).
- **Seal the test split:** perform all search, distillation, and threshold locking on a dev/val split, then retrain or evaluate blindly on the official test set with cryptographic dataset checksums.
