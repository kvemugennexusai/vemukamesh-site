---
title: "Edge to Data Center: Paged Attention on Mac Studio (Blog #3B)"
description: "The Mac Studio LLM Serving Showdown: Ollama vs llama.cpp vs MLX — and why vLLM"
pubDate: 2026-03-16
category: "builder-series"
seriesOrder: 6
tags: ["Edge AI", "Generative AI", "Enterprise Tech"]
mediumUrl: "https://medium.com/@vemukamesh/edge-to-data-center-developer-desktop-an-ai-powerhouse-blog-3b-03cafad7135d"
---
*A product strategist’s case for understanding AI infrastructure*

*(Disclaimer: The views in this article are my own and NOT generated or influenced by my current or past employers. Some of these have been evolving thoughts as industry matures while others are personal familiarity)*

## Architectural Overview: Apple M4 Max Unified Memory

![](/writing/images/1_9nkt9wqNuCauFiJHo6vLMw.png)

![Platform Snapshot](/writing/images/1_0CYWkNKTQDiaclRI4BAiVw.png)
*Platform Snapshot*

### **Single-User Baseline: All Three Runtimes Are Fast**

Before concurrent testing, a single-user baseline across all three runtimes on the same model and same prompt. All three deliver interactive-speed inference for a single user. llama.cpp has the lowest TTFT by far — 8ms vs Ollama’s 72ms — because it skips the HTTP abstraction layer and implements Flash Attention directly. MLX is slightly slower because the 4-bit quantization trades a small throughput penalty for a much smaller memory footprint (~2GB vs ~6GB at full precision).

The single-user story is not where the runtimes diverge. That happens under load.

![](/writing/images/1_A9NaDaMaZyNHdSJcow3RJg.png)

### How Each Runtime Handles Concurrent Requests

![](/writing/images/1_-eoEGzY0pDfvGOZCCyWXPg.png)

**Ollama: The Serial Queue**

Ollama on Apple Silicon processes one inference request at a time. Additional requests wait in a queue. The GPU is never doing two things at once.

![](/writing/images/1_U19pNT6t6rydlxrOxnbbug.png)

*At 16 concurrent users the median time-to-first-token is 9,928ms — nearly 10 seconds. Aggregate throughput grows from 120 to just 178 tok/s across 16x the users. This is pure serialization — Ollama is not serving 16 users concurrently, it is serving them sequentially while 15 people wait.*

**Why throughput grows slightly:** More users means the GPU is never idle between requests. At concurrency=1, small gaps appear as the HTTP stack processes responses. At concurrency=16 there is always a queued request ready. The 120→178 tok/s growth reflects fuller GPU utilization, not concurrent processing.

**The TTFT pattern:** TTFT scales almost exactly linearly with user count — user 8 waits for 7 complete prior generations (~5,000ms). The data confirms pure serialization with no batching of any kind.

### **llama.cpp: The 4-Slot Ceiling**

llama.cpp server pre-allocates KV cache for 4 concurrent sessions at startup. The startup log shows exactly what is happening:

llama\_kv\_cache: size = 896.00 MiB (2048 cells, 28 layers, 4/4 seqs)

896MB of KV cache reserved upfront for exactly 4 sessions. Each slot gets 224MB regardless of actual conversation length. This is naive pre-allocation — the same problem PagedAttention was designed to solve.

![](/writing/images/1_4U1dcySt3njpfv95N0Nxqw.png)

*llama.cpp is genuinely better than Ollama for 1–4 users. At 2 users it achieves 219 tok/s — nearly 2x single-user, meaning both sessions run simultaneously. TTFT stays under 25ms up to 4 users. This is real parallel inference, not a queue.*

**The ceiling is abrupt:** From 4 to 8 users, throughput barely moves (216→222 tok/s) while TTFT jumps from 24ms to 1,906ms. Users 5–8 wait for a slot to free. The 4-slot limit is a hard wall.

**The allocation waste:** Each of the 4 slots holds 224MB whether the conversation is 50 tokens or 2,048 tokens. A short conversation wastes 90% of its KV allocation. With PagedAttention, those unused pages would serve other sessions. Instead they sit reserved and empty.

**llama.cpp vs Ollama:** For 1–4 users, llama.cpp wins clearly. 162 tok/s vs 141 tok/s, 8ms TTFT vs 72ms, and real parallelism to 4 users. For a small team, llama.cpp is the right runtime on Mac Studio.

**MLX: A Crash Is Also a Data Point**

MLX (Apple’s native ML framework) delivered 127 tok/s single-user with high consistency. When multiple Python threads called the MLX generate function simultaneously, the process crashed with a segmentation fault inside the Metal GPU backend.

MLX uses an async evaluation model where Metal command buffers are built and submitted to the GPU. When two threads do this simultaneously they race on the same Metal device context, producing the null pointer dereference seen in the crash trace.

**What this means in practice:** MLX is a single-threaded framework designed for research and experimentation. Apple’s own MLX documentation does not describe a concurrent serving mode. To use MLX for multi-user serving you would need to serialize all calls through a single thread (reducing to Ollama-like behavior) or run separate MLX processes per user (multiplying memory cost by user count).

