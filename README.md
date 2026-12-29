# EvidenceForge

Evidence-grounded change-impact review. Supply file summaries and dependency edges. Deterministic reverse reachability produces required tests and a changed-to-test proof path. A model explains relevance; its structured proposals are accepted only if the file IDs and ordered evidence path match that computed proof. The model cannot remove required tests, execute tests, fetch repositories or run a shell.

## Run

Requires Node22+, no packages. Run `node server.mjs`, then open `http://127.0.0.1:8787`. `node --test test.mjs` runs core/transport/real-local-HTTP tests. The app displays an honest unconfigured state unless both server environment variables `NEBIUS_API_KEY` and `NEBIUS_MODEL` are set. No key should be pasted into browser code or committed. `.env.example` is documentation; the server does not automatically load a .env file. Set variables in the process environment yourself.

Choose a currently available text model in your own Nebius catalog that supports the ordinary chat-completions fields used here. No default model is assumed available. Live inference has not been run. The adapter calls `https://api.tokenfactory.nebius.com/v1/chat/completions` directly using bearer authentication, not a third-party router. The current official quickstart confirms that endpoint. JSON is requested in the prompt and always parsed/checked locally; no unverified structured-output capability is assumed.

## Boundaries

- At most60files,180dependency edges,24,000prompt characters and1,024 output tokens per request; one active request and10reviews per server process. Actual price depends on the selected model. These are workload limits, not a guaranteed currency spending cap.
- Twenty-five-second request timeout; only one retry after an explicit429, respecting Retry-After up to10seconds. Uncertain network failures are not retried because inference may already be billable. Rejected/truncated output still may incur provider charges.
- A model response is limited to65,536characters. Truncated/non-JSON content is rejected. Invented IDs, unrelated tests, invalid paths and duplicate recommendations are rejected without silently dropping required tests.
- Summaries are untrusted data; prompts state that. The structural verifier checks references and graph reachability, not truth, completeness of dependencies or correctness of model prose. A malicious summary may still influence prose. No AI safety guarantee is claimed.
- Only authorized manifest data should be submitted. A configured review sends summaries to Nebius. No code is fetched or executed. No manifests are persisted by this server. Downloaded reviews include the input; inspect before sharing.
- The server is loopback-only with a same-origin POST guard. Public hosting requires an authenticated, per-user quota design rather than exposing the credit-consuming endpoint. Browser interaction and mobile QA remain pending.

## Manifest semantics

Files have an ID such asF1, path, kind (`source` or `test`) and summary. Each edge `[F2,F1]` meansF2depends onF1. Changed IDs seed a breadth-first reverse traversal. Cycles terminate because each file is visited once. Every reachable test remains required. The first shortest path encountered is the canonical evidence path. Model explanations must cite that exact path; other equally valid paths may be rejected by this deliberate simplifying rule.

## Validation and provenance

All code and the sample manifest were authored on29December2026. No third-party runtime dependencies are included. The tests use injected provider responses; they do not prove live model access or provider behavior. Real local HTTP tests verify unconfigured mode, same-origin controls and the ten-review workload cap.

Official reference: https://docs.tokenfactory.nebius.com/quickstart . Before live inference, verify your model's current availability, fields and pricing in the authenticated catalog. No account, credits, live model call or deployed public service is claimed.

## Command-line evidence

`node cli.mjs` runs the bundled example entirely offline. `node cli.mjs --input examples/manifest.json --out review.json` computes deterministic dependency impact and writes a new evidence file. Existing output files are protected. Input JSON is limited to24,000bytes. Neither command creates a provider client, even if credentials are already configured.

Only `node cli.mjs --input examples/manifest.json --live` opts into direct Nebius inference. It requires both NEBIUS_API_KEY and NEBIUS_MODEL and may consume paid credits. It sends the supplied manifest to Nebius; use authorized data only. Help and offline mode never infer. Evidence is marked offline versus nebius-live; generated recommendations are checked by the same core verifier as the HTTP app. The CLI never executes tests.

`npm test` runs both test.mjs and cli.test.mjs. `PUBLICATION.json` is the explicit source publication allowlist. It excludes secrets, .env files, logs, generated review exports, research copies, caches and dependencies. The original code is licensed under MIT; see LICENSE.

## Local browser analysis

Analyze impact locally calls only the loopback server's `/api/analyze` route. It works without a provider key, displays required tests and the computed changed-to-test paths, consumes no inference quota, and makes no model request even when a key is configured. Its export is explicitly marked `mode: offline` and named evidenceforge-offline-impact.json. Review with Nebius is a separate configured live action. Both actions validate the same manifest. Input edits invalidate exports; a response arriving after an edit is discarded rather than exported as current evidence. Local analysis alone does not establish or claim any hosted model integration.
