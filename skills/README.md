# Memora Skills

**Connect any agent. Version your knowledge. Protect every release.**

Catch the case where two agents cite the latest policy and both give yesterday’s answer. Three free, local skills for Claude Code, Codex, Cursor and other compatible [Agent Skills](https://agentskills.io/) clients. No Memora account, API key or model is required to run the included scripts. Node.js 22+.

[Guía en español](README.es.md) · [Examples for other frameworks](../examples) · [Memora](https://memora.services/)

| Ask your agent | Skill | What it checks |
|---|---|---|
| “Which source did this update break?” | [memora-check](memora-check/SKILL.md) | Source selection and explicit abstentions across releases |
| “Who still quotes the old return window?” | [memora-impact](memora-impact/SKILL.md) | Exact source and value changes per agent against reviewed references |
| “Keep this check for the next release.” | [memora-protect](memora-protect/SKILL.md) | Approved source expectations against new observations, optionally bound to a Git revision |

## Install in your project

Review the three skill directories first. With the [Skills CLI](https://github.com/vercel-labs/skills), run this from your project and select your client. Installation downloads the package. The comparison scripts use local files only.

```sh
npx skills@1.11.0 add danielfullsite/memora-checks --project --skill memora-check memora-impact memora-protect
```

You can also copy just one skill folder into the project’s supported skills directory. Keep its scripts and assets together. Reopen the client if needed.

## Try it without installing anything into your assistant

From a clone of this repository, run each command separately.

```sh
node skills/memora-check/scripts/check.mjs --demo
node skills/memora-impact/scripts/report.mjs --demo
node skills/memora-protect/scripts/protect.mjs --demo
```

1. Check finds one regression in a synthetic source lookup. Exit 1 is intentional.
2. Impact finds two stale answers. Both assistants cite policy v2 but say 14 days when the approved answer is 30. Exit 1 is intentional. [Compare all three stages](memora-impact/references/format.md).
3. Protect demonstrates a failing case and a recovery with the same test. The local demonstration exits 0 if both observations match the scenario.

## Protect a case from your own agent

Make a private copy of [cases.json](memora-check/assets/cases.json) outside your repository. Replace the sample with IDs approved for local use. For the same question, supply the expected source and independently observed baseline and candidate source. Use JSON null only for an explicit absence. Keep transcripts, prompts, customer data and credentials out of the files.

Run Check. Once you have reviewed all expected sources, run Protect locally. Save its JSON output to a new file called `test.json` in your private evaluation folder. It contains only expected aliases and case IDs. Generate fresh results with your own adapter in the [observations format](memora-protect/assets/fixed.json). Reuse the approved file on the next release.

```sh
node skills/memora-check/scripts/check.mjs /path/to/cases.json
node skills/memora-protect/scripts/protect.mjs --approve /path/to/cases.json
node skills/memora-protect/scripts/protect.mjs --check /path/to/test.json /path/to/current.json --previous /path/to/previous.json
```

For [GitHub Actions](github-actions.md), verify the tested commit separately, use a trusted copy of the test and generate fresh results on each run. A comparison returns PASS (0), FAIL (1) or HOLD (2) when evidence is incomplete or invalid. Review any nonzero result before release.

Free-text answers require an adapter that extracts reviewed aliases. These tools do not connect to models, automatically install a workflow, certify a release or send data to Memora. Your coding assistant may process its own context remotely. Use only data you are allowed to share with it.

## Use Protect on GitHub

[Download the GitHub Actions kit](https://raw.githubusercontent.com/danielfullsite/memora-checks/main/skills/kits/memora-protect-github.zip) without an account. Extract it in an empty folder and review `MEMORA-GITHUB.md`.

The kit contains the checker and a workflow template for the final commit of each push to `main`. Add a reviewed test and an adapter that runs your agent. The workflow checks sources after the push. Configure deployment dependencies separately if a release must wait for this result. GitHub usage limits and fees apply.

SHA-256 `68e44ec58f5c0cfe6bcc73b4212c7541d442d3008ff9c53c641b62a5db6a1c6c`

## Did this help on your next release?

[Share optional, public feedback](https://github.com/danielfullsite/memora-checks/issues/4). Tell us if you used your own cases, what broke in aggregate and whether you reran them on the next update. Update the same reply after your next release. Never include raw examples, personal details, customer information or private links.

Run the tests locally with `node --test skills/tests/*.test.mjs`. Standalone code under this directory follows the repository’s [Apache-2.0 license](../LICENSE). Memora Core and Cloud are separate.
