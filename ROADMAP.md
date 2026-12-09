# RCRD audit follow-ups

The item numbers match the audit recommendations. Publish one release after the implementation and validation work is complete.

- [x] **#2 Protect the GitHub repository.** Enable vulnerability alerts and Dependabot security updates. Require pull requests and a passing GitHub Actions `test` check on `main`, and block force pushes and branch deletion. [Protect main ruleset](https://github.com/x-drybk/rcrd/rules/28983732)
- [x] **#3 Expand release checks in CI.** Updater archive validation, install and rollback, and Windows hardening ran successfully using the same shell choices as the required `test` job. The hardening test now states its PowerShell 7 requirement. Confirm the hosted run on the combined pull request.
- [x] **#4 Keep a durable backlog.** Use this checklist for the audit follow-ups. [The previous local TODO is ignored](.gitignore).
- [x] **#5 Reduce maintenance risk.** Extracted Mix selection from `app.js` and listening-history queries from `server.js`. Both modules are included in the release package. The core, CRLF, browser, packaging, and Windows hardening checks passed locally.
- [x] **#6 Close validation gaps for 1.3.46.** Local synthetic validation covered large-library performance, throttling and recovery, near-limit history import, keyboard navigation, and Chromium's accessibility tree. The search field and mobile drawer now expose clearer accessible names and controls.
  - The isolated 1.8-million-play import completed in 253 seconds and verified the persisted count. Two of 82 loopback health probes failed during import. This workload used 99% of the expanded ZIP limit and represents one test machine.
  - The 10,000-song fixture loaded in 2.2 seconds with 1.8 seconds of simulated response delay. Search took 64 ms, and a throttled refresh preserved the displayed library and recovered on manual retry.
  - A 135-second active browser session made 45 playback polls with no page errors. Sampled browser JavaScript heap was 10.44 MiB at the start and 6.46 MiB at the end.
  - The exact `RCRD-1.3.46.zip` candidate passed a disposable update from the published 1.3.45 package. The updated server started and served the Mix script, the archive matched the 32-file share manifest, and synthetic `.env`, account data, and the 1.3.45 rollback backup were preserved.
  - Live Spotify and Discogs authorization and account switching were deferred because designated accounts were unavailable. The spoken screen-reader pass was also deferred for 1.3.46.
- [x] **#1 Prepare and verify the combined release.** The versioned source passed both 494-test suites, all 10 browser checks, and the launcher, history parser, package, updater, and Windows hardening checks locally. Publication follows the required GitHub CI check on the protected branch. [Release 1.3.46](https://github.com/x-drybk/rcrd/releases/tag/v1.3.46)
