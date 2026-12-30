# sneat-ai

AI skills for [Sneat App](https://sneat.app).

The Sneat App skill helps agents understand the request, choose the right Space and
use [Sneat CLI](https://github.com/sneat-co/sneat-cli) or an authorized Sneat MCP
connection. The selected interface supplies the available operations and enforces
permissions and validation.

## Skills

| Skill | Purpose |
|---|---|
| [`sneat`](skills/sneat/SKILL.md) | Use Sneat App lists, calendars, contacts, birthdays and assets through Sneat CLI or Sneat MCP, in English, Russian or mixed language, as supported by the selected interface. |
| [WB skill set](https://github.com/sneat-dev/wb/tree/main/ai/skills) | Use every public WB command through compact skills, then compose safe code changes and dependency campaigns with minimal duplicate CI. Canonical source lives in `sneat-dev/wb`; this repository only indexes it. |

## Installation (Claude Code)

Add the Sneat AI marketplace once, then install either plugin:

```text
/plugin marketplace add sneat-co/sneat-ai
/plugin install sneat@sneat-ai
/plugin install wb@sneat-ai
```

Claude namespaces the skills as `/sneat:sneat`, `/wb:wb-worktrees`,
`/wb:wb-deps`, and so on. Git-backed versions intentionally follow repository
commits, so users receive updates without duplicated version metadata.

For local development, validate the marketplace and its local `sneat` plugin:

```bash
claude plugin validate .
```

For CLI use, install the `sneat` CLI on PATH and sign in to Sneat App. For MCP
use, connect Sneat App in a client that exposes its MCP tools and grant access
to the Spaces you want to use. The `wb` plugin requires a current
[`wb`](https://github.com/sneat-dev/wb) CLI on PATH.

## Installation (Codex and Agent Skills clients)

Both published skills use the portable Agent Skills `SKILL.md` format. Codex
and other compatible clients can install the canonical source directly:

- Sneat: `sneat-co/sneat-ai`, path `skills/sneat`
- WB: `sneat-dev/wb`, Codex plugin manifest at `.codex-plugin/plugin.json`,
  canonical skills at `ai/skills`

Claude-specific marketplace and plugin manifests are distribution metadata;
they do not contain a second copy of any skill.

## Repository scope rule

This repository is **skills only**. It MUST NOT contain CLI, backend or
frontend code. What lives here:

- `skills/<name>/SKILL.md` and their reference files (prompts, examples,
  schemas rendered for the model);
- plugin/marketplace manifests (`.claude-plugin/`) — distribution metadata;
- small agent-harness scripts strictly needed to install or validate the
  skills (e.g. a `claude plugin validate` helper).

Everything else has a home elsewhere:

| Concern | Repository |
|---|---|
| Sneat.ai backend — Action Protocol (`act_*`), semantic schema, validation, contact resolution | `sneat-co/sneat-ai-backend` (served on `api.sneat.cloud` as `/v0/sneatai/*`) |
| `sneat` CLI (`sneat action …`, `sneat context`, …) | `sneat-co/sneat-cli` |
| Web/mobile UI, the sneat.ai website | `sneat-co/sneat-apps`, `sneat-co/sneat-ai-website` |
| Composition root / wiring | `sneat-co/sneat-go` |

The Sneat App skill reports a gap when the selected interface lacks a capability.

## Design notes

- Skills follow the same layout as [SpecStudio skills](https://github.com/specscore/specstudio-skills):
  `skills/<name>/SKILL.md` with YAML frontmatter (`name`, `description`).
- Keep `skills/sneat` identical to the CLI's bundled `ai/skills/sneat`.
  Follow the installed CLI command help or the tools exposed by the active MCP
  connection for operation details.
