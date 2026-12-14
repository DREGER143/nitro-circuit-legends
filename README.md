# Nitro Circuit Legends

Drift a generated circuit in a supercar, unleash nitro and set a time to beat.

PlayDrop made this game from the Track Racing Template (`gameplay_track_racing` 0.18.0) with no code edits: `game.json` holds its settings and `generate.mjs` wrote the game from them.

## Key files

- `game.json`: this game's settings: name, features, levels and look. Change it here, then generate again.
- `generate.mjs`: writes the game from `game.json`.
- `catalogue.json`: name, description, version and listing.
- `src/`: the game's code, from the template.
- `server/`: the online room's code.
- `listing/`: store images.
- `template.json`: what the template offers: features, levels and settings.
- `STARTER-TEMPLATE-README.md`: the template's manual: architecture, settings and its maintainers' checks.

## Commands

- `node generate.mjs --config game.json`: write the game again after changing `game.json`.
- `npm run build`: bundle the game.
- `npm run validate`: check the bundle.

## Tests

None of its own: the template's tests run in the template before its release, not in this game.

## Known issues

None recorded yet.
