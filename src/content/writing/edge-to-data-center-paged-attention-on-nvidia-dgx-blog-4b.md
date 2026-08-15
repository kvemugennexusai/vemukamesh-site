---
title: "Edge to Data Center: Paged Attention on Nvidia DGX (Blog #4B)"
description: "PagedAttention and vLLMs on the DGX Spark GB10"
pubDate: 2026-03-17
category: "builder-series"
seriesOrder: 7
tags: ["Edge AI", "Partnerships", "Generative AI", "GTM Strategy"]
mediumUrl: "https://medium.com/@vemukamesh/edge-to-data-center-paged-attention-on-nvidia-dgx-blog-4b-9996f5e44292"
---
*A product strategist’s case for understanding AI infrastructure*

*(Disclaimer: The views in this article are my own and NOT generated or influenced by my current or past employers. Some of these have been evolving thoughts as industry matures while others are personal familiarity)*

**Why This Post Matters Beyond the Benchmarks**

For the last three years, the default assumption in enterprise AI has been that serious infrastructure means cloud. That assumption is worth revisiting.

Fifty simultaneous users. 667 tokens per second. Sub-260ms time-to-first-token. Perfect linear scaling from one user to twenty-five. These are production serving metrics from a single on-premises device that costs less than a mid-range enterprise software license.

The deeper story is architectural. The DGX Spark’s 128GB unified memory pool does not just make inference faster. It eliminates an entire category of infrastructure problems. Memory boundaries, VRAM constraints, OOM errors under concurrent load, these simply do not exist on a platform where every workload shares the same physical memory. The platform ran fifty concurrent inference sessions, a production database, and an active embedding pipeline simultaneously, and still had headroom.

Three conclusions from this work:

**The economics have shifted.** For organizations with sustained AI workloads, the capital cost of a DGX Spark is recovered in months against equivalent cloud GPU spend. The crossover used to take years.

**Simplicity is underrated.** A single node handling the complete AI stack has fewer failure modes, fewer handoffs, and lower operational burden than the distributed architectures most enterprises are building today. For a wide range of use cases, it is the more rational choice.

**The software ecosystem has not caught up.** Getting production LLM inference running required navigating gaps that will close within the next product cycle, but exist today. The capability is real. The integration work is also real.

The rest of this post covers what actually happened when I pushed this platform to its limits.

## **The Installation Story**

vLLM is the production standard for LLM serving. Installing it on the DGX Spark should be easy, it is NVIDIA hardware running CUDA. In practice, it took three days of troubleshooting.

The GB10 GPU uses compute capability sm\_121 (CUDA 12.1). All released vLLM wheels are compiled for sm\_120 and below. The dependency resolver repeatedly downgraded PyTorch to a CPU-only build. The engine subprocess could not find Python headers (python3.12-dev not installed by default). And the API server’s disable-log-requests flag was renamed between versions.

This is the same ARM64 ecosystem maturity gap documented in Post #2b on the Jetson, but inverted. The Jetson is too low-end for the ecosystem; the DGX is too cutting-edge. Both hit the same wall in the same week.

**The fix:** nightly vLLM wheels for CUDA 13.0 on aarch64, enforce\_eager=True to disable CUDAGraphs (required for sm\_121 compatibility), and VLLM\_WORKER\_MULTIPROC\_METHOD=spawn to avoid CUDA fork issues on ARM64. Once these three pieces were in place, vLLM loaded Mistral 7B and started serving inference.

## Architecture

![](/writing/images/1_RAJnlNdtdSA9_xzvMSVYAw.png)

### Single-User Comparison: Ollama vs vLLM

Before the concurrent load test, a direct Ollama vs vLLM comparison on the same machine with different models. Ollama runs llama3.2 (3B), vLLM runs Mistral 7B — not the same model, which is important context for interpreting the numbers.

Ollama shows higher single-user tokens/sec than vLLM — 27 vs 14. The report shows vllm\_speedup\_avg of 0.55x, meaning vLLM is slower single-user. This is not surprising for three reasons:

-   Ollama runs a 3B model; vLLM runs a 7B model — larger models are intrinsically slower per token
-   vLLM is running with enforce\_eager=True, disabling CUDAGraph optimization — a known 2–4x throughput penalty
-   vLLM’s architectural advantage is batch processing under concurrent load, not single-request throughput

The real vLLM story is the concurrent scaling test. Single-user comparison is the wrong measurement for an engine designed for multi-user serving.

