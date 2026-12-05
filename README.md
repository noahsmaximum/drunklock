# Drunklock — Deadlock drinking game companion

**Play it here: https://noahsmaximum.github.io/drunklock/**

A party wheel plus a synced kill/death and drink tracker for Deadlock. It runs in a browser beside the game: on a second monitor or on your phone.
It never touches the game files or game memory, so it can't trip anti-cheat.

## How to play

1. Everyone opens the site, enters a name, and uses the **same party code**. Click the code in the header to copy an invite link.
2. When you get a kill or take an objective, hit the button or its hotkey. The **wheel spins on every screen at the same time** and lands on a random party member. You never land on yourself.
3. Anyone who owes drinks gets a red **IMMOBILIZED** banner. Press **I drank it** (or Space/Enter) once you've drunk.
4. If someone doesn't drink on the spot, anyone can press **Double up!** next to their name. That doubles what they owe.
5. **New match (reset)** clears everyone's stats.

If two people trigger at once, the spins queue up so none gets lost. Refreshing the page or switching to your phone keeps your stats as long as you use the same name.

### Hotkeys (the Drunklock window must be focused)

| Key | Action | Key | Action |
|---|---|---|---|
| K | Kill (give 1) | D | Death (take 1) |
| Shift+K | Kill while parried (give 2) | Shift+D | Die while parried (take 2) |
| Ctrl+K | Kill while railstunned (give chug) | Ctrl+D | Die while railstunned (take chug) |
| B | Bridge buff (give 1) | U | Soul Urn (give 2) |
| W | Destroy Walker (give 3) | Shift+W | Lose Walker (take 3) |
| R | Rift (give 3) | S | Mess up Sinner's (take 2) |
| M | Take Midboss (give 2 per crystal) | Shift+M | Steal Midboss (give 5 per crystal) |
| G | Take 1000+ soul bag (give 5) | L / Shift+L | Lose 500–900 bag (take 3) / 1000+ bag (chug) |

Tip: keep it open on your phone. The page is touch-friendly, so you don't have to alt-tab.

## How the sync works

There's no server. Players connect to each other directly over WebRTC using [PeerJS](https://peerjs.com/):

- The first person to open a party code becomes the **host**. Their browser runs the game (`game.js`) and sends the state to everyone else.
- If the host closes their tab, another player's browser takes over within about 10 seconds. It carries on from its copy of the state, so nobody loses stats.
- The public PeerJS server only introduces players to each other. Game data goes player to player.

A few strict networks (some school, work or carrier networks) block direct WebRTC connections. If someone is stuck on "connecting…", have them try another network or a phone hotspot.

## Changing the rules

All the rules are in the `ACTIONS` table at the top of `game.js`. Edit the sip counts there and push. The host's copy of the file is the one that counts.

To run it locally, serve the folder with any static file server, for example `npx serve .`. Opening `index.html` as a file won't work.

## Limits

- Kills are logged **by hand**. Deadlock has no official game-state API for this, and reading game memory would risk a VAC ban.
  The legitimate auto-detect route is Overwolf's Deadlock events, which report local-player kills and deaths. That would mean building it as an Overwolf app.

Drink responsibly.
