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
        duration=""
        if command -v ffprobe >/dev/null; then
            seconds=$(ffprobe -v error -show_entries format=duration -of csv=p=0 "$audio" | cut -d. -f1)
            [ -n "$seconds" ] && duration=$(printf '%d:%02d:%02d' $((seconds / 3600)) $((seconds % 3600 / 60)) $((seconds % 60)))
        fi

        sed -E \
            -e "s|^title: .*|title: $title|" \
            -e "s|^date: .*|date: $(date -u +%Y-%m-%dT%H:%M:%SZ)|" \
            -e "s|^audio: .*|audio: $audio|" \
            -e "s|^episode: .*|episode: $number|" \
            -e "s|^duration: .*|duration: $duration|" \
            episodes/_template.md | grep -v '^duration: $' > "$episode"
        echo "Created $episode: check the title, date and show notes before committing."
        created=$((created + 1))
    done
    [ "$created" -gt 0 ] || echo "Every audio file already has an episode file."
