#!/bin/sh
# Runs install.sh against fake local releases, including rollback and lock contention.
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
			printf '#!/bin/sh\ncase $1 in\nhelp) %s ;;\nversion) %s && echo "gofunc v%s" ;;\n*) exit 1 ;;\nesac\n' "${2:-echo usage}" "$versioned" "$1" >"$work/$name/gofunc"
			chmod 755 "$work/$name/gofunc"
			printf 'v%s\n' "$1" >"$work/$name/lab-ui/index.html"
			touch "$work/$name/LICENSE"
			tar -czf "$dir/$name.tar.gz" -C "$work" "$name"
		done
	done
	(cd "$dir" && { sha256sum ./*.tar.gz 2>/dev/null || shasum -a 256 ./*.tar.gz; } | sed 's# \./# #' >SHA256SUMS)
}

install() {
	GOFUNC_RELEASES=file://$work GOFUNC_VERSION=$1 GOFUNC_PREFIX=${2:-$prefix} sh "$root/install.sh"
}

check() {
	if [ "$2" = "$3" ]; then
		printf 'ok   %s\n' "$1"
	else
		printf 'FAIL %s: got %s, want %s\n' "$1" "$2" "$3"
		exit 1
	fi
}

check_release() {
	check "$1: binary" "$("$prefix/bin/gofunc" version)" "gofunc v$2"
	check "$1: lab-ui" "$(cat "$prefix/share/gofunc/lab-ui/index.html")" "v$2"
}

# Intercept only the final binary rename, once the new UI is already in place.
mkdir "$work/tools"
cat >"$work/tools/mv" <<'EOF'
#!/bin/sh
set -eu
case "$1:$2" in
-f:*/.gofunc.*/new)
	case "$TEST_ACTION" in
	fail) exit 1 ;;
	interrupt)
		"$TEST_MV" "$@"
		kill -TERM "$PPID"
		exit 0
		;;
	compete)
		# Run the contender while the first install owns the lock.
		if PATH=$TEST_PATH GOFUNC_VERSION=9.9.9 sh "$TEST_INSTALLER" >"$TEST_LOG" 2>&1; then
			exit 1
		fi
		grep -q 'another install is active' "$TEST_LOG"
		;;
	esac
	;;
esac
exec "$TEST_MV" "$@"
EOF
chmod +x "$work/tools/mv"
real_mv=$(command -v mv)
original_path=$PATH

install_with_mv() {
	TEST_ACTION=$1 TEST_MV=$real_mv TEST_PATH=$original_path \
		TEST_INSTALLER=$root/install.sh TEST_LOG=$work/contender.log PATH=$work/tools:$original_path \
		GOFUNC_RELEASES=file://$work GOFUNC_VERSION=9.9.10 GOFUNC_PREFIX=$prefix sh "$root/install.sh"
}

release 1.0.0
release 9.9.9
release 9.9.10
release 9.9.11 false
# shellcheck disable=SC2016 # $0 is the path of the generated fake binary.
release 9.9.12 'case $0 in */bin/gofunc) exit 1 ;; esac'

check "TERM aborts a first install" "$(install_with_mv interrupt >/dev/null 2>&1 && echo installed || echo interrupted)" "interrupted"
check "interrupted first install leaves no binary" "$([ ! -e "$prefix/bin/gofunc" ] && echo absent)" "absent"
check "interrupted first install leaves no lab-ui" "$([ ! -e "$prefix/share/gofunc/lab-ui" ] && echo absent)" "absent"

install v9.9.9 >/dev/null
check "fresh install runs" "$("$prefix/bin/gofunc" version)" "gofunc v9.9.9"
check "fresh install has lab-ui" "$(cat "$prefix/share/gofunc/lab-ui/index.html")" "v9.9.9"

check "broken candidate is rejected before replacement" \
	"$(install 9.9.11 2>&1 | grep -c 'the new gofunc does not run')" "1"
check_release "broken candidate leaves the old release in place" 9.9.9

