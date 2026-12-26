@echo off
rem Apercu des applications dans le navigateur. Ferme cette fenetre pour arreter.
node "%~dp0apercu\serveur.cjs" %*
if errorlevel 1 pause