**Where MLX excels:** The crash does not diminish MLX’s real strengths — native Metal optimization, researcher-friendly Python API, excellent fine-tuning and LoRA support on Apple Silicon, and fast iteration for model experimentation. These are single-user, single-process workloads. Using MLX for concurrent serving is using the wrong tool for the job.

**The Missing Piece: Why vLLM Does Not Run on Mac**

The runtime that solves all three failure modes — true concurrent serving with dynamic KV cache allocation — is vLLM with PagedAttention. On the DGX Spark, vLLM served 50 concurrent users at 667 tok/s with 252ms TTFT and 100% linear scaling from 1 to 25 users.

vLLM requires CUDA. Apple Silicon uses Metal. There is no vLLM MPS backend, no compatibility layer, and no near-term roadmap for one. This is an architectural gap — PagedAttention’s memory management assumptions map naturally to CUDA’s explicit GPU memory model but not to Metal’s more abstracted approach.

*The Mac Studio has 64GB of unified memory — theoretically an excellent pool for PagedAttention. After loading a 3B model (~2GB at 4-bit), 62GB would remain for KV cache pages. That is more than enough for hundreds of concurrent sessions. The hardware can do it. The software stack cannot yet.*

**Implications for AI Infrastructure Strategy**

## 1\. Mac Studio is a 1-to-4 user serving platform — and that is fine

At 1–4 users, llama.cpp on Mac Studio delivers real concurrent inference at 162–219 tok/s with sub-25ms TTFT. For a small founding team using a shared local LLM for development assistance, code review, and document drafting, this is production-ready and requires no additional infrastructure.

The constraint becomes real at 5+ users. At that scale, queuing dominates, TTFT becomes unacceptable for interactive use, and the right architectural response is moving multi-user serving to a tier designed for it — not trying to force more concurrency from a workstation-class device.

## 2\. Runtime selection depends entirely on user count

-   1 user, developer workflow: any runtime. llama.cpp has the lowest TTFT, MLX is best for programmatic experimentation, Ollama is easiest to operate day-to-day.
-   2–4 users, small team: llama.cpp with 4 slots. Real parallelism, sub-25ms TTFT to the ceiling.
-   Fine-tuning and model experiments: MLX. Native Metal optimization outperforms CUDA-portable solutions for single-process training workloads on Apple Silicon.
-   5+ concurrent users: Mac Studio is the wrong tier. The conversation is about architecture, not runtime selection.

## 3\. The MPS gap will take time to close

Several open-source projects are attempting vLLM MPS support. The timeline is uncertain but a reasonable estimate for production-quality PagedAttention on Metal is 18–24 months. Teams building Apple Silicon AI serving infrastructure today should architect around this constraint rather than waiting for it to resolve.

The practical implication: design your serving architecture with a tier boundary between Mac Studio (retrieval, embedding, small-team inference) and a CUDA-capable tier (multi-user LLM serving). The OpenAI-compatible API is the right interface between tiers — applications can switch backends without code changes.

## 4\. The crash is content, not a failure

The MLX segfault under concurrent load is one of the most honest findings in this series. It tells you something that no benchmark number can: the architectural boundary where this tool stops being appropriate. Finding that boundary through a controlled test is better than finding it when a production application serves its tenth simultaneous user and silently crashes.

Documentation of failure modes — Ollama’s serial queue, llama.cpp’s slot ceiling, MLX’s thread safety — is as valuable for infrastructure planning as the throughput numbers. Enterprise AI infrastructure strategy requires knowing where each tier breaks, not just where it peaks.

## Typical Industry Scenarios

### 2–4 person founding team

A small AI startup where all founders use a shared Mac Studio for LLM assistance. llama.cpp with 4 slots handles simultaneous use during sprint planning, code review, and document drafting. Sub-25ms TTFT makes interaction feel instant. This is the ideal use case — the slot ceiling never matters because the team size stays within it.

### 10-person engineering organization

At peak usage during standup and code review sprints, 6–8 engineers hit the shared Mac Studio simultaneously. Users 5–8 experience 2–4 second TTFT degradation as they wait for llama.cpp slots to free. This team either needs a second Mac Studio, increased slot count (trading memory headroom), or a dedicated inference server for the multi-user tier.

### Batch document processing pipeline

A legal or compliance team processing documents offline for sensitivity classification and summarization. Sequential batch processing — one document at a time through a queue — makes Ollama or llama.cpp equally suitable. The Mac Studio’s throughput (141+ tok/s) processes a 500-token document summary in 3 seconds, workable for overnight batch jobs without any concurrency requirement.

### Customer-facing AI feature at scale

A SaaS product serving 20+ simultaneous end users through an AI feature. Mac Studio is the wrong tier. No runtime choice on Apple Silicon serves 20 concurrent users with acceptable latency today. The right architecture is a dedicated GPU inference server — DGX Spark for on-premises requirements, cloud GPU for cloud-first teams — with Mac Studio remaining in the development and testing role.

GitHub Repo: [https://github.com/kvemugennexusai/edge-to-datacenter](https://github.com/kvemugennexusai/edge-to-datacenter)

***About the Author***

*Kamesh Vemu is Senior Director of AI Services & CX Products at EnterpriseDB (EDB) and Founder of GenNexusAI. He writes about enterprise AI infrastructure, GTM strategy, and the practical realities of building with AI at scale. This series documents personal research conducted on personally-owned hardware outside his professional role.*