check "failed final rename aborts the upgrade" "$(install_with_mv fail >/dev/null 2>&1 && echo installed || echo failed)" "failed"
check_release "failed final rename restores the old release" 9.9.9

check "failed validation at the final path aborts the upgrade" \
	"$(install 9.9.12 2>&1 | grep -c 'the installed gofunc does not run')" "1"
check_release "failed final validation restores the old release" 9.9.9

check "TERM during replacement aborts the upgrade" "$(install_with_mv interrupt >/dev/null 2>&1 && echo installed || echo interrupted)" "interrupted"
check_release "TERM restores the old release" 9.9.9

touch "$prefix/share/gofunc/lab-ui/stale.js"
result=$(install_with_mv compete)
check "concurrent install is rejected by the lock" "$(grep -c 'another install is active' "$work/contender.log")" "1"
check "upgrade reports both versions" "$(printf '%s\n' "$result" | grep -c 'Replaced gofunc v9.9.9 with gofunc v9.9.10')" "1"
check_release "upgrade replaces both components" 9.9.10
check "upgrade drops stale assets" "$([ -e "$prefix/share/gofunc/lab-ui/stale.js" ] && echo kept || echo gone)" "gone"
check "completed installs leave no lock or staging directories" \
	"$(find "$prefix" \( -name '.install.lock' -o -name '.gofunc.*' -o -name '.lab-ui.*' \) -print)" ""

sed 's/^./x/' "$work/download/v9.9.9/SHA256SUMS" >"$work/sums" && mv "$work/sums" "$work/download/v9.9.9/SHA256SUMS"
check "tampered archive is rejected" "$(install v9.9.9 >/dev/null 2>&1 && echo installed || echo rejected)" "rejected"
check "rejected install keeps the old binary" "$("$prefix/bin/gofunc" version)" "gofunc v9.9.10"

check "release without a version command installs" "$(install v1.0.0 | grep -c 'Replaced gofunc v9.9.10 with gofunc v1.0.0')" "1"
check "pinning an older release replaces lab-ui" "$(cat "$prefix/share/gofunc/lab-ui/index.html")" "v1.0.0"

relative_prefix="local tools' install"
result=$(cd "$work" && unset SHELL && install 9.9.10 "$relative_prefix")
check "unset SHELL falls back to .profile" "$(printf '%s\n' "$result" | grep -c 'Add this line to ~/.profile:')" "1"
path_line=$(printf '%s\n' "$result" | grep '^  export PATH=')
check "printed PATH line works from another directory" \
	"$(sh -c "$path_line; command -v gofunc")" "$work/$relative_prefix/bin/gofunc"

fish_prefix="$work/fish tools"
result=$(SHELL=/usr/bin/fish install 9.9.10 "$fish_prefix")
check "fish PATH line quotes spaces" "$(printf '%s\n' "$result" | grep 'fish_add_path')" "  fish_add_path '$fish_prefix/bin'"

# Prevent a regression from hanging the suite if cp is called with the FIFO.
fifo_prefix=$work/fifo
mkdir -p "$fifo_prefix/bin" "$work/fifo-tools"
mkfifo "$fifo_prefix/bin/gofunc"
cat >"$work/fifo-tools/cp" <<'EOF'
#!/bin/sh
if [ "$1" = -pP ] && [ -p "$2" ]; then exit 1; fi
exec "$TEST_CP" "$@"
EOF
chmod +x "$work/fifo-tools/cp"
result=$(
	TEST_CP=$(command -v cp)
	export TEST_CP PATH="$work/fifo-tools:$PATH"
	install 9.9.10 "$fifo_prefix" 2>&1 || :
)
check "FIFO at the binary path is rejected before backup" \
	"$(printf '%s\n' "$result" | grep -c 'expected a regular file or symlink')" "1"

check "missing release fails" "$(install v0.0.0 >/dev/null 2>&1 && echo installed || echo failed)" "failed"
check "invalid version fails" "$(install 'v1;rm' >/dev/null 2>&1 && echo installed || echo failed)" "failed"
