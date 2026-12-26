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
xcrun simctl privacy "$appareil" grant calendar $paquet
xcrun simctl launch "$appareil" $paquet -demo -agenda
bilan="$(xcrun simctl get_app_container "$appareil" $paquet data)/Documents/essai.txt"
for _ in $(seq 60); do grep -q "alertes=" "$bilan" 2>/dev/null && break; sleep 2; done
sleep 5
xcrun simctl io "$appareil" screenshot "$sortie/2-application.png"
xcrun simctl launch "$appareil" com.apple.Preferences
sleep 6
xcrun simctl io "$appareil" screenshot "$sortie/3-dynamic-island.png"

# Les cours doivent apparaître dans le Calendrier.
cp "$bilan" "$sortie/essai.txt" || echo "Rien d'écrit par l'application" > "$sortie/essai.txt"
cat "$sortie/essai.txt"
# Sans cela, le Calendrier demande la position par-dessus sa vue.
xcrun simctl privacy "$appareil" grant location com.apple.mobilecal
xcrun simctl launch "$appareil" com.apple.mobilecal
sleep 8
xcrun simctl io "$appareil" screenshot "$sortie/4-calendrier.png"
grep -q "evenements=[1-9]" "$sortie/essai.txt" || { echo "Aucun cours dans le Calendrier"; exit 1; }
grep -q "alertes=[1-9]" "$sortie/essai.txt" || { echo "Aucune notification programmée"; exit 1; }

# Un arrêt de l'application fait échouer l'essai.
if ls ~/Library/Logs/DiagnosticReports/CustomDirecte* >/dev/null 2>&1; then
  head -80 ~/Library/Logs/DiagnosticReports/CustomDirecte*
  exit 1
fi
