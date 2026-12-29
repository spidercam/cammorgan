#!/usr/bin/env bash
# Probe the production hostnames after Cloudflare Workers Builds deploys.
#
# https://cammorgan.com/ and http://www.cammorgan.com/ must 301 or 308 to
# https://www.cammorgan.com/. http://cammorgan.com/ must 301 or 308 to
# https://cammorgan.com/ (which then redirects to www) or directly to
# https://www.cammorgan.com/.
#
# Each HTML URL must return 200, or a 301/308 that stays on the allowed hosts
# and ends in 200. A 200 must carry the Worker security headers: nosniff,
# X-Frame-Options: DENY, and Strict-Transport-Security max-age=31536000.
# Any other status fails the attempt.
#
# HTML from datacenter IPs is often a Cloudflare bot challenge (403 with
# cf-mitigated: challenge) even while the Worker is healthy. That response is
# not a 200, so it does not pass on its own. The same hostname must then serve
# /robots.txt or /favicon.svg with 200 or a 301/308 that lands on 200, and
# that response must carry the Worker headers. A dropped route fails here.
# A 403 without the challenge header does not take this path.
#
# https://www.cammorgan.com/assets/pdfs/does-not-exist.pdf must return 404 with
# the not-found page and the Worker headers. An HTML path is not used for
# this: a datacenter request for one is challenged before the Worker answers.
# Both portfolio and resume PDFs must return 200 application/pdf with the
# Worker headers.
#
# Each request is tried up to 4 times. Between failures the script sleeps 1s,
# then 2s, then 4s. Each attempt uses --max-time 20, so one request stays
# under two minutes. Transport errors and HTTP 408, 429, 500, 502, 503, 504,
# and the Cloudflare 52x codes are retried. Any other status, including 404, is
# final for that attempt, as is a 200 of the wrong content type. The probe loop
# still repeats attempts until CHECK_ATTEMPTS (default 30), with CHECK_INTERVAL
# between them, and still requires CHECK_CONSECUTIVE healthy passes. A persistent
# failure still fails the job. curl's own --retry is not used: with --dump-header
# it appends every attempt, and the first 5xx Content-Type would hide a later
# 200.
#
# Each https hostname being checked (cammorgan.com and www.cammorgan.com by
# default) must present a certificate with more than CERT_MIN_DAYS whole days
# left (default 21). The days remaining are printed, and written to
# GITHUB_STEP_SUMMARY when that file is set. 21 days or fewer fails the job
# with a ::error:: line that names the domain and the notAfter date. A handshake
# that fails is retried up to 4 times (sleep 2s, then 4s, then 8s). A certificate
# that parses and is inside the failure window is not. This runs once, after
# the hostname probes, and does not change the Workers Builds wait.
#
# Set WAIT_FOR_WORKERS_BUILD=1 on push. Workers Builds runs outside GitHub
# Actions; this polls the "Workers Builds: cammorgan" check for GITHUB_SHA
# before probing so a green result is not the previous deployment. A failed
# check fails the job. A missing check fails the job when this commit is still
# the branch tip (Cloudflare did not see the push). When a newer commit is
# already on the branch, Workers Builds skips this SHA and never posts the
# check; probing the live site then is the signal, instead of waiting out the
# timeout. The wait defaults to 45 minutes because a queued build can sit much
# longer than the usual minute. Schedule and manual runs leave the flag unset
# and probe immediately. After a successful build, probes still retry. An
# outage that recovers inside that window does not fail the job. One that is
# still going when the attempts run out does.
#
# GitHub 403 and 429 responses that are rate limits are retried during the
# wait. HTTP 401 and a real permission error fail it.

set -euo pipefail

export LC_ALL=C

CHECK_ATTEMPTS="${CHECK_ATTEMPTS:-30}"
CHECK_INTERVAL="${CHECK_INTERVAL:-20}"
CHECK_CONSECUTIVE="${CHECK_CONSECUTIVE:-2}"
CHECK_ALLOW_HOSTS="${CHECK_ALLOW_HOSTS:-cammorgan.com,www.cammorgan.com}"
CHECK_ALLOW_HTTP="${CHECK_ALLOW_HTTP:-0}"
WAIT_FOR_WORKERS_BUILD="${WAIT_FOR_WORKERS_BUILD:-0}"
WAIT_TIMEOUT_SECONDS="${WAIT_TIMEOUT_SECONDS:-2700}"
WAIT_INTERVAL="${WAIT_INTERVAL:-20}"
WORKERS_BUILD_CHECK_NAME="${WORKERS_BUILD_CHECK_NAME:-Workers Builds: cammorgan}"
CURL_MAX_TIME="${CURL_MAX_TIME:-20}"
CERT_MIN_DAYS="${CERT_MIN_DAYS:-21}"
CERT_TIMEOUT="${CERT_TIMEOUT:-20}"
SUPERSEDED_TIP=""
SUPERSEDED_AHEAD=""

