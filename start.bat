@echo off
title Casse-Pipe
echo Lancement du serveur local sur http://localhost:8123 ...
start "" "http://localhost:8123"
python -m http.server 8123
