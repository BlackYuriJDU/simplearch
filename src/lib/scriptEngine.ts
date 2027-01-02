import { Category, SelectionManifest } from "../types/catalog";
import { resolveSelections } from "./catalogLoader";
import { isInstallablePackage } from "./installable";
import { aurPackageNames, repoPackageNames } from "./packageTokens";

export interface ScriptEngineOptions {
  manifest: SelectionManifest;
  catalog: Category[];
}

// systemd unit names (#51). compile-catalog.mjs and the content repo's
// validate.py reject anything else; this second check guards the render
// itself. A bad unit here means the catalog is corrupt, not a bad user
// pick, so it throws instead of dropping the unit. Keep in step with
// SERVICE_NAME_RE in scripts/compile-catalog.mjs.
export const SERVICE_NAME_RE = /^[A-Za-z0-9][A-Za-z0-9@._-]*(\.service)?$/;

/** Throw unless `unit` is a plain systemd unit name; return it single-quoted. */
export function quoteServiceName(unit: string): string {
  if (typeof unit !== "string" || !SERVICE_NAME_RE.test(unit)) {
    throw new Error(
      `[SimpleArch] Refusing to render invalid systemd unit name ${JSON.stringify(unit)}; ` +
        `the catalog is corrupt (want ${SERVICE_NAME_RE.source}).`
    );
  }
  return `'${unit}'`;
}

