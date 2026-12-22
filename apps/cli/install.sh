#!/bin/sh
set -eu

RELEASES=${RATINGO_CLI_RELEASES:-https://github.com/eurusik/ratingo/releases/latest/download}
SYSTEM_DIR=/usr/local/bin
HOME_DIR="${HOME:-.}/.local/bin"

stop_with() {
  case "${RATINGO_LANG:-uk}" in
    en*) printf '%s\n' "$2" >&2 ;;
    *) printf '%s\n' "$1" >&2 ;;
  esac
  exit 1
}

unsupported() {
  stop_with \
    "Для цієї системи ($(uname -s) $(uname -m)) готової програми немає. Усі варіанти: https://github.com/eurusik/ratingo/releases/latest" \
    "There is no ready program for this system ($(uname -s) $(uname -m)). All builds: https://github.com/eurusik/ratingo/releases/latest"
}

libc_suffix() {
  [ "$1" = linux ] || return 0
  if [ -f /etc/alpine-release ] || ldd --version 2>&1 | grep -qi musl; then
    echo -musl
  fi
}

needs_cpp_runtime() {
  case "$1" in
    *-musl) [ ! -e /usr/lib/libstdc++.so.6 ] || [ ! -e /usr/lib/libgcc_s.so.1 ] ;;
    *) return 1 ;;
  esac
}

platform() {
  case "$(uname -s)" in
    Darwin) system=darwin ;;
    Linux) system=linux ;;
    *) unsupported ;;
  esac
  case "$(uname -m)" in
    arm64 | aarch64) machine=arm64 ;;
    x86_64 | amd64) machine=x64 ;;
    *) unsupported ;;
  esac
  echo "$system-$machine$(libc_suffix "$system")"
}

download() {
  if command -v curl >/dev/null 2>&1; then
    curl -fL --progress-bar "$1" -o "$2"
  elif command -v wget >/dev/null 2>&1; then
    wget -q -O "$2" "$1"
  else
    stop_with \
      'Потрібен curl або wget, щоб завантажити Ratingo.' \
      'curl or wget is needed to download Ratingo.'
  fi
}

install_dir() {
  if [ -n "${RATINGO_BIN_DIR:-}" ]; then
    echo "$RATINGO_BIN_DIR"
  elif [ -w "$SYSTEM_DIR" ]; then
    echo "$SYSTEM_DIR"
  else
    echo "$HOME_DIR"
  fi
}

file="ratingo-$(platform)"
if needs_cpp_runtime "$file"; then
  stop_with \
    'На цій системі бракує двох бібліотек. Встановіть їх і запустіть ще раз: apk add libstdc++ libgcc' \
    'Two libraries are missing on this system. Add them and run this again: apk add libstdc++ libgcc'
fi
target_dir=$(install_dir)
mkdir -p "$target_dir"
fresh=$(mktemp)
trap 'rm -f "$fresh"' EXIT

download "$RELEASES/$file" "$fresh" || stop_with \
  'Не вдалося завантажити Ratingo. Перевірте інтернет або спробуйте за кілька хвилин: новий реліз міг ще не зібратись.' \
  'Could not download Ratingo. Check the internet or try again in a few minutes: a new release may still be building.'
chmod 755 "$fresh"
mv "$fresh" "$target_dir/ratingo"
trap - EXIT

exec "$target_dir/ratingo" start
