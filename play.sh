#!/usr/bin/env bash
# Starts Drämmy the Emmy in its own window. No server and no internet needed.
#   ./play.sh             play
#   ./play.sh --install   add the game to your application menu
set -euo pipefail

here="$(cd "$(dirname "$(readlink -f "${BASH_SOURCE[0]}")")" && pwd)"
game="$here/dist/drammy.html"

if [[ ! -f "$game" ]]; then
	echo "Missing $game. Build it with: npm install && bun tools/build.ts" >&2
	exit 1
fi

if [[ "${1:-}" == "--install" ]]; then
	apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
	mkdir -p "$apps"
	cat > "$apps/drammy-the-emmy.desktop" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Drämmy the Emmy
Comment=Answer email. Hit colleagues.
Exec="$here/play.sh"
Icon=$here/assets/icon.svg
Categories=Game;ArcadeGame;
Terminal=false
DESKTOP
	echo "Added to your application menu: $apps/drammy-the-emmy.desktop"
	exit 0
fi

for browser in google-chrome-stable google-chrome chromium chromium-browser brave-browser microsoft-edge; do
	if command -v "$browser" > /dev/null; then
		exec "$browser" --app="file://$game"
	fi
done
exec xdg-open "$game"
