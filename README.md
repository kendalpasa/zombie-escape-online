# Zombie Escape Online (Map 1 & Map 2)

Browser-based online multiplayer version of the Zombie Escape board game with two boards: Map 1 (river castle) and Map 2 (city).
Pure static site (HTML/CSS/ES modules), no build step, deployable to GitHub Pages.

## Features

- Main menu: create a room (5-letter code + shareable `?room=CODE` link), join with code + nickname, or start a solo game against bots.
- Lobby: host-only map picker (Map 1 / Map 2), pawn color picker (taken colors disabled), Ready toggle, host-only Start, add/remove bots, optional turn timer.
- Two-sided pawns (human front / zombie back, tinted with the player color) with a 3D flip on infection.
- Turn loop: active-player banner, phase steps (Roll → Move/Ammo → End), timer bar, d6 for humans / d10 for zombies,
  reachable tiles with step counts and hover path preview, End Turn button, live game log.
- Map 1 rules: 36×36 board, five defence tiles (3/2/3/4/4 rounds), castle gate wall (player count × 3), and the
  evacuation gate: when its 3 rounds end the door closes, humans outside die, and zombies win if one got inside.
- Map 2 rules: 3 zombie-free rounds then dice-based zombie selection, ammo (max 10), shooting with line of sight and
  knockback (also interrupts a moving zombie), breakable walls (player count × multiplier), defence tiles that hold the
  path closed for N rounds, final defence at the evacuation point (humans win if at least one human survives it),
  last-human 2d6, optional infection toggle.
- Bots: fully autonomous for solo playtesting; bot humans can also shoot a zombie during its move.

## Structure

```
index.html        screens: menu, lobby, game, modal, toasts
css/style.css     all styling and animations
assets/map1.jpg   Map 1 board image (36×36 grid)
assets/map2.jpg   Map 2 board image (15×15 grid)
js/map.js         map data (grid, defences, walls), path links, locked regions
js/engine.js      pure game state + rules (host authoritative)
js/bot.js         bot decisions and shooting reactions
js/net.js         PeerJS host/client transport
js/ui.js          board overlay, pawns, side panel, lobby rendering
js/main.js        app flow, host loop, timers, DOM wiring
```

## Networking

The host's browser runs the authoritative game state; clients send actions and receive full state snapshots.
Signaling uses the free public PeerJS cloud server (`peerjs@1.5.4` from unpkg), and the game itself runs over WebRTC.

- The host tab must stay open (and preferably visible; background tabs throttle timers).
- Players on strict NAT/corporate networks may fail to connect without a TURN server. Add one in `js/net.js`
  through the `config.iceServers` option of `new Peer(...)` if needed.
- A disconnected player can rejoin a running match with the same nickname.

## Run locally

ES modules need an HTTP server (opening `index.html` from disk will not work):

```
npx serve .
```

## Deploy to GitHub Pages

1. Create a GitHub repository and push the contents of this folder to its root (`index.html` at the top level).
2. Repository → Settings → Pages → Source: "Deploy from a branch", branch `main`, folder `/ (root)`.
3. Open `https://<user>.github.io/<repo>/`, create a room and share the link shown in the lobby.
