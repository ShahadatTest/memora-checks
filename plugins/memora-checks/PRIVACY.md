# Privacy policy of the Memora Checks plugin for Claude

Effective December 24, 2026.

This policy covers the Memora Checks plugin for Claude and version 0.1.8 of the memora-checks Python package that it refers to. The website memora.services and its online tools have [their own privacy page](https://memora.services/privacy).

## What the plugin is

The plugin holds written instructions for Claude. It has no program, server or account. Memora does not receive or store your project's files, your questions or your results.

Anthropic shows publishers in its directory usage figures for their plugins, such as installs, active accounts, versions and how often each skill is used.

## What it has Claude read and write

- When you ask for a retrieval check, Claude reads the parts of your project that it needs: your search code, your documents and, if you point to them, tests, support tickets or logs. Those files may contain personal data. The instructions ask Claude to leave names and other personal details out of the questions it writes.
- Claude writes files in your project: a script, a list of questions, a workflow and, if you ask for a comparison, converted copies of your result files. They stay there until you delete them.
- What you share with Claude is handled under your own agreement with Anthropic, not by Memora.

## What happens when you run the check

You run the script and memora-checks yourself, or GitHub runs them in your repository after you commit the workflow.

- The script calls your own search function. That function may send your questions to services that you already use, such as an embedding provider or a hosted index.
- memora-checks 0.1.8 compares two files where it runs and makes no network calls. Its code includes an optional usage metric that is switched off in this version and that no setting can switch on.
- The workflow's log, its summary and the files it keeps contain your questions and source names. They stay in your GitHub account for as long as your settings keep them. In a public repository, anyone can read them.

## Children

The plugin is a tool for software developers. It is not intended for people under 18.

## Changes and contact

Changes to this policy appear in the history of this file. For questions, [open an issue](https://github.com/danielfullsite/memora-checks/issues). Issues are public, so please leave out personal data.
