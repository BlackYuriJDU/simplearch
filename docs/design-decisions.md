# SimpleArch design decisions

**Status:** living document. **Started:** 2026-12-23.

This file records design proposals brought to the project, the reviewed
verdict on each (accept / partial accept / reject / better alternative), the
rationale, and the trigger that would promote a deferred item. It exists so
decisions are not relitigated from memory and proposals are not mistaken for
commitments.

Rules for this document:

- **Proposals, decisions, and undecided items are labelled as such.** A
  proposal recorded here is not a plan until it appears under Accept or in
  the roadmap with its trigger met.
- **Entries are dated. Append, don't rewrite history.** When a verdict
  changes, add a dated entry saying what changed and why; leave the old
  reasoning visible.
- Cross-cutting schema changes land in this (app) repo first, then content
  in [simplearch-content](https://github.com/snowfox-rubait/simplearch-content)
  uses them — never content-first.

**Architecture in one line:** git is the database, GitHub is the moderation
system, the site is a generated view.

---

## 2026-12-23 — Three external proposal summaries, reviewed

Rubait brought three discussion summaries (from an external AI conversation)
proposing SimpleArch's evolution. Summarised faithfully, then reviewed:

1. **Wikipedia-style contribution system.** Cloudflare Pages + Workers,
   D1 for contributors/submissions/rejections, R2 for media (private
   staging + public bucket, `media.simplearch.live`), Queues for PR
   generation/notifications. GitHub OAuth → automatic PR; Google OAuth →
   contribution email. Rejection database (resources and restricted
   contributors, kept separate), media upload validation/scanning/SVG
   sanitisation, revision history, attribution, reversibility, submission
   dashboard, audit logs, account linking.
2. **Software discovery expansion.** Expand package metadata (identity,
   branding, sources, installation, compatibility, media, evaluation,
   configuration, verification); dedicated page per application
   (`simplearch.live/packages/hyprland`); ricing showcase (default vs
   community appearance, before/after, themes, GIFs, videos, downloadable
   configs); per-package tree in the content repo
   (`packages/<id>/details.json` + `media/`); roadmap ordered
   metadata-first, then pages, then gallery, then configs, then
   alternatives/community, then automated verification.
3. **Three-column wireframe.** Left: hierarchical category navigation.
   Middle: configuration selector with active/archived filters and
   default/recent sorting. Right: persistent details inspector (media
   carousel, about, sources, pros/cons, status, related software).
   Dedicated software pages behind a details icon; global nav
   (guide · about · generate script); contribution backend as in (1).

**Factual correction:** summary 3 describes the contribution backend
(Google/GitHub auth, automatic PRs, rejection checks, R2 staging) as the
*existing* process. It is not; it is proposal (1), none of it built. The
existing process is GitHub issues/PRs against simplearch-content, gated by
the content validator, with merge → dispatch → auto-deploy. Proposals must
not harden into assumed facts.

Context at review time: 42 categories, 137 packages, selector + guide live
at simplearch.live, content split into simplearch-content (2026-12-22),
first external content PR merged 2026-12-22, search presence minimal
(14 impressions, 0 clicks in 28 days). The verdicts below are sized to
that reality; several rejects are "not yet, trigger named" rather than
"never".

### Accept

- **Configuration / information / documentation separation.** Selector
  (configure), package pages (investigate), guide (install) are distinct
  surfaces over one content source, cross-linked rather than merged.
- **Dedicated package pages** at `/packages/<id>/`, reached via a details
  icon on the selector card, generated from data that already exists.
  Verified in the live schema: packages already carry `pros`, `cons`,
  `stabilityScore`, `recommended`, `websiteUrl`, `tags`, and (since
  2026-12-22) `services`/`userServices`/`envVars`. No new content burden
  is required to ship pages; they are the cheapest indexable surface the
  site can gain.
- **Content repo stays canonical.** Selector metadata and any future
  detail data join on the shared package ID; one dynamic page template,
  never hand-built per-package pages.
- **Three-column desktop layout, eventually.** It is the proven
  app-store/package-manager pattern (Flathub, GNOME Software, VS Code
  extensions). Generate Script always accessible; selection preserved
  while navigating categories.
- **Contribution principles** (independent of any backend): unified
  validation, immutable provider contributor IDs, idempotency (no
  duplicate submissions/PRs), private-before-public for uploads,
  resource-rejection and contributor-restriction as separate concepts,
  upstream maintenance distinguished from Arch/AUR package maintenance,
  structured compatibility labels over vague tags, media attribution
  recorded, and extensive media/documentation never mandatory for
  contributors.
- **Generated-script safety and idempotency are first-class.** Open since
  the 2026-12-10 review. The `|| true` masking is gone (#37): steps that
  may fail run through `try_step` (a failure is recorded and the script
  exits non-zero after listing it) or `warn_step` (listed only, for
  steps the user did not select, such as the pacman speed tweak), so the script no longer
  reports success on partial failure. Still owed: dotfiles handling
  needs backup/rollback discipline. This outranks every expansion item
  in this document.

### Partial accept (accepted in reduced or deferred form)

- **Metadata expansion → tiny optional overlay only.** An optional
  per-package `details.json` with a small schema (website, ArchWiki link,
  screenshots, alternatives), rendered when present, absent without
  penalty. Schema lands in the app repo first, content follows. Prefer
  AppStream metainfo conventions over inventing fields.
- **Ricing showcase → link/embed-first, and last.** Screenshots where they
  exist, configs as links to their repos, videos as embeds (see media
  decision). Gallery infrastructure only when media actually arrives.
- **Details inspector → later, reusing page components.** Pages first
  (shareable URLs, SEO, mobile); the inspector becomes a compact preview
  of the same components linking to the full page. Two conditions are
  non-negotiable when it is built: *focus-for-inspection and
  checked-for-install are separate states* (clicking to look must never
  add a package to the script), and a defined mobile collapse
  (drill-down, bottom sheet, or tabs — undecided, see open questions).
- **Contribution form → static first, backend only at volume.** First a
  static form emitting a prefilled GitHub issue (friction reduction, zero
  backend/auth/database). A GitHub-OAuth form with a GitHub App creating
  PRs (contributor as co-author) is promoted only when a trigger fires:
  ~10+ content submissions/month, repeated resubmission of rejected
  resources, or contributors demonstrably lost at the GitHub step. If
  built, D1 holds *only* submission metadata and a rejection cache —
  never content. Note the blast radius that justifies the gate: a GitHub
  App with write access to simplearch-content is write access to what
  ends up in generated `curl | bash` scripts.
- **Rejection system → GitHub-native until volume.** Until the triggers
  above fire, rejection records are closed PRs/issues with a label,
  searchable when a resource is resubmitted. No separate database.

### Reject

- **Google OAuth → contribution email. Permanent.** No diff, no review
  thread, no attribution, attachments in email, manual transcription into
  the catalog, and personal-data liability (Google IDs, emails) for zero
  review value. Identity without a GitHub account buys nothing because
  review happens on GitHub.
- **D1 as content/submission database now; Queues; a moderation dashboard
  duplicating GitHub; account linking.** Git already provides revision
  history, attribution, and reversibility; GitHub already provides
  moderation, discussion, and contributor identity. Parallel systems
  create dual sources of truth (D1 vs git diverge the moment a PR is
  edited in review) and permanent ops: migrations, backups, an email
  provider, two OAuth apps, session/CSRF handling, privacy obligations.
  Queues solve a throughput problem orders of magnitude away.
- **Hand-maintained metadata copied from upstream/AUR/AppStream**
  (license, version, maintenance status, compatibility). Copied data
  rots; a "last verified" date advertises the rot; a wrong compatibility
  label is worse than none because users act on it. Fetch at build time
  or link out — ArchWiki, archlinux.org/packages, and the AUR already
  are the documentation layer. SimpleArch's differentiation is curation
  plus install integration, not documentation volume. Pros/cons and
  stability scores already in the schema stay, but expanding editorial
  evaluation across all packages is not accepted (authorship, disputes,
  staleness).
- **Videos or downloadable configs hosted in git; downloadable configs
  hosted at all.** Configs link to their repositories. Hosted configs are
  executable content users will run, with the same supply-chain review
  burden as generated scripts.
- **Inspector and dedicated pages built simultaneously.** Two detail
  surfaces over one data source drift and double every presentation
  decision. Sequenced instead (pages, then inspector).
- **Archived/recent filters and hierarchical categories before the data
  exists.** No archived flag, no date field, categories are flat (42,
  grouped by phase). These are schema projects smuggled in as UI; revisit
  when the underlying data is real.
- **Metadata-first roadmap order.** Weeks of schema and data entry before
  anything ships or ranks. Inverted in the roadmap below: pages from
  existing data first, metadata accretes where contributors supply it.

### Media decision (2026-12-23, rubait + Muse)

Images/media will outgrow git — that is a matter of time, and R2 is the
right eventual home for approved public media. Sizing: guide screenshots
are ~666 KB today; 137 packages × 2 screenshots × ~300 KB ≈ 82 MB, before
ricing galleries. That is clone pain, binary PR review pain, and pressure
against GitHub's repo-size guidance. R2 offers zero egress fees and a
clean `media.simplearch.live` origin.

**But migration is trigger-based, not now.** Migrate when any of: media in
the content repo exceeds ~50–100 MB, or ~500 images, or clone/PR pain is
measurably real. (Threshold confirmation is an open question below.)
Until the trigger: images live in simplearch-content with size caps and
format guidance (WebP/AVIF preferred), enforced by the content validator.

Design when triggered:

- The content repo keeps only a **media manifest** per package: object
  key, sha256, dimensions, license, attribution, official-vs-community.
  Git remains the source of truth for *what media exists and why*; R2
  holds bytes.
- R2 objects are **content-addressed by hash with immutable keys** and
  long cache lifetimes; a changed image is a new key, never an overwrite,
  so catalog and media cannot version-skew silently.
- Buckets and the media domain are **Terraform-managed**, like the rest
  of the Cloudflare stack.
- A **private staging bucket exists only when an upload form exists**,
  with lifecycle expiry for unreviewed uploads; validation (type
  signature, size, SVG sanitisation — SVG is an XSS vector) happens
  before promotion to the public bucket.
- Orphan cleanup (manifest entries removed ⇒ objects eventually deleted)
  and backup/export of the bucket are designed at migration time, not
  after.
- The selector's critical path must never depend on media availability:
  images are progressive enhancement, the tool works with media down.

**Videos: YouTube/Vimeo embeds only, no self-hosted video files —
rubait's rule, no exceptions by default.** Implementation notes: lazy
facade (thumbnail + click-to-load iframe, no player weight until asked),
`youtube-nocookie` host, no autoplay, plain-link fallback, attribution
and license recorded in the manifest/overlay.

One proposed exception is recorded as **undecided**: very short silent UI
loops (a few seconds — e.g. a window-manager animation) may be better as
animated WebP/WebM on R2 than a YouTube player (heavy iframe, branding, no
seamless loop). Default remains embed-only until rubait decides.

### Better alternative — phased roadmap

Each phase ships and is measurable before the next; promotion is by
evidence, not enthusiasm.

- [x] **Phase 1 — now.** Package pages generated from existing catalog
  data + sitemap entries + structured data; search across the catalog;
  **shareable configuration URLs** (selections encoded in the link — the
  most viral feature a config builder can have, absent from all three
  proposals); optional `details.json` overlay schema.
- [ ] **Token-existence CI check — immediate/next** (promoted out of
  Phase 2, 2026-12-27; see competitor section and decision log): every
  catalog token, including `extraPackages`, verified against the Arch
  sync DBs (including `provides`) and the AUR RPC, scheduled and on
  content PRs. Rationale: prevents the script-breaking dead/mislabelled
  tokens found 2026-12-27 (`mesa-vdpau`, 8 AUR-only tokens labelled
  repo, 4 dead AUR names); competitor standard practice (TuxMate);
  cheap. Implementation is owned by the script-review fix batch, not
  this doc change.
- [ ] **Phase 2 — when package pages get traction** (impressions/clicks
  in Search Console): automated CI verification — link liveness,
  failures become issues; static contribution form → prefilled GitHub
  issue. (AUR/repo package-existence verification was part of this item
  until 2026-12-27, when it was promoted out of the trigger — see
  above; the rest of Phase 2 stays trigger-gated.)
- [ ] **Config-variants pilot** (may precede Phase 3): Hyprland /
  Waybar / Kitty, one curated variant each plus None, manifest +
  validator + script path proven, backup/rollback prerequisite landed;
  package pages display variants. See config-variants section below.
- [ ] **Phase 3 — when desktop usage is proven** (analytics: desktop-
  dominant, long selector sessions): three-column redesign with
  focus/selection separation and defined mobile collapse; inspector
  reusing page components, including the config-variant toggle.
- [ ] **Phase 4 — when volume triggers fire** (see partial accept):
  GitHub-OAuth submission form + GitHub App PR creation; D1 metadata-only.
  R2 media migration runs on its own independent trigger (above), in
  whichever phase it fires.

### Open questions

- **Package identity/slug rules.** A catalog entry is a selector item;
  the same software may arrive via pacman, AUR, or a category bundle.
  One canonical `/packages/<id>/` per what — app or entry? Slug collision
  and multi-source rules needed before 137 URLs bake in an answer.
  *Resolved for Phase 1 (2026-12-23):* one page per catalog entry, slug =
  package ID (globally unique in the current catalog, test-enforced);
  if an ID ever appears in two categories, all entries sharing it are
  disambiguated as `<category-id>--<package-id>`. A canonical-app model
  remains future work if multi-source duplicates become real.
- **Mobile layout form** for the three-column redesign (drill-down vs
  bottom-sheet inspector vs tabs).
- **Short-loop video exception** (animated WebP/WebM on R2 vs embed-only
  absolute).
- **R2 migration trigger threshold** confirmation (~50–100 MB / ~500
  images / measured pain).

---



## 2026-12-23 — Contribution system proposal (fourth summary), reviewed

A fourth external summary formalised a community contribution system:
a dedicated contribution interface where contributors can add, edit, or
delete almost every part of the catalogue, including its structure.

### The proposal, as presented

- **Contribution modes:** Add (new category, subcategory, or software
  entry) or Delete (removal request with justification); one operation
  per submission, mutually exclusive at submission level. A category or
  subcategory submission must contain at least one software option —
  never submitted empty.
- **Software fields.** Mandatory: name, package name, at least one
  screenshot, short description ("About"), SVG icon/favicon, at least
  one source link. Optional: long description, up to 3 YouTube/Vimeo
  videos, up to 5 GIFs, WebM animations, up to 10 images, banner/card
  image, GitHub/Codeberg/GitLab/Arch/AUR links (flexible source field),
  pros/cons, maintenance status, dependencies and optional
  dependencies, "goes well with", dedicated-page documentation.
- **Maintenance status** as a controlled vocabulary: New, Actively
  maintained, Maintained, Unmaintained, Abandoned, Archived, Orphaned,
  Outdated — with the note that these are not interchangeable (orphaned
  = package without a maintainer; archived = repository read-only).
- **Deletion** with reason vocabulary (outdated, abandoned, orphaned,
  no longer available, duplicate, incorrect/misleading, broken
  references, other), reviewed rather than automatic, with an explicit
  distinction between deleting an entry and marking it
  outdated/abandoned.
- **Workflow:** choose operation → select target → fill fields with
  mandatory enforcement → validation (fields, package identifiers,
  links, media, formats) → preview of the resulting entry → submit for
  review → maintainer approves/rejects/requests changes.
- **Recommendations:** support editing existing entries as an
  add/update operation with a clear diff; sanitise SVG uploads;
  duplicate detection (package name, software name, repository URL,
  category/subcategory); contribution history (submitter, change,
  previous/new values, date, review status/comments); media limits and
  format validation; YouTube/Vimeo as the only video sources. Store
  contributions as structured changes (create/update/delete) rather
  than direct catalogue modification, to ease review, rollback,
  versioning, and PR integration. Philosophy: everything is
  community-editable, nothing public without validation and moderation.

### Verdicts

**Accept**

- One operation per submission (add / edit / delete mutually
  exclusive).
- Delete-vs-mark-outdated distinction; removal reviewed, never
  automatic; deletion reason vocabulary.
- Duplicate detection before acceptance.
- Preview before submit; editing as an update with a clear diff.
- Media size/format limits; YouTube/Vimeo-only video (already decided
  above); flexible source links beyond the five named providers.

**Partial accept**

- The field list and workflow are accepted as the **Phase 4 form
  spec** — the target shape of a future contribution editor — not as
  something to build now. Implemented immediately in reduced form as
  GitHub issue forms in simplearch-content (**Add software**,
  **Edit entry**, **Request removal**) plus duplicate detection in the
  content validator (duplicate packageName, normalized software name,
  website/repo URL; explicit allowlists for any future legitimate
  duplicate). The forms generate the evidence — submission volume,
  friction points — that would justify the real editor.
- Mandatory fields reduced to the verifiable minimum: name, exact
  package name, source (Arch repo/AUR/other), existing category, short
  description, at least one source link.

**Reject**

- **Mandatory screenshot and mandatory SVG icon.** Contradicts the
  earlier principle that extensive media must not be mandatory for
  contributors; highest-friction fields on the list. Many tools have
  no SVG icon (forcing one produces traced logos and trademark
  problems), mandatory screenshots invite copied upstream images with
  unknown licensing, and the proposal itself flags SVG as a
  sanitisation/security problem before making it compulsory.
  Screenshot/icon: strongly encouraged, never required; media must be
  contributor's own or licensed for reuse with attribution; upstream
  icon links preferred over uploaded copies.
- **Community creation of categories/subcategories.** Categories are
  architecture, not content: they carry phase, order, selectionType,
  dependsOn semantics, and script-generation implications (the
  concept-entry defect above is the worked example). Subcategories do
  not exist in the schema. Contributors propose categories via issue;
  maintainers design and create them.
- **Hand-declared maintenance-status vocabulary.** It conflates two
  axes — orphaned is an AUR package state, archived is an upstream
  repository state, outdated is a version comparison — and
  submitter-declared status is subjective state that rots. If status
  is shown, it is derived in Phase 2 automated verification (AUR
  orphan flag, upstream activity, version comparison), never declared.
- **Structured-changes store / contribution history as new
  infrastructure.** A structured change with previous/new values,
  reviewer comments, and rollback is a git diff in a pull request.
  GitHub remains the moderation system until Phase 4 volume triggers
  fire (see roadmap).

---

## 2026-12-23 — Config variants (rubait proposal, reviewed)

### The proposal, as presented

Default configs for each package should also be contributed content.
Possibly a dedicated configs repo holding default configs, specific
ricing configs, and ricing combo configs. In the three-column layout,
the right-hand inspector column contains everything about the focused
package and should also carry the toggle for which config to choose:
default is default, and other configs appear (when available) with
their screenshots.

### Verdict: conditional accept

Config variants in the inspector are the strongest idea in the ricing
direction — they turn screenshots from decoration into a choice with
consequences. Accepted with the model below; three corrections to the
proposal as stated (terminology, repo placement, and a hard
prerequisite).

**Terminology — distinct options, never conflated** (corrected
2026-12-23 per rubait; supersedes the earlier "None preselected"
model):

- **Default (SimpleArch minimal-usable)** — rubait's definition: "the
  absolute minimum config to make the system somewhat usable, assuming
  the user just installed Arch with the minimal profile and used our
  post-install script. This is for ricers who want minimal or no config
  beforehand and want to do it themselves." **Default is preselected
  for every selected package that has one, unless the user chooses
  otherwise.**
- **None** — no config file written; upstream behavior, the app
  generates its own. An explicit user choice, never the silent
  fallback presented as Default.
- **Community variants** — contributed ricing configs.
- **Combos** — profiles referencing variants (below).

The minimal-usable bar for a Default config: boots to a usable
session; essential keybinds present (terminal, launcher, close window,
exit session); readable fonts and scaling; no ricing opinions beyond
usability; commented as a starting point for ricers to replace, not a
finished setup.

Implications:

- Default is a maintained SimpleArch deliverable per package where one
  is needed — but not every package needs one. Many CLI tools and apps
  are usable with zero config. Priority is session-critical software:
  window manager/compositor, bar, launcher, terminal, shell, editor,
  notifications. Where no Default exists, the fallback is None and the
  UI must say so honestly rather than implying a config will be
  written.
- Preselected-for-everything strengthens the prerequisites below:
  backup/rollback before shipping, explicit overwrite preview, and the
  script manifest listing every config file written.
- Open question — Replace Existing Profile mode: preselected Default
  configs would overwrite an existing setup there. That mode likely
  needs a warning and/or a different preselection (None). Decision
  needed before implementation.

**Location — content repo first, dedicated repo on trigger.**
Variants live at `simplearch-content/configs/<package-id>/<variant>/`
initially. A dedicated configs repo is deferred until clone size or
contributor permissions actually hurt — the same trigger logic as the
R2 media migration. A third repo now would mean a third contribution
path, cross-repo ID references, another dispatch/deploy chain, and
version skew between catalog and configs. Each variant carries a
manifest: author, license, screenshot, tested-with version/date,
dependencies, and the target file mapping. Variant screenshots follow
the media decision above (in-repo until the R2 trigger fires).

**Combos reference, never copy.** A ricing combo spanning several
packages (e.g. Hyprland + Waybar + Kitty) is a profile manifest naming
package → variant, plus optional combo-only glue files. It must not
duplicate the individual variants' files, or it drifts from them within
one upstream release. Selecting a combo sets the per-package toggles;
changing one toggle afterwards makes the selection "custom" — the
standard preset pattern.

**Security — configs are executable content.** A Hyprland config runs
commands, a shell config is code, a Waybar config launches scripts.
Contributed configs merged into generated install scripts are the same
supply-chain surface as packages, with harder review and a habit of
containing absolute paths, usernames, and occasionally forgotten
secrets. Hard rules:

- Declarative file mapping only; no `install.sh` (or any executable
  hook) in a config contribution.
- Target paths allowlisted under `~/.config`.
- CI scanning for secrets, absolute home paths, and usernames.
- Per-format syntax validation where a checker exists.
- Review bar is supply-chain review, not content review.

**Prerequisite — backup/rollback before the first community config
ships.** Installing a contributed config over an existing
`~/.config/hypr` without backup is how a user's setup gets destroyed.
This is the open dotfiles backup/rollback item from the 2026-12-10
review, and it gates this feature: timestamped backup directory,
installed-files manifest, and an uninstall path must land first.
Overwrite semantics are explicit in the UI preview — file list and
"will write to ~/.config/…" paths shown before selection.

**Inspector UX.** Variants appear only when more than one option
exists: thumbnail cards with author, license, and tested-with version;
preview before selection. The inspector toggle is the Phase 3 surface;
package pages can display variants earlier, since they already exist.

**State.** Config choice enters the shareable URL and the script
manifest, encoded as `hyprland@variant-x`. Default is omitted from
the encoding precisely because it is preselected; explicit None needs
its own encoding (e.g. `hyprland@none`). This is a deliberate v2
config-URL format decision, made once.

**Pilot before opening contributions.** Hyprland, Waybar, Kitty — a
Default (minimal-usable) config each, plus None — proving the manifest, validator, and
script path end to end. Then contributions open via a new
"Submit config variant" issue form alongside the existing Add / Edit /
Request removal forms. Stale variants are flagged via the manifest's
tested-with version under Phase 2 automated verification, not left to
break silently.

Roadmap placement: the pilot may precede Phase 3 (package-page variant
display needs no inspector); the inspector toggle itself is Phase 3.

---

## Competitor landscape (2026-12-27, via Claude, verified)

Claude brought a competitor table; claims were checked before recording
(TuxMate and ricetheme verified live 2026-12-27). One correction:
TuxMate's verifier checks the Arch `.db` and AUR RPC directly — it does
not use Repology. For an Arch-only catalog the direct check is also the
right one: authoritative, and it resolves `provides`.

| Project | What overlaps | What it lacks |
|---|---|---|
| TuxMate (`abusoww/tuxmate`) | Cross-distro pick-apps → inspectable install script; 276 verified apps across 11 ecosystems, including a dedicated ricing category; automated package verification against distro indexes (Arch `.db` + AUR RPC for Arch) | A general app installer: no ricing-depth discovery, no compatibility data, no per-tool media. Script generation done well, discovery shallow |
| ricetheme toolkit | Ricing toolkit with compatibility tips in prose; palette Generator exporting theme files | Small picks (5 compositors, 6 bar/launcher/notification tools); no install path, no catalog breadth. SimpleArch's 137 entries already dwarf it — the gap is media per entry, not coverage |
| Linux Switch gallery | Visual place to find desktops and tools | Aimed at finding a desktop to copy, not building your own pick |
| awesome-linux-ricing | Broad curated list of tools and resources | A list: no comparing, no installing |
| HyDE, ML4W, Omarchy | Get a new user to a good-looking desktop fast | Mostly someone else's choices |

### Conclusion: the moat is media + compatibility data

SimpleArch's angle is the combination nobody in the table has:
**discover → see it → check what works together → install your own
pick.** "Another install script generator" does not stand out — TuxMate
already does that well, so script generation is table stakes, not the
differentiator. The moat is the **media and compatibility data**, which
are exactly the two things SimpleArch does not have yet. Build those
first. (The desktop simulator was already dropped from the pitch at
rubait's direction 2026-12-27, so "before the simulator" is moot —
media and compatibility are simply next.) This matches the positioning
recorded in `docs/pitch.md`: discovery/comparison is the main job,
configs are secondary and opt-in.

Compatibility-model warning: do **not** build a hand-maintained pairwise
compatibility matrix — that is the metadata-rot trap rejected earlier in
this doc, in a new shape; pairwise claims rot immediately. The
tractable version is derived: session/protocol tags (Wayland / X11 /
both), category `dependsOn` enforced in the generator (already in the
script-review fix batch), and explicit conflicts only where real (two
notification daemons, two compositors). Tags are cheap to contribute and
hard to get stale.

Roadmap consequence: the token-existence CI check is promoted out of
Phase 2's evidence trigger to immediate/next (see roadmap above).
Claude independently arriving at "borrow TuxMate's verifier" is further
evidence it is standard practice, and the 2026-12-27 script review
showed the failure class is live in the catalog today. The rest of
Phase 2 (link liveness, static prefilled-issue form) stays
trigger-gated.

## Decision log

Append dated entries here as verdicts change or triggers fire.

- **2026-12-23** — Document created from the three-proposal review above.
  No phase started; Phase 1 awaiting rubait's go.
- **2026-12-23** — Rubait approved Phase 1; implemented: 137 static
  package pages at `/packages/<id>/` (existing fields only, sitemap +
  structured data, details link on selector cards that never toggles
  selection), catalog search across all categories including
  dependsOn-hidden ones (marked inactive; selections untouched), and
  shareable config URLs `?c=v1.<package-id>,...` (exact encoding,
  unknown IDs ignored, URL kept in sync via replaceState, Copy link
  button; package pages link back with the package preselected into
  the recommended defaults). The optional `details.json` overlay
  schema was deferred — no content exists for it yet; it lands when a
  contributor supplies detail data. Phase 2 trigger unchanged: package
  pages getting impressions/clicks in Search Console.
- **2026-12-23 (correction)** — Phase 1 defect found on live
  spot-check: page derivation treated every catalog entry as
  installable, so 7 selector concepts (the 4 installation modes,
  arch-hand-assembled, arch-full-de, no-dm) got /packages/ pages and
  sitemap entries publishing bogus install commands from placeholder
  packageNames (`sudo pacman -S none` etc.). Same placeholders were
  also collected into the generated script's pacman list. Fixed at
  rubait's direction: `src/lib/installable.ts` derives installability
  (concept categories + placeholder packageName denylist), concept
  entries are excluded from package pages/sitemap/details
  links/related lists and from script package collection, and guard
  tests pin the exact excluded ID list (137 → 130 pages). Concept
  selections remain selectable and encodable in shareable config
  URLs. A proper explicit installable flag in the catalog schema
  remains future work, app repo first, then content.
- **2026-12-23** — Fourth proposal (contribution system) reviewed at
  rubait's direction: accepted as the Phase 4 form spec with
  corrections (see section above); implemented now as GitHub issue
  forms in simplearch-content (Add software / Edit entry / Request
  removal, replacing the single package-request form) plus duplicate
  detection in the content validator. Mandatory screenshot/SVG icon,
  community category creation, and hand-declared maintenance status
  rejected. Phase 4 trigger unchanged.
- **2026-12-23** — Config variants proposal (rubait) reviewed and
  conditionally accepted with the model in the section above: None
  (upstream) vs SimpleArch default vs community variants as distinct
  options; variants in simplearch-content first, dedicated repo only
  on size/permission trigger; combos reference variants, never copy;
  declarative mapping only with CI secret/path scanning; script
  backup/rollback is a prerequisite before the first community config
  ships; pilot Hyprland/Waybar/Kitty may precede Phase 3, inspector
  toggle is Phase 3. No implementation started.
- **2026-12-23** — Correction (rubait): "default config" means the
  absolute-minimum usable config for a fresh minimal-profile install
  plus the SimpleArch post-install script, aimed at ricers who will
  replace it themselves; Default is preselected for everything unless
  the user chooses otherwise. This supersedes the earlier
  None-preselected model in the config-variants section (kept above
  as history). Replace Existing Profile interaction recorded as an
  open question.
- **2026-12-23** — Mobile responsive repair shipped at rubait's
  direction (site was unusable on his phone): sidebar becomes
  horizontal category chips under a two-row header with full-width
  search, 44px tap targets, full-screen script modal, package-page
  and guide header/progress fixes. Verified no horizontal overflow
  at 320/360/390px and desktop unchanged in spirit. This is repair
  of the current layout only; the Phase 3 three-column redesign and
  its mobile collapse remain future work.

- **2026-12-23** — Bundle entries installing only their first package
  (found in morning re-verification): 14 entries named "X + Y" carried
  single-token packageName, worst pipewire-wireplumber enabling
  pipewire-pulse/wireplumber services it never installed. Same-source
  bundles expanded to space-separated packageName in simplearch-content
  PR #5 with a validator bundle guard. The 3 mixed repo+AUR bundles
  (swaylock-effects, podman, greetd-tuigreet) got the recommended
  per-token source schema: optional extraPackages [{name, source}]
  app-first (simplearch PR #35, lib/packageTokens.ts, dual install
  commands, repo+aur badge), then content PR #6. podman-desktop turned
  out to be in Arch extra, so podman is a same-source repo bundle.
  Whole-script regression test pins pipewire+blueman tokens and
  bluetooth.service enable; live script grep verified.

- **2026-12-27** — Competitor landscape reviewed (via Claude, verified;
  section above): TuxMate, ricetheme, Linux Switch gallery,
  awesome-linux-ricing, HyDE/ML4W/Omarchy. Conclusion accepted: script
  generation is table stakes (TuxMate), the moat is media +
  compatibility data, neither built yet; compatibility must be derived
  (session/protocol tags + `dependsOn` enforcement + explicit real
  conflicts), never a hand-maintained pairwise matrix. Correction
  recorded: TuxMate verifies against Arch `.db` + AUR RPC directly, not
  Repology. Roadmap change at rubait's direction: token-existence CI
  check (every catalog token incl. `extraPackages` vs Arch sync DBs
  incl. `provides` + AUR RPC, scheduled + on content PRs) promoted out
  of Phase 2's evidence trigger to immediate/next — rationale:
  script-breaking dead/mislabelled tokens found the same day
  (`mesa-vdpau`, 8 AUR-only labelled repo, 4 dead AUR), competitor
  standard practice, cheap. Rest of Phase 2 stays trigger-gated.
  Doc-only change; implementation owned by the script-review fix batch.
