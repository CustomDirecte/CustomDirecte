#!/usr/bin/env bash
# Essai sur un émulateur démarré : l'application se lance, les données fictives remplissent notifications et widgets.
# Usage : essai-android.sh app-debug.apk app-release.apk dossier-des-captures
set -euo pipefail
debogage="$1"; publication="$2"; sortie="$3"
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
# La suite de la liste : une notification par sorte, groupées.
adb shell input swipe 540 1700 540 500 400
sleep 3
capture 2b-notifications-suite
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
adb shell input swipe 500 1800 500 500 300
sleep 3
capture 5b-widgets-fin
adb shell am force-stop $paquet
adb shell am start -W -n $paquet/.ApercuActivity --ez config true
sleep 8
capture 6-reglages-widget
vivant

# Raccourcis, cours dans l'agenda du téléphone, puis « Devoir fait » sur le devoir 1.
adb shell pm grant $paquet android.permission.READ_CALENDAR
adb shell pm grant $paquet android.permission.WRITE_CALENDAR
adb shell am start -W -n $paquet/.MainActivity
sleep 10
adb shell am broadcast -n $paquet/.DemoReceiver --ez agenda true
sleep 10
adb shell content query --uri content://com.android.calendar/events --projection title:eventLocation > "$sortie/agenda.txt"
adb shell am broadcast -n $paquet/.DemoReceiver --es fait 1
sleep 5
adb shell cmd statusbar expand-notifications
sleep 4
capture 6b-devoir-fait
adb shell cmd statusbar collapse
adb shell cmd statusbar add-tile $paquet/.Tuile
sleep 2
adb shell cmd statusbar expand-settings
sleep 4
capture 6c-reglages-rapides
adb shell cmd statusbar collapse
vivant

# Le téléphone passe en sombre, application ouverte : la page et les widgets suivent.
adb shell am start -W -n $paquet/.MainActivity
sleep 10
adb shell cmd uimode night yes
sleep 6
capture 6d-application-sombre
# L'application est au premier plan : sa pile est vidée pour montrer les widgets. L'arrêter effacerait les notifications.
adb shell am start -W --activity-clear-task -n $paquet/.ApercuActivity
sleep 15
capture 6e-widgets-sombres
adb shell cmd uimode night no
vivant
adb logcat -d -s GlanceAppWidget:E > "$sortie/widgets.txt" || true
# « No app widget info » : l'écran d'aperçu vient d'effacer des widgets encore en train de se dessiner.
erreurs="$(grep -E "GlanceAppWidget: [A-Za-z0-9_.$]+(Exception|Error)" "$sortie/widgets.txt" | grep -v "No app widget info" || true)"
[ -z "$erreurs" ] || { echo "Un widget ne se dessine pas"; cat "$sortie/widgets.txt"; exit 1; }
adb logcat -d -s cd-essai > "$sortie/essai.txt"
grep -q "title=" "$sortie/agenda.txt" || { echo "Aucun cours dans l'agenda"; exit 1; }
for raccourci in Cours Devoirs Notes Messages; do
  grep -qE "raccourcis=(.*, )?$raccourci(,|[[:space:]]*$)" "$sortie/essai.txt" || { echo "Raccourci absent : $raccourci"; cat "$sortie/essai.txt"; exit 1; }
done
grep -qF "en attente=[1]" "$sortie/essai.txt" || { echo "Devoir coché non retenu"; cat "$sortie/essai.txt"; exit 1; }

# Ce qui a été programmé et les notifications posées.
adb shell dumpsys alarm | grep -A3 "$paquet" | head -40 > "$sortie/alarmes.txt" || true
adb shell dumpsys notification --noredact | awk -v p="pkg=$paquet " '/NotificationRecord\(/{ici=index($0,p)>0} ici && /android.title=|android.text=|^ *flags=|channel=|^ *\[[0-9]\] "/' > "$sortie/notifications.txt" || true
for attendu in "nouveaux messages" "Contrôle de" "Pour demain" "Nouvelle note"; do
  grep -qF "$attendu" "$sortie/notifications.txt" || { echo "Notification absente : $attendu"; cat "$sortie/notifications.txt"; exit 1; }
done
adb logcat -d -s cd-essai > "$sortie/live-update.txt" || true
adb logcat -d | grep -E "CONSOLE|AndroidRuntime" | grep -iv "datadog" | tail -80 > "$sortie/console.txt" || true
