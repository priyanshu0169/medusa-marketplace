# Marketplace PoC: notes for Claude Code

- Architecture, setup, demo accounts, tests and known limitations: README.md.
- Spec-driven development uses OpenSpec. Project context and artifact rules are in `openspec/config.yaml`.
  Which workflow to use for which kind of change is in `openspec/README.md`. Current behavior is in `openspec/specs/`.
- Use `/opsx:propose` before changing behavior that spans backend and storefront, data models, API shapes,
  checkout/payment/routing/inventory, or auth. Copy, styling and spec-conforming bug fixes don't need a proposal.
- Storefront (Next.js 16) rules, written by `next dev`:

@storefront/AGENTS.md