export function generateInstallScript(options: ScriptEngineOptions): string {
  const { manifest, catalog } = options;
  // Pruned, single-select enforced and dependsOn gating applied: see
  // resolveSelections. The UI hides gated categories, but the API and
  // ?c= URLs bypass the UI, so the generator applies the rules itself.
  const cleanSelections = resolveSelections(manifest.selections || {}, catalog);

  const timestamp = new Date(manifest.timestamp || Date.now()).toISOString();

  // Mode detection. Modes 1 and 3 were removed from the catalog
  // (#48: they changed nothing in the generated script). Old shared
  // URLs/manifests naming them fall back to Mode 2 behaviour, and the
  // header records the substitution instead of silently pretending
  // the removed mode ran.
  // Read the raw manifest, not cleanSelections: once the removed
  // modes leave the catalog, pruning would erase the evidence that
  // they were ever requested.
  const requestedMode = manifest.selections?.["installation-mode"]?.[0] || "mode-2-minimal-recommended";
  const removedModes = ["mode-1-desktop-postinstall", "mode-3-replace-existing"];
  const selectedMode = removedModes.includes(requestedMode)
    ? "mode-2-minimal-recommended"
    : requestedMode;
  const modeHeaderNote = removedModes.includes(requestedMode)
    ? ` (requested ${requestedMode} was removed; Mode 2 behaviour applied)`
    : "";

  // GPU Driver detection
  const selectedGpu = cleanSelections["gpu-driver"]?.[0] || "gpu-intel";

  // AUR Helper detection
  const selectedAurHelper = cleanSelections["aur-helper"]?.[0] || "paru";
  const helperName = selectedAurHelper === "yay" ? "yay" : "paru";
  const helperPackage = selectedAurHelper === "yay" ? "yay-bin" : "paru-bin";

  // Package collections
  const repoPackages = new Set<string>();
  const aurPackages = new Set<string>();
  const systemServices = new Set<string>();
  const userServices = new Set<string>();
  const envVariables: Record<string, string> = {};
  const dotfilesModules = new Set<string>();

  // Base system requirements
  repoPackages.add("git");
  repoPackages.add("curl");
  repoPackages.add("base-devel");

  // Collect from all selected packages across all categories
  for (const category of catalog) {
    const selectedPkgIds = cleanSelections[category.id] || [];
    for (const pkgId of selectedPkgIds) {
      const pkg = category.packages.find((p) => p.id === pkgId);
      if (!pkg) continue;

      // Extract pacman/AUR packages. Selector concepts (modes,
      // architecture, "no display manager") carry placeholder
      // packageNames that must never reach pacman — see
      // lib/installable.ts. Their services/env/dotfiles, if any,
      // still apply below.
      // Per-token source: primary packageName tokens follow
      // pkg.source; extraPackages carry their own (mixed repo+AUR
      // bundles). AUR tokens here are what triggers the helper
      // bootstrap phase and the Phase 6 AUR install list.
      if (isInstallablePackage(category, pkg)) {
        for (const name of repoPackageNames(pkg)) repoPackages.add(name);
        for (const name of aurPackageNames(pkg)) aurPackages.add(name);
      }

      // Collect systemd services
      if (Array.isArray(pkg.services)) {
        pkg.services.forEach((s) => systemServices.add(s));
      }
      if (Array.isArray(pkg.userServices)) {
        pkg.userServices.forEach((s) => userServices.add(s));
      }

      // Collect environment variables
      if (pkg.envVars) {
        Object.assign(envVariables, pkg.envVars);
      }

      // Collect dotfile modules
      if (Array.isArray(pkg.dotfiles)) {
        pkg.dotfiles.forEach((d) => dotfilesModules.add(d));
      }
    }
  }

  // GPU driver packages come from the catalog tokens of the selected
  // gpu-driver entry and install with the rest of the repo packages in
  // Phase 5 — single source, no hardcoded Phase 3 list to drift from
  // the catalog (2026-12-29 hotfix: mesa-vdpau / xf86-video-vmware had
  // no repo provider and aborted installs). Only the non-package
  // behaviour stays here: NVIDIA Wayland env vars, VM guest agents.
  const nvidiaEnvCode = `
# Ingest Wayland environment variables for NVIDIA
sudo mkdir -p /etc/environment.d
sudo tee /etc/environment.d/10-nvidia.conf > /dev/null << 'EOF'
LIBVA_DRIVER_NAME=nvidia
GBM_BACKEND=nvidia-drm
__GLX_VENDOR_LIBRARY_NAME=nvidia
NVD_BACKEND=direct
EOF`;
  let gpuDriverCode = "";
  let gpuPostInstallCode = "";
  if (selectedGpu === "gpu-intel") {
    gpuDriverCode = `log_info "Intel Graphics Stack (Mesa + Vulkan + Media Driver) installs with the repository packages below."`;
  } else if (selectedGpu === "gpu-amd") {
    gpuDriverCode = `log_info "AMD Radeon Graphics Stack (AMDGPU + RADV Vulkan + VA-API) installs with the repository packages below."`;
  } else if (selectedGpu === "gpu-nvidia-open") {
    gpuDriverCode = `log_info "NVIDIA Open Kernel Module drivers install with the repository packages below."${nvidiaEnvCode}`;
  } else if (selectedGpu === "gpu-vm-virtio") {
    gpuDriverCode = `log_info "Virtual Machine Guest Drivers (SPICE & QEMU Agent) install with the repository packages below."`;
    gpuPostInstallCode = `try_step "VM guest agents enable" sudo systemctl enable --now spice-vdagent qemu-guest-agent`;
  } else {
    gpuDriverCode = `log_info "Generic Mesa Software Rasterizer installs with the repository packages below."`;
  }

  // Mode 4: Ancient Hardware Optimizations. The zram drop-in is
  // useless without the generator that reads it (#48), so the
  // package installs with the Phase 5 repo packages and the config
  // block runs after that phase, not before it.
  let mode4Code = "";
  if (selectedMode === "mode-4-ancient-hardware") {
    repoPackages.add("zram-generator");
    mode4Code = `
# ------------------------------------------------------------------------------
# Mode 4: Ancient Hardware Optimizations (Low RAM & Weak Dual-Core)
# ------------------------------------------------------------------------------
log_info "Applying Ancient Hardware Optimizations (lz4 zram swap)..."
sudo mkdir -p /etc/systemd/zram-generator.conf.d
sudo tee /etc/systemd/zram-generator.conf.d/simplearch-ancient.conf > /dev/null << 'EOF'
[zram0]
zram-size = ram / 2
compression-algorithm = lz4
EOF
try_step "zram swap restart" sudo systemctl restart systemd-zram-setup@zram0.service
`;
  }

  // Ensure default desktop services if selected in categories
  if (repoPackages.has("sddm")) systemServices.add("sddm.service");
  if (repoPackages.has("greetd")) systemServices.add("greetd.service");
  if (repoPackages.has("ly")) systemServices.add("ly.service");
  if (repoPackages.has("networkmanager")) systemServices.add("NetworkManager.service");
  if (repoPackages.has("bluetooth") || repoPackages.has("bluez")) systemServices.add("bluetooth.service");
  if (repoPackages.has("ufw")) systemServices.add("ufw.service");

  // Audio user services
  if (repoPackages.has("pipewire")) {
    userServices.add("pipewire");
    userServices.add("pipewire-pulse");
    userServices.add("wireplumber");
  }

  const sortedRepoList = Array.from(repoPackages).sort();
  const sortedAurList = Array.from(aurPackages).sort();
  const sortedSystemServices = Array.from(systemServices).sort();
  const sortedUserServices = Array.from(userServices).sort();
  // Checked before any line is rendered: a bad unit throws here.
  const quotedUserServices = sortedUserServices.map(quoteServiceName).join(" ");
  sortedSystemServices.forEach(quoteServiceName);

  return `#!/usr/bin/env bash
# ==============================================================================
# SimpleArch Post-Installation Orchestration Script
# ==============================================================================
# Mode:             ${selectedMode}${modeHeaderNote}
# GPU Driver:       ${selectedGpu}
# AUR Helper:       ${helperPackage}
# Generated:        ${timestamp}
#
# Generated dynamically by SimpleArch (https://simplearch.live)
# ==============================================================================

set -euo pipefail

BOLD='\\033[1m'
CYAN='\\033[0;36m'
GREEN='\\033[0;32m'
YELLOW='\\033[0;33m'
RED='\\033[0;31m'
NC='\\033[0m'

log_info()    { echo -e "\${CYAN}\${BOLD}[SimpleArch]\${NC} \$1"; }
log_ok()      { echo -e "\${GREEN}\${BOLD}[✓]\${NC} \$1"; }
log_warn()    { echo -e "\${YELLOW}\${BOLD}[!]\${NC} \$1"; }
log_err()     { echo -e "\${RED}\${BOLD}[✗]\${NC} \$1"; }

# Steps that may fail without stopping the run. A failure is recorded, not
# discarded: try_step failures make the script exit non-zero at the end,
# warn_step failures are only listed. Everything else still stops the run
# through set -e.
FAILED_STEPS=()
WARNED_STEPS=()
try_step() {
  local name="\$1"; shift
  local rc=0
  "\$@" || rc=\$?
  if [ "\$rc" -ne 0 ]; then
    FAILED_STEPS+=("\$name (exit \$rc)")
    log_err "Step failed: \$name (exit \$rc). Continuing; see the summary at the end."
  fi
}
warn_step() {
  local name="\$1"; shift
  local rc=0
  "\$@" || rc=\$?
  if [ "\$rc" -ne 0 ]; then
    WARNED_STEPS+=("\$name (exit \$rc)")
    log_warn "Optional step did not succeed: \$name (exit \$rc)."
  fi
}

# Everything below runs inside main(), called on the last line, so a
# truncated download (curl | bash) cannot half-execute.
main() {
# ------------------------------------------------------------------------------
# Phase 1: Environment & Sanity Checks
# ------------------------------------------------------------------------------
if [ "\$EUID" -eq 0 ]; then
  log_err "Do not run this script directly as root!"
  log_err "Run as your regular user with sudo permissions."
  exit 1
fi

log_info "Validating internet connection..."
if ! ping -c 1 archlinux.org &>/dev/null; then
  log_err "No internet connection detected. Please connect to your network and retry."
  exit 1
fi
log_ok "Internet connection confirmed."


# ------------------------------------------------------------------------------
# Phase 2: Pacman Performance & Mirror Sync
# ------------------------------------------------------------------------------
log_info "Configuring pacman parallel downloads..."
# A speed tweak only: if it fails, installs still work, so it is a warning.
warn_step "pacman ParallelDownloads tweak" sudo sed -i 's/^#ParallelDownloads = [0-9]*/ParallelDownloads = 5/' /etc/pacman.conf
sudo pacman -Syu --noconfirm

# ------------------------------------------------------------------------------
# Phase 3: Hardware GPU Driver Stack
# ------------------------------------------------------------------------------
${gpuDriverCode}
# ------------------------------------------------------------------------------
# Phase 4: AUR Helper Bootstrapping (${helperPackage})
# ------------------------------------------------------------------------------
if ! command -v ${helperName} &>/dev/null; then
  log_info "Bootstrapping AUR helper (${helperPackage})..."
  sudo pacman -S --needed --noconfirm base-devel git
  TMP_BUILD=\$(mktemp -d)
  git clone "https://aur.archlinux.org/${helperPackage}.git" "\$TMP_BUILD/${helperPackage}"
  (cd "\$TMP_BUILD/${helperPackage}" && makepkg -si --noconfirm)
  rm -rf "\$TMP_BUILD"
  log_ok "AUR helper (${helperName}) successfully installed."
else
  log_ok "AUR helper (${helperName}) already present."
fi

# ------------------------------------------------------------------------------
# Phase 5: Official Repository Package Installation (${sortedRepoList.length} packages)
# ------------------------------------------------------------------------------
log_info "Installing official repository packages..."
sudo pacman -S --needed --noconfirm \\
${sortedRepoList.map((pkg) => `  ${pkg}`).join(" \\\n")}
log_ok "Official repository packages installed."
${mode4Code}

${
  sortedAurList.length > 0
    ? `# ------------------------------------------------------------------------------
# Phase 6: AUR Packages Installation (${sortedAurList.length} packages)
# ------------------------------------------------------------------------------
log_info "Installing AUR packages via ${helperName}..."
${helperName} -S --needed --noconfirm \\
${sortedAurList.map((pkg) => `  ${pkg}`).join(" \\\n")}
log_ok "AUR packages installed."`
    : `# No AUR packages requested.`
}
${gpuPostInstallCode}

