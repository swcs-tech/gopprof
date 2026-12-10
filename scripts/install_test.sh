#!/bin/sh
# Runs install.sh against fake local releases: fresh install, upgrade, and a tampered archive.
set -eu

root=$(cd "$(dirname "$0")/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
prefix=$work/prefix

# Releases before v0.3.0 have no version command, so release 1.0.0 stands in for them.
release() {
	dir=$work/download/v$1
	mkdir -p "$dir"
	versioned=$([ "$1" = 1.0.0 ] && echo false || echo true)
	for os in linux darwin; do
		for arch in amd64 arm64; do
			name=gofunc_$1_${os}_${arch}
			mkdir -p "$work/$name/lab-ui"
			# shellcheck disable=SC2016 # $1 belongs to the generated fake binary.
			printf '#!/bin/sh\ncase $1 in\nhelp) echo usage ;;\nversion) %s && echo "gofunc v%s" ;;\n*) exit 1 ;;\nesac\n' "$versioned" "$1" >"$work/$name/gofunc"
			chmod 755 "$work/$name/gofunc"
			printf 'v%s\n' "$1" >"$work/$name/lab-ui/index.html"
			touch "$work/$name/LICENSE"
			tar -czf "$dir/$name.tar.gz" -C "$work" "$name"
		done
	done
	(cd "$dir" && { sha256sum ./*.tar.gz 2>/dev/null || shasum -a 256 ./*.tar.gz; } | sed 's# \./# #' >SHA256SUMS)
}

install() {
	GOFUNC_RELEASES=file://$work GOFUNC_VERSION=$1 GOFUNC_PREFIX=$prefix sh "$root/install.sh"
}

check() {
	if [ "$2" = "$3" ]; then
		printf 'ok   %s\n' "$1"
	else
		printf 'FAIL %s: got %s, want %s\n' "$1" "$2" "$3"
		exit 1
	fi
}

release 1.0.0
release 9.9.9
release 9.9.10

install v9.9.9 >/dev/null
check "fresh install runs" "$("$prefix/bin/gofunc" version)" "gofunc v9.9.9"
check "fresh install has lab-ui" "$(cat "$prefix/share/gofunc/lab-ui/index.html")" "v9.9.9"

touch "$prefix/share/gofunc/lab-ui/stale.js"
check "upgrade reports both versions" "$(install 9.9.10 | grep -c 'Replaced gofunc v9.9.9 with gofunc v9.9.10')" "1"
check "upgrade replaces the binary" "$("$prefix/bin/gofunc" version)" "gofunc v9.9.10"
check "upgrade replaces lab-ui" "$(cat "$prefix/share/gofunc/lab-ui/index.html")" "v9.9.10"
check "upgrade drops stale assets" "$([ -e "$prefix/share/gofunc/lab-ui/stale.js" ] && echo kept || echo gone)" "gone"

sed 's/^./x/' "$work/download/v9.9.9/SHA256SUMS" >"$work/sums" && mv "$work/sums" "$work/download/v9.9.9/SHA256SUMS"
check "tampered archive is rejected" "$(install v9.9.9 >/dev/null 2>&1 && echo installed || echo rejected)" "rejected"
check "rejected install keeps the old binary" "$("$prefix/bin/gofunc" version)" "gofunc v9.9.10"

check "release without a version command installs" "$(install v1.0.0 | grep -c 'Replaced gofunc v9.9.10 with gofunc v1.0.0')" "1"
check "pinning an older release replaces lab-ui" "$(cat "$prefix/share/gofunc/lab-ui/index.html")" "v1.0.0"

check "missing release fails" "$(install v0.0.0 >/dev/null 2>&1 && echo installed || echo failed)" "failed"
check "invalid version fails" "$(install 'v1;rm' >/dev/null 2>&1 && echo installed || echo failed)" "failed"
