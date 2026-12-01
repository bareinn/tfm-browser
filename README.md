# Transformice in browser
> Let's make Transformice work in the browser again!

<img width="532" height="371" alt="image" src="https://github.com/user-attachments/assets/2ad57509-a684-413a-9b79-9d1a56cd23a5" />

> [!NOTE]  
> This is still in development, and performance is not on par with Adobe Air TFM

This is a fork of [extremq/tfm-browser](https://github.com/extremq/tfm-browser). On top of the original it adds:
- A local server that also serves the game's resources, so no external resource proxy is needed.
- **Automatic detection of new game servers** (no more editing files when the game asks for an unknown IP).
- **Touch controls** for phones, also working in Ruffle's fullscreen mode.
- Instructions for Windows and Linux, and for playing from a phone on your home network.

## Context
Transformice needs Adobe Flash Player to run in the browser, but that has been unavailable since 2020. 
Because of this, the game has been playable only by installing it on your desktop.

However, [ruffle.rs](https://ruffle.rs/) has appeared, creating a Rust drop-in replacement for Adobe Flash, from scratch. 
Over the years, Ruffle has improved massively, and now we can play Transformice using it.

Unfortunately, we still cannot play in the browser directly. The game makes use of TCP sockets, and browsers do not support them. 
However, what we can instead do is to proxy all TCP traffic through a websocket, letting us communicate with the game server.
This requires that a proxy server is up and running, and Transformice does not have that, so we must self-host it using [websockify](https://github.com/novnc/websockify).

Using this, we can actually connect and play!

## Getting started
Two programs have to be running, each in its own terminal, both started from this repository's folder:

1. **websockify**: forwards the game's TCP traffic through a websocket.
2. **`server.js`**: serves the page, the game's files and the list of game servers.

Then open [localhost:3000](http://localhost:3000). The page does not ask for any address when it is served by `server.js`.

> [!NOTE]  
> The page now needs `server.js` (it loads the server list from `/routes.json`). The original hosted version at [extremq.github.io/tfm-browser](https://extremq.github.io/tfm-browser) is a static copy of the original code and does not include these changes.

> [!WARNING]  
> Play as a guest while testing. The local websocket is not encrypted, and the game server IPs in `proxypaths` come from the game itself and are not verified by this project. Do not reuse a password you use elsewhere.

### Requirements
- [Node.js](https://nodejs.org/)
- [websockify](https://github.com/novnc/websockify) (needs Python 3)
- A recent browser. Ruffle is downloaded from unpkg, so you need an internet connection.

### Windows (PowerShell)
Install the requirements (or use the installers from the websites above; for Python, tick *Add python.exe to PATH*):
```powershell
winget install -e --id OpenJS.NodeJS.LTS
winget install -e --id Python.Python.3.12
py -m pip install websockify
```
Close and reopen PowerShell, then use two windows, both inside the repository folder.

Window 1:
```powershell
py -m websockify 127.0.0.1:8000 --token-plugin TokenFile --token-source proxypaths
```
Window 2:
```powershell
node server.js
```

### Linux
Install the requirements. On Debian/Ubuntu-based systems:
```bash
sudo apt install nodejs websockify
```
Otherwise, download the zip/tar.gz from [the websockify repo](https://github.com/novnc/websockify/releases), unarchive it and, once inside the directory, run `python3 setup.py install` (you might need administrator access), or use `pip install websockify`.

Terminal 1:
```bash
websockify 127.0.0.1:8000 --token-plugin TokenFile --token-source proxypaths
```
Terminal 2:
```bash
node server.js
```

### Quick reference
Use two windows (or terminals), both inside the repository folder (for example `$HOME\tfm-browser` on Windows or `~/tfm-browser` on Linux).

| Use | `node` | `websockify` | Address |
|---|---|---|---|
| This computer only | `node server.js` | `py -m websockify 127.0.0.1:8000 --token-plugin TokenFile --token-source proxypaths` | `http://localhost:3000` |
| This computer and a phone | `node server.js 192.168.0.10` | `py -m websockify 192.168.0.10:8000 --token-plugin TokenFile --token-source proxypaths` | `http://192.168.0.10:3000` |

`192.168.0.10` is an example: use your computer's local IP. On Linux, write `websockify ...` instead of `py -m websockify ...`. The phone setup also needs the firewall rule described in [Playing from a phone](#playing-from-a-phone).

### Websocket proxy
`websockify` reads `proxypaths` (lines like `a-1: 51.38.60.113:11801`) to know which game servers a token maps to. It rereads the file on every connection, so you do not need to restart it when the file changes.

### Resources proxy
`server.js` serves `index.html`, `/routes.json` and proxies the game's files from `transformice.com`, so you do not need anything else. By default it only listens on `127.0.0.1` (your own computer). To listen on another address, pass it as the first argument: `node server.js 192.168.0.10`.

> [!NOTE]  
> If you serve the page from somewhere else, it asks for a resource proxy address. You can use Vercel to freely host your own proxy server, just fork [extremq/tfm-resource-proxy](https://github.com/extremq/tfm-resource-proxy)

### Docker
Just do,
```bash
docker build -t tfmbrowser .
docker run --rm -p 127.0.0.1:8000:8000 -p 127.0.0.1:3000:3000 tfmbrowser
```
then open [localhost:3000](http://localhost:3000).

The container listens on all of its interfaces (`0.0.0.0`) so that Docker can forward the ports; publishing them on `127.0.0.1`, as above, keeps them reachable only from your computer. Use `0.0.0.0:8000:8000 -p 0.0.0.0:3000:3000` only on a network you trust.

## New game servers are detected automatically
The game can connect to servers that are not in `proxypaths`. When that happens, Ruffle reports `Missing WebSocket proxy for host <ip>, port <port>` and the connection fails.

With `server.js` running, the page catches that message and asks `server.js` to save the server:
1. A notice appears: **"Servidor nuevo guardado: <ip>"** with a **Recargar** (reload) button.
2. The IP is appended to `proxypaths` (as `auto-...` lines for the four game ports). `websockify` picks it up on its own.
3. Press **Recargar** and enter the room again. A new room may ask for yet another server; repeat if needed.

`server.js` only accepts these requests from pages it served itself (through `localhost` or a private IP), only for public IPv4 addresses, and only for the game ports `11801`, `12801`, `13801` and `14801`.

If you want to add a server by hand, add four lines to `proxypaths`, one per port:
```
x-1: 1.2.3.4:11801
x-2: 1.2.3.4:12801
x-3: 1.2.3.4:13801
x-4: 1.2.3.4:14801
```
Keep one `token: host:port` per line, with no blank lines.

## Playing from a phone
You can play from a phone on the same Wi-Fi, using your computer as the server. Do this only on a network you trust, and go back to the local-only setup when you are done.

1. Find your computer's local IP: `ipconfig` on Windows (IPv4 Address) or `hostname -I` on Linux. Below it is `192.168.0.10`; use yours.
2. Allow the connection in the firewall, only for your local network.
   - Windows (PowerShell as administrator; the network must be marked *Private*):
     ```powershell
     New-NetFirewallRule -DisplayName "TFM local" -Direction Inbound -Action Allow -Protocol TCP -LocalPort 3000,8000 -Profile Private -RemoteAddress LocalSubnet
     ```
   - Linux with ufw (adjust the subnet):
     ```bash
     sudo ufw allow from 192.168.0.0/24 to any port 3000,8000 proto tcp
     ```
3. Start both programs on that IP instead of `127.0.0.1`:
   ```
   websockify 192.168.0.10:8000 --token-plugin TokenFile --token-source proxypaths
   node server.js 192.168.0.10
   ```
   (On Windows use `py -m websockify ...`.)
4. On the phone, open `http://192.168.0.10:3000`. The page proposes the right addresses on its own.

Never forward these ports on your router. When you finish, remove the firewall rule (Windows: `Remove-NetFirewallRule -DisplayName "TFM local"`; Linux: `sudo ufw delete allow from 192.168.0.0/24 to any port 3000,8000 proto tcp`) and start the programs with `127.0.0.1` again.

### Touch controls
On touch screens the page shows four buttons over the game: left, right, down and up (the arrow keys). Several can be held at once (for example, right and up to run and jump). They also work in Ruffle's own fullscreen mode (long-press the game, then *Entrar a pantalla completa* / *Enter fullscreen*).

- **Ocultar controles / Mostrar controles** hides or shows the buttons.
- **Tamaño: grande / pequeño** switches between full-screen and a small stage (at most 400x300). If the browser crashes while loading the game, choose the small size. The choice is remembered.
- On phones the render quality is set to low to reduce memory use.
- Controls appear on any touch screen, also when the browser asks for the desktop site. Add `?pc` to the address to hide them (for example, on a touch laptop) or `?movil` to force them.

Chat and abilities that need the keyboard still require the phone's keyboard or a physical one.

## Troubleshooting
Open the browser console (F12) and look for messages.

| Symptom | What to check |
|---|---|
| `Unable to connect to the game, please retry later.` | Look for `Missing WebSocket proxy` in the console. Normally the page saves the server by itself; press **Recargar**. Also check that `websockify` is running and that its address matches the one the page uses. |
| Orange screen: *Ruffle could not load the SWF file* | The page is not being served by `server.js`, or the resource proxy address is wrong. On a phone, open the page using the computer's IP, not `localhost`. |
| `websockify` prints `WARNING: no 'resource' module, daemonizing is disabled` | Normal on Windows. |
| Browser closes or freezes at the loading screen on a phone | Use **Tamaño: pequeño**, close other apps and tabs, and try another browser. A graphics failure in Ruffle can also cause this. |
| `Syntax error in proxypaths on line N` in `websockify` | A line in `proxypaths` is malformed or empty. |

## Issues
Please report any inconsistencies you encounter. We try to maintain a separate Ruffle build that fixes some of them.
