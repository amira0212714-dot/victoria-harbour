from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from functools import partial
import webbrowser
import sys
class Game(SimpleHTTPRequestHandler):
    extensions_map={**SimpleHTTPRequestHandler.extensions_map,'.js':'text/javascript','.wasm':'application/wasm','.glsl':'text/plain','.ktx2':'image/ktx2'}
    def log_message(self,*args): pass
class Local(ThreadingHTTPServer):
    request_queue_size=96
if __name__=='__main__':
    root=Path(__file__).resolve().parent/'game'
    try:
        srv=Local(('127.0.0.1',8765),partial(Game,directory=str(root)))
    except OSError:
        srv=Local(('127.0.0.1',0),partial(Game,directory=str(root)))
    with srv:
        url='http://127.0.0.1:%s/'%srv.server_port
        print('Victoria Harbour | Keep this window open. Ctrl+C to stop.',flush=True)
        for label,view in [('Game',''),('Portrait','?view=portrait'),('Sunlight','?view=canopy'),('Original P4','p4/')]:
            print(label,url+view,flush=True)
        if '--check' not in sys.argv:
            webbrowser.open(url)
        try:srv.serve_forever()
        except KeyboardInterrupt:pass
