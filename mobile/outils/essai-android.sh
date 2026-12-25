#!/usr/bin/env bash
# Essai sur un émulateur démarré : l'application se lance, les données fictives remplissent notifications et widgets.
# Usage : essai-android.sh app-debug.apk app-release.apk dossier-des-captures [app-demo.apk]
set -euo pipefail
debogage="$1"; publication="$2"; sortie="$3"; demo="${4:-}"
paquet=io.github.customdirecte.app
mkdir -p "$sortie"

capture() { adb exec-out screencap -p > "$sortie/$1.png"; }
# Un arrêt de l'application fait échouer l'essai.
vivant() {
  if adb logcat -d -b crash | grep -q "$paquet"; then
    adb logcat -d -b crash | tail -60
    exit 1
  fi
}

adb shell settings put system screen_off_timeout 1800000
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard

# « Démarré » ne veut pas dire prêt : sur une image récente, la première installation peut couper.
installer() {
  local essai
  for essai in 1 2 3 4 5; do
    adb wait-for-device
    adb install -r "$1" && return 0
    sleep 30
  done
  return 1
}
sleep 30

# La version à installer : elle démarre et charge le site avec le code injecté.
installer "$publication"
adb shell pm grant $paquet android.permission.POST_NOTIFICATIONS
adb shell am start -W -n $paquet/.MainActivity
sleep 40
capture 1-connexion
vivant
adb uninstall $paquet

# La version de débogage : la même, avec les données fictives.
installer "$debogage"
adb shell pm grant $paquet android.permission.POST_NOTIFICATIONS
adb shell appwidget grantbind --package $paquet --user 0
adb shell am start -W -n $paquet/.MainActivity
sleep 20
adb shell am broadcast -n $paquet/.DemoReceiver
sleep 10
vivant
adb shell cmd statusbar expand-notifications
sleep 4
capture 2-notifications
# Le groupe de l'application, déplié (chevron à droite de son titre).
adb shell input tap 945 1176
sleep 3
capture 2b-notifications-depliees
adb shell cmd statusbar collapse
sleep 2
adb shell input keyevent KEYCODE_HOME
sleep 2
capture 3-barre-d-etat

adb shell am start -W -n $paquet/.ApercuActivity
sleep 15
capture 4-widgets
adb shell input swipe 500 1800 500 500 300
sleep 3
capture 5-widgets-suite
adb shell am force-stop $paquet
adb shell am start -W -n $paquet/.ApercuActivity --ez config true
sleep 8
capture 6-reglages-widget
vivant

# La version démo s'installe à côté et démarre avec le bandeau « Données fictives ».
if [ -n "$demo" ]; then
  installer "$demo"
  adb shell pm grant $paquet.demo android.permission.POST_NOTIFICATIONS
  adb shell am start -W -n $paquet.demo/$paquet.MainActivity
  sleep 40
  capture 7-demo
  adb shell pidof $paquet.demo >/dev/null
fi

# Ce qui a été programmé et les notifications posées.
adb shell dumpsys alarm | grep -A3 "$paquet" | head -40 > "$sortie/alarmes.txt" || true
adb shell dumpsys notification --noredact | awk -v p="pkg=$paquet " '/NotificationRecord\(/{ici=index($0,p)>0} ici && /android.title=|android.text=|^ *flags=|channel=/' > "$sortie/notifications.txt" || true
adb logcat -d -s cd-essai > "$sortie/live-update.txt" || true
adb logcat -d | grep -E "CONSOLE|AndroidRuntime" | grep -iv "datadog" | tail -80 > "$sortie/console.txt" || true
