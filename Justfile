default:
    @just --list

run port="8000":
    python3 -m http.server {{port}}

feed:
    node scripts/build-feed.mjs feed.xml

episode *files: && feed
    #!/usr/bin/env bash
    set -euo pipefail
    files=({{files}})
    if [ ${#files[@]} -eq 0 ]; then
        shopt -s nullglob
        files=(audio/*)
        if [ ${#files[@]} -eq 0 ]; then echo "No audio files in audio/. Put the episode there first." >&2; exit 1; fi
    fi
    created=0
    for audio in "${files[@]}"; do
        name=$(basename "${audio%.*}")
        episode="episodes/$name.md"
        if [ ! -f "$audio" ]; then echo "No such file: $audio" >&2; exit 1; fi
        if [ -f "$episode" ] || grep -qsx "audio: $audio" episodes/*.md /dev/null; then continue; fi

        # "2026-12-pilot" becomes "pilot".
        title=$(echo "$name" | sed -E 's/^[0-9]{4}-[0-9]{2}-[0-9]{2}-//; s/[-_]+/ /g')
        title="$(echo "${title:0:1}" | tr '[:lower:]' '[:upper:]')${title:1}"
        number=$(( $(find episodes -name '*.md' ! -name '_*' | wc -l) + 1 ))
        published=$(date -u +%Y-%m-%dT%H:%M:%SZ)
        if [[ "$name" =~ ^([0-9]{4}-[0-9]{2}-[0-9]{2})- ]]; then published="${BASH_REMATCH[1]}T18:00:00Z"; fi
        duration=""
        notes=""
        if command -v ffprobe >/dev/null; then
            seconds=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$audio" | cut -d. -f1)
            [ -n "$seconds" ] && duration=$(printf '%d:%02d:%02d' $((seconds / 3600)) $((seconds % 3600 / 60)) $((seconds % 60)))

            # The audio file's title tag and comment tag (or synopsis or description) win over the guesses.
            tag() { ffprobe -v error -show_entries "format_tags=$1" -of default=nw=1:nk=1 "$audio"; }
            tagged_title=$(tag title)
            [ -n "$tagged_title" ] && title="$tagged_title"
            notes=$(tag comment)
            [ -n "$notes" ] || notes=$(tag synopsis)
            [ -n "$notes" ] || notes=$(tag description)
        fi
        title=$(printf '%s' "$title" | sed -e 's/[\\|&]/\\&/g')

        front=$(sed -E \
            -e "s|^title: .*|title: $title|" \
            -e "s|^date: .*|date: $published|" \
            -e "s|^audio: .*|audio: $audio|" \
            -e "s|^episode: .*|episode: $number|" \
            -e "s|^duration: .*|duration: $duration|" \
            episodes/_template.md | grep -v '^duration: $' | awk '{ print } /^---$/ && ++n == 2 { exit }')
        body=${notes:-$(awk '/^---$/ && ++n == 2 { body = 1; next } body' episodes/_template.md)}
        printf '%s\n%s\n' "$front" "$body" > "$episode"
        if [ -n "$notes" ]; then
            echo "Created $episode with the title and show notes from the audio file."
        else
            echo "Created $episode: check the title and date, and write the show notes."
        fi
        created=$((created + 1))
    done
    [ "$created" -gt 0 ] || echo "Every audio file already has an episode file."
