"""Serve the local game only on this computer, using Python 3.8+."""
import json,shutil,subprocess,atexit
import socket,struct,threading
import argparse
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class GameHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, ".js": "text/javascript",
                      ".mjs": "text/javascript", ".wasm": "application/wasm"}

    def do_GET(self):
        if self.path == '/valley-config.json':
            body=json.dumps({'public':self.server.public_rooms,'port':self.server.signal_port,'stun':self.server.stun_port, 'path':'/valley'}).encode()
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.send_header('Cache-Control','no-store')
            self.send_header('Content-Length',str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def send_head(self):
        path = Path(self.translate_path(self.path)).resolve()
        if path != ROOT and (ROOT not in path.parents or path.relative_to(ROOT).parts[0]
                            not in {"index.html", "menu.html", "game.html", "charactercreator.html",
                                    "src", "vendor", "assets", "kits", "scenes", "runner-tuning.json",
                                    "game-scenes.json", "flock-generation.json", "kit-composition.json"}):
            self.send_error(404)
            return None
        return super().send_head()

    def list_directory(self, path):
        self.send_error(404)

    def copyfile(self, source, outputfile):
        # Navigating to a new race cancels outstanding background asset downloads.
        try:
            super().copyfile(source, outputfile)
        except (BrokenPipeError, ConnectionResetError):
            self.close_connection = True

    def log_request(self, code="-", size="-"):
        if str(code).startswith(("4", "5")):
            super().log_request(code, size)


class GameServer(ThreadingHTTPServer):
    request_queue_size = 256
    public_rooms = False
    signal_port = None
    signal = None
    stun = None
    stun_port = None
    def local_ice(self):
        # RFC 5389 binding on loopback. No forwarding, no external discovery.
        sock=self.stun
        cookie=0x2112a442
        while self.stun is not None:
            try:
                packet,(ip,port)=sock.recvfrom(1024)
                if len(packet)<20 or packet[:2]!=b'\x00\x01' or packet[4:8]!=struct.pack('!I',cookie):continue
                addr=struct.unpack('!I',socket.inet_aton(ip))[0]
                mapping=struct.pack('!HHHHI',32,8,1,port^(cookie>>16),addr^cookie)
                sock.sendto(struct.pack('!HH',257,12)+packet[4:20]+mapping,(ip,port))
            except OSError:break
    def close_rooms(self):
        if self.signal and self.signal.poll() is None:
            self.signal.terminate()
            self.signal.wait(timeout=5)
        self.signal=None
        if self.stun:self.stun.close()
        self.stun=None
    def enable_rooms(self):
        if not shutil.which('node'): return
        self.signal=subprocess.Popen(['node',str(ROOT/'tools/rooms/peer-server.cjs'),'0'],stdout=subprocess.PIPE,text=True)
        atexit.register(self.close_rooms)
        self.stun=socket.socket(socket.AF_INET,socket.SOCK_DGRAM)
        self.stun.bind(("127.0.0.1",0))
        self.stun_port=self.stun.getsockname()[1]
        threading.Thread(target=self.local_ice,daemon=True).start()
        line=self.signal.stdout.readline()
        if line.startswith('PeerServer '):self.signal_port=int(line.split()[1])
    def server_close(self):
        self.close_rooms()
        super().server_close()


def serve(port=0):
    return GameServer(("127.0.0.1", port), partial(GameHandler, directory=str(ROOT)))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--no-open", action="store_true")
    parser.add_argument("--port", type=int, default=8773, help="Keep the same port to retain local championship progress. Use 0 to pick a free port.")
    parser.add_argument("--public-rooms", action="store_true", help="Use public PeerJS signaling for multiplayer across computers. Files remain local.")
    options = parser.parse_args()
    try:
        local_server=serve(options.port)
    except OSError as e:
        parser.error(f"Cannot open port {options.port}. Close the previous launcher or choose --port 8774. {e}")
    with local_server as server:
        server.public_rooms=options.public_rooms
        if not server.public_rooms:
            server.enable_rooms()
        url = f"http://127.0.0.1:{server.server_port}/"
        print(f"Prehistoric Rush  {url}\nPress Ctrl+C to stop.", flush=True)
        if not options.no_open:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
