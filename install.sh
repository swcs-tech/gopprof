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
case $prefix in
/*) ;;
*) prefix=$PWD/$prefix ;;
esac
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

binary=$bin_dir/gofunc
assets=$share_dir/lab-ui
lock=$share_dir/.install.lock
lock_held=0
tmp=
bin_stage=
ui_stage=
replacing=0

restore_binary() {
	# The staged file is gone only if it was renamed into place.
	if [ -e "$bin_stage/new" ]; then return 0; fi
	if [ -e "$bin_stage/previous" ] || [ -L "$bin_stage/previous" ]; then
		mv -f "$bin_stage/previous" "$binary"
	else
		rm -f "$binary"
	fi
}

restore_assets() {
	if [ ! -e "$ui_stage/new" ]; then
		mv "$assets" "$ui_stage/new" || return 1
	fi
	if [ -e "$ui_stage/previous" ] || [ -L "$ui_stage/previous" ]; then
		mv "$ui_stage/previous" "$assets"
	fi
}

cleanup() {
	status=$?
	trap - EXIT
	trap '' HUP INT TERM
	rollback_failed=0
	if [ "$replacing" = 1 ]; then
		restore_binary || rollback_failed=1
		restore_assets || rollback_failed=1
	fi
	if [ -n "$tmp" ]; then rm -rf "$tmp" || status=1; fi
	if [ "$rollback_failed" = 1 ]; then
		fail "rollback failed; lock retained at $lock and recovery files at $bin_stage and $ui_stage"
	fi
	if [ -n "$bin_stage" ]; then rm -rf "$bin_stage" || status=1; fi
	if [ -n "$ui_stage" ]; then rm -rf "$ui_stage" || status=1; fi
	if [ "$lock_held" = 1 ]; then rmdir "$lock" || status=1; fi
	exit "$status"
}

trap cleanup EXIT
# Defer interrupts until cleanup knows which temporary paths and lock we own.
interrupted=0
trap 'interrupted=1' HUP INT TERM
tmp=$(mktemp -d)
trap 'exit 1' HUP INT TERM
[ "$interrupted" = 0 ] || exit 1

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

# Keep staging and backups on the same filesystems as their targets.
mkdir -p "$bin_dir" "$share_dir"
trap 'interrupted=1' HUP INT TERM
if mkdir "$lock" 2>/dev/null; then
	lock_held=1
elif [ -d "$lock" ]; then
	fail "another install is active or left a lock at $lock"
else
	fail "could not create install lock at $lock"
fi
bin_stage=$(mktemp -d "$bin_dir/.gofunc.XXXXXXXX")
ui_stage=$(mktemp -d "$share_dir/.lab-ui.XXXXXXXX")
trap 'exit 1' HUP INT TERM
[ "$interrupted" = 0 ] || exit 1
cp "$src/gofunc" "$bin_stage/new"
chmod 755 "$bin_stage/new"
cp -R "$src/lab-ui" "$ui_stage/new"

# Every release has help; the version command only exists from v0.3.0.
"$bin_stage/new" help >/dev/null 2>&1 || fail "the new gofunc does not run on this machine"
previous=
[ ! -d "$binary" ] || fail "cannot replace directory $binary"
if [ -f "$binary" ] || [ -L "$binary" ]; then
	if [ -f "$binary" ] && [ -x "$binary" ]; then previous=$("$binary" version 2>/dev/null || true); fi
	cp -pP "$binary" "$bin_stage/previous"
elif [ -e "$binary" ]; then
	fail "cannot replace $binary: expected a regular file or symlink"
fi

replacing=1
if [ -e "$assets" ] || [ -L "$assets" ]; then
	mv "$assets" "$ui_stage/previous"
fi
mv "$ui_stage/new" "$assets"
mv -f "$bin_stage/new" "$binary"
"$binary" help >/dev/null 2>&1 || fail "the installed gofunc does not run on this machine"
replacing=0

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
	printf '\n%s is not in PATH.\n' "$bin_dir"
	shell=${SHELL:-}
	case ${shell##*/} in
	fish) rc= ;;
	zsh) rc=.zshrc ;;
	bash) rc=.bashrc ;;
	*) rc=.profile ;;
	esac
	if [ -z "$rc" ]; then
		# Fish accepts escaped backslashes and apostrophes inside single quotes.
		quoted=$(printf '%s\n' "$bin_dir" | sed "s/[\\\\']/\\\\&/g")
		printf "Run:\n  fish_add_path '%s'\n" "$quoted"
	else
		# Close the single-quoted string to insert a literal apostrophe.
		quoted=$(printf '%s\n' "$bin_dir" | sed "s/'/'\\\\''/g")
		printf 'Add this line to ~/%s:\n' "$rc"
		# shellcheck disable=SC2016 # $PATH stays literal so the shell expands it at startup.
		printf '  export PATH='\''%s'\'':"$PATH"\n' "$quoted"
		printf 'Then open a new terminal.\n'
	fi
	;;
esac
if ! command -v go >/dev/null 2>&1; then
	printf '\nInstall Go to run workloads with gofunc: https://go.dev/dl/\n'
fi
