# NexaMart documentation

Start with the [project README](../README.md). The documents below go deeper.

## Overview (current state)

| Document | What it covers |
|---|---|
| [ARCHITECTURE.md](ARCHITECTURE.md) | System context, backend modules, checkout and vendor-routing flow, data model, authorization |
| [FEATURES.md](FEATURES.md) | Every implemented feature and the rules behind it |
| [LOCAL_DEVELOPMENT.md](LOCAL_DEVELOPMENT.md) | Setup, seed commands, demo accounts, tests and troubleshooting |
| [DEPLOYMENT.md](DEPLOYMENT.md) | The current demo hosting and the target production topology |
| [SECURITY.md](SECURITY.md) | Implemented security controls and open items |
| [ROADMAP.md](ROADMAP.md) | Phases, status and what comes next |
| [PORTFOLIO_DESCRIPTION.md](PORTFOLIO_DESCRIPTION.md) | Short project descriptions for a resume, GitHub and LinkedIn |
| [screenshots/](screenshots/README.md) | Screenshot inventory and what still needs capturing |

## Design and planning records

These were written while planning NexaMart. They describe the target design, so parts are ahead of the code.
The status of each item is tracked in [ROADMAP.md](ROADMAP.md) and in [`openspec/`](../openspec).

| Document | What it covers |
|---|---|
| [PROJECT_AUDIT.md](PROJECT_AUDIT.md) | Audit of the proof of concept before the NexaMart phases began |
| [PROPOSED_ARCHITECTURE.md](PROPOSED_ARCHITECTURE.md) | Target architecture and decision records D1–D12 |
| [API_DESIGN.md](API_DESIGN.md) | Store, vendor and admin API surface |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Native Medusa entities and custom modules, existing and planned |
| [FEATURE_ROADMAP.md](FEATURE_ROADMAP.md) | Gap analysis, phase estimates and exit criteria |
| [SECURITY_REVIEW.md](SECURITY_REVIEW.md) | Phase 0 security review: route-by-route findings and fixes |
| [DEPLOYMENT_PLAN.md](DEPLOYMENT_PLAN.md) | Production deployment plan (target, not yet built) |
| [LOCAL_DEVELOPMENT_PLAN.md](LOCAL_DEVELOPMENT_PLAN.md) | Ports, Docker Compose layout and local infrastructure decisions |
| [MARKETPLACE_BENCHMARK.md](MARKETPLACE_BENCHMARK.md) | Comparison of marketplace platforms and India-specific requirements |
| [SEARCH_SPIKE.md](SEARCH_SPIKE.md) | Decision record for PostgreSQL product search (D11) |
| [RAG_ARCHITECTURE.md](RAG_ARCHITECTURE.md) | Integration boundary for a future RAG chatbot (nothing built yet) |

## Elsewhere in the repository

- [`openspec/`](../openspec/README.md): capability specs, active and archived changes, and the workflow.
- [`DEPLOY-RENDER.md`](../DEPLOY-RENDER.md) and [`render.yaml`](../render.yaml): step-by-step demo deployment of the backend.
- [`demo/DEMO-SCRIPT.md`](../demo/DEMO-SCRIPT.md): a guided walkthrough of the legacy demo fixture with screenshots.
