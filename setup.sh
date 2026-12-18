#!/usr/bin/env bash
# setup.sh: install the brainstorm tooling on this machine.
#
#   1. Bun >= 1.2 (offers the official installer)
#   2. `bun install`, then `bun link`, so the global `brainstorm` command works everywhere (incl. PATH check)
#   3. The Claude skills `brainstorm` and `brainstorm-interactive`, symlinked into ~/.claude/skills so every
#      Claude session can use them; the skills stay owned by this checkout, a `git pull` updates them
#
# Usage: ./setup.sh [--instruct-only]
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CLAUDE_SKILLS_FOLDER="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/skills"
CLAUDE_BACKUP_FOLDER="${CLAUDE_CONFIG_DIR:-$HOME/.claude}/backups/brainstorm-setup"
INSTRUCT_ONLY=0
for argument in "$@"; do
  case "$argument" in
    --instruct-only) INSTRUCT_ONLY=1 ;;
  esac
done

ok()   { printf "  \033[32m✔\033[0m %s\n" "$1"; }
warn() { printf "  \033[33m•\033[0m %s\n" "$1"; }
fail() { printf "  \033[31m✘\033[0m %s\n" "$1"; }
step() { printf "\n\033[1m%s\033[0m\n" "$1"; }

# offer "prompt" → 0 to proceed. In --instruct-only mode always declines.
offer() {
  [[ "$INSTRUCT_ONLY" == "1" ]] && return 1
  local answer
  read -r -p "  $1 [y/N] " answer
  [[ "$answer" == "y" || "$answer" == "Y" ]]
}

step "1/3 Bun"
export PATH="$HOME/.bun/bin:$PATH"
if command -v bun >/dev/null 2>&1; then
  BUN_VERSION="$(bun --version)"
  ok "bun $BUN_VERSION found ($(command -v bun))"
  if [[ "$(printf '%s\n' "1.2.0" "$BUN_VERSION" | sort -V | head -1)" != "1.2.0" ]]; then
    warn "bun >= 1.2 is recommended (you have $BUN_VERSION); consider: bun upgrade"
  fi
else
  fail "bun not found"
  if offer "Install Bun now via the official installer (curl -fsSL https://bun.sh/install | bash)?"; then
    curl -fsSL https://bun.sh/install | bash
    export PATH="$HOME/.bun/bin:$PATH"
    command -v bun >/dev/null 2>&1 || { fail "bun still not found after install; open a new terminal and re-run ./setup.sh"; exit 1; }
    ok "bun $(bun --version) installed"
  else
    fail "Bun is required. Install it from https://bun.sh and re-run ./setup.sh"
    exit 1
  fi
fi

step "2/3 Dependencies and the global brainstorm command (bun install, bun link)"
if [[ "$INSTRUCT_ONLY" == "1" ]]; then
  warn "Would run: bun install && bun link (in $HERE)"
else
  if ( cd "$HERE" && bun install >/dev/null 2>&1 ); then
    ok "dependencies installed (bun install in $HERE)"
  else
    fail "bun install failed; run it yourself in $HERE, the board cannot build its page without it"
    exit 1
  fi
  if ! ( cd "$HERE" && bun link >/dev/null 2>&1 ); then
    warn "bun link failed; you can still run: bun \"$HERE/src/cli/main.ts\" <command>"
  fi
fi
if command -v brainstorm >/dev/null 2>&1; then
  ok "brainstorm is on your PATH ($(command -v brainstorm))"
else
  warn "brainstorm is not on your PATH in this shell (~/.bun/bin missing from PATH)"
  SHELL_RC="$HOME/.zshrc"; [[ "${SHELL:-}" == */bash ]] && SHELL_RC="$HOME/.bashrc"
  if ! grep -qs '\.bun/bin' "$SHELL_RC" 2>/dev/null; then
    if offer "Add 'export PATH=\"\$HOME/.bun/bin:\$PATH\"' to $SHELL_RC?"; then
      printf '\nexport PATH="$HOME/.bun/bin:$PATH"\n' >> "$SHELL_RC"
      ok "Added to $SHELL_RC; takes effect in new terminals"
    else
      warn "Then use: bun \"$HERE/src/cli/main.ts\" <command>, or add ~/.bun/bin to PATH yourself"
    fi
  else
    ok "$SHELL_RC already exports ~/.bun/bin; open a new terminal to pick it up"
  fi
fi

step "3/3 Claude skills (symlinked into $CLAUDE_SKILLS_FOLDER)"
# A skill already there under the same name is moved to the backup folder, never deleted: it may be an
# older copy someone edited by hand. A symlink is simply repointed.
mkdir -p "$CLAUDE_SKILLS_FOLDER"
for skill_folder in "$HERE"/skills/*/; do
  skill_name="$(basename "$skill_folder")"
  source_folder="${skill_folder%/}"
  live_path="$CLAUDE_SKILLS_FOLDER/$skill_name"
  if [[ -L "$live_path" && "$(readlink "$live_path")" == "$source_folder" ]]; then
    ok "$skill_name already linked"
    continue
  fi
  if [[ "$INSTRUCT_ONLY" == "1" ]]; then
    warn "Would link $live_path -> $source_folder"
    continue
  fi
  if [[ -L "$live_path" ]]; then
    rm "$live_path"
  elif [[ -e "$live_path" ]]; then
    mkdir -p "$CLAUDE_BACKUP_FOLDER"
    backup_path="$CLAUDE_BACKUP_FOLDER/$skill_name-$(date +%Y%m%d-%H%M%S)"
    mv "$live_path" "$backup_path"
    warn "moved the existing $skill_name to $backup_path"
  fi
  ln -s "$source_folder" "$live_path"
  ok "$skill_name linked ($live_path -> $source_folder)"
done

printf "\n\033[1mBrainstorm ready.\033[0m In any Claude session: /brainstorm, or /brainstorm-interactive for the board.\n"