if [[ $# -eq 0 ]]; then
	set -- https://www.cammorgan.com/ https://cammorgan.com/
fi

tmpdir=$(mktemp -d)
trap 'rm -rf "$tmpdir"' EXIT

host_allowed() {
	local host="$1"
	local list=",${CHECK_ALLOW_HOSTS},"
	[[ "$list" == *",${host},"* ]]
}

py_host() {
	python3 -c 'import sys; from urllib.parse import urlparse; print(urlparse(sys.argv[1]).hostname or "")' "$1"
}

py_origin() {
	python3 -c 'import sys; from urllib.parse import urlparse; u=urlparse(sys.argv[1]); print(f"{u.scheme}://{u.netloc}")' "$1"
}

py_join() {
	python3 -c 'import sys; from urllib.parse import urljoin; print(urljoin(sys.argv[1], sys.argv[2]))' "$1" "$2"
}

py_scheme() {
	python3 -c 'import sys; from urllib.parse import urlparse; print(urlparse(sys.argv[1]).scheme)' "$1"
}

# kind is "www" (https://www.cammorgan.com/) or "https-apex-or-www".
redirect_target_ok() {
	python3 -c 'import sys; from urllib.parse import urlparse
url, kind = sys.argv[1], sys.argv[2]
u = urlparse(url)
path = u.path or "/"
host = (u.hostname or "").lower()
ok = (
    u.scheme == "https"
    and path in ("/", "")
    and not u.query
    and not u.fragment
    and (
        (kind == "www" and host == "www.cammorgan.com")
        or (kind == "https-apex-or-www" and host in ("cammorgan.com", "www.cammorgan.com"))
    )
)
sys.exit(0 if ok else 1)' "$1" "$2"
}

header_has() {
	local file="$1"
	local name="$2"
	local expected_lc="$3"
	local value
	local value_lc

	value=$(header_value "$file" "$name" || true)
	value_lc=$(printf '%s' "$value" | tr '[:upper:]' '[:lower:]')
	[[ "$value_lc" == *"$expected_lc"* ]]
}

require_worker_headers() {
	local hdr="$1"
	local label="$2"

	if ! header_has "$hdr" "x-content-type-options" "nosniff"; then
		echo "fail ${label} (missing X-Content-Type-Options: nosniff)" >&2
		return 1
	fi
	if ! header_has "$hdr" "x-frame-options" "deny"; then
		echo "fail ${label} (missing X-Frame-Options: DENY)" >&2
		return 1
	fi
	if ! header_has "$hdr" "strict-transport-security" "max-age=31536000"; then
		echo "fail ${label} (missing Strict-Transport-Security max-age=31536000)" >&2
		return 1
	fi
}

header_value() {
	local file="$1"
	local name="$2"
	# mawk (Ubuntu's awk) has no IGNORECASE. Compare lowercased lines.
	awk -v name="$name" '
		{
			sub(/\r$/, "")
			line = tolower($0)
			key = tolower(name) ":"
			if (substr(line, 1, length(key)) == key) {
				sub(/^[^:]*:[[:space:]]*/, "")
				print
				exit
			}
		}' "$file"
}

# One request, retried on transport failure and on a short list of transient
# HTTP statuses. Body and header files are cleared on every attempt so the
# caller reads only the last response. Other statuses, including 301 and 404,
# return immediately. Sleeps 1s, 2s, 4s. Four attempts of --max-time 20 stay
# under two minutes. curl --retry is not used: combined with --dump-header it
# would append every attempt, and the first 5xx Content-Type would hide a
# later 200.
#
# Prints the HTTP status. Returns non-zero when the last attempt is a transport
# error; the caller records 000. The last curl stderr is left in the err file.
curl_probe() {
	local url="$1"
	local prefix="$2"
	local attempt delay status code
	delay=1
	for attempt in 1 2 3 4; do
		: >"${prefix}.hdr"
		: >"${prefix}.body"
		: >"${prefix}.err"
		status=0
		code=$(
			curl -sS --max-time "$CURL_MAX_TIME" --connect-timeout 10 --max-redirs 0 \
				--dump-header "${prefix}.hdr" \
				--output "${prefix}.body" \
				-A "cammorgan-domain-check/1.0" \
				-H "Cache-Control: no-cache" \
				-H "Pragma: no-cache" \
				-w "%{http_code}" \
				"$url" 2>"${prefix}.err"
		) || status=$?
		code="${code%% *}"
		code="${code//$'\r'/}"
		if [[ "$status" -eq 0 ]]; then
			case "$code" in
			408 | 429 | 500 | 502 | 503 | 504 | 520 | 521 | 522 | 523 | 524 | 525 | 526 | 527) ;;
			*)
				printf '%s' "$code"
				return 0
				;;
			esac
		fi
		if ((attempt == 4)); then
			if [[ "$status" -ne 0 ]]; then
				return "$status"
			fi
			printf '%s' "$code"
			return 0
		fi
		echo "request failed (curl ${status}, http ${code:-none}); retrying in ${delay}s (attempt ${attempt}/4)" >&2
		sleep "$delay"
		delay=$((delay * 2))
	done
}

