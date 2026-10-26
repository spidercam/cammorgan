#!/usr/bin/env bash
# Probe the production hostnames after Cloudflare Workers Builds deploys.
#
# Each URL must return 200, or a 301/308 that stays on the allowed hosts and
# ends in 200. Any other status fails the attempt.
#
# HTML from datacenter IPs is often a Cloudflare bot challenge (403 with
# cf-mitigated: challenge) even while the Worker is healthy. That response is
# not a 200, so it does not pass on its own. The same hostname must then serve
# /robots.txt or /favicon.svg with 200 or a 301/308 that lands on 200. Those
# are Worker assets (cache-control: must-revalidate). A dropped route fails
# here. A 403 without the challenge header does not take this path.
#
# Set WAIT_FOR_WORKERS_BUILD=1 on push. Workers Builds runs outside GitHub
# Actions; this polls the "Workers Builds: cammorgan" check for GITHUB_SHA
# before probing so a green result is not the previous deployment. The wait
# defaults to 45 minutes because a queued build can sit much longer than the
# usual minute. The probe then retries. An outage that recovers inside that
# window does not fail the job. One that is still going when the attempts
# run out does.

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
CURL_MAX_TIME="${CURL_MAX_TIME:-15}"

if [[ $# -eq 0 ]]; then
	set -- https://cammorgan.com/ https://www.cammorgan.com/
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

fetch_url() {
	local url="$1"
	local prefix="$2"
	local code

	: >"${prefix}.hdr"
	: >"${prefix}.body"
	: >"${prefix}.err"
	code=$(
		curl -sS --max-time "$CURL_MAX_TIME" --connect-timeout 10 --max-redirs 0 \
			--dump-header "${prefix}.hdr" \
			--output "${prefix}.body" \
			-A "cammorgan-domain-check/1.0" \
			-H "Cache-Control: no-cache" \
			-H "Pragma: no-cache" \
			-w "%{http_code}" \
			"$url" 2>"${prefix}.err" || true
	)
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
				echo "ok ${desc}; asset ${adesc}"
				return 0
			fi
			echo "asset not accepted: ${adesc}" >&2
		done
		echo "fail ${desc}; static assets were not 200 or a 301/308 to 200" >&2
		return 1
	fi
	echo "fail ${desc}" >&2
	return 1
}

check_all() {
	local url
	local failed=0

	for url in "$@"; do
		if ! check_one "$url"; then
			failed=1
		fi
	done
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
			if grep -Eq 'HTTP 40[13]|Resource not accessible|Bad credentials' "$errf"; then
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
					if [[ "$conclusion" != "success" ]]; then
						echo "Workers Builds concluded '${conclusion}'. Probing the hostnames anyway."
					fi
					return 0
				fi
			else
				echo "Workers Builds check is not listed yet."
			fi
		fi
		if ((now >= deadline)); then
			echo "Timed out waiting for Workers Builds; probing the hostnames anyway."
			return 0
		fi
		sleep "$WAIT_INTERVAL"
	done
}

main() {
	local attempt=0
	local streak=0

	wait_for_workers_build
	echo "Checking: $*"
	while ((streak < CHECK_CONSECUTIVE)); do
		attempt=$((attempt + 1))
		if ((attempt > CHECK_ATTEMPTS)); then
			echo "domain-check: failed after ${CHECK_ATTEMPTS} attempts" >&2
			return 1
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
	echo "domain-check: pass"
}

main "$@"
