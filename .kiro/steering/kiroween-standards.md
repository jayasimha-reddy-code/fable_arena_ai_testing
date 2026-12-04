# Kiroween 2026 Submission Standards
- Keep `.kiro/` tracked at the repository root (never add `.kiro/` to `.gitignore`), and keep `.kiro/specs/fable-engine/` synchronized with implementation changes.
- Maintain an OSI-approved open-source `LICENSE` (MIT) at the repository root.
- Never commit `.env` files, API keys, hardcoded tokens, or transient debug caches (`.playwright-mcp/`, `.impeccable/hook.cache.json`, `data/*.duckdb`).
- All benchmark numbers cited in `README.md` or Devpost docs must come directly from real DuckDB query outputs in this repository.