fetch_url() {
	local url="$1"
	local prefix="$2"
	local code=""

	if ! code=$(curl_probe "$url" "$prefix"); then
		code="000"
	fi
	if [[ -z "$code" ]]; then
		code="000"
	fi
	printf '%s' "$code" >"${prefix}.code"
}

is_challenge() {
	local code="$1"
	local hdr="$2"
	local body="$3"
	local mitigated
	local mitigated_lc

	[[ "$code" == "403" ]] || return 1
	mitigated=$(header_value "$hdr" "cf-mitigated" || true)
	mitigated_lc=$(printf '%s' "$mitigated" | tr '[:upper:]' '[:lower:]')
	if [[ "$mitigated_lc" == *challenge* ]]; then
		return 0
	fi
	if grep -q -F "Just a moment" "$body" && grep -q -F "challenges.cloudflare.com" "$body"; then
		return 0
	fi
	return 1
}

# Writes status (ok, challenge, or fail) and a one-line description.
follow_chain() {
	local start="$1"
	local status_file="$2"
	local desc_file="$3"
	local url="$start"
	local seen="|"
	local desc=""
	local prefix
	local code
	local location
	local next
	local scheme
	local host
	local err_line

	for _hop in 1 2 3 4 5 6; do
		if [[ "$seen" == *"|${url}|"* ]]; then
			printf '%s' "fail" >"$status_file"
			printf '%s' "${desc} -> redirect loop at ${url}" >"$desc_file"
			return 0
		fi
		seen="${seen}${url}|"
		prefix=$(mktemp "${tmpdir}/hop.XXXXXX")
		fetch_url "$url" "$prefix"
		code=$(cat "${prefix}.code")
		if [[ -n "$desc" ]]; then
			desc="${desc} -> "
		fi
		desc="${desc}${code} ${url}"
		if [[ "$code" == "000" ]]; then
			err_line=$(head -n 1 "${prefix}.err" || true)
			if [[ -n "$err_line" ]]; then
				desc="${desc} (${err_line})"
			fi
			printf '%s' "fail" >"$status_file"
			printf '%s' "$desc" >"$desc_file"
			return 0
		fi
		if [[ "$code" == "200" ]]; then
			cp "${prefix}.hdr" "${tmpdir}/last.hdr"
			printf '%s' "ok" >"$status_file"
			printf '%s' "$desc" >"$desc_file"
			return 0
		fi
		if [[ "$code" == "301" || "$code" == "308" ]]; then
			location=$(header_value "${prefix}.hdr" "location" || true)
			if [[ -z "$location" ]]; then
				printf '%s' "fail" >"$status_file"
				printf '%s' "${desc} (missing Location)" >"$desc_file"
				return 0
			fi
			next=$(py_join "$url" "$location")
			scheme=$(py_scheme "$next")
			host=$(py_host "$next")
			if [[ "$scheme" != "https" && "$CHECK_ALLOW_HTTP" != "1" ]]; then
				printf '%s' "fail" >"$status_file"
				printf '%s' "${desc} -> ${next} (redirect is not https)" >"$desc_file"
				return 0
			fi
			if ! host_allowed "$host"; then
				printf '%s' "fail" >"$status_file"
				printf '%s' "${desc} -> ${next} (redirect left the site)" >"$desc_file"
				return 0
			fi
			url="$next"
			continue
		fi
		if is_challenge "$code" "${prefix}.hdr" "${prefix}.body"; then
			printf '%s' "challenge" >"$status_file"
			printf '%s' "${desc} (cf-mitigated: challenge)" >"$desc_file"
			return 0
		fi
		printf '%s' "fail" >"$status_file"
		printf '%s' "$desc" >"$desc_file"
		return 0
	done

	printf '%s' "fail" >"$status_file"
	printf '%s' "${desc} (too many redirects)" >"$desc_file"
}

