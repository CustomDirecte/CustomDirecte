#!/usr/bin/env bash
# Sur un Mac, avec Xcode et XcodeGen : fabrique mobile/ios/sortie/CustomDirecte.ipa, et pour la version normale
# CustomDirecte-montre.ipa, la même avec l'application Apple Watch.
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
# `build/appareil` est gardé : la seconde version ne recompile pas le code Swift.
rm -rf build/paquet
# Pas de `-sdk` : il forcerait aussi celui de la montre.
xcodebuild -project CustomDirecte.xcodeproj -scheme CustomDirecte -configuration Release \
  -destination 'generic/platform=iOS' -derivedDataPath build/appareil NOM_AFFICHE="$nom" CODE_SIGNING_ALLOWED=NO build -quiet

application=build/appareil/Build/Products/Release-iphoneos/CustomDirecte.app
# La signature « - » ne permet pas d'installer : elle inscrit les autorisations (groupe des widgets)
# pour que l'outil qui signe à l'installation les retrouve.
signer() { codesign --force --sign - --entitlements "$1" "$2"; }
mkdir -p build/paquet/Payload sortie
cp -R "$application" build/paquet/Payload/
paquet=build/paquet/Payload/CustomDirecte.app
signer Widgets/Widgets.entitlements "$paquet/PlugIns/Widgets.appex"

# Du plus profond au plus haut : signer l'application scelle tout ce qu'elle contient.
empaqueter() {
  signer CustomDirecte/CustomDirecte.entitlements "$paquet"
  rm -f "sortie/$1.ipa"
  (cd build/paquet && zip -qry "../../sortie/$1.ipa" Payload)
}
if [ "$fichier" = CustomDirecte ]; then
  signer Montre/Widgets/MontreWidgets.entitlements "$paquet/Watch/Montre.app/PlugIns/MontreWidgets.appex"
  signer Montre/App/Montre.entitlements "$paquet/Watch/Montre.app"
  empaqueter CustomDirecte-montre
fi
rm -rf "$paquet/Watch"
empaqueter "$fichier"