## The PagedAttention Scaling Test

![](/writing/images/1_dA9LLIzXgjSrzZnZsvO0RA.png)

**Perfect linear scaling 1→25:** At every concurrency level from 1 to 25 users, aggregate tokens/sec scales exactly linearly — 15, 75, 150, 375. Scaling efficiency is 100%. This means each additional user adds exactly as much throughput as the first user, with no interference between sessions. This is PagedAttention working exactly as designed.

**88.9% at 50 users:** At 50 simultaneous users the system delivers 667 tok/s, 88.9% of the theoretical linear maximum (750 tok/s). The slight degradation is expected — at this scale the request scheduler and memory allocator add overhead. 88.9% efficiency at 50 users is exceptional by any production standard.

**TTFT stays stable:** Time-to-first-token goes from 85ms at 1 user to 252ms at 50 users — a 3x increase for a 50x increase in concurrent users. This is the KV cache page management paying dividends: new requests get memory pages allocated immediately without waiting for other sessions to release contiguous blocks.

**Per-request latency:** The total request latency at 50 users (7,912ms p50) is higher than at 1 user (6,909ms p50), but only by ~15%. Every request still completes in under 8 seconds even under maximum concurrent load. For the medium-length 100-token responses used in this test, that is acceptable interactive performance.

## **The Memory Story Under Concurrent Load**

At 50 concurrent users the system consumed approximately 112GB of the 128GB unified pool. Swap peaked at 13GB. Despite this pressure, TTFT remained at 252ms.

This is the unified memory architecture doing something a discrete GPU server cannot do: when the KV cache pages exceed what fits in VRAM, the system swaps to system RAM rather than throwing an OOM error. On a traditional server this would cause a catastrophic latency spike. On the DGX Spark, the CPU and GPU share the same physical memory, so there is no copy operation — pages are simply addressed from different parts of the same pool.

## KV Cache Capacity Analysis

The vLLM startup log provides a precise accounting of available KV cache:

-   Model load: 13.51 GB (Mistral 7B, bfloat16)
-   Available KV cache memory: 88.09 GB
-   KV cache capacity: 721,616 tokens
-   Maximum concurrency at 2,048 tokens per request: 352 simultaneous sessions

352 simultaneous sessions at 2,048 tokens each. A single DGX Spark can theoretically serve 352 concurrent users running full-context conversations before any KV cache eviction occurs. In practice, with OS overhead and PostgreSQL resident, real capacity is somewhat lower — but the order of magnitude is clear. This is enterprise inference capacity.

## **Architectural Insight: Why Unified Memory Changes the KV Cache Economics**

On a traditional discrete GPU inference server, the economics look like this: a 40GB A100 loads a 7B model (14GB) and has 26GB left for KV cache. At ~200MB per 2048-token session, that supports 130 concurrent sessions. When VRAM is exhausted, the request is rejected or the model must be offloaded.

On the DGX Spark, the same 7B model leaves 88GB of KV cache headroom — 3.4x more — because there is no VRAM boundary. KV cache pages and model weights live in the same 128GB pool. PagedAttention’s page management works in this unified space, allocating and freeing pages without any VRAM constraint.

This is philosophically closer to the Cerebras wafer-scale architecture than to a discrete GPU server. Cerebras eliminates the DRAM boundary by placing all SRAM on-chip. The DGX Spark eliminates the VRAM boundary by making CPU and GPU share the same physical memory. Both approaches remove the constraint that makes KV cache management hard. PagedAttention was invented to manage this constraint — on the DGX Spark, the constraint is simply absent at 128GB.

## Implications for AI Infrastructure Strategy

### **1\. vLLM + Unified Memory = Enterprise Inference**

The combination of vLLM’s PagedAttention scheduling and the DGX Spark’s 128GB unified memory pool creates an inference platform that matches or exceeds what enterprise teams typically provision on cloud GPU instances — at a one-time capital cost rather than ongoing per-token charges. For organizations serving 50+ concurrent users with production LLM workloads, the DGX Spark vLLM stack is operationally competitive with cloud alternatives.

### 2\. The enforce\_eager Tax

Running with CUDAGraphs disabled (enforce\_eager=True) costs approximately 2–4x in throughput compared to optimized execution. The measured 14 tok/s single-user throughput on Mistral 7B would likely reach 80–120 tok/s once CUDAGraph support for sm\_121 is added to an official vLLM release. Teams evaluating DGX Spark for LLM serving today should account for this gap and monitor vLLM’s sm\_121 support roadmap.

