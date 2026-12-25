#!/usr/bin/env bash
# Sur un Mac, avec Xcode et XcodeGen : fabrique mobile/ios/sortie/CustomDirecte.ipa.
# Usage : ipa.sh [--demo]     --demo : CustomDirecte-demo.ipa, avec le mode démo de l'extension actif.
set -euo pipefail
cd "$(dirname "$0")/../ios"

fichier=CustomDirecte
nom=CustomDirecte
case "${1:-}" in
  --demo) fichier=CustomDirecte-demo; nom="CustomDirecte démo" ;;
  "") ;;
  *) echo "Option inconnue : $1" >&2; exit 1 ;;
esac

node ../outils/construire-web.cjs ${1:-} --vers CustomDirecte/customdirecte.js
xcodegen
rm -rf build/appareil build/paquet
xcodebuild -project CustomDirecte.xcodeproj -scheme CustomDirecte -configuration Release -sdk iphoneos \
  -destination 'generic/platform=iOS' -derivedDataPath build/appareil NOM_AFFICHE="$nom" CODE_SIGNING_ALLOWED=NO build -quiet

application=build/appareil/Build/Products/Release-iphoneos/CustomDirecte.app
# La signature « - » ne permet pas d'installer : elle inscrit les autorisations (groupe des widgets)
# pour que l'outil qui signe à l'installation les retrouve.
codesign --force --sign - --entitlements Widgets/Widgets.entitlements "$application/PlugIns/Widgets.appex"
codesign --force --sign - --entitlements CustomDirecte/CustomDirecte.entitlements "$application"
mkdir -p build/paquet/Payload sortie
cp -R "$application" build/paquet/Payload/
rm -f "sortie/$fichier.ipa"
(cd build/paquet && zip -qry "../../sortie/$fichier.ipa" Payload)
