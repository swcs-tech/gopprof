#!/bin/sh
# Install the gofunc CLI and its lab-ui assets on Linux or macOS without sudo.
#
#   curl -fsSL https://raw.githubusercontent.com/atharvamhaske/gofunc/main/install.sh | sh
#
# GOFUNC_VERSION  release to install, such as v0.2.1 (default: latest)
# GOFUNC_PREFIX   install root (default: ~/.local); uses bin/ and share/gofunc/
set -eu

releases=${GOFUNC_RELEASES:-https://github.com/atharvamhaske/gofunc/releases}
prefix=${GOFUNC_PREFIX:-$HOME/.local}
bin_dir=$prefix/bin
share_dir=$prefix/share/gofunc

fail() {
	printf 'gofunc install: %s\n' "$*" >&2
	exit 1
}

for tool in curl tar uname mktemp; do
	command -v "$tool" >/dev/null 2>&1 || fail "$tool is required"
done
if command -v sha256sum >/dev/null 2>&1; then
	sha256() { sha256sum "$1"; }
elif command -v shasum >/dev/null 2>&1; then
	sha256() { shasum -a 256 "$1"; }
else
	fail "sha256sum or shasum is required"
fi

case $(uname -s) in
Linux) os=linux ;;
Darwin) os=darwin ;;
*) fail "unsupported system $(uname -s); download a release from $releases" ;;
esac
case $(uname -m) in
x86_64 | amd64) arch=amd64 ;;
aarch64 | arm64) arch=arm64 ;;
*) fail "unsupported architecture $(uname -m); download a release from $releases" ;;
esac

version=${GOFUNC_VERSION:-latest}
if [ "$version" = latest ]; then
	# The /releases/latest redirect avoids the GitHub API rate limit.
	url=$(curl -fsSLI -o /dev/null -w '%{url_effective}' "$releases/latest") ||
		fail "could not resolve the latest release"
	version=${url##*/}
fi
version=${version#v}
case $version in
'' | *[!0-9A-Za-z.-]*) fail "invalid version '$version'" ;;
esac
name=gofunc_${version}_${os}_${arch}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
trap 'exit 1' HUP INT TERM

printf 'Downloading gofunc v%s for %s/%s\n' "$version" "$os" "$arch"
curl -fsSL -o "$tmp/$name.tar.gz" "$releases/download/v$version/$name.tar.gz" ||
	fail "could not download $name.tar.gz; check that v$version exists at $releases"
curl -fsSL -o "$tmp/SHA256SUMS" "$releases/download/v$version/SHA256SUMS" ||
	fail "could not download SHA256SUMS for v$version"

expected=
while read -r sum file; do
	if [ "$file" = "$name.tar.gz" ]; then expected=$sum; fi
done <"$tmp/SHA256SUMS"
[ -n "$expected" ] || fail "SHA256SUMS has no entry for $name.tar.gz"
actual=$(sha256 "$tmp/$name.tar.gz")
[ "${actual%% *}" = "$expected" ] || fail "checksum mismatch for $name.tar.gz; nothing was installed"

tar -xzf "$tmp/$name.tar.gz" -C "$tmp"
src=$tmp/$name
[ -f "$src/gofunc" ] && [ -f "$src/lab-ui/index.html" ] || fail "$name.tar.gz is missing gofunc or lab-ui"

previous=
if [ -x "$bin_dir/gofunc" ]; then previous=$("$bin_dir/gofunc" version 2>/dev/null || true); fi

# Stage beside the targets and rename into place, so a failed copy leaves the old install working.
mkdir -p "$bin_dir" "$share_dir"
rm -rf "$share_dir/.lab-ui.new" "$share_dir/.lab-ui.old"
cp "$src/gofunc" "$bin_dir/.gofunc.new"
chmod 755 "$bin_dir/.gofunc.new"
cp -R "$src/lab-ui" "$share_dir/.lab-ui.new"
if [ -d "$share_dir/lab-ui" ]; then mv "$share_dir/lab-ui" "$share_dir/.lab-ui.old"; fi
mv "$share_dir/.lab-ui.new" "$share_dir/lab-ui"
mv -f "$bin_dir/.gofunc.new" "$bin_dir/gofunc"
rm -rf "$share_dir/.lab-ui.old"

# Every release has help; the version command only exists from v0.3.0.
"$bin_dir/gofunc" help >/dev/null 2>&1 || fail "the installed gofunc does not run on this machine"
installed="gofunc v$version"
if [ -n "$previous" ] && [ "$previous" != "$installed" ]; then
	printf 'Replaced %s with %s at %s\n' "$previous" "$installed" "$bin_dir/gofunc"
else
	printf 'Installed %s at %s\n' "$installed" "$bin_dir/gofunc"
fi

case ":$PATH:" in
*":$bin_dir:"*)
	found=$(command -v gofunc || true)
	if [ "$found" != "$bin_dir/gofunc" ]; then
		printf '\nNote: %s comes first in PATH. Remove it or move %s earlier.\n' "$found" "$bin_dir"
	fi
	;;
*)
	printf '\n%s is not in PATH. Add it with:\n' "$bin_dir"
	case ${SHELL##*/} in
	fish) rc= ;;
	zsh) rc=.zshrc ;;
	bash) rc=.bashrc ;;
	*) rc=.profile ;;
	esac
	if [ -z "$rc" ]; then
		printf '  fish_add_path %s\n' "$bin_dir"
	else
		# shellcheck disable=SC2016 # $PATH stays literal so the shell expands it at startup.
		printf '  echo '\''export PATH="%s:$PATH"'\'' >> ~/%s\n' "$bin_dir" "$rc"
	fi
	printf 'Then open a new terminal.\n'
	;;
esac
if ! command -v go >/dev/null 2>&1; then
	printf '\nInstall Go to run workloads with gofunc: https://go.dev/dl/\n'
fi
