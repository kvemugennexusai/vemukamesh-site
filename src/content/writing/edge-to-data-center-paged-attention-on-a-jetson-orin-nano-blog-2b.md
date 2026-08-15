---
title: "Edge to Data Center: Paged Attention on a Jetson Orin Nano (Blog #2B)"
description: "Can vLLM and PagedAttention run on 8GB of ARM64 unified memory? Testing the throughput engine at the edge."
pubDate: 2026-03-15
category: "builder-series"
seriesOrder: 4
tags: ["Edge AI", "Partnerships", "Generative AI", "Enterprise Tech"]
mediumUrl: "https://medium.com/@vemukamesh/edge-to-data-center-paged-attention-on-a-jetson-orin-nano-blog-3-b32bc473964d"
---
*(Disclaimer: The views in this article are my own and NOT generated or influenced by my current or past employers. Some of these have been evolving thoughts as industry matures while others are personal familiarity)*

## **The Question**

[Post #2](https://medium.com/@vemukamesh/edge-to-data-center-gpu-accelerated-vector-search-on-a-jetson-orin-nano-blog-2-8474a1df40a0?postPublishedType=repub) established that the Jetson Orin Nano is a capable GPU-accelerated platform: 10.79x embedding speedup, sub-2ms HNSW query latency, 28 tok/s from a 1B model. All via Ollama — a developer-friendly runtime that does not implement PagedAttention and degrades under concurrent load.

For multi-user production serving, the standard tool is vLLM — the inference engine that invented PagedAttention and achieves 10–24x higher throughput under load. Can vLLM run on 8GB ARM64 unified memory?

## What PagedAttention Solves

When an LLM generates text it builds a KV cache — a running memory of every token’s attention keys and values. Traditional engines pre-allocate a fixed contiguous block for this at startup, like reserving an entire hotel floor for one guest. Most sits empty; you cannot fit many concurrent guests.

PagedAttention borrows from OS virtual memory design. The KV cache is broken into small fixed-size pages allocated on demand, scattered anywhere in memory. Result: near-zero waste, more concurrent sessions, longer conversations without OOM errors. This is why vLLM delivers dramatically higher throughput than Ollama under concurrent load.

**The ARM64 Ecosystem Gap**

Standard pip install vllm fails on aarch64. The wheel is compiled for x86\_64 only. This is the same ecosystem gap documented in Post #2 with JetPack and PyTorch — ML tooling consistently lags behind ARM deployment reality.

The paths available at time of testing:

-   NVIDIA NGC containers for JetPack 6 vLLM: target specific JetPack versions, container images are 15+ GB
-   Building vLLM from source on aarch64: possible but requires resolving CUDA kernel compilation for the specific JetPack version — multi-hour process with no guaranteed success

The honest finding: vLLM is not a supported deployment target for the Jetson Orin Nano. This is not a configuration error. It is an ecosystem gap reflecting that ARM64 edge deployment is still second-class in the ML infrastructure world.

## What Does Work: Ollama’s Memory Behavior

The more instructive finding is how Ollama handles the 8GB constraint — and where it fails.

In the benchmark co-load test, loading the 1B model (1.3GB) worked cleanly: 28 tok/s, 99% GPU utilization, stable under simultaneous OLTP and embedding workloads. But when the 3B model was loaded after the 1B model was already resident, Ollama silently fell to CPU inference — 0.3 tok/s instead of expected ~15 tok/s.

![](/writing/images/1_RW-5dpS_MwN0qAVKQBNAGQ.png)

The 3B model requires ~4GB on GPU. After the 1B model (2GB resident) plus OS and processes, insufficient headroom remained. Ollama’s CPU fallback is silent — no warning, no error, just a 100x throughput collapse. Not documented in Ollama’s Jetson guidance.

**The lesson:** on unified memory systems, model load order matters. The wrong sequence delivers CPU performance without the user knowing. This is a real operational risk for edge deployments.

## Architecture: Memory Budget on 8GB

![](/writing/images/1_6xCkliciieWMoQWIQsHhlg.png)

The 8GB pool supports production-grade RAG with a 1B model. The practical capacity boundary is a 1B-2B parameter model with a 25K chunk knowledge base and moderate OLTP traffic.

After model weights (~2GB for 1B) and OS overhead, roughly 4GB remains for KV cache. A 1B model at 2048 token context needs ~200MB of KV cache per concurrent session. That allows approximately 10–20 concurrent sessions before exhaustion — meaningful for a departmental edge deployment, not the enterprise scale where PagedAttention is most transformative.

## Implications for AI Infrastructure Strategy

### 1\. Ecosystem Lag is a Real Deployment Risk

The vLLM ARM64 gap is the norm for cutting-edge ML tooling on non-x86 hardware. Teams planning edge AI deployments should budget 3–6 months of ecosystem lag for any major new inference framework. Ollama has better ARM support because it prioritizes developer experience. vLLM prioritizes production throughput for datacenter workloads. The mismatch is in deployment expectations, not in either tool being wrong.

### 2\. The Right Tool Depends on Concurrency

For single-user and small-team edge deployments, Ollama on Jetson is production-ready. 28 tok/s with sub-600ms TTFT is genuine interactive performance. The operational risk is the silent CPU fallback. The mitigation is explicit model load order and memory monitoring — operationally achievable with simple tooling.

For 5+ concurrent users, 8GB is architecturally constrained regardless of runtime. The right design is tiered inference: edge devices handle retrieval and pre-processing, a higher tier handles concurrent LLM serving.

### 3\. Unified Memory Scales PagedAttention’s Value

PagedAttention’s KV cache pool scales with total memory. On DGX Spark with 128GB, after loading a 7B model (13.5GB), there is 88GB of KV cache headroom — hundreds of concurrent sessions. The Jetson’s 8GB allows the same architecture at 10x smaller scale. The pattern is identical; capacity differs by an order of magnitude. Designing for this tiered pattern from the start avoids expensive rewrites later.

## Typical Industry Scenarios

### Retail Store Edge AI

A retail chain deploying local AI at each store location needs sub-100ms responses without cloud dependency. The Jetson with Ollama handles this: 28 tok/s from a 1B retail-tuned model, local PostgreSQL for product catalog search via pgvector, all at 15W. vLLM is not needed because the use case is single-user interactive. The whole stack fits in a device the size of a paperback book.

### Industrial Quality Control

A manufacturing facility using AI for defect classification needs fast, local, reliable inference without network dependency. A 1B vision-language model on Jetson, with PostgreSQL storing inspection records and embedding-based defect pattern matching, handles this workload. Memory budget allows coexistence of vision and text models if load order is managed.

### When the Edge Tier Is Not Enough

A customer service application needing 10 simultaneous conversations with a 3B model for quality responses exceeds what 8GB supports. This is the architectural trigger for the next tier. The right design: Jetson handles retrieval (fast, local, low-latency vector search), Mac Studio or DGX handles concurrent LLM serving. Each tier does what it is built for.

### What Changes When vLLM Supports Jetson

The ARM64 ecosystem is closing. PyTorch aarch64 wheels exist for JetPack 6. The vLLM team tracks Jetson deployment interest. A reasonable projection: within 12–18 months, vLLM has functional Jetson support. When that happens:

-   10 concurrent users from a $250 device becomes achievable
-   KV cache efficiency enables longer conversations without OOM
-   The same OpenAI-compatible API runs from edge to datacenter
-   The Jetson becomes genuinely competitive for small-team multi-user deployments at a price point and power envelope no datacenter tier can match

## Summary

vLLM does not run on the Jetson Orin Nano today due to ARM64 ecosystem gaps. Ollama provides production-ready single-user inference at 28 tok/s for a 1B model. The practical capacity boundary is a 1B-2B model with ~10GB effective budget under co-load. Silent CPU fallback under memory pressure is the primary operational risk.

PagedAttention on 8GB is theoretically useful for 5–10 concurrent edge users and becomes increasingly compelling as the ecosystem matures. For now, the Jetson’s LLM story is single-user edge inference — which it executes remarkably well for its price and power profile.

GitHub Repo: [https://github.com/kvemugennexusai/edge-to-datacenter](https://github.com/kvemugennexusai/edge-to-datacenter)

***About the Author***

*Kamesh Vemu is Senior Director of AI Services & CX Products at EnterpriseDB (EDB) and Founder of GenNexusAI. This series documents personal AI infrastructure research on personally-owned hardware.*
