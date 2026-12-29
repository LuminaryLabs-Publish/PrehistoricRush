#!/usr/bin/env bash
set -euo pipefail
revision=${1:?Missing commit}
[[ "$revision" =~ ^[0-9a-f]{40}$ ]]
site=${2:-_site}
release="$site/releases/$revision"
mkdir -p "$site/src/pages" "$release"
cp index.html menu.html charactercreator.html game.html .nojekyll "$site/"
cp src/pages/release.js "$site/src/pages/boot.js"
cp src/pages/release.js "$site/src/pages/release.js"
sed -i "s@src/pages/boot.js@src/pages/release.js@g" "$site"/*.html
cp -R src scenes assets validation kits vendor "$release/"
cp game-scenes.json runner-tuning.json flock-generation.json kit-composition.json kit-cutover-inventory.json "$release/"
# Preserve root media URLs for races already in progress during migration.
cp -R assets "$site/"
for path in src/pages/boot.js scenes/project.nexus src/shared/runtime-versions.js; do
  test -s "$release/$path"
done
printf '{"revision":"%s"}\n' "$revision" > "$site/release.json"
