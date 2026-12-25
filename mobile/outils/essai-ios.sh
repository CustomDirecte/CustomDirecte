#!/usr/bin/env bash
# Depuis mobile/ios, après xcodegen : tests sur simulateur, captures des widgets, de la connexion et du suivi.
# Usage : essai-ios.sh dossier-des-captures
set -euo pipefail
sortie="$1"
paquet=io.github.customdirecte.app
mkdir -p "$sortie"

# Le premier iPhone récent à Dynamic Island.
appareil=$(xcrun simctl list devices available -j | python3 -c '
import json, re, sys
tous = [(rt, d) for rt, liste in json.load(sys.stdin)["devices"].items() if "iOS" in rt for d in liste if re.fullmatch(r"iPhone \d+( Pro)?", d["name"])]
tous.sort(key=lambda x: (x[0], x[1]["name"]))
print(tous[-1][1]["udid"])')
xcrun simctl boot "$appareil"
xcrun simctl bootstatus "$appareil" -b

TEST_RUNNER_CAPTURES="$sortie" xcodebuild test -project CustomDirecte.xcodeproj -scheme CustomDirecte -destination "id=$appareil" \
  -derivedDataPath build/simulateur -quiet

xcrun simctl install "$appareil" build/simulateur/Build/Products/Debug-iphonesimulator/CustomDirecte.app
xcrun simctl launch "$appareil" $paquet
sleep 45
xcrun simctl io "$appareil" screenshot "$sortie/1-connexion.png"
xcrun simctl terminate "$appareil" $paquet

# Données fictives, puis une autre application au premier plan : le suivi passe dans la Dynamic Island.
xcrun simctl launch "$appareil" $paquet -demo
sleep 15
xcrun simctl io "$appareil" screenshot "$sortie/2-application.png"
xcrun simctl launch "$appareil" com.apple.Preferences
sleep 6
xcrun simctl io "$appareil" screenshot "$sortie/3-dynamic-island.png"

# Un arrêt de l'application fait échouer l'essai.
if ls ~/Library/Logs/DiagnosticReports/CustomDirecte* >/dev/null 2>&1; then
  head -80 ~/Library/Logs/DiagnosticReports/CustomDirecte*
  exit 1
fi
