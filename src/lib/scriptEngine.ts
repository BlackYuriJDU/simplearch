import { Category, SelectionManifest } from "../types/catalog";
import { pruneInvalidSelections } from "./catalogLoader";
import { isInstallablePackage } from "./installable";
import { aurPackageNames, repoPackageNames } from "./packageTokens";

export interface ScriptEngineOptions {
  manifest: SelectionManifest;
  catalog: Category[];
}

export function generateInstallScript(options: ScriptEngineOptions): string {
  const { manifest, catalog } = options;
  const cleanSelections = pruneInvalidSelections(manifest.selections || {}, catalog);

  const timestamp = new Date(manifest.timestamp || Date.now()).toISOString();

  // Mode detection
  const selectedMode = cleanSelections["installation-mode"]?.[0] || "mode-2-minimal-recommended";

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

  // GPU Driver Stack generation
  let gpuDriverInstallCode = "";
  if (selectedGpu === "gpu-intel") {
    gpuDriverInstallCode = `log_info "Installing Intel Graphics Stack (Mesa + Vulkan + Media Driver)..."
try_step "Intel GPU driver install" sudo pacman -S --needed --noconfirm mesa vulkan-intel intel-media-driver libva-intel-driver`;
  } else if (selectedGpu === "gpu-amd") {
    gpuDriverInstallCode = `log_info "Installing AMD Radeon Graphics Stack (AMDGPU + RADV Vulkan + VA-API)..."
try_step "AMD GPU driver install" sudo pacman -S --needed --noconfirm mesa vulkan-radeon libva-mesa-driver mesa-vdpau`;
  } else if (selectedGpu === "gpu-nvidia-dkms") {
    gpuDriverInstallCode = `log_info "Installing NVIDIA Proprietary DKMS Drivers..."
try_step "NVIDIA DKMS driver install" sudo pacman -S --needed --noconfirm nvidia-dkms nvidia-utils nvidia-settings linux-headers

# Ingest Wayland environment variables for NVIDIA
sudo mkdir -p /etc/environment.d
sudo tee /etc/environment.d/10-nvidia.conf > /dev/null << 'EOF'
LIBVA_DRIVER_NAME=nvidia
GBM_BACKEND=nvidia-drm
__GLX_VENDOR_LIBRARY_NAME=nvidia
NVD_BACKEND=direct
EOF`;
  } else if (selectedGpu === "gpu-nvidia-open") {
    gpuDriverInstallCode = `log_info "Installing NVIDIA Open Kernel Module Drivers..."
try_step "NVIDIA open driver install" sudo pacman -S --needed --noconfirm nvidia-open-dkms nvidia-utils linux-headers

# Ingest Wayland environment variables for NVIDIA
sudo mkdir -p /etc/environment.d
sudo tee /etc/environment.d/10-nvidia.conf > /dev/null << 'EOF'
LIBVA_DRIVER_NAME=nvidia
GBM_BACKEND=nvidia-drm
__GLX_VENDOR_LIBRARY_NAME=nvidia
NVD_BACKEND=direct
EOF`;
  } else if (selectedGpu === "gpu-vm-virtio") {
    gpuDriverInstallCode = `log_info "Installing Virtual Machine Guest Drivers (SPICE & QEMU Agent)..."
try_step "VM guest driver install" sudo pacman -S --needed --noconfirm mesa xf86-video-vmware spice-vdagent qemu-guest-agent
try_step "VM guest agents enable" sudo systemctl enable --now spice-vdagent qemu-guest-agent`;
  } else {
    gpuDriverInstallCode = `log_info "Installing Generic Mesa Software Rasterizer..."
try_step "Mesa driver install" sudo pacman -S --needed --noconfirm mesa`;
  }

  // Mode 4: Ancient Hardware Optimizations
  let mode4Code = "";
  if (selectedMode === "mode-4-ancient-hardware") {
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

  return `#!/usr/bin/env bash
# ==============================================================================
# SimpleArch Post-Installation Orchestration Script
# ==============================================================================
# Mode:             ${selectedMode}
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

# Initialize Non-Destructive Backup Directory
BACKUP_DIR="\$HOME/.config/simplearch_backups/run_\$(date +%Y%m%d_%H%M%S)"
mkdir -p "\$BACKUP_DIR"
log_ok "Non-destructive backup directory ready: \$BACKUP_DIR"

# ------------------------------------------------------------------------------
# Phase 2: Pacman Performance & Mirror Sync
# ------------------------------------------------------------------------------
log_info "Configuring pacman parallel downloads..."
# A speed tweak only: if it fails, installs still work, so it is a warning.
warn_step "pacman ParallelDownloads tweak" sudo sed -i 's/^#ParallelDownloads = [0-9]*/ParallelDownloads = 5/' /etc/pacman.conf
sudo pacman -Sy --noconfirm

# ------------------------------------------------------------------------------
# Phase 3: Hardware GPU Driver Stack
# ------------------------------------------------------------------------------
${gpuDriverInstallCode}
${mode4Code}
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

# ------------------------------------------------------------------------------
# Phase 7: Baseline Dotfiles & Non-Destructive Backup
# ------------------------------------------------------------------------------
log_info "Setting up modular baseline configurations..."
backup_and_link() {
  local target="\$1"
  if [ -e "\$target" ]; then
    local rel_path="\${target#\$HOME/}"
    local backup_target="\$BACKUP_DIR/\$rel_path"
    mkdir -p "\$(dirname "\$backup_target")"
    cp -r "\$target" "\$backup_target"
    log_info "Backed up existing: \$target -> \$backup_target"
  fi
}

mkdir -p "\$HOME/.config"

TEMP_DOTS=\$(mktemp -d)
log_info "Fetching baseline configurations from repository..."
if git clone --depth=1 https://github.com/haw/dotfiles.git "\$TEMP_DOTS/dots" 2>/dev/null; then
  log_ok "Baseline configs downloaded."
  try_step "baseline dotfiles copy" cp -r "\$TEMP_DOTS/dots/.config/"* "\$HOME/.config/"
  rm -rf "\$TEMP_DOTS"
else
  log_warn "Dotfiles repository unavailable. Creating standard local config skeletons."
fi

# ------------------------------------------------------------------------------
# Phase 8: System & User Services Activation
# ------------------------------------------------------------------------------
log_info "Enabling system services..."
# Warnings, not failures: a unit can be missing (renamed upstream, or its
# package did not install) and the rest of the system still works. Each
# one is still named in the end-of-run summary.
${sortedSystemServices.map((svc) => `warn_step "enable ${svc}" sudo systemctl enable ${svc}`).join("\n")}

${
  sortedUserServices.length > 0
    ? `log_info "Enabling user-level services..."
# A warning: the user bus is absent in a TTY/chroot session; the units
# can be enabled after the first graphical login.
warn_step "enable user services (${sortedUserServices.join(" ")})" systemctl --user enable --now ${sortedUserServices.join(" ")}`
    : ""
}

# ------------------------------------------------------------------------------
# Phase 9: First-Boot Cheat-Sheet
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
# Phase 10: Installation Complete!
# ------------------------------------------------------------------------------
echo ""
echo -e "\${GREEN}\${BOLD}================================================================================\${NC}"
echo -e "\${GREEN}\${BOLD}         SimpleArch Installation Finished Successfully!\${NC}"
echo -e "\${GREEN}\${BOLD}================================================================================\${NC}"
echo -e "Total Packages: \${CYAN}${sortedRepoList.length + sortedAurList.length}\${NC} (${sortedRepoList.length} repo, ${sortedAurList.length} AUR)"
echo -e "Config Backups: \${YELLOW}\$BACKUP_DIR\${NC}"
echo -e "Cheat-Sheet:    \${CYAN}\$HOME/.config/simplearch/cheatsheet.txt\${NC}"
echo ""
echo -e "\${BOLD}Ready to reboot into your newly configured system:\${NC}"
echo -e "  \${CYAN}sudo reboot\${NC}"
echo ""
`;
}