# ------------------------------------------------------------------------------
# Phase 7: System & User Services Activation
# ------------------------------------------------------------------------------
log_info "Enabling system services..."
# Failures, not warnings: every service here comes from a package the
# user selected, so a unit that does not enable must reach the summary
# and the non-zero exit.
${sortedSystemServices.map((svc) => `try_step "enable ${svc}" sudo systemctl enable ${quoteServiceName(svc)}`).join("\n")}

${
  sortedUserServices.length > 0
    ? `log_info "Enabling user-level services..."
# Also a failure: these units come from the selected audio stack.
try_step "enable user services (${sortedUserServices.join(" ")})" systemctl --user enable --now ${quotedUserServices}`
    : ""
}

# ------------------------------------------------------------------------------
# Phase 8: First-Boot Cheat-Sheet
# ------------------------------------------------------------------------------
mkdir -p "\$HOME/.config/simplearch"
cat << 'CHEATSHEET' > "\$HOME/.config/simplearch/cheatsheet.txt"
================================================================================
              SimpleArch — Essential Keybinding Quick-Start
================================================================================
[Terminal]          Super + Return / Super + Enter
[Application Menu]  Super + Space / Super + D
[Web Browser]       Super + B
[Close Window]      Super + Q
[File Manager]      Super + E
[Lock Screen]       Super + L
[Exit / Logout]     Super + Shift + E
================================================================================
Press Super + Q to dismiss this cheat-sheet.
CHEATSHEET

