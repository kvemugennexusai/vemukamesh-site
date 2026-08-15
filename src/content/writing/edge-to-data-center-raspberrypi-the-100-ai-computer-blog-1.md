---
title: "Edge to Data Center: Raspberry Pi The $100 AI Computer (Blog #1)"
description: "What a Raspberry Pi 5 Actually Delivers on PostgreSQL and Vector Search"
pubDate: 2026-03-22
category: "builder-series"
seriesOrder: 2
tags: ["Edge AI", "Generative AI", "Enterprise Tech"]
mediumUrl: "https://medium.com/@vemukamesh/edge-to-data-center-raspberrypi-the-100-ai-computer-blog-1-74233ebc66c9"
---
*A product strategist’s case for understanding AI infrastructure*

*(Disclaimer: The views in this article are my own and NOT generated or influenced by my current or past employers. Some of these have been evolving thoughts as industry matures while others are personal familiarity)*

## Why Start With the Cheapest Hardware?

Every benchmark series needs a baseline, a point of reference that makes the numbers on more expensive hardware meaningful. The Raspberry Pi 5 is that baseline for this series.

The RaspberryPi 5 is also the most widely deployed single-board computer in the world, and increasingly the platform of choice for edge AI deployments where power consumption, cost, and physical footprint matter more than raw performance. Industrial IoT controllers, retail edge kiosks, healthcare monitoring devices, and air-gapped document systems all run on hardware at this tier.

The question is not if the Pi can compete with a DGX Spark or MacStudio. It cannot. The question is the boundaries so that architects can make informed decisions about which workloads belong at the edge versus which require a more capable tier.

## Architecture

![](/writing/images/1_keyZXXfpO0HsEYTwgMdM6A.png)

![Platform Snapshot](/writing/images/1_qBaTmNVWSAxQXFITyCkVFQ.png)
*Platform Snapshot*

## Benchmark Results:

### OLTP: 2,185 TPS , Stronger Than Expected

![](/writing/images/1_VFuNx78GpBbtMHmxIUi-bg.png)

The Pi 5’s Cortex-A76 cores are fast for single-threaded work. The OLTP benchmark runs concurrent read-update pairs against a 10,000 row table — the kind of transactional workload a point-of-sale system, IoT event logger, or lightweight API backend would generate.

**The headline:** 2,185 TPS at concurrency=20 with sub-9ms median latency. For context the Mac Studio M4 Max peaks at 3,912 TPS — the Pi delivers 56% of that throughput at 5% of the power draw and 2.5% of the cost. The performance-per-watt ratio is the Pi’s strongest argument.

**Still scaling at 20:** Unlike the Jetson which saturated at concurrency=10, the Pi continues scaling through concurrency=20. PostgreSQL 17’s improved connection handling and the Cortex-A76’s out-of-order execution both contribute.

### OLAP: Fast on Simple Queries, slow Complex Ones

![](/writing/images/1_xbo35sFBtljmZmt2zniA_g.png)

The OLAP benchmark runs five analytical query types on 100,000 rows — one-tenth the data volume used on the other platforms to keep Q5 tractable.

**The Q2 surprise:** 6ms on the Pi vs 87ms on Mac Studio on the same query type. The 90-day date filter with an index hits the Pi’s buffer cache perfectly on a 100K row dataset. This is not a Pi advantage — it is a dataset size advantage. At 1M rows the Pi would be slower.

*Q5 at 530 seconds on 100K rows is the Pi’s definitive ceiling. Extrapolated to 1M rows this query would take approximately 14 hours. We terminated the 1M row run after 21 minutes. The correlated subquery’s O(n²) algorithm scales with the square of row count. On Pi, with limited memory bandwidth and no query parallelism beyond 4 cores, this query is not viable at production data volumes.*

### Vector Search: The Most Important Finding in the Series

![](/writing/images/1_yn_ANGeWI_QZC3xLlWaCfA.png)

This is where the Pi surprises most. CPU-only embedding is slow. But once the HNSW index is built, query latency is effectively independent of hardware tier.

**Embedding throughput:** 90 chunks/sec CPU-only. This is the honest ceiling without GPU acceleration. For comparison — Jetson GPU delivers 646 chunks/sec (7x), Mac Studio CPU delivers 2,147 chunks/sec (24x), DGX Spark GPU delivers 5,907 chunks/sec (66x). The Pi is not competitive for embedding workloads at scale. It is perfectly adequate for pre-computing embeddings offline and serving retrieval queries online.

### **Cross-Tier Embedding Comparison**

![](/writing/images/1_R461mtn53T_WJLuu3Dt3cw.png)

## What the Pi Cannot Do

Honest limitations are as valuable as benchmark results for infrastructure planning:

### 1\. Local LLM Inference

There is no practical LLM inference on the Raspberry Pi 5. A 1B parameter model in 4-bit quantization requires ~1GB of RAM and runs at approximately 2–3 tokens per second on the Cortex-A76 CPU. At that speed a 100-token response takes 30–50 seconds. This is not interactive performance — it is unusable for any real-time application.

The Pi has no CUDA, no Metal, no NPU accessible to mainstream ML frameworks. It is a CPU-only inference platform, and CPU-only inference at 1B parameters is the floor of viability. The Pi sits below that floor.

### 2\. GPU-Accelerated Embedding

90 chunks/sec is the ceiling for embedding on the Pi. For applications that need to embed large document corpora in near-real-time — ingesting news feeds, processing customer communications, indexing live operational data — 90 chunks/sec is too slow. A 100,000 chunk knowledge base takes approximately 18 minutes to embed from scratch. For initial setup this is acceptable. For continuous real-time ingestion it is not.