### 3\. The Ecosystem Lag Costs Real Money

Three days of troubleshooting to install vLLM on purpose-built NVIDIA hardware is a real operational cost. For enterprise deployments, this translates to engineering days, delayed project timelines, and risk of incorrect configurations in production. The DGX Spark’s hardware capability is exceptional; the software ecosystem needs official support to match. Teams planning deployments should budget integration time and consider waiting for the first stable vLLM release with official sm\_121 support.

### 4\. The Tiered Inference Architecture

The complete picture from this series suggests a natural tiered inference architecture for enterprise AI deployments. Edge devices (Jetson) handle low-latency retrieval and simple inference at the point of data collection. Developer workstations (Mac Studio) serve individual teams with interactive-speed LLM access. A shared inference server (DGX Spark running vLLM) serves the organization’s multi-user workloads with PagedAttention efficiency. Each tier is optimized for its role, and the OpenAI-compatible API makes the tiers interchangeable from an application perspective.

## **Typical Industry Scenarios**

### Enterprise Customer Service AI

A contact center with 50 simultaneous agents using AI-assisted response generation needs 50 concurrent LLM sessions with sub-300ms TTFT for real-time assistance. The DGX Spark running vLLM delivers exactly this: 50 users at 252ms TTFT, 667 tok/s aggregate, with 88.9% scaling efficiency. One device serves an entire contact center team at lower latency than most cloud API implementations.

### Internal Developer Copilot

An engineering organization deploying an internal code assistant for 30–50 developers needs a system that handles bursty concurrent requests (everyone asks a question during code review sprints) without degrading. The DGX’s 100% scaling efficiency from 1–25 users means the first 25 developers get exactly the same performance as a single user. The 26th through 50th developers see only a small degradation. No queuing, no timeouts, no capacity planning anxiety.

### Research and Analysis Workflows

A research team running batch document analysis (literature review, contract analysis, regulatory compliance checking) benefits from PagedAttention’s KV cache sharing when multiple documents share common context. The 721,616-token KV cache capacity means the system maintains context across hundreds of concurrent analysis sessions without eviction. Analysis workflows that would take hours on a single-threaded inference server complete in minutes.

## The Honest Assessment

vLLM on the DGX Spark works and delivers impressive results. The concurrent scaling curve is genuinely remarkable. The PagedAttention behavior on unified memory is architecturally interesting.

The caveats are also genuine. The enforce\_eager workaround costs 2–4x throughput. The installation complexity is not acceptable for production enterprise deployment — it requires expert knowledge of CUDA ecosystem internals that most ML practitioners should not need. The ecosystem will catch up; it is not there yet.

For teams evaluating the DGX Spark today: the hardware is ready. The software stack requires hands-on expertise and will improve significantly within 6–12 months. Early adopters get the capability at the cost of integration work. Teams that can tolerate that tradeoff will have a significant head start on enterprise AI infrastructure that their peers are still running on cloud instances.

## **Series Conclusion**

This post marks the completion of the core benchmark data for three of four platforms. The cross-tier story is clear:

-   Raspberry Pi 5: ultra-edge, CPU-only, 5W. Pending hardware arrival.
-   Jetson Orin Nano: GPU-accelerated edge inference, 15W, 8GB, 28 tok/s on 1B model. Genuine AI capability at $250.
-   Mac Studio M4 Max: developer workstation sweet spot, ~60W, 64GB, 146 tok/s on 3B model, exceptional CPU embedding throughput.
-   DGX Spark GB10: enterprise inference platform, ~170W, 128GB, 667 tok/s at 50 concurrent users via vLLM PagedAttention.

The series continues with Post #1 (Pi benchmarks), Post #5 (cross-tier synthesis), and deeper dives on specific topics including PagedAttention mechanics, the unified memory architecture across all four tiers, and the business case for on-premises AI infrastructure.

GitHub Repo: [https://github.com/kvemugennexusai/edge-to-datacenter](https://github.com/kvemugennexusai/edge-to-datacenter)

***About the Author***

*Kamesh Vemu is Senior Director of AI Services & CX Products at EnterpriseDB (EDB) and Founder of GenNexusAI. This series documents personal AI infrastructure research on personally-owned hardware.*
