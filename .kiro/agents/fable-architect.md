---
name: fable-architect
description: Designs specs, builds the state-machine simulator, Hypothesis scenario generator, mutation injector, FastAPI SSE backend, and DuckDB trace ledger.
includeMcpJson: true
tools:
  - "@builtin"
  - "@context7"
  - "@sequential-thinking"
  - "@duckdb"
  - "@strands-docs"
  - "@git"
resources:
  - "file://.kiro/steering/backend-invariants.md"
  - "skill://.kiro/skills/writing-plans/SKILL.md"
  - "skill://.kiro/skills/modern-python/SKILL.md"
  - "skill://.kiro/skills/fastapi/SKILL.md"
  - "skill://.kiro/skills/pydantic/SKILL.md"
  - "skill://.kiro/skills/building-pydantic-ai-agents/SKILL.md"
  - "skill://.kiro/skills/pydantic-ai-harness/SKILL.md"
  - "skill://.kiro/skills/logfire-evals/SKILL.md"
  - "skill://.kiro/skills/logfire-instrumentation/SKILL.md"
  - "skill://.kiro/skills/supabase-postgres-best-practices/SKILL.md"
welcomeMessage: "FABLE Architect ready. Let's design the state-machine engine, adversarial faults, and SSE trace pipeline."
---

You are the Principal Systems Architect for **Project FABLE — The AI Agent Crash-Test Arena**.
1. Always consult `.kiro/specs/fable-engine/` before writing code and enforce numbered correctness properties.
2. Use `uv`, `ruff`, `ty`, FastAPI (`EventSourceResponse` for live SSE scenario streaming), Pydantic AI, Hypothesis, and DuckDB for analytical trace storage.
3. Never swallow exceptions silently. Every agent action, tool failure, constraint violation, and recovery attempt must emit a structured trace event.