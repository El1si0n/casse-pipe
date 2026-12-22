"""
Rôle : Serveur local du jeu ; oblige le navigateur à revérifier chaque fichier, donc jamais d'anciens modules mêlés aux nouveaux.
Usage : python serveur.py [port] [--ouvrir] (8123 par défaut, ou variable d'environnement PORT ; --ouvrir lance le navigateur
et passe au port suivant si un autre serveur occupe déjà celui demandé).
Dépendances : bibliothèque standard de Python.
"""

import os
import socket
import sys
import urllib.request
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))
PORTS_ESSAYES = 10


class GameHandler(SimpleHTTPRequestHandler):
    # Type imposé : le registre Windows associe parfois .js à text/plain, ce qui bloque les ES Modules
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.css': 'text/css'}

    # Fichiers laissés dans le navigateur par un ancien serveur : effacés à la première page servie
    cache_a_vider = True

    def end_headers(self):
        self.send_header('Cache-Control', 'no-cache')
        self.send_header('X-Casse-Pipe', 'serveur')
        if GameHandler.cache_a_vider and self.command == 'GET' and self.path.split('?')[0] in ('/', '/index.html'):
            GameHandler.cache_a_vider = False
            self.send_header('Clear-Site-Data', '"cache"')
        super().end_headers()


class GameServer(ThreadingHTTPServer):
    # IPv6 et IPv4 à la fois : « localhost » peut désigner l'un ou l'autre
    address_family = socket.AF_INET6
    # Sous Windows, la réutilisation d'adresse laisserait deux serveurs partager le même port en silence
    allow_reuse_address = os.name != 'nt'
    allow_reuse_port = False

    def server_bind(self):
        self.socket.setsockopt(socket.IPPROTO_IPV6, socket.IPV6_V6ONLY, 0)
        super().server_bind()


def deja_lance(port):
    """Vrai si ce port est tenu par ce même serveur de jeu, et non par un autre programme."""
    try:
        demande = urllib.request.Request(f'http://localhost:{port}/index.html', method='HEAD')
        with urllib.request.urlopen(demande, timeout=2) as reponse:
            return reponse.headers.get('X-Casse-Pipe') is not None
    except OSError:
        return False


def main():
    options = [a for a in sys.argv[1:] if not a.startswith('--')]
    ouvrir = '--ouvrir' in sys.argv
    demande = int(options[0] if options else os.environ.get('PORT', 8123))
    server = None
    for port in range(demande, demande + (PORTS_ESSAYES if ouvrir else 1)):
        try:
            server = GameServer(('::', port), partial(GameHandler, directory=ROOT))
            break
        except OSError:
            if ouvrir and deja_lance(port):
                print(f'Le jeu tourne déjà sur http://localhost:{port}', flush=True)
                webbrowser.open(f'http://localhost:{port}')
                return
            print(f'Port {port} occupé par un autre programme.', flush=True)
    if server is None:
        sys.exit('Aucun port libre : fermez les autres serveurs puis relancez.')
    print(f'Casse-Pipe sur http://localhost:{port} (Ctrl+C pour arrêter)', flush=True)
    if ouvrir:
        webbrowser.open(f'http://localhost:{port}')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
