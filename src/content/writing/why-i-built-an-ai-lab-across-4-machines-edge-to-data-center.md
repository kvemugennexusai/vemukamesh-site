---
title: "Why I Built an AI Lab Across 4 Machines — Edge to Data Center"
description: "Four platforms, one Postgres stack, and why validated commodity hardware beats purpose-built AI appliances in the enterprise."
pubDate: 2026-03-12
category: "builder-series"
seriesOrder: 1
tags: ["Edge AI", "Generative AI", "GTM Strategy", "Enterprise Tech"]
mediumUrl: "https://medium.com/@vemukamesh/why-i-built-an-ai-lab-across-4-machines-edge-to-data-center-680c88196fa2"
---
## Edge to Data Center: **Why I Built an AI Lab Across 4 Machines (Blog #0)**

*(Disclaimer: The views in this article are my own and NOT generated or influenced by my current or past employers. Some of these have been evolving thoughts as industry matures while others are personal familiarity)*

![](/writing/images/1_GrHMiUiPrTD4TUv8l-nLEA.png)

**Background**

Most enterprise AI conversations I sit in start in the same place. A team deployed a prototype on a managed cloud GPU instance, it worked beautifully in the demo, and now they are trying to understand why it costs four times what was projected, responds with latency the application cannot absorb, or fails in ways that only appear under real concurrent load. The architecture decisions that were invisible in development have become the most expensive line items in the budget.

I have spent the last several years building AI-native products in enterprise environments — agentic copilots, vector search pipelines, customer intelligence platforms. One thing I have observed consistently: in enterprise contexts, the platform question is almost never about the most powerful hardware. It is about the most validated hardware. Banks, healthcare systems, and defense contractors do not buy the fastest available compute but, compute that has been certified, maintained, and supported by a vendor with a contractual obligation to keep it running. The infrastructure decision is driven by procurement frameworks, security certification requirements, and operational reality.

This is precisely why commodity hardware keeps winning over special-purpose silicon in enterprise AI deployments, just as it did in the database wars a generation ago. PostgreSQL did not displace Oracle and DB2 because it had superior benchmark numbers on specialized hardware. It displaced them because it ran on standard infrastructure that every enterprise already knew how to operate, secure, and scale. The same dynamic is now playing out in AI: the inference stack that runs on a commodity ARM device, a developer workstation, and a standard GPU server, with the same software, the same operational model, and the same database layer, will beat the purpose-built AI appliance in enterprise adoption, almost every time.

With that background, I picked up 4 platforms to evaluate for building AI Applications. **A Raspberry Pi 5, a Jetson Orin Nano, a Mac Studio M3 Ultra,** and an **NVIDIA DGX Spark**. All are available today, off the shelf, without a procurement cycle or a vendor negotiation. The goal is to identify across the four compute tiers that a realistic enterprise AI deployment might actually use, what does each tier reveal about AI system design that the others conceal.

**Why Postgres Is the Constant**

I made one deliberate design choice for this experiment: PostgreSQL with pgvector is the data layer on every platform, from the Pi to the DGX Spark. The goal is to use the same database system across all four compute tiers to understand where that decision holds and where it breaks.

PostgreSQL is already running in the majority of enterprise environments. When you add pgvector, you get vector search and nearest-neighbor retrieval without introducing a new operational dependency, a new security surface, or a new on-call rotation. Across enterprise environments, Postgres has become the default relational layer — not because it wins every benchmark, but because it is already there. The question this series answers is how far that bet holds — from a $100 edge device to a $4,700 desktop supercomputer.

The role Postgres plays changes meaningfully at each tier. On the Pi, it serves as a lightweight RAG store running CPU-only HNSW queries — constraint forces clarity about what the database actually needs to do. On the Orin Nano, it becomes a real-time event log for GPU inference results, structured records written from TensorRT outputs at the edge. On the Mac Studio, it is the full developer RAG platform: pgvector at 1M+ embedding scale, LangGraph agent memory, ML experiment metadata. On the DGX Spark, it goes under real pressure: pgvector with 10M+ embeddings under concurrent inference load, PgBouncer connection pooling, and a fine-tuning data pipeline where Postgres tables serve as the feature store.

**The Product Strategy Case for Hardware Fluency**

The 2023 and early 2024 conversation in enterprise AI was almost entirely about model capability: which LLM produces better outputs, which embedding model has higher retrieval accuracy, which fine-tuning approach generalizes best. Those questions still matter. But the harder problem has shifted. We have more capable models than most enterprises know what to do with. The real constraint is infrastructure: how do you serve those models reliably, at acceptable cost, with the latency your application requires, in the compute environment your security team will actually approve?

That infrastructure problem is hardware-dependent in ways most practitioners have not fully internalized. A RAG pipeline that runs cleanly on a Mac Studio with 192GB of unified memory may need fundamental re-architecture to run on an edge device with 8GB shared between CPU and GPU. The pgvector HNSW index that returns results in 2 milliseconds under light load behaves very differently under the concurrent query pressure of a real production system. These are not edge cases. They are the failure modes that separate AI prototypes from AI products.

