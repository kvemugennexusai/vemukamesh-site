---
title: "Edge to Data Center: Cross Platform Comparison (Blog #5)"
description: "What Four AI Platforms Taught Me About Enterprise Infrastructure Strategy"
pubDate: 2026-03-22
category: "builder-series"
seriesOrder: 8
tags: ["Edge AI", "Cloud GTM", "Partnerships", "Generative AI"]
mediumUrl: "https://medium.com/@vemukamesh/edge-to-data-center-cross-platform-comparison-blog-5-650ec729f009"
---
## What Four AI Platforms Taught Me About Enterprise Infrastructure Strategy

*A product strategist’s case for understanding AI infrastructure*

*(Disclaimer: The views in this article are my own and NOT generated or influenced by my current or past employers. Some of these have been evolving thoughts as industry matures while others are personal familiarity)*

## What This Series Was Actually About

When I started this series, I framed it as a benchmark project. Four platforms. The same stack on each across 3 common workloads OLTP, OLAP and Vectors. and the questions I was looking to answer were strategic:

-   When does it make sense to run AI infrastructure on-premises versus in the cloud?
-   What does ‘edge AI’ actually mean when you put real workloads on real hardware?
-   Where does PostgreSQL, the database most enterprises already run, fit in an AI stack, and where does it break?
-   How do you match the right hardware tier to a specific enterprise use case without over-engineering or under-specifying?

Eight posts and four platforms later, I have answers to most of these questions, several surprises and a better understanding. This post summarizes the findings.

## The Four Platforms

Each platform in this series represents a distinct architecture and a set of enterprise use cases.

![](/writing/images/1_L6E83RbSCtP5pEWMr8viXA.png)

## The Numbers Complete Cross-Tier Comparison

Every benchmark run in this series used the same workload definitions, the same dataset sizes (where comparable), and the same PostgreSQL + pgvector stack. Here is the complete picture:

![](/writing/images/1_8fLCX-r146kjFxSkJjG70g.png)

## Five Things the Data Showed That Surprised Me

### 1\. The Index Wins, Not the Hardware

HNSW query latency on a $100 Raspberry Pi: ~2ms. HNSW query latency on a $4,700 DGX Spark: ~1ms. The difference is within the noise of network round-trip time for most applications.

This is the single most strategically important finding in the series. It means that the retrieval tier of a RAG pipeline does not need to live on expensive hardware. A 25,000 chunk knowledge base, sufficient for most enterprise edge use cases, retrieves with sub-2ms latency on a device that costs $100 and draws 5 watts. Architects who have been colocating retrieval with generation on expensive GPU servers should reconsider that decision.

### 2\. Embedding Throughput Is Where Hardware Tier Actually Matters

If retrieval is roughly hardware-independent (within a tier), embedding is emphatically not. The 66x difference between the Pi (90 chunks/sec CPU) and the DGX Spark (5,907 chunks/sec GPU) is the largest performance gap in the series, larger than the OLTP gap, larger than the LLM inference gap normalized for model size.

The implication: embedding is the workload you size your hardware for. If you need to continuously embed large document volumes, customer communications, operational logs, research feeds, you need GPU-class hardware. If you can pre-compute embeddings and serve retrieval-only at the edge, you can do that on a Pi.

### 3\. Unified Memory Changes the Architecture, Not Just the Performance

All four platforms use unified memory, CPU and GPU share the same physical pool. But the scale difference changes what that means architecturally. At 8GB (Pi, Jetson) unified memory forces careful workload prioritization: you can run PostgreSQL, embeddings, and inference simultaneously, but you are managing a scarce resource. At 128GB (DGX Spark) the constraint disappears. The same architectural pattern, everything in one memory space, produces completely different operational characteristics.

The DGX Spark runs 50 concurrent inference sessions, an active embedding pipeline, and a PostgreSQL OLTP workload simultaneously, while still having 16GB free. It is an architectural statement: at 128GB unified, the AI stack stops being a resource management problem and becomes a capability deployment problem.

### 4\. The Software Ecosystem Lags the Hardware at Both Ends

The Pi and the DGX Spark hit the same ecosystem wall from opposite directions. The Pi is too low-end for mainstream ML framework, no CUDA, no MPS, no NPU accessible to PyTorch. The DGX Spark is too cutting-edge, the GB10’s sm\_121 compute capability was not officially supported by vLLM at the time of this benchmark. Both the cheapest and most expensive platform in the series required ecosystem workarounds that the middle tiers did not.

For enterprise infrastructure planning, this means the safest software ecosystem is not at the bleeding edge or the budget floor, it is in the middle tier that has been shipping long enough for the ecosystem to catch up. The Jetson with JetPack and the Mac Studio with Ollama and llama.cpp had the smoothest software experience of the four platforms.

### 5\. PostgreSQL Holds Across All Four Tiers