check_one() {
	local url="$1"
	local status_file="${tmpdir}/status"
	local desc_file="${tmpdir}/desc"
	local asset_status="${tmpdir}/asset-status"
	local asset_desc="${tmpdir}/asset-desc"
	local result
	local desc
	local origin
	local asset
	local aresult
	local adesc

	follow_chain "$url" "$status_file" "$desc_file"
	result=$(cat "$status_file")
	desc=$(cat "$desc_file")
	if [[ "$result" == "ok" ]]; then
		require_worker_headers "${tmpdir}/last.hdr" "$desc" || return 1
		echo "ok ${desc}"
		return 0
	fi
	if [[ "$result" == "challenge" ]]; then
		origin=$(py_origin "$url")
		for asset in "${origin}/robots.txt" "${origin}/favicon.svg"; do
			follow_chain "$asset" "$asset_status" "$asset_desc"
			aresult=$(cat "$asset_status")
			adesc=$(cat "$asset_desc")
			if [[ "$aresult" == "ok" ]]; then
				if require_worker_headers "${tmpdir}/last.hdr" "$adesc"; then
					echo "ok ${desc}; asset ${adesc}"
					return 0
				fi
			else
				echo "asset not accepted: ${adesc}" >&2
			fi
		done
		echo "fail ${desc}; static assets were not 200 or a 301/308 to 200" >&2
		return 1
	fi
	echo "fail ${desc}" >&2
	return 1
}

# First hop only. kind is "www" or "https-apex-or-www".
assert_redirect() {
	local url="$1"
	local kind="$2"
	local prefix
	local code
	local location
	local next

	prefix=$(mktemp "${tmpdir}/redir.XXXXXX")
	fetch_url "$url" "$prefix"
	code=$(cat "${prefix}.code")
	if [[ "$code" != "301" && "$code" != "308" ]]; then
		echo "fail ${code} ${url} (expected 301 or 308)" >&2
		return 1
	fi
	location=$(header_value "${prefix}.hdr" "location" || true)
	if [[ -z "$location" ]]; then
		echo "fail ${code} ${url} (missing Location)" >&2
		return 1
	fi
	next=$(py_join "$url" "$location")
	if ! redirect_target_ok "$next" "$kind"; then
		echo "fail ${code} ${url} -> ${next} (unexpected redirect target)" >&2
		return 1
	fi
	echo "ok ${code} ${url} -> ${next}"
}

check_missing_pdf() {
	local url="https://www.cammorgan.com/assets/pdfs/does-not-exist.pdf"
	local prefix
	local code
	local ctype
	local ctype_lc

	prefix=$(mktemp "${tmpdir}/missing.XXXXXX")
	fetch_url "$url" "$prefix"
	code=$(cat "${prefix}.code")
	ctype=$(header_value "${prefix}.hdr" "content-type" || true)
	ctype_lc=$(printf '%s' "$ctype" | tr '[:upper:]' '[:lower:]')
	if [[ "$code" != "404" ]]; then
		echo "fail ${code} ${url} (expected 404)" >&2
		return 1
	fi
	if [[ "$ctype_lc" != text/html* ]]; then
		echo "fail ${code} ${url} content-type ${ctype:-missing} (expected text/html)" >&2
		return 1
	fi
	if ! grep -q -F "Page not found" "${prefix}.body"; then
		echo "fail ${code} ${url} (404 body is not the not-found page)" >&2
		return 1
	fi
	require_worker_headers "${prefix}.hdr" "$url" || return 1
	echo "ok ${code} ${url}"
}

