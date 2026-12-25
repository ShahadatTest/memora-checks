# Security policy

## Supported versions

The latest minor release of `memora-checks` on PyPI and npm receives fixes. Older versions do not.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Use GitHub's private reporting: **Security → Report a vulnerability** on this repository, or email **Daniel@fullsite.mx** with "memora-checks security" in the subject.

You will get an acknowledgement within 3 business days and a status update within 10. If the report is confirmed we fix it, publish a release and credit you in the release notes unless you prefer otherwise.

## Scope

- The `memora-checks` Python and Node.js packages and their CLIs
- The Claude Code plugin in `plugins/`
- The examples and skills in this repository

The hosted services at memora.services are out of scope here; report those to the same email.

## What the CLI does and does not do

The local file comparison reads the JSON files you pass it and writes to stdout and stderr. It makes no network requests. Releases 0.1.9 and later do not transmit usage data even when `MEMORA_TELEMETRY_URL` is set; see the "CLI privacy" section of the README.

`memora-checks init` and `memora-checks run` are different: they run your own code. They load the search function you chose, with your project's settings, and ask it your questions, so that code can use the network and paid models as it does in your app. For TypeScript without tsx, npm downloads it. Nothing is sent to Memora.