The mitigation: pre-compute embeddings on a more capable tier (Mac Studio, cloud GPU) and serve retrieval-only from the Pi. The HNSW index is read-optimized — once built, the Pi serves it at 2ms regardless of how it was created.

### 3\. Analytical Workloads at Production Data Volumes

Q5 — the correlated subquery — took 530 seconds on 100K rows and was terminated after 21 minutes on 1M rows. Any analytical query with O(n²) or worse complexity is not viable on the Pi at enterprise data volumes. The Pi has no query parallelism beyond 4 cores, limited memory bandwidth compared to server platforms, and no columnar storage optimizations.

The Pi is an OLTP platform at the edge — small, fast transactions against a bounded working set. It is not an analytical platform.

### 4\. Concurrent AI Workloads

The co-load scenario that worked surprisingly well on the Jetson — OLTP + embedding + inference simultaneously — is not viable on the Pi. With 8GB RAM, a running PostgreSQL instance consuming ~200MB, and sentence-transformers loaded at ~400MB, there is limited headroom for additional workloads. More critically, there is no GPU to offload compute-intensive tasks, so every workload competes for the same 4 CPU cores.

The Pi runs one AI workload well at a time. It is not designed for multi-workload AI serving.

## Strategic Implications

### 1\. The Right Question Is Performance Per Watt, Not Raw Performance

The Pi at 2,185 TPS consumes 5 watts. The DGX Spark at 4,103 TPS consumes 170 watts. The Pi delivers 437 TPS per watt; the DGX delivers 24 TPS per watt. For edge deployments where power is constrained — battery-powered devices, remote installations, buildings without dedicated server power — the Pi’s efficiency is its primary advantage, not its absolute performance.

Enterprise architects optimizing for total cost of ownership at the edge should measure performance per watt, performance per dollar, and performance per cubic centimeter — not raw throughput. On all three of those metrics, the Pi is highly competitive within its workload envelope.

### 2\. Retrieval Is Solved at the Edge

The 2ms HNSW query latency result has a direct implication for RAG architecture design: retrieval does not need to live in the cloud or on a powerful server. A 25,000 chunk knowledge base — enough to cover the complete documentation, policies, and operational guides for most edge deployments — retrieves semantically relevant results in 2ms on a $100 device.

For architects designing offline-capable AI applications, this means the retrieval tier can run at the edge without compromise. The generation tier — the LLM — still requires more capable hardware. But splitting retrieval from generation, and running retrieval locally, is a viable production architecture for a wide range of enterprise use cases.

### 3\. The Pi Earns Its Place in a Tiered Architecture

The most important takeaway from this benchmark is not what the Pi cannot do — it is where it fits. The Pi is the retrieval and lightweight transactional tier at the intelligent edge. It handles sensor data ingestion, local HNSW search against a pre-built knowledge base, and simple operational queries against a bounded dataset. It offloads embedding and generation to higher tiers over the network when connectivity is available, and degrades gracefully to retrieval-only when it is not.

That is a well-defined, valuable role in a production AI architecture. Every tier in this series earns its place by doing its job better than any other tier at its cost and power point. The Pi earns its place at the edge.

## Typical Industry Scenarios

### Healthcare IoT: Patient Monitoring at the Bedside

A hospital bedside monitoring device needs to match incoming patient observations against a local clinical knowledge base — drug interaction warnings, protocol reminders, alert thresholds — without sending patient data to a cloud API. The Pi handles a 10,000 chunk clinical knowledge base with 2ms HNSW retrieval, logs observations to a local PostgreSQL instance at 1,700+ TPS, and syncs to the central EHR system when network is available. No patient data leaves the device for AI processing.

### Retail Edge: Offline-Capable Product Intelligence

A retail store’s point-of-sale system needs product recommendations and inventory queries that work during network outages. The Pi runs a local product catalog as a vector index, serves semantic search queries in 2ms, and handles transaction logging at 2,000+ TPS. The embedding index is refreshed nightly from the central catalog server. The customer-facing experience is unaffected by connectivity.

### Industrial IoT: Equipment Log Anomaly Detection

A manufacturing facility embeds equipment sensor logs as vector representations offline, stores them in a local PostgreSQL + pgvector instance on a Pi mounted to the equipment controller, and compares incoming readings against historical patterns in real time. Anomalies trigger local alerts without cloud dependency. The 2ms retrieval latency is fast enough for real-time comparison at typical industrial sensor sampling rates.

### Air-Gapped Document Search

A government or defense installation needs semantic document search across classified technical documentation with zero network dependency. A Pi with a pre-built HNSW index handles up to 25,000 document chunks with 2ms retrieval and sub-10ms end-to-end query latency for a simple retrieval pipeline. No cloud API, no network requirement, no data egress risk.

## What’s Next

Post #2A and #2B moves to the Jetson Orin Nano, the first platform in the series with a real GPU. Post #3A and #3B discuss Mac Studio and Post #4A and #4B discuss Nvidia DGX.

Post #5 will synthesize all four platforms into a single cross-tier comparison, matching workload requirements to hardware tiers across the complete stack from Pi to DGX Spark.

GitHub Repo: [https://github.com/kvemugennexusai/edge-to-datacenter](https://github.com/kvemugennexusai/edge-to-datacenter)

***About the Author***

*Kamesh Vemu is Senior Director of AI Services & CX Products at EnterpriseDB (EDB) and Founder of GenNexusAI. This series documents personal AI infrastructure research on personally-owned hardware.*