check_pdf() {
	local url="$1"
	local prefix
	local code
	local ctype
	local ctype_lc

	prefix=$(mktemp "${tmpdir}/pdf.XXXXXX")
	fetch_url "$url" "$prefix"
	code=$(cat "${prefix}.code")
	ctype=$(header_value "${prefix}.hdr" "content-type" || true)
	ctype_lc=$(printf '%s' "$ctype" | tr '[:upper:]' '[:lower:]')
	if [[ "$code" != "200" ]]; then
		echo "fail ${code} ${url} (expected 200)" >&2
		return 1
	fi
	if [[ "$ctype_lc" != application/pdf* ]]; then
		echo "fail ${code} ${url} content-type ${ctype:-missing} (expected application/pdf)" >&2
		return 1
	fi
	require_worker_headers "${prefix}.hdr" "$url" || return 1
	echo "ok ${code} ${url}"
}

check_all() {
	local url
	local failed=0

	if ! assert_redirect "https://cammorgan.com/" "www"; then
		failed=1
	fi
	if ! assert_redirect "http://www.cammorgan.com/" "www"; then
		failed=1
	fi
	if ! assert_redirect "http://cammorgan.com/" "https-apex-or-www"; then
		failed=1
	fi
	for url in "$@"; do
		if ! check_one "$url"; then
			failed=1
		fi
	done
	if ! check_missing_pdf; then
		failed=1
	fi
	if ! check_pdf "https://www.cammorgan.com/assets/pdfs/Cameron-Morgan_Portfolio.pdf"; then
		failed=1
	fi
	if ! check_pdf "https://www.cammorgan.com/assets/pdfs/Cameron-Morgan_Resume.pdf"; then
		failed=1
	fi
	return "$failed"
}

parse_workers_check() {
	local name="$1"
	python3 -c 'import json, sys
name = sys.argv[1]
try:
    data = json.load(sys.stdin)
except json.JSONDecodeError:
    sys.exit(2)
runs = [c for c in data.get("check_runs", []) if c.get("name") == name]
runs.sort(key=lambda c: c.get("started_at") or "")
if not runs:
    sys.stdout.write("\n")
else:
    c = runs[-1]
    status = c.get("status") or ""
    conclusion = c.get("conclusion") or ""
    url = c.get("html_url") or ""
    sys.stdout.write(status + "\t" + conclusion + "\t" + url + "\n")
' "$name"
}

# Auth and permission errors will not succeed on a later poll. Rate limits will.
# gh prints rate limits as HTTP 403 or HTTP 429, which used to match the old
# "any 403" abort and fail the job during a burst of pushes.
github_api_denied() {
	local file="$1"
	if grep -Eiq 'rate limit|secondary rate|HTTP 429' "$file"; then
		return 1
	fi
	grep -Eq 'HTTP 401|HTTP 403|Resource not accessible|Bad credentials' "$file"
}

# 0 when the pushed branch tip is a descendant of GITHUB_SHA. Workers Builds
# does not post a check for a commit that is no longer the branch tip. 1 when
# this commit is still the tip, history diverged, or the lookup failed. A
# failed lookup keeps the caller waiting, which preserves the 45 minute
# failure when Cloudflare never saw the only push.
commit_was_superseded() {
	local ref tip line status ahead behind errf
	SUPERSEDED_TIP=""
	SUPERSEDED_AHEAD=""
	ref="${GITHUB_REF_NAME:-}"
	if [[ -z "$ref" || -z "${GITHUB_SHA:-}" || -z "${GITHUB_REPOSITORY:-}" ]]; then
		return 1
	fi
	# The ref is interpolated into the API path.
	if [[ ! "$ref" =~ ^[A-Za-z0-9._/-]+$ ]]; then
		echo "GITHUB_REF_NAME is not a branch name; still waiting for Workers Builds" >&2
		return 1
	fi
	errf="${tmpdir}/gh.tip.err"
	if ! tip="$(gh api "repos/${GITHUB_REPOSITORY}/commits/${ref}" --jq .sha 2>"$errf")"; then
		echo "Could not read the tip of ${ref}; still waiting for Workers Builds" >&2
		cat "$errf" >&2
		return 1
	fi
	tip="${tip//$'\r'/}"
	tip="${tip//$'\n'/}"
	if [[ "$tip" == "$GITHUB_SHA" ]]; then
		return 1
	fi
	if ! line="$(
		gh api "repos/${GITHUB_REPOSITORY}/compare/${GITHUB_SHA}...${ref}" \
			--jq '[.status, (.ahead_by|tostring), (.behind_by|tostring)] | join("\t")' \
			2>"$errf"
	)"; then
		echo "Could not compare ${GITHUB_SHA} with ${ref}; still waiting for Workers Builds" >&2
		cat "$errf" >&2
		return 1
	fi
	line="${line//$'\r'/}"
	status="${line%%$'\t'*}"
	line="${line#*$'\t'}"
	ahead="${line%%$'\t'*}"
	behind="${line#*$'\t'}"
	# "ahead" with behind 0 means this SHA is an ancestor of the branch tip.
	if [[ "$status" == "ahead" && "$behind" == "0" && "$ahead" != "0" ]]; then
		SUPERSEDED_TIP="$tip"
		SUPERSEDED_AHEAD="$ahead"
		return 0
	fi
	return 1
}