**Data Gravity:** There is also a concept worth naming explicitly: data gravity. Large datasets attract compute toward them rather than the reverse, because moving data is expensive and slow. In enterprise AI, data gravity has a direct architectural implication. If your critical data lives on the edge — in a manufacturing sensor array, in a hospital’s on-premise patient record system, in a financial institution’s air-gapped transaction processing environment — then your inference infrastructure probably belongs near that data, not in a distant cloud region making API calls across a regulated network boundary.

Most enterprise AI architects I encounter design the opposite way: pull data to a centralized cloud inference endpoint, run the model, push results back. This works until it hits the four constraints that cause it to fail in regulated enterprise environments: network latency, data sovereignty regulations, bandwidth cost at scale, and intermittent or restricted connectivity. The edge-to-desktop-supercomputer spectrum this series covers exists because different enterprise environments have different positions on each of those four axes.

**The Four Platforms**

Here is how I think about each machine in this stack — not as hardware specs, but as answers to specific strategic questions.

![Four Platforms](/writing/images/1_5rFHaV2wspnZUa0L6TD3dQ.png)
*Four Platforms*

**The Unified Memory Question**

Three of the four platforms in this series — Jetson Orin Nano, Mac Studio M3 Ultra, and NVIDIA DGX Spark — use unified memory architectures, where CPU and GPU share the same physical memory pool. This architectural choice has different implications depending on which class of database workload is running, and the picture is not uniform across OLTP, OLAP, and vectorized search.

One additional dimension on the DGX Spark specifically: the Blackwell GPU delivers its 1 petaFLOP peak at FP4 precision with sparsity enabled. Measured FP16/BF16 throughput sits around 11–12 TFLOPs — more comparable to a mid-range discrete GPU in raw compute terms. But no mid-range discrete GPU pairs that compute with 128GB of coherent memory. That specific combination of modest compute throughput and large coherent memory defines an interesting and underexplored operating point for database-backed AI workloads, and it is what makes the DGX Spark results in this series worth watching closely.

![](/writing/images/1_lI3ar41lAS_mevMbVA4g1w.png)

**The Stack**

Across the four machines, here is how the primary software stack is layered — and the alternatives I will test alongside each primary choice.

![](/writing/images/1_WPDaYXw3NBaCBhOuzRSl4A.png)

**The Builder Rules**

Some operating principles I am committing to for this series. These are strategic choices, not stylistic ones.

-   **Reproducible or it did not happen.** Every post includes a GitHub repo with working code, a documented environment, and the exact commands to reproduce the result. Benchmarks without reproducibility are marketing.
-   **Data-driven, including the failures.** If pgvector times out at a specific load level, I publish that load level and the error. If vLLM on ARM64 is more limited than the documentation implies, I show the failure mode explicitly.
-   **Architecture diagrams alongside code.** Every post includes a diagram showing how the components connect. System design clarity is the most underproduced artifact in technical writing — and the most useful for people making infrastructure decisions.
-   **Competitive context without advocacy.** Each post notes the alternative stacks I considered or tested alongside the primary choice. Not to declare winners, but because understanding why you chose one path requires knowing what the other paths look like.

**Builder perspective, not product perspective.** I work in the PostgreSQL ecosystem. If a dedicated vector database outperforms pgvector in a specific scenario, I will say so and explain the tradeoffs explicitly.

**Why This Matters Beyond the Lab**

The most expensive AI infrastructure mistakes I have observed share a common structure: an organization makes a compute tier commitment early — typically to a managed cloud service, or to a hardware procurement decision based on a vendor benchmark — and discovers months later that the commitment conflicts with their data governance requirements, their latency budget, or their cost model at scale. Reversing those decisions is slow and expensive.

The decisions that avoid those mistakes are made by people who understand the full spectrum: what constrained edge hardware can and cannot do, where the developer workstation tier breaks down under production conditions, and what a personal AI supercomputer like the DGX Spark genuinely enables versus what still requires cloud or data center infrastructure. That knowledge does not come from reading documentation. It comes from building on the hardware and encountering the failure modes directly.

The DGX Spark specifically represents something that deserves serious strategic attention from anyone thinking about enterprise AI architecture. A device that runs 200B parameter models locally, without cloud connectivity, at the price of a high-end laptop, changes the economics of fine-tuning, the calculus of data sovereignty strategies, and the role of cloud AI in the overall system design. Most product strategy conversations have not yet caught up to what this means.

The next post ships in two weeks. We start with a $99 Raspberry Pi and a Postgres database and find out how far we can push it before something breaks.

[GitHub: https://github.com/kvemugennexusai/edge-to-datacenter](https://github.com/kvemugennexusai/edge-to-datacenter)
