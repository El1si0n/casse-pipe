@echo off
title Casse-Pipe
echo Lancement du serveur local, le navigateur va s'ouvrir...
python "%~dp0serveur.py" 8123 --ouvrir
if errorlevel 1 pause
