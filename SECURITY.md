# Security Policy

SimpleArch generates a shell script that users run on a fresh Arch install,
so anything that could put unsafe commands into that script is a security
issue, not a regular bug.

## Reporting a vulnerability

- Preferred: use GitHub's private vulnerability reporting for this repository
  (Security tab -> "Report a vulnerability").
- Otherwise, open a regular issue that says only that you have a security
  report and asks for a private channel. **Do not post a working
  script-injection payload in a public issue.**

## Scope

In scope: script generation (injection via package/service/user input),
the /api/script endpoint, and release/deploy integrity for
snowfox-rubait/simplearch and simplearch.live. A malicious or unsafe command
in catalog content belongs to simplearch-content, but reporting it here is
fine too. Out of scope: vulnerabilities in upstream packages SimpleArch
installs (report those upstream too).