# ------------------------------------------------------------------------------
# Step summary: never report success on a half-configured system
# ------------------------------------------------------------------------------
if [ \${#WARNED_STEPS[@]} -gt 0 ]; then
  echo ""
  log_warn "Optional steps that did not succeed (\${#WARNED_STEPS[@]}):"
  for step in "\${WARNED_STEPS[@]}"; do log_warn "  - \$step"; done
fi
if [ \${#FAILED_STEPS[@]} -gt 0 ]; then
  echo ""
  log_err "SimpleArch finished with \${#FAILED_STEPS[@]} failed step(s):"
  for step in "\${FAILED_STEPS[@]}"; do log_err "  - \$step"; done
  log_err "The system is only partly configured. Fix the steps above and run the script again."
  exit 1
fi

# ------------------------------------------------------------------------------
# Phase 9: Installation Complete!
# ------------------------------------------------------------------------------
echo ""
echo -e "\${GREEN}\${BOLD}================================================================================\${NC}"
echo -e "\${GREEN}\${BOLD}         SimpleArch Installation Finished Successfully!\${NC}"
echo -e "\${GREEN}\${BOLD}================================================================================\${NC}"
echo -e "Total Packages: \${CYAN}${sortedRepoList.length + sortedAurList.length}\${NC} (${sortedRepoList.length} repo, ${sortedAurList.length} AUR)"
echo -e "Cheat-Sheet:    \${CYAN}\$HOME/.config/simplearch/cheatsheet.txt\${NC}"
echo ""
echo -e "\${BOLD}Ready to reboot into your newly configured system:\${NC}"
echo -e "  \${CYAN}sudo reboot\${NC}"
echo ""
}

main "\$@"
`;
}
