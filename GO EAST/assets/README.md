# GO EAST Assets

All modular isometric assets in this directory (outside original project prototypes) are sourced from **FLARE** (`flareteam/flare-game` — `fantasycore` and `empyrean_campaign` mods) under **CC-BY-SA 3.0** by Clint Bellanger and the Flare Team.

## Directory Structure

| Folder | Contents |
| :--- | :--- |
| `isometric_hero/` | Active unpacked `4096×1024` (`128×128` grid) spritesheets currently loaded by `js/main.js`, including `parts/base_body.png`, split Leather/Chain/Plate sets, `parts/longsword_hd.png`, blood overlays, and sparks. |
| `avatar/` | Raw Flare packed spritesheets + `.txt` animation metadata for `male`, `female`, and `female_dark` (all weapons, shields, cloth, leather, chain, plate, and mage armor tiers). |
| `enemies/` | `fantasycore/` (goblins, hobgoblins, skeletons, zombies, antlions, minotaur, wyverns) and `bosses/` (empyrean skeleton knight/mage/wyvern bosses), each with `sprites/` and `animations/`. |
| `tilesets/` | Isometric biome & dungeon tilesets: `grassland`, `dungeon`, `cave`, `ruins`, `snowplains` (+ water/ice). |
| `loot/` | Ground-drop loot spritesheets and animations (`sprites/`, `animations/`). |
| `icons/` | RPG equipment, rune, weapon, and potion icon atlases (`fantasycore/`, `empyrean/`). |
| `vfx/` | Combat & spell visual effects: sparks, cleave, shields, runes, traps, arrows, elemental spells (`sprites/`, `animations/`). |
| `ui/` | Menu frames (`menus/`), mouse cursors (`cursors/`), and character portraits (`portraits/`). |
| `npcs/` | NPC sprites and animations (`sprites/`, `animations/`). |
| `audio/sfx/` | Sound effects (`.ogg`): melee swings, `flying_loot.ogg`, hits, deaths, footsteps, inventory clicks, enemy/power sounds. |
| `tiles/` | Original prototype tileset files. |
