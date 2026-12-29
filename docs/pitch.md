# SimpleArch pitch

Status: aspirational (saved 2026-12-27). This is the pitch for when the product
matches its claims — it is not all true yet. Numbers in it are dummy
placeholders to update at posting time. Do not post until the readiness
checklist at the bottom passes. This file is the canonical copy;
simplearch-content carries only a pointer to it.

---

**Title: Ricers: see everything that exists, what works with what, and build your own Arch setup from it**

Hey everyone,

You know when you see a rice here and think "wait, what's that bar?" Then you're digging through comments and dotfiles all weekend, and you *still* find out months later there was a tool you'd never heard of that did exactly what you wanted. And if you're entering a ricing competition, that hunting eats the weeks you should be spending actually ricing.

So I built **[SimpleArch](https://simplearch.live)**, for ricers who want to **see everything, understand what works with what, and choose for themselves**.

Ricing is the main target, but it's not limited to ricing. This is building a full desktop environment from scratch, with every small thing in mind — including the minor conveniences. Leave them out and the desktop still works, but the polish and user-friendliness of a daily workflow come from exactly those little things. They're optional, but they're there: clipboard history, screenshot annotation, idle locking, night light, the stuff you only notice when it's missing.

To be clear about what this is not: I'm not doing the ricing for you, and this isn't a dotfiles pack with an install script. The main job is making the tools easy to discover and compare. The configs are secondary — a bare-minimum Default so you're not locked out of your own system with no way to even spawn a terminal, and contributor-provided configs that are strictly optional: you have to manually opt in to each one, nothing community-made is applied by default. And even then, there's no guarantee everything in a config works as intended on your setup. Manual changes and modifications will be needed anyway — that's the ricing, and it's yours.

**What you can do:**

- **Browse 1,000+ tools:** compositors, bars, launchers, terminals, notification daemons, lock screens, screenshot tools and more, organized by what they do in your setup, not just by name
- **Every tool has its own page:** screenshots and videos in different rice styles, description, pros and cons, and the exact install command — shareable, so "what's that bar?" gets answered with a link
- **Know what fits together:** the site shows what works with your choices and what doesn't, before you install anything
- **Build your setup:** get one script that installs exactly what you picked — and if a step fails, it tells you which one and why instead of pretending everything worked
- **Choose your configs:** every package starts with a Default config, the absolute minimum that makes it usable, so you're never stuck without a terminal. Want nothing written? Choose None. Community configs exist too, but only if you manually opt in — and expect to tweak them, they're a starting point, not a finished rice
- **Or take a whole combo:** a complete rice as one selection, then change any piece of it and make it yours
- **Share your build:** your whole selection fits in one link. Browse and build it on your phone, run it on your desktop
- **Start from zero:** follow the illustrated `archinstall` guide, then pick your desktop piece by piece
- **Old hardware?** There's a mode for that too — lightweight, X11, no bloat

**Made your own tool? Submit it.** The catalog lives in its own repo, so adding a tool doesn't mean touching the website code. I review every request.

**Rejected before? Submit again and tell us what changed.** Maybe it was archived or orphaned and a new maintainer has picked it up, or it's now stable and safe to use. A rejection isn't permanent.

**It's not a distro.** You install plain Arch and end up with *your* combination, not mine.

It's open source and community maintained, with automated checks that flag stale packages and dead links. Designers, ricers with configs to show off, and people who spot what's missing are all welcome.

**What tool do you wish you'd discovered sooner?**

Site: https://simplearch.live
Code: https://github.com/snowfox-rubait/simplearch
Catalog: https://github.com/snowfox-rubait/simplearch-content

---

## Readiness checklist

Do not post until every claim below is true. Update as items land.
Claim-by-claim against current state (catalog 137 entries / 130 package pages, 2026-12-27):

- [ ] Browse 1,000+ tools — the number is a dummy placeholder; catalog is 137
      entries today. Update the number at posting time, or grow the catalog.
- [ ] Screenshots/videos for every package — no per-package media yet;
      details.json overlay deferred, R2 trigger-based, videos embed-only decision.
- [ ] Know what fits together — dependsOn gating and single-select are enforced
      in the UI and in the generator (#47). No conflict/compatibility data model.
- [ ] One script installs what you picked — exists, but script-review fix batch
      (dotfiles clone, token sources, modes) must land before pitching it.
- [ ] Choose your configs / Default / community configs — designed
      (design-decisions.md), unbuilt; backup/rollback prerequisite also unbuilt.
      Community configs are manual opt-in only, never applied by default.
- [ ] Combos — designed, unbuilt (depends on config variants).
- [x] Share your build in one link — live (?c=v1.… URLs); mobile layout repaired.
- [x] Illustrated archinstall guide — live.
- [ ] Old hardware mode — Mode 4 configures zram without installing
      zram-generator, and there is no X11/lightweight enforcement
      (2026-12-27 script review).
- [x] Submit your tool / resubmit after rejection — issue forms live in
      simplearch-content (Add/Edit/Request removal).
- [ ] Automated checks flag stale packages/dead links — Phase 2, trigger-gated,
      unbuilt. Validator duplicate/bundle guards exist but are not this.
- [x] Open source, community maintained — true and growing.