note_superseded_probe() {
	local why="$1"
	echo "${why}"
	echo "${GITHUB_REF_NAME} is at ${SUPERSEDED_TIP} (${SUPERSEDED_AHEAD} commit(s) ahead of ${GITHUB_SHA})."
	echo "Cloudflare skips a build that is no longer the branch tip. Probing the live domains."
}

wait_for_workers_build() {
	local deadline
	local now
	local json
	local info
	local status
	local rest
	local conclusion
	local url
	local errf

	if [[ "$WAIT_FOR_WORKERS_BUILD" != "1" ]]; then
		return 0
	fi
	if [[ -z "${GITHUB_REPOSITORY:-}" || -z "${GITHUB_SHA:-}" ]]; then
		echo "WAIT_FOR_WORKERS_BUILD=1 requires GITHUB_REPOSITORY and GITHUB_SHA" >&2
		return 1
	fi
	if ! command -v gh >/dev/null 2>&1; then
		echo "gh is required to wait for the Workers Builds check" >&2
		return 1
	fi

	deadline=$(($(date +%s) + WAIT_TIMEOUT_SECONDS))
	echo "Waiting up to ${WAIT_TIMEOUT_SECONDS}s for '${WORKERS_BUILD_CHECK_NAME}' on ${GITHUB_SHA}"
	while true; do
		now=$(date +%s)
		errf="${tmpdir}/gh.err"
		if ! json=$(gh api "repos/${GITHUB_REPOSITORY}/commits/${GITHUB_SHA}/check-runs?per_page=100" 2>"$errf"); then
			if github_api_denied "$errf"; then
				echo "Cannot read GitHub check runs. This job needs checks: read." >&2
				cat "$errf" >&2
				return 1
			fi
			echo "GitHub API error while waiting for Workers Builds; retrying" >&2
			cat "$errf" >&2
		else
			info=""
			if ! info=$(printf '%s' "$json" | parse_workers_check "$WORKERS_BUILD_CHECK_NAME"); then
				echo "Could not parse Workers Builds check runs; retrying" >&2
				info=""
			fi
			if [[ -n "$info" ]]; then
				status=${info%%$'\t'*}
				rest=${info#*$'\t'}
				conclusion=${rest%%$'\t'*}
				url=${rest#*$'\t'}
				echo "Workers Builds check status=${status} conclusion=${conclusion:-pending} ${url}"
				if [[ "$status" == "completed" ]]; then
					if [[ "$conclusion" == "success" ]]; then
						echo "Workers Builds completed successfully. Probing domains."
						return 0
					fi
					if [[ "$conclusion" == "cancelled" || "$conclusion" == "skipped" ]] && commit_was_superseded; then
						note_superseded_probe "Workers Builds concluded '${conclusion}' for ${GITHUB_SHA} (${url})."
						return 0
					fi
					echo "Workers Builds concluded '${conclusion}'." >&2
					return 1
				fi
			elif commit_was_superseded; then
				note_superseded_probe "Workers Builds did not post '${WORKERS_BUILD_CHECK_NAME}' for ${GITHUB_SHA}."
				return 0
			else
				echo "Workers Builds check is not listed yet."
			fi
		fi
		if ((now >= deadline)); then
			echo "Timed out waiting for Workers Builds." >&2
			return 1
		fi
		sleep "$WAIT_INTERVAL"
	done
}

append_step_summary() {
	local line="$1"

	if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then
		printf '%s\n' "$line" >>"$GITHUB_STEP_SUMMARY"
	fi
}

# Leaf certificate notAfter for this hostname. Whole days are truncated toward
# zero. A certificate that is already expired reports 0 or a negative count.
check_certificate() {
	local host="$1"
	local raw
	local expiry
	local end_epoch
	local now
	local days
	local attempt
	local delay

	# Handshake failures are retried. A certificate that parses, including one
	# inside the failure window, is not. Sleeps 2s, 4s, 8s between four attempts:
	# under two minutes with the 20s timeout on each attempt.
	delay=2
	raw=""
	for attempt in 1 2 3 4; do
		raw=$(
			timeout "$CERT_TIMEOUT" openssl s_client \
				-connect "${host}:443" -servername "$host" </dev/null 2>/dev/null \
				| openssl x509 -noout -enddate 2>/dev/null || true
		)
		raw=$(printf '%s\n' "$raw" | awk '/^notAfter=/{ print; exit }')
		if [[ -n "$raw" ]]; then
			break
		fi
		if ((attempt == 4)); then
			echo "certificate ${host}: could not read notAfter" >&2
			echo "::error::${host} certificate expiry could not be read"
			append_step_summary "| ${host} | unreadable |  |"
			return 1
		fi
		echo "certificate ${host} read failed; retrying in ${delay}s (attempt ${attempt}/4)" >&2
		sleep "$delay"
		delay=$((delay * 2))
	done
	expiry="${raw#notAfter=}"
	if ! end_epoch=$(
		python3 -c '
import sys
from datetime import datetime, timezone
dt = datetime.strptime(sys.argv[1].strip(), "%b %d %H:%M:%S %Y %Z").replace(tzinfo=timezone.utc)
print(int(dt.timestamp()))
' "$expiry" 2>/dev/null
	); then
		echo "certificate ${host}: could not parse notAfter '${expiry}'" >&2
		echo "::error::${host} certificate expiry date '${expiry}' could not be parsed"
		append_step_summary "| ${host} | ${expiry} |  |"
		return 1
	fi
	now=$(date -u +%s)
	days=$(((end_epoch - now) / 86400))
	echo "certificate ${host} expires ${expiry} (${days} days remaining)"
	append_step_summary "| ${host} | ${expiry} | ${days} |"
	if ((days <= CERT_MIN_DAYS)); then
		echo "::error::${host} certificate expires ${expiry} (${days} days remaining)"
		return 1
	fi
}

check_certificates() {
	local url
	local host
	local seen="|"
	local failed=0
	local wrote_header=0

	if ! command -v openssl >/dev/null 2>&1 || ! command -v timeout >/dev/null 2>&1; then
		echo "::error::openssl and timeout are required to read certificate expiry"
		return 1
	fi

	for url in "$@"; do
		host=$(py_host "$url")
		if [[ -z "$host" ]]; then
			echo "::error::certificate check has no hostname in ${url}"
			failed=1
			continue
		fi
		if [[ "$seen" == *"|${host}|"* ]]; then
			continue
		fi
		seen="${seen}${host}|"
		if [[ "$wrote_header" -eq 0 ]]; then
			append_step_summary ""
			append_step_summary "### TLS certificates"
			append_step_summary ""
			append_step_summary "| Domain | Expires | Days remaining |"
			append_step_summary "| --- | --- | --- |"
			wrote_header=1
		fi
		if ! check_certificate "$host"; then
			failed=1
		fi
	done
	return "$failed"
}

main() {
	local attempt=0
	local streak=0
	local probes_failed=0

	wait_for_workers_build
	echo "Checking: $*"
	while ((streak < CHECK_CONSECUTIVE)); do
		attempt=$((attempt + 1))
		if ((attempt > CHECK_ATTEMPTS)); then
			echo "domain-check: failed after ${CHECK_ATTEMPTS} attempts" >&2
			probes_failed=1
			break
		fi
		echo "domain-check: attempt ${attempt}/${CHECK_ATTEMPTS}"
		if check_all "$@"; then
			streak=$((streak + 1))
			echo "domain-check: healthy ${streak}/${CHECK_CONSECUTIVE}"
		else
			streak=0
			echo "domain-check: not healthy yet" >&2
		fi
		if ((streak < CHECK_CONSECUTIVE && attempt < CHECK_ATTEMPTS)); then
			sleep "$CHECK_INTERVAL"
		fi
	done
	if ! check_certificates "$@"; then
		probes_failed=1
	fi
	if [[ "$probes_failed" -ne 0 ]]; then
		return 1
	fi
	echo "domain-check: pass"
}

main "$@"