The original hypothesis of this series was that PostgreSQL with pgvector could serve as the data layer across the entire compute stack. That hypothesis held. The same schema, the same extension, the same HNSW index type ran on every platform from Pi to DGX Spark without modification.

The caveat: PostgreSQL is an OLTP and retrieval engine, not an analytical engine. Q5, the correlated subquery, took 530 seconds on the Pi at 100K rows, 72 seconds on the Jetson at 1M rows, and 94 seconds on the DGX at 5M rows. The algorithm is O(n²) and PostgreSQL does not parallelize correlated subqueries across cores. For analytical workloads at scale, PostgreSQL needs columnar extensions (pg\_analytics, DuckDB) or a dedicated OLAP tier. The vector and transactional story holds cleanly. The analytical story has limits.

## The Decision Framework, matching Workload to Tier

The most practical output of this series is a decision framework for enterprise AI infrastructure, which platform is right for a specific workload at a specific scale.

![](/writing/images/1_q4xKbBbHjWMg2_11Sa8gew.png)

## The Architecture That Emerges

The most important insight from running all four platforms together is that the question is rarely ‘which one’, it is ‘which combination.’ The natural enterprise AI architecture that emerges from this series has three tiers working together:

![](/writing/images/1_IcHjhqwmqcyo3vmXYeZLLQ.png)

The OpenAI-compatible API layer is what makes this architecture practical. Applications do not need to know which tier is serving them. A developer testing on a Mac Studio, deploying to a DGX Spark, and caching at the edge on a Jetson uses the same application code across all three tiers. The infrastructure tier is an operational decision, not an application architecture decision.

## The PostgreSQL Thesis

PostgreSQL with pgvector serves as the data layer across the entire AI stack, from a $100 edge device to a $4,700 desktop supercomputer.

This matters beyond technical elegance. Enterprise AI adoption is constrained not by model capability but by operational risk. Introducing a new database system into an enterprise environment requires security review, compliance certification, operational training, and procurement cycles. PostgreSQL is already in most enterprises. Adding pgvector to an existing PostgreSQL instance is a configuration change, not a new system. That difference in deployment friction is not incremental, it is often the difference between a project that ships and one that does not.

## The Economics of platforms

One of the most practically useful outputs of this series is a clearer picture of when on-premises AI infrastructure makes economic and operational sense versus cloud alternatives.

![](/writing/images/1_bcKpbn4FYZbBXNYKZ8kzcw.png)

The crossover point between cloud and on-premises has shifted. Two years ago on-premises AI infrastructure made sense primarily for compliance-driven use cases. Today, for any organization running sustained AI workloads, the economics increasingly favor on-premises at the tier that matches the workload, not because cloud is expensive per query, but because consistent workloads at scale accumulate costs faster than most teams anticipate when building business cases.

## What I Got Wrong

**I underestimated the Pi’s OLTP performance.** Going in, I expected the Pi to cap out around 500–600 TPS. It delivered 2,185, more than half the Mac Studio at 5% of the power draw. The Cortex-A76 combined with PostgreSQL 17’s improved planner is genuinely fast for OLTP workloads within a bounded working set.

**I overestimated vLLM’s single-user advantage on the DGX.** vLLM’s 14 tok/s single-user on Mistral 7B versus Ollama’s 27 tok/s on llama3.2 3B looks like a loss for vLLM. But this comparison conflates model size, quantization, and CUDAGraph optimization. With enforce\_eager=True disabled (once sm\_121 is officially supported), single-user vLLM throughput on DGX should reach 80–120 tok/s on Mistral 7B. The concurrent scaling results are what vLLM was designed for and those results are unambiguous.

**The Mac Studio CPU embedding result surprised me.** 2,147 chunks/sec on CPU without MPS, 3.3x faster than the Jetson GPU. Apple’s M4 Max memory bandwidth (~400 GB/s) combined with sentence-transformers’ CPU optimization produces embedding throughput that beats dedicated GPU hardware at the edge tier. This was the most counterintuitive result in the series.

## The One Thing

If there is one thing to take from eight posts of AI infrastructure benchmarking, it is this: The enterprise AI teams that will build the most durable systems are not the ones with the most powerful hardware. They are the ones who understand, at a first-principles level, what each layer of the stack actually does, where each tier earns its cost, and how to compose them into an architecture that works in production rather than just in benchmarks.

GitHub Repo: [https://github.com/kvemugennexusai/edge-to-datacenter](https://github.com/kvemugennexusai/edge-to-datacenter)

***About the Author***

*Kamesh Vemu is Senior Director of AI Services & CX Products at EnterpriseDB (EDB). This series documents personal AI infrastructure research conducted on personally-owned hardware outside his professional role.*

*Read the full series: Post #0 · #1 · #2 · #2b · #3 · #3b · #4 · #4b · #5*
