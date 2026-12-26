window.onbeforeunload = function(event) {
    return 'If you refresh the page, you start from scratch! Are you sure?';
};

// 2D segment-segment intersection in ground-plane coordinates.
// Returns { x, y } if segments intersect, or null otherwise.
function getSegmentIntersection(a, b) {
    const rX = a.x2 - a.x1;
    const rY = a.y2 - a.y1;
    const sX = b.x2 - b.x1;
    const sY = b.y2 - b.y1;

    const denom = rX * sY - rY * sX;
    if (Math.abs(denom) < 1e-6) return null;

    const qpX = b.x1 - a.x1;
    const qpY = b.y1 - a.y1;
    const t = (qpX * sY - qpY * sX) / denom;
    const u = (qpX * rY - qpY * rX) / denom;

    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        return { x: a.x1 + t * rX, y: a.y1 + t * rY };
    }
    return null;
}

// Shortest distance from point (px, py) to segment seg, plus closest point on segment.
function pointToSegmentDistance(px, py, seg) {
    const dx = seg.x2 - seg.x1;
    const dy = seg.y2 - seg.y1;
    const lenSq = dx * dx + dy * dy;
    let t = 0;
    if (lenSq > 1e-6) {
        t = ((px - seg.x1) * dx + (py - seg.y1) * dy) / lenSq;
        t = Math.max(0, Math.min(1, t));
    }
    const cx = seg.x1 + t * dx;
    const cy = seg.y1 + t * dy;
    return {
        dist: Math.hypot(px - cx, py - cy),
        x: cx,
        y: cy
    };
}

const ARMOR_PART_SHEETS = [
    'base_body',
    'leather_hood', 'leather_chest', 'leather_pants', 'leather_gloves', 'leather_boots',
    'chain_coif', 'chain_cuirass', 'chain_greaves', 'chain_gloves', 'chain_boots',
    'plate_helm', 'plate_cuirass', 'plate_greaves', 'plate_gauntlets', 'plate_boots'
];

const MONSTER_SHEETS = [
    'goblin', 'goblin_elite', 'hobgoblin', 'hobgoblin_archer',
    'skeleton_weak', 'skeleton', 'skeleton_archer', 'skeleton_mage',
    'skeleton_knight_boss', 'skeleton_mage_boss', 'skeleton_mage_high_boss',
    'zombie', 'zombie_dark', 'cursed_grave',
    'antlion_small', 'antlion', 'antlion_armored', 'fire_ant', 'ice_ant',
    'minotaur',
    'wyvern', 'wyvern_air', 'wyvern_fire', 'wyvern_water', 'wyvern_air_boss'
];

const MELEE_WEAPON_SHEETS = [
    'dagger', 'shortsword', 'longsword', 'greatsword', 'zweihander',
    'hand_axe', 'battle_axe', 'infantry_axe',
    'club', 'reinforced_club', 'mace', 'maul', 'smith_hammer', 'war_hammer'
];

const SHIELD_SHEETS = [
    'buckler', 'iron_buckler', 'shield', 'kite_shield'
];

class Main extends Phaser.Scene
{
    constructor ()
    {
        super("Main");
    }

    preload ()
    {
        // Load modular split armor/body sheets + matching HD longsword:
        ARMOR_PART_SHEETS.forEach(key => {
            this.load.spritesheet(key, `assets/isometric_hero/parts/${key}.png`, { frameWidth: 128, frameHeight: 128 });
        });
        MONSTER_SHEETS.forEach(key => {
            this.load.spritesheet(key, `assets/enemies/unpacked/${key}.png`, { frameWidth: 128, frameHeight: 128 });
        });
        MELEE_WEAPON_SHEETS.forEach(key => {
            this.load.spritesheet(key, `assets/isometric_hero/parts/weapons/${key}.png`, { frameWidth: 128, frameHeight: 128 });
        });
        SHIELD_SHEETS.forEach(key => {
            this.load.spritesheet(key, `assets/isometric_hero/parts/shields/${key}.png`, { frameWidth: 128, frameHeight: 128 });
        });
        this.load.spritesheet('sparks', 'assets/isometric_hero/sparks.png', { frameWidth: 32, frameHeight: 32 });
        this.load.spritesheet('blood', 'assets/isometric_hero/blood.png', { frameWidth: 64, frameHeight: 64 });
        this.load.image('follower', 'assets/bomb.png');

        // Load real Flare tileset (grass, cobblestones, ruins, deep lake cliffs, water & wooden bridges)
        this.load.image('grassland_tiles', 'assets/tiles/grassland_tiles.png');

        // Load real Flare world trees, landmarks & POI/prop sprites
        const worldImages = [
            'chest_closed', 'chest_open',
            'dungeon_portal', 'crypt_stairs', 'rift_portal',
            'watchtower', 'cabin', 'tent',
            'tree_pine_1', 'tree_pine_2',
            'tree_oak_1', 'tree_oak_2', 'tree_dead_1', 'tree_dead_2',
            'prop_bush', 'prop_monolith', 'prop_grave', 'prop_sign',
            'prop_campfire', 'prop_anvil', 'prop_woodpile', 'prop_crates',
            'prop_stump', 'prop_axe_stump', 'prop_rock', 'prop_flowers',
            'prop_fern', 'prop_boat'
        ];
        worldImages.forEach(key => {
            this.load.image(key, `assets/world/${key}.png`);
        });

        // Load Flare combat, impact, bone, flesh & loot sound effects
        this.load.audio('sfx_swing_1', 'assets/audio/sfx/melee_attack.ogg');
        this.load.audio('sfx_swing_2', 'assets/audio/sfx/melee_attack_2.ogg');
        this.load.audio('sfx_swing_3', 'assets/audio/sfx/melee_attack_3.ogg');
        this.load.audio('sfx_flying_loot', 'assets/audio/sfx/flying_loot.ogg');
        this.load.audio('sfx_hit', 'assets/audio/sfx/male_hit.ogg');
        this.load.audio('sfx_die', 'assets/audio/sfx/male_die.ogg');
        this.load.audio('sfx_chest', 'assets/audio/sfx/wood_open.ogg');
        this.load.audio('sfx_pickup', 'assets/audio/sfx/widget_activate.ogg');

        // Bone hits & collapses (skeletons)
        this.load.audio('sfx_skel_hit', 'assets/audio/sfx/enemies/skeleton_hit.ogg');
        this.load.audio('sfx_skel_phys', 'assets/audio/sfx/enemies/skeleton_phys.ogg');
        this.load.audio('sfx_skel_die', 'assets/audio/sfx/enemies/skeleton_die.ogg');
        this.load.audio('sfx_skel_critdie', 'assets/audio/sfx/enemies/skeleton_critdie.ogg');

        // Goblin & creature-specific Flare hit/death sounds
        this.load.audio('sfx_goblin_hit', 'assets/audio/sfx/enemies/goblin_hit.ogg');
        this.load.audio('sfx_goblin_die', 'assets/audio/sfx/enemies/goblin_die.ogg');
        this.load.audio('sfx_antlion_hit', 'assets/audio/sfx/enemies/antlion_hit.ogg');
        this.load.audio('sfx_antlion_die', 'assets/audio/sfx/enemies/antlion_die.ogg');
        this.load.audio('sfx_minotaur_hit', 'assets/audio/sfx/enemies/minotaur_hit.ogg');
        this.load.audio('sfx_minotaur_die', 'assets/audio/sfx/enemies/minotaur_die.ogg');
        this.load.audio('sfx_wyvern_hit', 'assets/audio/sfx/enemies/wyvern_hit.ogg');
        this.load.audio('sfx_wyvern_die', 'assets/audio/sfx/enemies/wyvern_die.ogg');
        this.load.audio('sfx_zombie_hit', 'assets/audio/sfx/enemies/zombie_hit.ogg');
        this.load.audio('sfx_zombie_die', 'assets/audio/sfx/enemies/zombie_die.ogg');
        this.load.audio('sfx_grave_hit', 'assets/audio/sfx/enemies/grave_hit.ogg');
        this.load.audio('sfx_grave_die', 'assets/audio/sfx/enemies/grave_die.ogg');

        // CC0 commercial-safe blade-on-flesh slice hits
        this.load.audio('sfx_slice_1', 'assets/audio/sfx/cc0_hits/flesh/knifeSlice.ogg');
        this.load.audio('sfx_slice_2', 'assets/audio/sfx/cc0_hits/flesh/knifeSlice2.ogg');
        this.load.audio('sfx_cut_layer_1', 'assets/audio/sfx/cc0_hits/flesh/cloth_heavy.wav');
        this.load.audio('sfx_cut_layer_2', 'assets/audio/sfx/cc0_hits/flesh/dropLeather.ogg');

        // CC0 chainmail armor hits & Flare block SFX
        this.load.audio('sfx_block', 'assets/audio/sfx/powers/block.ogg');
        this.load.audio('sfx_chain_1', 'assets/audio/sfx/cc0_hits/metal/chainmail1.wav');
        this.load.audio('sfx_chain_2', 'assets/audio/sfx/cc0_hits/metal/chainmail2.wav');

        // CC0 Fleshy Bone Break/Snap SFX for instant-kill Deadly Hits
        for (let i = 1; i <= 10; i++) {
            this.load.audio('sfx_deadly_' + i, `assets/audio/sfx/cc0_hits/deadly/wet_break_${i}.wav`);
        }

        // CC0 StarNinjas dedicated blade-on-blade clash SFX
        for (let i = 1; i <= 10; i++) {
            this.load.audio('sfx_sword_clash_' + i, `assets/audio/sfx/cc0_hits/clash/sword_clash_${i}.ogg`);
        }

        // Setup connection variables:
        this.enemies = {};
        this.monsters = {};
        this.serverProjectiles = [];
        this.droppedWeapons = {};
        this.world = null;
        this.poiStates = {};
        this.poiObjects = {};
        this.nearestPOI = null;
        this.client = new Client();
    }

    initWorld(seed, poiStates) {
        if (this.world) return;
        this.world = WorldGen.generateWorld(seed);
        this.poiStates = poiStates || {};

        const { WORLD_W, WORLD_H } = this.world.config;
        this.cameras.main.setBounds(32, 16, WORLD_W - 64, WORLD_H - 32);

        this.renderTerrainChunks();
        this.renderWorldPOIs();
        this.initMinimap();
    }

    playSfx(key, volume = 0.45, detuneRange = 0) {
        if (this.sound && this.cache.audio.exists(key)) {
            const detune = detuneRange > 0 ? Phaser.Math.Between(-detuneRange, detuneRange) : 0;
            this.sound.play(key, { volume, detune });
        }
    }

    playFleshImpact(volume = 0.5) {
        // Crisp blade slice + subtle fabric/leather cut layer
        const sliceKey = 'sfx_slice_' + Phaser.Math.Between(1, 2);
        const layerKey = 'sfx_cut_layer_' + Phaser.Math.Between(1, 2);
        this.playSfx(sliceKey, volume, 160);
        this.playSfx(layerKey, volume * 0.35, 140);
    }

    playMonsterHitSfx(mob, isKill) {
        const key = mob?.spriteKey || '';
        if (key.startsWith('skeleton')) {
            if (isKill) {
                this.playSfx(Math.random() < 0.5 ? 'sfx_skel_die' : 'sfx_skel_critdie', 0.55, 120);
            } else {
                this.playSfx('sfx_skel_hit', 0.55, 160);
                this.playSfx('sfx_skel_phys', 0.22, 220);
            }
        } else if (key.includes('goblin')) {
            this.playFleshImpact(0.42);
            this.playSfx(isKill ? 'sfx_goblin_die' : 'sfx_goblin_hit', 0.44, 140);
        } else if (key.includes('ant')) {
            this.playFleshImpact(0.35);
            this.playSfx(isKill ? 'sfx_antlion_die' : 'sfx_antlion_hit', 0.48, 160);
        } else if (key.startsWith('minotaur')) {
            this.playFleshImpact(0.45);
            this.playSfx(isKill ? 'sfx_minotaur_die' : 'sfx_minotaur_hit', 0.52, 100);
        } else if (key.startsWith('wyvern')) {
            this.playFleshImpact(0.4);
            this.playSfx(isKill ? 'sfx_wyvern_die' : 'sfx_wyvern_hit', 0.5, 120);
        } else if (key.startsWith('zombie')) {
            this.playFleshImpact(0.42);
            this.playSfx(isKill ? 'sfx_zombie_die' : 'sfx_zombie_hit', 0.45, 120);
        } else if (key.startsWith('cursed_grave')) {
            this.playSfx(isKill ? 'sfx_grave_die' : 'sfx_grave_hit', 0.55, 140);
        } else {
            this.playFleshImpact(0.45);
            this.playSfx(isKill ? 'sfx_die' : 'sfx_hit', 0.4, 90);
        }
    }

    renderTerrainChunks() {
        const { COLS, ROWS, TILE_W, WORLD_W, WORLD_H } = this.world.config;
        const CHUNKS = 4;
        const chunkW = Math.ceil(WORLD_W / CHUNKS);
        const sheet = this.textures.get('grassland_tiles').getSourceImage();

        const isLandAt = (col, row) => {
            const rr = Math.max(0, Math.min(ROWS - 1, row));
            const cc = Math.max(0, Math.min(COLS - 1, col));
            return this.world.tiles[rr][cc] !== 'water';
        };

        for (let ci = 0; ci < CHUNKS; ci++) {
            const key = 'world_chunk_' + ci;
            if (this.textures.exists(key)) this.textures.remove(key);
            const tex = this.textures.createCanvas(key, chunkW, WORLD_H);
            const ctx = tex.getContext();
            const offsetX = ci * chunkW;

            ctx.fillStyle = '#162b38';
            ctx.fillRect(0, 0, chunkW, WORLD_H);

            const drawSheetTile = (scol, srow, sw, sh, dx, dy) => {
                ctx.drawImage(sheet, scol * 64, srow * 32, sw, sh, Math.round(dx), Math.round(dy), sw, sh);
            };

            // Pass 1: Real Flare deep water tiles (row 19, cols 0..15) underneath all water tiles
            for (let r = -1; r <= ROWS; r++) {
                const rc = Math.max(0, Math.min(ROWS - 1, r));
                for (let c = -1; c <= COLS; c++) {
                    const cc = Math.max(0, Math.min(COLS - 1, c));
                    if (this.world.tiles[rc][cc] !== 'water') continue;
                    const pos = WorldGen.tileToWorld(c, r);
                    const lx = pos.x - offsetX;
                    if (lx < -TILE_W || lx > chunkW + TILE_W) continue;
                    const hash = ((cc * 73856093) ^ (rc * 19349663)) >>> 0;
                    drawSheetTile(hash % 16, 19, 64, 32, lx - 32, pos.y - 16);
                }
            }

            // Pass 2: Strict top-to-bottom painter's order for Land, Sunken Lake Cliffs (rows 15-18), and Wooden Bridges (rows 20-21)
            for (let r = -1; r <= ROWS; r++) {
                const rc = Math.max(0, Math.min(ROWS - 1, r));
                const odd = ((r % 2) + 2) % 2 === 1;
                for (let c = -1; c <= COLS; c++) {
                    const cc = Math.max(0, Math.min(COLS - 1, c));
                    const pos = WorldGen.tileToWorld(c, r);
                    const lx = pos.x - offsetX;
                    if (lx < -TILE_W || lx > chunkW + TILE_W) continue;
                    const ly = pos.y;

                    const biome = this.world.tiles[rc][cc];
                    const hash = ((cc * 73856093) ^ (rc * 19349663)) >>> 0;

                    if (biome !== 'water') {
                        const isRoad = this.world.roads[rc][cc] === 1;
                        if (isRoad) {
                            drawSheetTile(hash % 8, 1, 64, 32, lx - 32, ly - 16);
                        } else if (biome === 'ruins') {
                            drawSheetTile(8 + (hash % 8), 1, 64, 32, lx - 32, ly - 16);
                        } else {
                            drawSheetTile(hash % 8, 0, 64, 32, lx - 32, ly - 16);
                        }
                        continue;
                    }

                    // Water tile: auto-tile Flare's 64x64 deep rocky lake cliffs & shoreline lips
                    const nw = isLandAt(odd ? c : c - 1, r - 1);
                    const ne = isLandAt(odd ? c + 1 : c, r - 1);
                    const sw = isLandAt(odd ? c : c - 1, r + 1);
                    const se = isLandAt(odd ? c + 1 : c, r + 1);
                    const n  = isLandAt(c, r - 2);
                    const s  = isLandAt(c, r + 2);
                    const w  = isLandAt(c - 1, r);
                    const e  = isLandAt(c + 1, r);
                    const v  = ((cc + rc) & 1) * 4;

                    // 1. Cardinal vertex cliff plugs (rows 17-18) where a land corner pokes into water
                    if (n && !nw && !ne) drawSheetTile(0 + v, 17, 64, 64, lx - 32, ly - 16);
                    if (e && !ne && !se) drawSheetTile(1 + v, 17, 64, 64, lx - 32, ly - 16);
                    if (s && !sw && !se) drawSheetTile(2 + v, 17, 64, 64, lx - 32, ly - 16);
                    if (w && !nw && !sw) drawSheetTile(3 + v, 17, 64, 64, lx - 32, ly - 16);

                    // 2. 2-edge inner corner cliffs or 1-edge straight cliff walls / back-lips (rows 15-16)
                    if (nw && ne)      drawSheetTile(8 + v,  15, 64, 64, lx - 32, ly - 16);
                    else if (ne && se) drawSheetTile(9 + v,  15, 64, 64, lx - 32, ly - 16);
                    else if (sw && se) drawSheetTile(10 + v, 15, 64, 64, lx - 32, ly - 16);
                    else if (nw && sw) drawSheetTile(11 + v, 15, 64, 64, lx - 32, ly - 16);
                    else {
                        if (nw) drawSheetTile(0 + v, 15, 64, 64, lx - 32, ly - 16);
                        if (ne) drawSheetTile(1 + v, 15, 64, 64, lx - 32, ly - 16);
                        if (se) drawSheetTile(2 + v, 15, 64, 64, lx - 32, ly - 16);
                        if (sw) drawSheetTile(3 + v, 15, 64, 64, lx - 32, ly - 16);
                    }

                    // 3. Directional wooden piling bridges (rows 20-21): 1 = NW<->SE (cols 5/7), 2 = SW<->NE (cols 4/6)
                    const bridgeDir = (this.world.bridges && r >= 0 && r < ROWS && c >= 0 && c < COLS)
                        ? this.world.bridges[rc][cc]
                        : 0;
                    if (bridgeDir > 0) {
                        const bVar = (hash & 1) * 2;
                        const bCol = (bridgeDir === 2 ? 4 : 5) + bVar;
                        drawSheetTile(bCol, 20, 64, 64, lx - 32, ly - 16);
                    }
                }
            }

            tex.refresh();
            const img = this.add.image(offsetX, 0, key).setOrigin(0, 0).setDepth(-1000);
            img.setScrollFactor(1);
        }

        // Render deterministic landmarks, clustered forests, solid colliders, and ground micro-details
        this.renderWorldProps();
    }

    renderWorldProps() {
        // 1. Solid obstacles (trees, cabins, tents, watchtowers, campfires, monoliths) with Y-depth + Matter colliders
        (this.world.obstacles || []).forEach(obs => {
            const isTree = obs.spriteKey && obs.spriteKey.startsWith('tree_');
            let img;
            if (isTree) {
                img = this.add.image(obs.x, obs.y, obs.spriteKey).setOrigin(0.5, 0.88);
                img.setScale(1.3, 1.48);
            } else {
                img = this.add.image(obs.x, obs.y + (obs.offY || 0), obs.spriteKey);
            }
            img.setDepth(100 + obs.y);
            if (obs.shape === 'isoRect') {
                const hu = obs.halfU || 20;
                const hv = obs.halfV || 20;
                const relVerts = [
                    { x: -hu + hv, y: -0.5 * hu - 0.5 * hv },
                    { x:  hu + hv, y:  0.5 * hu - 0.5 * hv },
                    { x:  hu - hv, y:  0.5 * hu + 0.5 * hv },
                    { x: -hu - hv, y: -0.5 * hu + 0.5 * hv }
                ];
                this.matter.add.fromVertices(obs.x, obs.y, relVerts, {
                    isStatic: true,
                    isSensor: false,
                    label: 'world_obstacle'
                });
            } else if (obs.radius && obs.radius > 0) {
                const col = this.matter.add.image(obs.x, obs.y, 'follower', {
                    isSensor: false,
                    label: 'world_obstacle',
                    fixedRotation: true
                });
                col.setAlpha(0);
                col.setCircle(obs.radius);
                col.setStatic(true);
            }
        });

        // 2. Non-blocking ground micro-details (ferns, wildflowers, rocks, stumps, moored rowboats)
        (this.world.decals || []).forEach(d => {
            const img = this.add.image(d.x, d.y + (d.offY || 0), d.spriteKey);
            if (d.tint) img.setTint(d.tint);
            const depth = d.spriteKey === 'prop_boat' ? 11 : (100 + d.y - 6);
            img.setDepth(depth);
        });
    }

    renderWorldPOIs() {
        this.world.pois.forEach(poi => {
            const container = this.add.container(poi.x, poi.y);
            // Flat ground POIs (portals, corpses) stay beneath standing characters; chests Y-sort with characters
            const poiDepth = poi.type === 'dungeon' ? 10 : (poi.type === 'corpse' ? 12 : (100 + poi.y));
            container.setDepth(poiDepth);

            const g = this.add.graphics();
            container.add(g);

            const sprites = {};
            if (poi.type === 'dungeon') {
                const style = poi.visualStyle || 'dungeon_portal';
                if (style === 'crypt_stairs') {
                    sprites.portal = this.add.image(0, -10, 'crypt_stairs').setScale(0.75);
                } else if (style === 'rift_portal') {
                    sprites.portal = this.add.image(0, -24, 'rift_portal');
                } else {
                    sprites.portal = this.add.image(0, 0, 'dungeon_portal');
                }
                container.add(sprites.portal);
                sprites.accent = this.add.image(-64, -14, 'prop_grave').setScale(0.85);
                container.add(sprites.accent);
            } else if (poi.type === 'chest') {
                sprites.chest = this.add.image(0, -10, 'chest_closed');
                if (poi.tier === 2) sprites.chest.setTint(0xcbd5e1);
                else if (poi.tier === 3) sprites.chest.setTint(0xfde047);
                container.add(sprites.chest);
            } else if (poi.type === 'corpse') {
                // Real fallen Flare warrior sprite (row 6 = S, col 23 = final fallen frame in 34-col grid)
                const deadFrame = 6 * 34 + 23;
                sprites.body = this.add.sprite(0, -24, 'base_body', deadFrame);
                const armorKey = poi.tier >= 3 ? 'plate_cuirass' : (poi.tier === 2 ? 'chain_cuirass' : 'leather_chest');
                sprites.armor = this.add.sprite(0, -24, armorKey, deadFrame);
                container.add(sprites.body);
                container.add(sprites.armor);
            }

            const tag = this.add.text(0, poi.type === 'dungeon' ? -40 : -36, poi.title, {
                fontSize: '12px',
                fontFamily: 'monospace',
                color: poi.type === 'dungeon' ? '#bae6fd' : (poi.type === 'chest' ? '#fde68a' : '#fca5a5'),
                backgroundColor: '#00000088',
                padding: { x: 4, y: 1 }
            }).setOrigin(0.5, 0.5);
            container.add(tag);

            this.poiObjects[poi.id] = { poi, container, graphics: g, sprites, tag };
            this.redrawPOI(poi.id);
        });

        this.interactPrompt = this.add.text(0, 0, '', {
            fontSize: '13px',
            fontFamily: 'monospace',
            color: '#ffffff',
            backgroundColor: '#0f172add',
            padding: { x: 7, y: 4 }
        }).setOrigin(0.5, 1).setDepth(10002).setVisible(false);
    }

    redrawPOI(poiId) {
        const entry = this.poiObjects[poiId];
        if (!entry) return;
        const { poi, graphics: g, sprites, tag } = entry;
        const st = this.poiStates[poiId] || { opened: false };

        g.clear();
        if (poi.type === 'dungeon') {
            g.lineStyle(2, 0x38bdf8, 0.35);
            g.strokeEllipse(0, 2, 114, 58);
        } else if (poi.type === 'chest') {
            sprites.chest.setTexture(st.opened ? 'chest_open' : 'chest_closed');
            sprites.chest.setAlpha(st.opened ? 0.65 : 1);
            if (!st.opened) {
                g.lineStyle(1.5, poi.tier === 3 ? 0xfacc15 : 0xfef08a, 0.55);
                g.strokeEllipse(0, 4, 42, 20);
            }
            tag.setAlpha(st.opened ? 0.45 : 1);
        } else if (poi.type === 'corpse') {
            const alpha = st.opened ? 0.45 : 1;
            sprites.body.setAlpha(alpha);
            sprites.armor.setAlpha(alpha);
            if (!st.opened) {
                g.lineStyle(1.5, 0xfef08a, 0.65);
                g.strokeEllipse(0, 2, 38, 18);
            }
            tag.setAlpha(st.opened ? 0.4 : 0.95);
        }
    }

    updatePOIState(poiId, state) {
        this.poiStates[poiId] = state;
        this.redrawPOI(poiId);
    }

    handleLootReceived(data) {
        if (!data || !Array.isArray(data.items)) return;
        this.playSfx('sfx_chest', 0.55);
        data.items.forEach(item => {
            const added = window.inventoryUI ? window.inventoryUI.addItem(item) : false;
            const msg = added
                ? `${item.icon || '📦'} + ${item.name} (${item.rarity})`
                : `Bag full! Could not loot ${item.name}`;
            this.showLootToast(msg, added ? item.rarity : 'common');
        });
    }

    showLootToast(text, rarity = 'common') {
        let container = document.getElementById('loot-toasts');
        if (!container) {
            container = document.createElement('div');
            container.id = 'loot-toasts';
            document.body.appendChild(container);
        }
        const el = document.createElement('div');
        el.className = `loot-toast rarity-${rarity}`;
        el.textContent = text;
        container.appendChild(el);
        setTimeout(() => el.remove(), 3100);
    }

    updateNearestPOI() {
        if (!this.world || !this.player || this.player.isDead) {
            this.nearestPOI = null;
            this.interactPrompt?.setVisible(false);
            return;
        }
        const px = this.player.getX();
        const py = this.player.getY();
        let best = null;
        let bestDist = 72;

        for (const poi of this.world.pois) {
            const d = Math.hypot(px - poi.x, (py - poi.y) / ISO_Y_SCALE);
            if (d < bestDist) {
                bestDist = d;
                best = poi;
            }
        }

        this.nearestPOI = best;
        if (!best || !this.interactPrompt) {
            this.interactPrompt?.setVisible(false);
            return;
        }

        const st = this.poiStates[best.id];
        let label = '';
        if (best.type === 'dungeon') {
            label = `[E] ${best.title} (Dungeon — Coming Soon)`;
        } else if (st && st.opened) {
            label = `${best.title} (Empty)`;
        } else if (best.type === 'chest') {
            label = `[E] Open ${best.title}`;
        } else {
            label = `[E] Loot ${best.title}`;
        }

        this.interactPrompt.setText(label);
        this.interactPrompt.setPosition(best.x, best.y - 46);
        this.interactPrompt.setVisible(true);
    }

    tryInteractPOI() {
        if (window.isInventoryOpen || !this.nearestPOI || !this.player || this.player.isDead) return;
        const poi = this.nearestPOI;
        if (poi.type === 'dungeon') {
            this.showLootToast(`⛩️ ${poi.title} — Instanced dungeons coming in Phase 2!`, 'rare');
            return;
        }
        const st = this.poiStates[poi.id];
        if (st && st.opened) return;
        this.client.interactPOI(poi.id);
    }

    initMinimap() {
        if (document.getElementById('minimap-wrap')) return;
        const wrap = document.createElement('div');
        wrap.id = 'minimap-wrap';
        wrap.innerHTML = `
            <div id="minimap-header">
                <span>GO EAST</span>
                <span id="minimap-biome">Grassland</span>
            </div>
            <canvas id="minimap-canvas" width="240" height="88"></canvas>
            <div id="minimap-footer">
                <span>W (Safe)</span>
                <span>Seed ${this.world.seed}</span>
                <span>E (Danger)</span>
            </div>
        `;
        document.body.appendChild(wrap);
        this.minimapCanvas = document.getElementById('minimap-canvas');
        this.minimapCtx = this.minimapCanvas.getContext('2d');
        this.minimapBiomeEl = document.getElementById('minimap-biome');

        // Pre-render static terrain bitmap for fast 60fps minimap redraws
        this.minimapBg = document.createElement('canvas');
        this.minimapBg.width = 240;
        this.minimapBg.height = 88;
        const bctx = this.minimapBg.getContext('2d');
        const { COLS, ROWS } = this.world.config;
        const tw = 240 / COLS;
        const th = 88 / ROWS;
        const colors = { grass: '#4f7a3e', ruins: '#776c5b', water: '#1d3f52' };
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const isBridge = this.world.bridges && this.world.bridges[r][c] > 0;
                bctx.fillStyle = isBridge ? '#c89d66' : (this.world.roads[r][c] ? '#a6906c' : colors[this.world.tiles[r][c]]);
                bctx.fillRect(c * tw, r * th, tw + 0.5, th + 0.5);
            }
        }
    }

    updateMinimap() {
        if (!this.world || !this.minimapCtx || !this.player) return;
        const ctx = this.minimapCtx;
        const { WORLD_W, WORLD_H } = this.world.config;
        ctx.drawImage(this.minimapBg, 0, 0);

        // Draw POIs
        this.world.pois.forEach(poi => {
            const st = this.poiStates[poi.id];
            if (st && st.opened) return;
            const mx = (poi.x / WORLD_W) * 240;
            const my = (poi.y / WORLD_H) * 88;
            if (poi.type === 'dungeon') {
                ctx.fillStyle = '#c084fc';
                ctx.fillRect(mx - 3, my - 3, 6, 6);
            } else if (poi.type === 'chest') {
                ctx.fillStyle = '#facc15';
                ctx.fillRect(mx - 2, my - 2, 4, 4);
            } else if (poi.type === 'corpse') {
                ctx.fillStyle = '#f87171';
                ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
            }
        });

        // Draw alive monsters on minimap (bosses stand out in bright magenta-gold)
        Object.values(this.monsters).forEach(m => {
            if (m.isDead) return;
            const mx = (m.x / WORLD_W) * 240;
            const my = (m.y / WORLD_H) * 88;
            if (m.isBoss) {
                ctx.fillStyle = '#f43f5e';
                ctx.fillRect(mx - 2.5, my - 2.5, 5, 5);
            } else {
                ctx.fillStyle = m.aggression === 'relentless' ? '#ef4444' : (m.aggression === 'aggressive' ? '#fb923c' : '#a3e635');
                ctx.fillRect(mx - 1.5, my - 1.5, 3, 3);
            }
        });

        // Draw player dot
        const px = (this.player.getX() / WORLD_W) * 240;
        const py = (this.player.getY() / WORLD_H) * 88;
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(px, py, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;
        ctx.stroke();

        // Update biome label
        const biome = WorldGen.getBiomeAt(this.world, this.player.getX(), this.player.getY());
        const names = { grass: 'Grassland', ruins: 'Ancient Ruins', water: 'Deep Water' };
        if (this.minimapBiomeEl) {
            this.minimapBiomeEl.textContent = names[biome] || biome;
        }
    }

    // Create player with server-given ID and position:
    startGame(id, x, y){
        const initialEquip = window.inventoryUI ? window.inventoryUI.getEquippedSpriteMap() : null;
        const initialWeapon = window.inventoryUI ? (window.inventoryUI.getEquippedWeaponKey() || 'longsword') : 'longsword';
        const initialShield = window.inventoryUI ? window.inventoryUI.getEquippedShieldKey() : null;
        this.player = new Player(this, id, this.matter, x, y, 'default_chest', initialWeapon, initialEquip, initialShield);
        if (window.inventoryUI) {
            this.player.applyStats(window.inventoryUI.computeStats());
        }
        this.cameras.main.startFollow(this.player.body, true, 0.14, 0.14);
        this.initCombatHUD();
        this.gameStarted = true;
    }

    initCombatHUD() {
        if (document.getElementById('combat-hud')) return;
        const hud = document.createElement('div');
        hud.id = 'combat-hud';
        hud.innerHTML = `
            <div class="hud-bars">
                <div class="hud-bar-row">
                    <span class="hud-bar-label">POISE</span>
                    <div class="hud-bar-track">
                        <div id="hud-poise-fill" class="hud-bar-fill hud-poise-fill" style="width:100%"></div>
                        <span id="hud-poise-text" class="hud-bar-text">100 / 100</span>
                    </div>
                </div>
            </div>
            <div class="hud-meta-row">
                <span id="hud-loadout">Weapon: <b>Longsword</b></span>
                <span id="hud-stats">DEF <b>0</b> · RES <b>0%</b></span>
            </div>
            <div class="hud-controls-hint">LMB Attack &middot; RMB Defend / Timed Parry &middot; E Loot &middot; Tab Bag &middot; H Hitboxes</div>
        `;
        document.body.appendChild(hud);
        this.hudPoiseFill = document.getElementById('hud-poise-fill');
        this.hudPoiseText = document.getElementById('hud-poise-text');
        this.hudLoadout = document.getElementById('hud-loadout');
        this.hudStats = document.getElementById('hud-stats');
    }

    updateCombatHUD(time) {
        if (!this.player || !this.hudPoiseFill) return;
        const poisePct = Phaser.Math.Clamp((this.player.poise / Math.max(1, this.player.maxPoise)) * 100, 0, 100);
        const broken = time < this.player.guardBrokenUntil;

        this.hudPoiseFill.style.width = (this.player.isDead ? 0 : poisePct) + '%';
        this.hudPoiseFill.classList.toggle('broken', broken || this.player.isDead);
        this.hudPoiseText.textContent = this.player.isDead
            ? 'DEAD — Press R to Respawn'
            : (broken ? 'GUARD BROKEN!' : `${Math.round(this.player.poise)} / ${this.player.maxPoise}`);

        const wName = this.player.weaponName ? this.player.weaponName.replace(/_/g, ' ') : 'DISARMED';
        const sName = this.player.shieldName ? ` + ${this.player.shieldName.replace(/_/g, ' ')}` : '';
        this.hudLoadout.innerHTML = `Gear: <b>${wName}${sName}</b>`;

        const st = this.player.stats || {};
        const burnTag = st.clashBurn > 0 ? ` · <span style="color:#fb923c">🔥+${st.clashBurn}</span>` : '';
        this.hudStats.innerHTML = `DEF <b>${st.defense || 0}</b> · RES <b>${Math.round((st.disarmResist || 0) * 100)}%</b>${burnTag}`;
    }

    setPlayerEquipment(equipSprites, stats){
        if (this.player) {
            this.player.setEquipmentSprites(equipSprites);
            if (stats) this.player.applyStats(stats);
            this.client.updatePlayer(this.player.getData());
        }
    }

    setPlayerWeapon(weaponKey){
        if (this.player && !this.player.isDead) {
            if (weaponKey) {
                this.player.equipWeapon(weaponKey);
                this.playSfx('sfx_pickup', 0.4);
            } else {
                this.player.disarm();
            }
            this.client.updatePlayer(this.player.getData());
        }
    }

    setPlayerShield(shieldKey){
        if (this.player && !this.player.isDead) {
            this.player.equipShield(shieldKey);
            if (shieldKey) this.playSfx('sfx_pickup', 0.35);
            this.client.updatePlayer(this.player.getData());
        }
    }

    // Add players after first connection
    addEnemy(id, x, y, label){
        if (this.player && id != this.player.id && !this.enemies[id]){
            let enemy = new Player(this, id, this.matter, x, y, 'default_chest', 'longsword');
            enemy.walkingCollider.setStatic(true);
            if (label) enemy.setLabel(label);
            this.enemies[id] = enemy;
        }
    }

    // Remove players after disconnect
    removeEnemy(id){
        if (this.player && id != this.player.id && this.enemies[id]){
            let enemy = this.enemies[id];
            enemy.destroyElements();
            delete this.enemies[id];
        }
    }

    triggerDeadlyHitEffects(x, y, material = 'blood') {
        this.playSfx('sfx_deadly_' + Phaser.Math.Between(1, 10), 0.78, 90);
        this.playOnce('blood', x, y, 1.85);
        this.playOnce('blood', x + Phaser.Math.Between(-16, 16), y + Phaser.Math.Between(-10, 10), 1.25);
        this.spawnGroundSplatter(x, y + 18, Math.random() * Math.PI * 2, material, 6, true);
        this.cameras.main.shake(170, 0.0075);

        const label = this.add.text(x, y - 34, 'DEADLY HIT!', {
            fontSize: '18px',
            fontFamily: 'monospace',
            fontStyle: 'bold',
            color: '#ef4444',
            stroke: '#000000',
            strokeThickness: 4
        }).setOrigin(0.5, 0.5).setDepth(10005);

        this.tweens.add({
            targets: label,
            y: y - 78,
            alpha: 0,
            duration: 950,
            ease: 'Cubic.easeOut',
            onComplete: () => label.destroy()
        });
    }

    // Get damage order from server, check if it's for this player, and apply it
    receiveDamage(victimID, damage, x, y, isDeadly = false){
        const isLocal = this.player && victimID == this.player.id;
        const target = isLocal ? this.player : this.enemies[victimID];
        const chestKey = target?.equipSprites?.chest || '';
        const isPlate = chestKey.startsWith('plate');
        const isChain = chestKey.startsWith('chain');
        const gx = target ? target.getX() : x;
        const gy = target ? target.getY() : y;
        const sprayAngle = Math.atan2(gy - y, gx - x) + (Math.random() - 0.5) * 0.8;

        if (isDeadly) {
            if (isLocal) {
                this.player.damage(damage);
                this.injuryHitFlash = 0.7;
                this.playSfx('sfx_die', 0.5, 60);
            }
            this.spawnDeathPool(gx, gy, 'blood');
            this.triggerDeadlyHitEffects(x, y, 'blood');
            return;
        }

        if (isLocal){
            const wasAlive = !this.player.isDead;
            this.player.damage(damage);
            this.injuryHitFlash = Math.min(0.65, (this.injuryHitFlash || 0) + 0.34);
            const hpRatio = this.player.health / Math.max(1, this.player.maxHealth);
            if (hpRatio < 0.35 && !this.player.isDead) {
                this.cameras.main.shake(110, 0.005);
            }
            this.playFleshImpact(0.45);
            if (isPlate) this.playSfx('sfx_sword_clash_' + Phaser.Math.Between(1, 10), 0.25, 120);
            else if (isChain) this.playSfx('sfx_chain_' + Phaser.Math.Between(1, 2), 0.3, 140);
            if (wasAlive && this.player.isDead) {
                this.spawnDeathPool(gx, gy, 'blood');
                this.playSfx('sfx_die', 0.5, 60);
            } else if (Math.random() < 0.55) {
                this.playSfx('sfx_hit', 0.36, 70);
            }
        } else {
            if (this.enemies[victimID]) {
                this.enemies[victimID].hitFlashUntil = this.time.now + 120;
                this.enemies[victimID].triggerHitFlinch();
            }
            this.playFleshImpact(0.42);
            if (isPlate) this.playSfx('sfx_sword_clash_' + Phaser.Math.Between(1, 10), 0.25, 120);
            else if (isChain) this.playSfx('sfx_chain_' + Phaser.Math.Between(1, 2), 0.3, 140);
            if (Math.random() < 0.45) {
                this.playSfx('sfx_hit', 0.28, 80);
            }
        }
        this.spawnGroundSplatter(gx, gy, sprayAngle, 'blood', damage >= 18 ? 4 : 3);
        this.playOnce('blood', x, y);
    }

    // Spawn a flying/landed dropped weapon with 2.5D parabolic arc + spin
    spawnDroppedWeapon(data) {
        if (!data || !data.dropId || this.droppedWeapons[data.dropId]) return;
        this.playSfx('sfx_flying_loot', 0.55);

        // Disarm the victim immediately on this client
        if (this.player && data.victimID == this.player.id) {
            this.player.disarm();
        } else if (this.enemies[data.victimID]) {
            this.enemies[data.victimID].disarm();
        }

        const isMine = this.player && data.ownerID == this.player.id;
        const alreadyLanded = Date.now() >= data.landedAt;

        const shadow = this.add.ellipse(data.startX, data.startY, 26, 12, 0x000000, 0.35);
        shadow.setDepth(14);

        const ringColor = isMine ? 0x38bdf8 : 0xf97316;
        const ring = this.add.ellipse(data.endX, data.endY, 36, 20, ringColor, 0.08);
        ring.setStrokeStyle(2, ringColor, isMine ? 0.9 : 0.45);
        ring.setVisible(false);
        ring.setDepth(15);

        const sprite = this.add.sprite(data.startX, data.startY - 24, data.weaponName);
        sprite.setDepth(alreadyLanded ? 16 : 4500);

        // Pick a flat ground frame (end of die anim in 34-col grid) for when it settles
        const landDirIndex = Math.floor(Math.random() * 8);
        const landFrame = landDirIndex * 34 + 23;

        if (!alreadyLanded) {
            sprite.anims.play(data.weaponName + 'spin', true);
        } else {
            sprite.setFrame(landFrame);
            sprite.setPosition(data.endX, data.endY - 24);
            shadow.setPosition(data.endX, data.endY);
            ring.setVisible(true);
        }

        this.droppedWeapons[data.dropId] = {
            ...data,
            shadow,
            ring,
            sprite,
            landFrame,
            isMine,
            landed: alreadyLanded,
            pickupRequested: false,
            localSpawnTime: this.time.now
        };
    }

    removeDroppedWeapon(dropId) {
        const drop = this.droppedWeapons[dropId];
        if (!drop) return;
        drop.sprite?.destroy();
        drop.shadow?.destroy();
        drop.ring?.destroy();
        delete this.droppedWeapons[dropId];
    }

    handleWeaponPickedUp(data) {
        if (!data) return;
        this.removeDroppedWeapon(data.dropId);
        if (this.player && data.pickerID == this.player.id) {
            this.player.equipWeapon(data.weaponName);
            this.playSfx('sfx_pickup', 0.5);
        } else if (this.enemies[data.pickerID]) {
            this.enemies[data.pickerID].equipWeapon(data.weaponName);
        }
    }

    updateDroppedWeapons(time) {
        const keys = Object.keys(this.droppedWeapons);
        for (const dropId of keys) {
            const drop = this.droppedWeapons[dropId];
            if (!drop) continue;

            if (!drop.landed) {
                const elapsed = time - drop.localSpawnTime;
                const t = Phaser.Math.Clamp(elapsed / drop.flightMs, 0, 1);

                // Smooth ease-out along ground plane
                const groundT = 1 - Math.pow(1 - t, 1.3);
                const x = Phaser.Math.Linear(drop.startX, drop.endX, groundT);
                const y = Phaser.Math.Linear(drop.startY, drop.endY, groundT);

                // 2.5D parabolic height + small bounce near the end
                let z = 0;
                if (t < 0.78) {
                    const u = t / 0.78;
                    z = 24 * (1 - u) + 4 * drop.peakHeight * u * (1 - u);
                } else {
                    const b = (t - 0.78) / 0.22;
                    z = 4 * (drop.peakHeight * 0.22) * b * (1 - b);
                }

                drop.shadow.setPosition(x, y);
                const shadowScale = Phaser.Math.Clamp(1 - (z / (drop.peakHeight * 1.8)), 0.45, 1);
                drop.shadow.setScale(shadowScale);
                drop.shadow.setAlpha(0.38 * shadowScale);

                drop.sprite.setPosition(x, y - z - 24);

                if (t >= 1) {
                    drop.landed = true;
                    drop.sprite.anims.stop();
                    drop.sprite.setFrame(drop.landFrame);
                    drop.sprite.setPosition(drop.endX, drop.endY - 24);
                    drop.sprite.setDepth(16);
                    drop.shadow.setPosition(drop.endX, drop.endY);
                    drop.shadow.setScale(1);
                    drop.shadow.setAlpha(0.35);
                    drop.ring.setVisible(true);
                }
            } else {
                // Subtle pulse on pickup ring once landed
                const pulse = 1 + Math.sin(time * 0.008) * 0.1;
                drop.ring.setScale(pulse);

                // Auto-pickup for the original owner only when unarmed
                if (
                    this.player &&
                    !this.player.isDead &&
                    !this.player.weaponName &&
                    drop.ownerID == this.player.id &&
                    !drop.pickupRequested
                ) {
                    const dist = Math.hypot(
                        this.player.getX() - drop.endX,
                        (this.player.getY() - drop.endY) / ISO_Y_SCALE
                    );
                    if (dist <= 30) {
                        drop.pickupRequested = true;
                        this.client.requestPickupWeapon(drop.dropId);
                    }
                }
            }
        }
    }
    spawnFloatingCallout(x, y, text, color = '#fde047', size = '15px') {
        const label = this.add.text(x, y - 30, text, {
            fontSize: size,
            fontFamily: 'monospace',
            fontStyle: 'bold',
            color,
            stroke: '#000000',
            strokeThickness: 4
        }).setOrigin(0.5, 0.5).setDepth(10005);

        this.tweens.add({
            targets: label,
            y: y - 68,
            alpha: 0,
            duration: 800,
            ease: 'Cubic.easeOut',
            onComplete: () => label.destroy()
        });
    }

    handleAttackParried(data) {
        if (!data) return;
        this.playOnce('sparks', data.x, data.y, 1.55);
        this.playSfx('sfx_sword_clash_' + Phaser.Math.Between(1, 10), 0.75, 80);
        this.playSfx('sfx_block', 0.55, 100);
        this.cameras.main.shake(120, 0.005);
        this.spawnFloatingCallout(data.x, data.y, data.burnDamage > 0 ? 'PARRY! 🔥' : 'PARRY!', '#38bdf8', '17px');

        if (this.player && data.attackerID == this.player.id) {
            const vx = -Math.cos(this.player.aimAngle) * 11;
            const vy = -Math.sin(this.player.aimAngle) * 11 * ISO_Y_SCALE;
            this.player.applyKnockback(vx, vy, 260);
        }
    }

    handleAttackBlocked(data) {
        if (!data) return;
        this.playOnce('sparks', data.x, data.y, 1.0);
        this.playSfx('sfx_block', 0.52, 140);
        if (this.player && data.defenderID == this.player.id) {
            const broken = this.player.drainPoise(data.poiseDamage || 18, this.time.now);
            if (broken) {
                this.cameras.main.shake(160, 0.006);
                this.spawnFloatingCallout(data.x, data.y, 'GUARD BREAK!', '#ef4444', '16px');
            } else {
                this.spawnFloatingCallout(data.x, data.y, data.isParry ? 'DEFLECT!' : 'BLOCKED', '#fde047', '13px');
            }
        } else {
            this.spawnFloatingCallout(data.x, data.y, 'BLOCKED', '#fde047', '13px');
        }
    }

    handleWeaponClash(p1ID, p2ID, x, y, vx1, vy1, vx2, vy2){
        this.playOnce('sparks', x, y);
        this.playSfx('sfx_sword_clash_' + Phaser.Math.Between(1, 10), 0.65, 110);
        if (!this.player) return;
        if (this.player.id == p1ID){
            this.player.applyKnockback(vx1, vy1, 180);
            this.player.clashHandled = true;
            this.player.hitLanded = true;
        } else if (this.player.id == p2ID){
            this.player.applyKnockback(vx2, vy2, 180);
            this.player.clashHandled = true;
            this.player.hitLanded = true;
        }
    }

    getButtonDir() {
        let dir = this.directionMap[[this.AKey.isDown, this.DKey.isDown, this.WKey.isDown, this.SKey.isDown]];
        if (dir === undefined) {
            return [this.player.lastDir, 'stand'];
        } else {
            this.player.lastDir = dir;
            return [dir, 'run'];
        }
    }

    // Continuous ground-plane aim angle (in radians) from player feet to mouse
    getWorldAimAngle() {
        const px = this.player.getX();
        const py = this.player.getY();
        const dx = this.pointer.worldX - px;
        const dy = (this.pointer.worldY - py) / ISO_Y_SCALE;
        return Math.atan2(dy, dx);
    }

    // 8-way compass direction for sprite animations
    getMouseDir() {
        let playerMidX = this.player.getX();
        let playerMidY = this.player.getY();
        let angle = Phaser.Math.Angle.Between(playerMidX, playerMidY, this.pointer.worldX, this.pointer.worldY);
        let deg = Phaser.Math.RadToDeg(angle);
        if (deg < 0) { deg = 360 + deg; }
        if (deg >= 337.5 || deg < 22.5) { return 'E'; }
        if (deg >= 22.5 && deg < 67.5) { return 'SE'; }
        if (deg >= 67.5 && deg < 112.5) { return 'S'; }
        if (deg >= 112.5 && deg < 157.5) { return 'SW'; }
        if (deg >= 157.5 && deg < 202.5) { return 'W'; }
        if (deg >= 202.5 && deg < 247.5) { return 'NW'; }
        if (deg >= 247.5 && deg < 292.5) { return 'N'; }
        if (deg >= 292.5 && deg < 337.5) { return 'NE'; }
    }

    updateEnemies(playerData){
        let keys = Object.keys(playerData);
        keys.forEach(id => {
            if (this.enemies[id]){
                let enemy = this.enemies[id];
                let data = playerData[id];
                if (!data || data.action === undefined) return;

                if (data.label && !enemy.nameTag) {
                    enemy.setLabel(data.label);
                }

                if (data.isDead && !enemy.isDead) {
                    enemy.mouseDir = data.mouseDir || enemy.mouseDir;
                    enemy.die();
                    this.spawnDeathPool(enemy.getX(), enemy.getY(), 'blood');
                    return;
                }

                if (!data.isDead && enemy.isDead) {
                    enemy.respawn(data.x, data.y, true);
                }

                if (!enemy.isDead){
                    if (typeof data.health === 'number') enemy.health = data.health;
                    if (typeof data.maxHealth === 'number') enemy.maxHealth = data.maxHealth;
                    const wasAttacking = enemy.isAttacking;
                    const prevProgress = enemy.swingProgress;

                    enemy.setXY(data.x, data.y);
                    enemy.mouseDir = data.mouseDir || enemy.mouseDir;
                    if (typeof data.aimAngle === 'number') {
                        enemy.aimAngle = data.aimAngle;
                    }
                    enemy.isAttacking = !!data.isAttacking;
                    if (enemy.isAttacking) {
                        enemy.swingAimAngle = typeof data.swingAimAngle === 'number' ? data.swingAimAngle : enemy.aimAngle;
                        enemy.swingProgress = typeof data.swingProgress === 'number' ? data.swingProgress : 0.5;
                        // Reset per-swing hit flag when a bot starts a fresh swing
                        if (!wasAttacking || enemy.swingProgress < prevProgress) {
                            enemy.botHitLanded = false;
                        }
                        const halfArc = Phaser.Math.DegToRad(enemy.weaponConfig.arcDeg) / 2;
                        enemy.currentBladeAngle = (enemy.swingAimAngle - halfArc) + enemy.swingProgress * (halfArc * 2);
                    } else {
                        enemy.swingProgress = 0;
                        enemy.botHitLanded = false;
                    }

                    // Sync equipped armor layers & off-hand shield
                    if (data.equipSprites) {
                        enemy.setEquipmentSprites(data.equipSprites);
                    }
                    if (enemy.shieldName !== (data.shieldName || null)) {
                        enemy.equipShield(data.shieldName || null);
                    }
                    enemy.isDefending = !!data.isDefending;

                    // Sync armed/disarmed weapon state
                    if (data.weaponName && enemy.weaponName !== data.weaponName) {
                        enemy.equipWeapon(data.weaponName);
                    } else if (!data.weaponName && enemy.weaponName) {
                        enemy.disarm();
                    }

                    enemy.setBloodOverlay(data.bloodLevel || null);
                    enemy.playAllLayers(data.action, enemy.mouseDir, false);
                }
            }
        });
    }

    updateMonsters(monsterData, projectiles) {
        this.serverProjectiles = Array.isArray(projectiles) ? projectiles : [];
        if (!monsterData) return;

        Object.keys(monsterData).forEach(id => {
            const data = monsterData[id];
            let mob = this.monsters[id];

            if (!mob) {
                const sprite = this.add.sprite(data.x, data.y - 30, data.spriteKey, 6 * 34);
                const color = data.isBoss ? '#fde047'
                    : (data.aggression === 'relentless' ? '#fca5a5'
                    : (data.aggression === 'aggressive' ? '#fdba74' : '#bef264'));
                const styleTag = data.style.charAt(0).toUpperCase() + data.style.slice(1);
                const prefix = data.isBoss ? '★ BOSS: ' : '';
                const nameTag = this.add.text(data.x, data.y - 68, `${prefix}${data.name} [${styleTag}]`, {
                    fontSize: data.isBoss ? '12px' : '11px',
                    fontFamily: 'monospace',
                    fontStyle: data.isBoss ? 'bold' : 'normal',
                    color,
                    backgroundColor: '#00000099',
                    padding: { x: 4, y: 1 }
                }).setOrigin(0.5, 0.5).setDepth(10001);

                // Match Player/Bot physical walking collider so player collides solidly with alive monsters
                const walkingCollider = this.matter.add.image(data.x, data.y, 'follower', {
                    isSensor: false,
                    label: 'mob_walker',
                    fixedRotation: true,
                    collisionFilter: { category: CWALK, mask: CWALK, group: CWALK }
                });
                walkingCollider.setScale(1);
                walkingCollider.setAlpha(0.0);
                walkingCollider.setCircle(WALK_COLLIDER_RADIUS);
                walkingCollider.setStatic(true);

                mob = {
                    ...data,
                    targetX: data.x,
                    targetY: data.y,
                    sprite,
                    walkingCollider,
                    nameTag,
                    lastAnim: ''
                };
                this.monsters[id] = mob;
            }

            const wasDead = mob.isDead;
            mob.targetX = data.x;
            mob.targetY = data.y;
            mob.mouseDir = data.mouseDir;
            mob.action = data.action;
            mob.health = data.health;
            mob.maxHealth = data.maxHealth;
            mob.isDead = data.isDead;

            // Toggle solid walking collision on death / respawn (same as Player/Bots)
            if (mob.isDead && !wasDead && mob.walkingCollider && mob.walkingCollider.body) {
                mob.walkingCollider.setSensor(true);
            } else if (wasDead && !mob.isDead) {
                mob.x = data.x;
                mob.y = data.y;
                mob.sprite.setAlpha(1);
                if (mob.walkingCollider && mob.walkingCollider.body) {
                    mob.walkingCollider.setSensor(false);
                    mob.walkingCollider.setPosition(data.x, data.y);
                }
            }

            mob.nameTag.setVisible(!mob.isDead);

            const animKey = mob.spriteKey + mob.action + mob.mouseDir;
            if (this.anims.exists(animKey)) {
                if (mob.isDead && !wasDead) {
                    mob.sprite.play(animKey, false);
                } else if (!mob.isDead) {
                    mob.sprite.play(animKey, true);
                }
            }
        });
    }

    handleMonsterDamaged(data) {
        if (!data) return;
        const mob = this.monsters[data.monsterId];
        const material = this.getInjuryMaterial(mob?.spriteKey);
        const gx = mob ? mob.x : data.x;
        const gy = mob ? mob.y : data.y;
        const sprayAngle = this.player
            ? Math.atan2(gy - this.player.getY(), gx - this.player.getX())
            : (Math.random() * Math.PI * 2);

        if (data.isDeadly) {
            this.spawnDeathPool(gx, gy, material);
            this.triggerDeadlyHitEffects(data.x, data.y, material);
            if (mob?.spriteKey?.startsWith('skeleton')) {
                this.playSfx('sfx_skel_critdie', 0.55, 100);
            }
            return;
        }
        if (material === 'blood') {
            this.playOnce('blood', data.x, data.y);
        }
        if (data.health <= 0) {
            this.spawnDeathPool(gx, gy, material);
        }
        this.spawnGroundSplatter(gx, gy, sprayAngle, material, data.health <= 0 ? 5 : 3, data.health <= 0);
        this.playMonsterHitSfx(mob, data.health <= 0);
        if (mob && mob.sprite && data.health > 0) {
            mob.hitFlashUntil = this.time.now + 110;
            mob.sprite.setTint(material === 'bone' ? 0xfef3c7 : (material === 'ichor' ? 0xa3e635 : 0xff7777));
            const hitKey = mob.spriteKey + 'hit' + mob.mouseDir;
            if (this.anims.exists(hitKey) && mob.action !== 'attack' && mob.action !== 'bow' && mob.action !== 'cast') {
                mob.sprite.play(hitKey, false);
            }
        }
    }

    interpolateMonsters() {
        Object.values(this.monsters).forEach(mob => {
            mob.x = Phaser.Math.Linear(mob.x, mob.targetX, 0.28);
            mob.y = Phaser.Math.Linear(mob.y, mob.targetY, 0.28);
            mob.sprite.setPosition(mob.x, mob.y - 30);
            mob.sprite.setDepth(mob.isDead ? 14 : (100 + mob.y));
            if (mob.walkingCollider && mob.walkingCollider.body) {
                mob.walkingCollider.setPosition(mob.x, mob.y);
            }
            mob.nameTag.setPosition(mob.x, mob.y - 68);
        });
    }

    drawProjectiles(time) {
        if (!this.projectileGraphics) return;
        const g = this.projectileGraphics;
        g.clear();

        for (const p of this.serverProjectiles) {
            const px = p.x;
            const py = p.y - 24;
            if (p.type === 'fireball') {
                const pulse = 1 + Math.sin(time * 0.025) * 0.18;
                g.fillStyle(0xf97316, 0.35);
                g.fillCircle(px, py, 13 * pulse);
                g.fillStyle(0xfb923c, 0.85);
                g.fillCircle(px, py, 8 * pulse);
                g.fillStyle(0xfef08a, 1);
                g.fillCircle(px, py, 4.5);
                g.lineStyle(3, 0xf97316, 0.6);
                g.lineBetween(px, py, px - p.vx * 1.8, py - p.vy * 1.8);
            } else if (p.type === 'frostbolt') {
                const pulse = 1 + Math.sin(time * 0.02) * 0.14;
                g.fillStyle(0x38bdf8, 0.35);
                g.fillCircle(px, py, 11 * pulse);
                g.fillStyle(0x7dd3fc, 0.9);
                g.fillCircle(px, py, 6.5 * pulse);
                g.fillStyle(0xf0f9ff, 1);
                g.fillCircle(px, py, 3.5);
                g.lineStyle(2.5, 0x38bdf8, 0.7);
                g.lineBetween(px, py, px - p.vx * 2.0, py - p.vy * 2.0);
            } else if (p.type === 'shadowbolt') {
                const pulse = 1 + Math.sin(time * 0.03) * 0.2;
                g.fillStyle(0x7e22ce, 0.4);
                g.fillCircle(px, py, 13 * pulse);
                g.fillStyle(0xa855f7, 0.85);
                g.fillCircle(px, py, 7.5 * pulse);
                g.fillStyle(0xf3e8ff, 1);
                g.fillCircle(px, py, 3.5);
                g.lineStyle(3, 0x9333ea, 0.65);
                g.lineBetween(px, py, px - p.vx * 1.9, py - p.vy * 1.9);
            } else if (p.type === 'lightning') {
                const pulse = 1 + Math.sin(time * 0.04) * 0.22;
                g.fillStyle(0x2563eb, 0.4);
                g.fillCircle(px, py, 12 * pulse);
                g.fillStyle(0x60a5fa, 0.95);
                g.fillCircle(px, py, 6.5 * pulse);
                g.fillStyle(0xffffff, 1);
                g.fillCircle(px, py, 4);
                g.lineStyle(2.5, 0x93c5fd, 0.9);
                g.lineBetween(px, py, px - p.vx * 2.2, py - p.vy * 2.2);
            } else {
                // Fletched arrow oriented along velocity
                const cos = Math.cos(p.angle);
                const sin = Math.sin(p.angle);
                const tailX = px - cos * 16;
                const tailY = py - sin * 16;
                const tipX = px + cos * 10;
                const tipY = py + sin * 10;
                g.lineStyle(2.2, 0xd6b07c, 1);
                g.lineBetween(tailX, tailY, tipX, tipY);
                g.fillStyle(0xe2e8f0, 1);
                g.fillCircle(tipX, tipY, 2.5);
                g.lineStyle(2, 0xffffff, 0.9);
                g.lineBetween(tailX, tailY, tailX + cos * 4, tailY + sin * 4);
            }
        }
    }

    resolveCombat(now) {
        if (!this.player || this.player.isDead) return;

        const enemyIds = Object.keys(this.enemies);

        // 1. Outgoing attacks from local player
        if (this.player.isAttacking) {
            const myBlade = this.player.getBladeSegment();

            // 1a. Check weapon-vs-weapon clashes first
            if (!this.player.clashHandled) {
                for (const id of enemyIds) {
                    const enemy = this.enemies[id];
                    if (!enemy || enemy.isDead || !enemy.isAttacking) continue;

                    const enemyBlade = enemy.getBladeSegment();
                    const hit = getSegmentIntersection(myBlade, enemyBlade);
                    if (hit) {
                        const screenX = hit.x;
                        const screenY = hit.y * ISO_Y_SCALE - 22;

                        const kb1 = this.player.weaponConfig.knockback;
                        const kb2 = enemy.weaponConfig.knockback;
                        const vx1 = -Math.cos(this.player.swingAimAngle) * kb1;
                        const vy1 = -Math.sin(this.player.swingAimAngle) * kb1 * ISO_Y_SCALE;
                        const vx2 = -Math.cos(enemy.swingAimAngle) * kb2;
                        const vy2 = -Math.sin(enemy.swingAimAngle) * kb2 * ISO_Y_SCALE;

                        this.player.clashHandled = true;
                        this.player.hitLanded = true;
                        enemy.botHitLanded = true;
                        this.client.registerWeaponClash(
                            this.player.id, enemy.id,
                            screenX, screenY,
                            vx1, vy1, vx2, vy2
                        );
                        return;
                    }
                }
            }

            // 1b. Check weapon-vs-body hits (enemy players)
            if (!this.player.hitLanded) {
                for (const id of enemyIds) {
                    const enemy = this.enemies[id];
                    if (!enemy || enemy.isDead) continue;

                    const victimGround = enemy.getGroundPosition();
                    const res = pointToSegmentDistance(victimGround.x, victimGround.y, myBlade);
                    if (res.dist <= enemy.hurtboxRadius) {
                        const hitScreenX = res.x;
                        const hitScreenY = res.y * ISO_Y_SCALE - 22;
                        this.player.hitLanded = true;
                        this.client.registerBodyHit(this.player.id, enemy.id, hitScreenX, hitScreenY);
                        break;
                    }
                }
            }

            // 1c. Check weapon-vs-monster hits
            if (!this.player.hitLanded) {
                for (const mob of Object.values(this.monsters)) {
                    if (!mob || mob.isDead) continue;
                    const res = pointToSegmentDistance(mob.x, mob.y / ISO_Y_SCALE, myBlade);
                    if (res.dist <= (mob.hurtboxRadius || 20)) {
                        const hitScreenX = res.x;
                        const hitScreenY = res.y * ISO_Y_SCALE - 22;
                        this.player.hitLanded = true;
                        this.client.registerMonsterHit(mob.id, hitScreenX, hitScreenY);
                        break;
                    }
                }
            }
        }

        // 2. Incoming attacks from simulated bots hitting local player
        const myGround = this.player.getGroundPosition();
        for (const id of enemyIds) {
            if (!String(id).startsWith('bot_')) continue;
            const bot = this.enemies[id];
            if (!bot || bot.isDead || !bot.isAttacking || bot.botHitLanded) continue;

            const botBlade = bot.getBladeSegment();
            const res = pointToSegmentDistance(myGround.x, myGround.y, botBlade);
            if (res.dist <= this.player.hurtboxRadius) {
                const hitScreenX = res.x;
                const hitScreenY = res.y * ISO_Y_SCALE - 22;
                bot.botHitLanded = true;
                this.client.registerBodyHit(bot.id, this.player.id, hitScreenX, hitScreenY);
            }
        }
    }

    drawPlayerHitbox(g, p, isLocal) {
        if (!p || p.isDead) return;
        const x = p.getX();
        const y = p.getY();
        const reach = p.weaponConfig.reach;
        const halfArc = Phaser.Math.DegToRad(p.weaponConfig.arcDeg) / 2;
        const centerAngle = p.isAttacking ? p.swingAimAngle : p.aimAngle;

        // 1. Walking collider (green circle)
        g.lineStyle(1.5, 0x22c55e, 0.85);
        g.strokeCircle(x, y, WALK_COLLIDER_RADIUS);

        // 2. Isometric ground-plane hurtbox (red 2:1 ellipse)
        g.lineStyle(1.5, 0xef4444, 0.9);
        g.fillStyle(0xef4444, 0.12);
        g.fillEllipse(x, y, p.hurtboxRadius * 2, p.hurtboxRadius * 2 * ISO_Y_SCALE);
        g.strokeEllipse(x, y, p.hurtboxRadius * 2, p.hurtboxRadius * 2 * ISO_Y_SCALE);

        // 3. Guard arc when defending (cyan for block, bright gold during Timed Parry window!)
        if (p.isDefending) {
            const guardHalf = Phaser.Math.DegToRad(p.getGuardArcDeg()) / 2;
            const parrying = isLocal && p.isInParryWindow(this.time.now);
            const gColor = parrying ? 0xfacc15 : 0x22d3ee;
            const gReach = p.shieldName ? 34 : 28;
            const gPts = [{ x, y }];
            for (let i = 0; i <= 14; i++) {
                const a = (p.aimAngle - guardHalf) + (i / 14) * (guardHalf * 2);
                gPts.push({ x: x + Math.cos(a) * gReach, y: y + Math.sin(a) * gReach * ISO_Y_SCALE });
            }
            g.fillStyle(gColor, parrying ? 0.42 : 0.22);
            g.fillPoints(gPts, true);
            g.lineStyle(parrying ? 2.5 : 1.5, gColor, 0.95);
            g.strokePoints(gPts, true);
            return;
        }

        // 4. Isometric weapon attack arc sector (only when armed)
        if (!p.weaponName) return;
        const arcColor = isLocal ? 0x38bdf8 : 0xf97316;
        const arcAlpha = p.isAttacking ? 0.35 : 0.14;
        const steps = 16;
        const points = [{ x, y }];
        for (let i = 0; i <= steps; i++) {
            const a = (centerAngle - halfArc) + (i / steps) * (halfArc * 2);
            points.push({
                x: x + Math.cos(a) * reach,
                y: y + Math.sin(a) * reach * ISO_Y_SCALE
            });
        }
        g.fillStyle(arcColor, arcAlpha);
        g.fillPoints(points, true);
        g.lineStyle(1.5, arcColor, p.isAttacking ? 0.95 : 0.55);
        g.strokePoints(points, true);

        // 4. Active sweeping blade segment when attacking (bright yellow)
        if (p.isAttacking) {
            const tipX = x + Math.cos(p.currentBladeAngle) * reach;
            const tipY = y + Math.sin(p.currentBladeAngle) * reach * ISO_Y_SCALE;
            g.lineStyle(3, 0xfacc15, 1.0);
            g.lineBetween(x, y, tipX, tipY);
        }
    }

    drawHitboxes() {
        this.hitboxGraphics.clear();
        if (!this.showHitboxes) return;
        this.drawPlayerHitbox(this.hitboxGraphics, this.player, true);
        Object.keys(this.enemies).forEach(id => {
            this.drawPlayerHitbox(this.hitboxGraphics, this.enemies[id], false);
        });
        Object.values(this.monsters).forEach(mob => {
            if (mob.isDead) return;
            const r = mob.hurtboxRadius || 20;
            this.hitboxGraphics.lineStyle(1.5, 0x22c55e, 0.85);
            this.hitboxGraphics.strokeCircle(mob.x, mob.y, WALK_COLLIDER_RADIUS);
            this.hitboxGraphics.lineStyle(1.5, 0xf97316, 0.85);
            this.hitboxGraphics.strokeEllipse(mob.x, mob.y, r * 2, r * 2 * ISO_Y_SCALE);
        });
        if (this.world && this.world.obstacles) {
            const view = this.cameras.main.worldView;
            this.world.obstacles.forEach(obs => {
                if (obs.x < view.x - 140 || obs.x > view.right + 140 || obs.y < view.y - 140 || obs.y > view.bottom + 140) return;
                this.hitboxGraphics.lineStyle(1.5, obs.blocksProjectiles ? 0x10b981 : 0x94a3b8, 0.85);
                if (obs.shape === 'isoRect') {
                    const verts = WorldGen.getIsoRectVertices(obs);
                    this.hitboxGraphics.strokePoints(verts, true);
                } else if (obs.radius && obs.radius > 0) {
                    this.hitboxGraphics.strokeCircle(obs.x, obs.y, obs.radius);
                }
            });
        }
    }

    update (time, delta)
    {
        if (this.gameStarted) {
            if (!this.player.isDead) {
                this.player.regeneratePoise(delta || 16, time);

                let [bdir, action] = this.getButtonDir();
                this.player.mouseDir = this.getMouseDir();
                this.player.aimAngle = this.getWorldAimAngle();
                this.player.buttonDir = bdir;

                // Release guard if RMB is no longer held
                if (this.player.isDefending && !this.pointer.rightButtonDown()) {
                    this.player.stopDefend();
                }

                if (!this.player.isKnockedBack(time)) {
                    const moveMult = this.player.isDefending ? 0.55 : 1.0;
                    this.applyPlayerVelocity(action, bdir, moveMult);
                }

                if (this.player.isAttacking) {
                    this.player.updateSwing(time);
                } else if (this.player.isDefending) {
                    this.player.action = 'defend';
                    this.player.playAllLayers('defend', this.player.mouseDir, false);
                } else if (time < this.player.hitUntil) {
                    this.player.action = 'hit';
                } else {
                    this.player.action = action;
                    if (!this.player.isKnockedBack(time)) {
                        const reverse = !!this.oppositesReverseMap[bdir][this.player.mouseDir];
                        this.player.playAllLayers(action, this.player.mouseDir, reverse);
                    }
                }

                this.resolveCombat(time);
                this.player.update();
            }

            // Sync layer frames for all enemies every render tick (keeps parts locked even between 20Hz updates)
            Object.keys(this.enemies).forEach(id => {
                this.enemies[id]?.syncLayerFrames();
            });
            if (this.player.isDead) {
                this.player.syncLayerFrames();
            }

            // Smoothly interpolate monsters & draw projectiles
            this.interpolateMonsters();
            this.drawProjectiles(time);

            // Update flying/landed dropped weapons & auto-pickup
            this.updateDroppedWeapons(time);

            // Update nearby interactive POIs, minimap, combat HUD & diegetic injury visuals
            this.updateNearestPOI();
            this.updateMinimap();
            this.updateCombatHUD(time);
            this.updateInjurySystem(time, delta || 16);

            // Send state to server & redraw hitbox overlay
            this.client.updatePlayer(this.player.getData());
            this.drawHitboxes();
        }
    }

    // ==================== DIEGETIC INJURY SYSTEM (Ground Trails + Body Drips + Screen Vignette) ====================
    initInjurySystem() {
        this.groundDecals = [];
        this.bodyDrips = [];
        this.injuryHitFlash = 0;
        this.lastHeartbeatTime = 0;

        // Procedural isometric (2:1) ground splatter textures (blood, necrotic ichor, bone shards)
        const makeDecalTex = (key, w, h, drawFn) => {
            if (this.textures.exists(key)) return;
            const tex = this.textures.createCanvas(key, w, h);
            const ctx = tex.getContext();
            drawFn(ctx, w, h);
            tex.refresh();
        };

        makeDecalTex('decal_blood_drop', 16, 10, (ctx) => {
            ctx.fillStyle = 'rgba(128, 12, 18, 0.85)';
            ctx.beginPath();
            ctx.ellipse(8, 5, 5.5, 3.0, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(175, 22, 30, 0.65)';
            ctx.beginPath();
            ctx.ellipse(7, 4.4, 2.5, 1.3, 0, 0, Math.PI * 2);
            ctx.fill();
        });

        makeDecalTex('decal_blood_splat', 38, 22, (ctx) => {
            ctx.fillStyle = 'rgba(115, 10, 16, 0.86)';
            ctx.beginPath();
            ctx.ellipse(18, 11, 10, 5.4, 0.12, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(155, 18, 26, 0.78)';
            ctx.beginPath();
            ctx.ellipse(15, 10, 5.5, 3.0, -0.2, 0, Math.PI * 2);
            ctx.fill();
            // Satellite droplets
            const drops = [[29, 7, 3.0, 1.6], [31, 14, 2.4, 1.4], [8, 15, 2.8, 1.5], [10, 6, 2.0, 1.1], [24, 17, 2.2, 1.2]];
            ctx.fillStyle = 'rgba(130, 12, 20, 0.8)';
            for (const [dx, dy, rx, ry] of drops) {
                ctx.beginPath();
                ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        makeDecalTex('decal_ichor_splat', 36, 20, (ctx) => {
            ctx.fillStyle = 'rgba(34, 58, 18, 0.86)';
            ctx.beginPath();
            ctx.ellipse(18, 10, 9.5, 5.0, -0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(72, 112, 26, 0.72)';
            ctx.beginPath();
            ctx.ellipse(16, 9.2, 4.5, 2.4, 0.1, 0, Math.PI * 2);
            ctx.fill();
            const drops = [[28, 7, 2.8, 1.4], [9, 14, 2.4, 1.3], [26, 15, 2.0, 1.1]];
            for (const [dx, dy, rx, ry] of drops) {
                ctx.beginPath();
                ctx.ellipse(dx, dy, rx, ry, 0, 0, Math.PI * 2);
                ctx.fill();
            }
        });

        makeDecalTex('decal_bone_chips', 34, 20, (ctx) => {
            ctx.fillStyle = 'rgba(218, 210, 190, 0.88)';
            const chips = [[12, 10, 6, 2.2, 0.4], [20, 12, 5, 2.0, -0.5], [16, 7, 4, 1.8, 0.15], [24, 8, 3.2, 1.6, 0.9], [9, 14, 3.5, 1.5, -0.3]];
            for (const [cx, cy, rw, rh, rot] of chips) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate(rot);
                ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
                ctx.restore();
            }
        });

        this.dripGraphics = this.add.graphics().setDepth(4600);

        if (!document.getElementById('injury-vignette')) {
            const vig = document.createElement('div');
            vig.id = 'injury-vignette';
            document.body.appendChild(vig);
        }
        this.injuryVignetteEl = document.getElementById('injury-vignette');
    }

    getInjuryMaterial(spriteKey) {
        const key = spriteKey || '';
        if (key.startsWith('skeleton') || key.startsWith('cursed_grave')) return 'bone';
        if (key.startsWith('zombie') || key.includes('ant')) return 'ichor';
        return 'blood';
    }

    addGroundDecal(x, y, texKey, scale = 1.0, alpha = 0.85, lifeMs = 34000) {
        if (!this.groundDecals || !this.textures.exists(texKey)) return null;
        if (this.world && !WorldGen.isWalkableAt(this.world, x, y)) return null;
        const MAX_DECALS = 260;
        if (this.groundDecals.length >= MAX_DECALS) {
            const oldest = this.groundDecals.shift();
            oldest?.sprite?.destroy();
        }
        const sp = this.add.image(x, y, texKey);
        sp.setDepth(9);
        sp.setScale(scale * (0.85 + Math.random() * 0.35));
        sp.setAlpha(alpha);
        if (Math.random() < 0.5) sp.setFlipX(true);
        this.groundDecals.push({
            sprite: sp,
            bornAt: this.time.now,
            lifeMs,
            baseAlpha: alpha
        });
        return sp;
    }

    spawnDeathPool(x, y, material = 'blood') {
        const texKey = material === 'bone' ? 'decal_bone_chips' : (material === 'ichor' ? 'decal_ichor_splat' : 'decal_blood_splat');
        const sp = this.addGroundDecal(x, y + 2, texKey, 0.4, 0.88, 48000);
        if (sp) {
            sp.setScale(0.35);
            this.tweens.add({
                targets: sp,
                scaleX: 1.55,
                scaleY: 1.55,
                duration: 1400,
                ease: 'Sine.easeOut'
            });
        }
    }

    spawnGroundSplatter(x, y, dirAngle, material = 'blood', count = 3, heavy = false) {
        const mainTex = material === 'bone' ? 'decal_bone_chips' : (material === 'ichor' ? 'decal_ichor_splat' : 'decal_blood_splat');
        const dropTex = material === 'blood' ? 'decal_blood_drop' : mainTex;
        for (let i = 0; i < count; i++) {
            const spread = (Math.random() - 0.5) * 1.15;
            const dist = (i === 0 ? 4 : 10) + Math.random() * (heavy ? 32 : 22);
            const sx = x + Math.cos(dirAngle + spread) * dist;
            const sy = y + Math.sin(dirAngle + spread) * dist * ISO_Y_SCALE;
            const tex = (i === 0 || heavy) ? mainTex : dropTex;
            const sc = (i === 0 ? 0.95 : 0.65) * (heavy ? 1.25 : 1.0);
            this.addGroundDecal(sx, sy, tex, sc, 0.78 + Math.random() * 0.16);
        }
    }

    spawnBodyDrip(x, y, material = 'blood') {
        if (!this.bodyDrips || this.bodyDrips.length > 90) return;
        this.bodyDrips.push({
            x: x + (Math.random() - 0.5) * 18,
            y: y - 20 - Math.random() * 18,
            groundY: y + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 0.35,
            vy: 0.4 + Math.random() * 0.5,
            material
        });
    }

    playHeartbeatSfx(intensity, isDying = false) {
        try {
            const ctx = this.sound && this.sound.context;
            if (!ctx || ctx.state !== 'running') return;
            const now = ctx.currentTime;
            const vol = isDying ? (0.16 + intensity * 0.14) : (0.06 + intensity * 0.11);
            const beat = (delay, startHz, endHz, gainMult) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(startHz, now + delay);
                osc.frequency.exponentialRampToValueAtTime(endHz, now + delay + 0.11);
                gain.gain.setValueAtTime(0.0001, now + delay);
                gain.gain.linearRampToValueAtTime(vol * gainMult, now + delay + 0.022);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + 0.16);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now + delay);
                osc.stop(now + delay + 0.17);
            };
            beat(0, isDying ? 64 : 58, 34, 1.0);
            beat(isDying ? 0.145 : 0.18, isDying ? 52 : 48, 28, 0.7);
        } catch (_) {}
    }

    playDyingGaspSfx() {
        try {
            const ctx = this.sound && this.sound.context;
            if (!ctx || ctx.state !== 'running') return;
            const now = ctx.currentTime;
            const dur = 0.42;
            const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate);
            const data = buf.getChannelData(0);
            for (let i = 0; i < data.length; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.sin((i / data.length) * Math.PI);
            }
            const src = ctx.createBufferSource();
            src.buffer = buf;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(620, now);
            filter.frequency.exponentialRampToValueAtTime(290, now + dur);
            filter.Q.value = 2.4;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(0.22, now + 0.08);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
            src.connect(filter);
            filter.connect(gain);
            gain.connect(ctx.destination);
            src.start(now);
            src.stop(now + dur);
        } catch (_) {}
    }

    updateInjurySystem(time, delta) {
        // 1. Fade & recycle persistent ground splatters
        for (let i = this.groundDecals.length - 1; i >= 0; i--) {
            const d = this.groundDecals[i];
            const age = time - d.bornAt;
            if (age >= d.lifeMs) {
                d.sprite?.destroy();
                this.groundDecals.splice(i, 1);
            } else if (age > d.lifeMs * 0.72) {
                const fade = 1 - (age - d.lifeMs * 0.72) / (d.lifeMs * 0.28);
                d.sprite?.setAlpha(d.baseAlpha * fade);
            }
        }

        // 2. Update & draw animated 2.5D falling body drips
        if (this.dripGraphics) {
            this.dripGraphics.clear();
            const dtScale = Math.min(2.5, delta / 16.67);
            for (let i = this.bodyDrips.length - 1; i >= 0; i--) {
                const p = this.bodyDrips[i];
                p.x += p.vx * dtScale;
                p.vy += 0.18 * dtScale;
                p.y += p.vy * dtScale;
                if (p.y >= p.groundY) {
                    const dropTex = p.material === 'bone' ? 'decal_bone_chips' : (p.material === 'ichor' ? 'decal_ichor_splat' : 'decal_blood_drop');
                    const sc = p.material === 'blood' ? 0.55 : 0.34;
                    this.addGroundDecal(p.x, p.groundY, dropTex, sc, 0.7, 22000);
                    this.bodyDrips.splice(i, 1);
                    continue;
                }
                const col = p.material === 'bone' ? 0xe7e0cc : (p.material === 'ichor' ? 0x4d7c0f : 0xb91c1c);
                this.dripGraphics.fillStyle(col, 0.92);
                this.dripGraphics.fillCircle(p.x, p.y, p.material === 'bone' ? 2.1 : 2.3);
            }
        }

        // 3. Helper for 4-stage bleeding trails, falling drips & Stage 4 standing blood pools
        const tickActorBleed = (actor, x, y, hp, maxHp, isDead, material) => {
            if (isDead) return;
            const hpRatio = Phaser.Math.Clamp(hp / Math.max(1, maxHp), 0, 1);
            if (hpRatio >= 0.70) return;

            const isDying = hpRatio < 0.18;
            const isCritical = hpRatio < 0.40;

            // Drip cadence escalates across Stage 2 (Wounded) -> Stage 3 (Critical) -> Stage 4 (Dying)
            let dripInterval;
            if (isDying) {
                dripInterval = 185 + (hpRatio / 0.18) * 110; // rapid ~4-5 drips/sec
            } else if (isCritical) {
                dripInterval = 420 + ((hpRatio - 0.18) / 0.22) * 320;
            } else {
                dripInterval = 950 + ((hpRatio - 0.40) / 0.30) * 450;
            }
            if (!actor._nextDripAt || time >= actor._nextDripAt) {
                this.spawnBodyDrip(x, y, material);
                actor._nextDripAt = time + dripInterval * (0.72 + Math.random() * 0.55);
            }

            // Moving ground trail (denser as HP drops)
            const distMoved = actor._lastBleedX !== undefined ? Math.hypot(x - actor._lastBleedX, y - actor._lastBleedY) : 999;
            const stepThreshold = isDying ? 12 : (isCritical ? 22 : 42);
            if (distMoved >= stepThreshold) {
                const dropTex = material === 'bone' ? 'decal_bone_chips' : (material === 'ichor' ? 'decal_ichor_splat' : 'decal_blood_drop');
                const sc = material === 'blood' ? (isDying ? 1.0 : (isCritical ? 0.8 : 0.58)) : (isDying ? 0.58 : 0.42);
                this.addGroundDecal(x + (Math.random() - 0.5) * 12, y + (Math.random() - 0.5) * 6, dropTex, sc, 0.82, 30000);
                actor._lastBleedX = x;
                actor._lastBleedY = y;
            }

            // Stage 4 (Dying): actively pools blood/ichor/bone chips under their feet even while standing still!
            if (isDying && (!actor._nextPoolAt || time >= actor._nextPoolAt)) {
                const poolTex = material === 'bone' ? 'decal_bone_chips' : (material === 'ichor' ? 'decal_ichor_splat' : 'decal_blood_splat');
                this.addGroundDecal(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 6, poolTex, 0.72, 0.76, 36000);
                actor._nextPoolAt = time + 1150 + Math.random() * 450;
            }
        };

        // 4. Local player & remote players/bots: 4-stage silhouette staining, sway, drips & trails
        if (this.player) {
            this.player.updateInjuryVisuals(time);
            tickActorBleed(this.player, this.player.getX(), this.player.getY(), this.player.health, this.player.maxHealth, this.player.isDead, 'blood');
        }
        Object.values(this.enemies).forEach(enemy => {
            if (!enemy) return;
            enemy.updateInjuryVisuals(time);
            tickActorBleed(enemy, enemy.getX(), enemy.getY(), enemy.health, enemy.maxHealth, enemy.isDead, 'blood');
        });

        // 5. All 25 monsters: 4-stage organic staining, breathing, Stage 4 wounded sway & creature-aware drips/pooling
        Object.values(this.monsters).forEach(mob => {
            if (!mob || !mob.sprite) return;
            const material = this.getInjuryMaterial(mob.spriteKey);
            const baseScale = mob.isBoss ? 1.25 : 1.0;
            if (mob.isDead) {
                mob.sprite.clearTint();
                mob.sprite.setScale(baseScale, baseScale);
                mob.sprite.setRotation(0);
                return;
            }
            const hpRatio = Phaser.Math.Clamp(mob.health / Math.max(1, mob.maxHealth), 0, 1);
            if (time >= (mob.hitFlashUntil || 0)) {
                if (hpRatio < 0.70) {
                    const sev = Math.min(1, ((0.70 - hpRatio) / 0.70) + (hpRatio < 0.18 ? 0.16 : 0));
                    if (material === 'bone') {
                        const c = Math.round(255 - sev * 95);
                        mob.sprite.setTint((c << 16) | (Math.round(c * 0.95) << 8) | Math.round(c * 0.85));
                    } else if (material === 'ichor') {
                        const r = Math.round(255 - sev * 130);
                        const g = Math.round(255 - sev * 65);
                        const b = Math.round(255 - sev * 155);
                        mob.sprite.setTint((r << 16) | (g << 8) | b);
                    } else {
                        const r = Math.round(255 - sev * 48);
                        const gb = Math.round(255 - sev * 160);
                        mob.sprite.setTint((r << 16) | (gb << 8) | gb);
                    }
                } else {
                    mob.sprite.clearTint();
                }
            }
            if (hpRatio < 0.18) {
                const dyingInt = (0.18 - hpRatio) / 0.18;
                const breath = baseScale * (1 + (0.030 + dyingInt * 0.018) * (0.5 + 0.5 * Math.sin(time * 0.0125)));
                const sway = Math.sin(time * 0.0052) * (0.042 + dyingInt * 0.022) + Math.sin(time * 0.031) * 0.010;
                mob.sprite.setScale(baseScale, breath);
                mob.sprite.setRotation(sway);
            } else if (hpRatio < 0.40) {
                const critInt = (0.40 - hpRatio) / 0.22;
                const breath = baseScale * (1 + (0.016 + critInt * 0.014) * (0.5 + 0.5 * Math.sin(time * 0.0085)));
                mob.sprite.setScale(baseScale, breath);
                mob.sprite.setRotation(0);
            } else {
                mob.sprite.setScale(baseScale, baseScale);
                mob.sprite.setRotation(0);
            }
            tickActorBleed(mob, mob.x, mob.y, mob.health, mob.maxHealth, mob.isDead, material);
        });

        // 6. Local Player 4-Stage Screen-Space Feedback (Vignette + Tunnel Vision + Desaturation + Heartbeat + Camera Zoom)
        if (this.player && this.injuryVignetteEl) {
            this.injuryHitFlash = Math.max(0, (this.injuryHitFlash || 0) - delta * 0.0014);
            const canvas = this.game && this.game.canvas;
            const cam = this.cameras && this.cameras.main;
            let targetZoom = 1.0;

            if (this.player.isDead) {
                this.wasDyingStage = false;
                this.injuryVignetteEl.classList.add('dying');
                this.injuryVignetteEl.style.opacity = '0.52';
                if (canvas) canvas.style.filter = 'saturate(0.32)';
            } else {
                const hpRatio = Phaser.Math.Clamp(this.player.health / Math.max(1, this.player.maxHealth), 0, 1);
                const isDying = hpRatio < 0.18;
                const isCritical = hpRatio < 0.40;
                let baseAlpha = 0;
                let pulse = 0;

                if (isDying && !this.wasDyingStage) {
                    this.playDyingGaspSfx();
                }
                this.wasDyingStage = isDying;
                this.injuryVignetteEl.classList.toggle('dying', isDying);

                if (isDying) {
                    // Stage 4: Dying / Near-Death (tunnel vision, frantic 105-125 BPM heartbeat, near-grayscale, subtle zoom-in)
                    const dyingInt = (0.18 - hpRatio) / 0.18;
                    baseAlpha = 0.44 + dyingInt * 0.22;
                    const beatMs = 570 - dyingInt * 95; // ~105 BPM -> ~126 BPM
                    const phase = ((time - this.lastHeartbeatTime) % beatMs) / beatMs;
                    if (time - this.lastHeartbeatTime >= beatMs) {
                        this.lastHeartbeatTime = time;
                        this.playHeartbeatSfx(dyingInt, true);
                    }
                    const lub = Math.exp(-Math.pow((phase - 0.08) / 0.06, 2));
                    const dub = 0.7 * Math.exp(-Math.pow((phase - 0.25) / 0.07, 2));
                    pulse = (lub + dub) * (0.20 + dyingInt * 0.18);
                    targetZoom = 1.032 + dyingInt * 0.020; // smooth 1.032x -> 1.052x tunnel-vision creep
                } else if (isCritical) {
                    // Stage 3: Critical (pulsing crimson vignette, moderate 65-85 BPM heartbeat, mild desaturation)
                    const critInt = (0.40 - hpRatio) / 0.22;
                    baseAlpha = 0.20 + critInt * 0.20;
                    const beatMs = 920 - critInt * 210; // ~65 BPM -> ~85 BPM
                    const phase = ((time - this.lastHeartbeatTime) % beatMs) / beatMs;
                    if (time - this.lastHeartbeatTime >= beatMs) {
                        this.lastHeartbeatTime = time;
                        this.playHeartbeatSfx(critInt, false);
                    }
                    const lub = Math.exp(-Math.pow((phase - 0.08) / 0.06, 2));
                    const dub = 0.6 * Math.exp(-Math.pow((phase - 0.26) / 0.07, 2));
                    pulse = (lub + dub) * (0.12 + critInt * 0.14);
                } else if (hpRatio < 0.70) {
                    // Stage 2: Wounded (subtle dark-red corners)
                    const woundSev = (0.70 - hpRatio) / 0.30;
                    baseAlpha = woundSev * 0.20;
                }

                const totalAlpha = Phaser.Math.Clamp(baseAlpha + pulse + this.injuryHitFlash, 0, 0.92);
                this.injuryVignetteEl.style.opacity = totalAlpha.toFixed(3);

                if (canvas) {
                    if (isDying) {
                        const desat = 0.28 + (hpRatio / 0.18) * 0.30; // 0.28 -> 0.58 near-grayscale
                        canvas.style.filter = `saturate(${desat.toFixed(2)})`;
                    } else if (isCritical) {
                        const desat = 0.62 + ((hpRatio - 0.18) / 0.22) * 0.38; // 0.62 -> 1.0 mild wash
                        canvas.style.filter = `saturate(${desat.toFixed(2)})`;
                    } else if (canvas.style.filter) {
                        canvas.style.filter = '';
                    }
                }
            }

            if (cam) {
                const nextZoom = Phaser.Math.Linear(cam.zoom, targetZoom, 0.045);
                if (Math.abs(nextZoom - cam.zoom) > 0.0002) {
                    cam.setZoom(nextZoom);
                }
            }
        }
    }

    applyPlayerVelocity(action, bdir, speedMult = 1.0){
        let speedMults = this.speedMultipliers[bdir];
        if (action === 'stand'){
            this.player.setVelocity(0, 0);
        } else {
            let vx = this.player.speed * speedMult * speedMults[0];
            let vy = this.player.speed * speedMult * speedMults[1];
            if (this.world) {
                const px = this.player.getX();
                const py = this.player.getY();
                if (!WorldGen.isWalkableAt(this.world, px + vx * 3, py)) vx = 0;
                if (!WorldGen.isWalkableAt(this.world, px, py + vy * 3)) vy = 0;
            }
            this.player.setVelocity(vx, vy);
        }
    }

    movePlayer(action, bdir, mdir, reverse = false){
        this.applyPlayerVelocity(action, bdir);
        this.player.playAllLayers(action, mdir, reverse);
    }

    getSpeedMultipliers() {
        let sm = {};
        sm['N'] = [0, -1];
        sm['S'] = [0, 1];
        sm['E'] = [1, 0];
        sm['W'] = [-1, 0];
        sm['NE'] = [0.707, -0.707];
        sm['NW'] = [-0.707, -0.707];
        sm['SE'] = [0.707, 0.707];
        sm['SW'] = [-0.707, 0.707];
        return sm;
    }

    loadIsometricAnims(sheet, cols = 34){
        let compass = ['W', 'NW', 'N', 'NE', 'E', 'SE', 'S', 'SW'];

        // Standing animations
        this.standAnims = [];
        let prefix = sheet + 'stand';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols;
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: [offset, offset + 1, offset + 2, offset + 3] }),
                frameRate: 16,
                repeat: -1,
                yoyo: true
            });
            this.standAnims.push(prefix + compass[i]);
        }
        // Running animations
        this.runAnims = [];
        prefix = sheet + 'run';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 4;
            let frameseq = [offset, offset + 1, offset + 2, offset + 3, offset + 4, offset + 5, offset + 6, offset + 7];
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: -1,
                yoyo: false
            });
            this.runAnims.push(prefix + compass[i]);
        }
        // Attacking animations
        this.attackAnims = [];
        prefix = sheet + 'attack';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 12;
            let frameseq = [offset, offset + 1, offset + 2, offset + 3];
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.attackAnims.push(prefix + compass[i]);
        }
        // Defend animations
        this.defendAnims = [];
        prefix = sheet + 'defend';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 16;
            let frameseq = [offset, offset + 1];
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.defendAnims.push(prefix + compass[i]);
        }
        // Dying animations
        this.dieAnims = [];
        prefix = sheet + 'die';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 18;
            let frameseq = [offset, offset + 1, offset + 2, offset + 3, offset + 4, offset + 5];
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.dieAnims.push(prefix + compass[i]);
        }
        // Casting animations (Flare [cast] at cols 24..27)
        this.castAnims = [];
        prefix = sheet + 'cast';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 24;
            let frameseq = [offset, offset + 1, offset + 2, offset + 3];
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 16,
                repeat: 0,
                yoyo: false
            });
            this.castAnims.push(prefix + compass[i]);
        }
        // Bow animations (Flare [shoot] at cols 28..31)
        this.bowAnims = [];
        prefix = sheet + 'bow';
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 28;
            let frameseq = [offset, offset + 1, offset + 2, offset + 3];
            this.anims.create({
                key: prefix + compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 18,
                repeat: 0,
                yoyo: false
            });
            this.bowAnims.push(prefix + compass[i]);
        }
        // Getting-hit flinch animations (Flare [hit] at cols 32..33)
        if (cols >= 34) {
            this.hitAnims = [];
            prefix = sheet + 'hit';
            for (let i = 0; i < compass.length; i++) {
                let offset = i * cols + 32;
                let frameseq = [offset, offset + 1];
                this.anims.create({
                    key: prefix + compass[i],
                    frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                    frameRate: 15,
                    repeat: 0,
                    yoyo: false
                });
                this.hitAnims.push(prefix + compass[i]);
            }
        }
        // Spinning animation
        prefix = sheet + 'spin';
        let frameseq = [];
        for (let i = 0; i < compass.length; i++) {
            let offset = i * cols + 23;
            frameseq.push(offset);
        }
        this.anims.create({
            key: prefix,
            frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
            frameRate: 28,
            repeat: -1,
            yoyo: false
        });
    }

    loadPlayOnceAnims(){
        this.anims.create({
            key: 'sparks',
            frames: this.anims.generateFrameNumbers('sparks', { start: 0, end: 10 }),
            frameRate: 60,
            repeat: 0,
            yoyo: false
        });

        this.anims.create({
            key: 'blood',
            frames: this.anims.generateFrameNumbers('blood', { start: 0, end: 15 }),
            frameRate: 60,
            repeat: 0,
            yoyo: false
        });
    }

    // Play an animation for effect
    playOnce(name, x, y, scale = 1){
        let s = this.add.sprite(x, y, name);
        s.setScale(scale);
        s.setDepth(10000);
        s.on('animationcomplete', () => { s.destroy(); }, this);
        s.anims.play(name, false);
    }

    getDirectionMaps() {
        let d = {};
        d[[false, false, false, true]] = 'S';
        d[[false, false, true, false]] = 'N';
        d[[false, true, false, false]] = 'E';
        d[[true, false, false, false]] = 'W';
        d[[false, true, true, false]] = 'NE';
        d[[true, false, true, false]] = 'NW';
        d[[false, true, false, true]] = 'SE';
        d[[true, false, false, true]] = 'SW';

        // Opposites map for reversing animations
        let opr = {};
        opr['N'] = {'S': true, 'E': false, 'W': false, 'NE': false, 'NW': false, 'SE': true, 'SW': true};
        opr['S'] = {'N': true, 'E': false, 'W': false, 'NE': true, 'NW': true, 'SE': false, 'SW': false};
        opr['E'] = {'W': true, 'N': false, 'S': false, 'NE': false, 'NW': true, 'SE': false, 'SW': true};
        opr['W'] = {'E': true, 'N': false, 'S': false, 'NE': true, 'NW': false, 'SE': true, 'SW': false};
        opr['NE'] = {'SW': true, 'N': false, 'E': false, 'W': true, 'S': true, 'NW': false, 'SE': false};
        opr['NW'] = {'SE': true, 'N': false, 'E': true, 'W': false, 'S': true, 'NE': false, 'SW': false};
        opr['SE'] = {'NW': true, 'N': true, 'E': false, 'W': true, 'S': false, 'NE': false, 'SW': false};
        opr['SW'] = {'NE': true, 'N': true, 'E': true, 'W': false, 'S': false, 'NW': false, 'SE': false};

        // Simple direct opposites map
        let ops = {};
        ops['N'] = 'S';
        ops['S'] = 'N';
        ops['E'] = 'W';
        ops['W'] = 'E';
        ops['NE'] = 'SW';
        ops['NW'] = 'SE';
        ops['SE'] = 'NW';
        ops['SW'] = 'NE';
        return [d, opr, ops];
    }

    create ()
    {
        // Animation set for all split armor parts, monsters, melee weapons, and shields (34 cols)
        ARMOR_PART_SHEETS.forEach(key => this.loadIsometricAnims(key, 34));
        MONSTER_SHEETS.forEach(key => this.loadIsometricAnims(key, 34));
        MELEE_WEAPON_SHEETS.forEach(key => this.loadIsometricAnims(key, 34));
        SHIELD_SHEETS.forEach(key => this.loadIsometricAnims(key, 34));
        this.loadPlayOnceAnims();

        // Projectile, hitbox & diegetic injury layers
        this.projectileGraphics = this.add.graphics();
        this.projectileGraphics.setDepth(5000);
        this.showHitboxes = true;
        this.hitboxGraphics = this.add.graphics();
        this.hitboxGraphics.setDepth(9999);
        this.initInjurySystem();

        // Input Events
        this.cursors = this.input.keyboard.createCursorKeys();
        this.WKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
        this.AKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
        this.SKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
        this.DKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
        this.input.keyboard.on('keydown-E', () => {
            this.tryInteractPOI();
        });
        this.input.keyboard.on('keydown-H', () => {
            this.showHitboxes = !this.showHitboxes;
            if (!this.showHitboxes) this.hitboxGraphics.clear();
        });
        this.input.keyboard.on('keydown-R', () => {
            if (this.player && this.player.isDead) {
                const sx = this.world ? this.world.spawn.x : 400;
                const sy = this.world ? this.world.spawn.y : 700;
                this.player.respawn(sx, sy);
            }
        });

        // Mouse setup (disable browser context menu so Right-Click cleanly triggers Defend/Parry)
        this.input.mouse.disableContextMenu();
        this.pointer = this.input.activePointer;

        // LMB Attack / RMB Defend & Timed Parry
        this.input.on('pointerdown', this.handlePointerDown, this);
        this.input.on('pointerup', this.handlePointerUp, this);

        // Directional setup
        [this.directionMap, this.oppositesReverseMap, this.oppositesSimpleMap] = this.getDirectionMaps();
        this.speedMultipliers = this.getSpeedMultipliers();

        // Connect to game!
        this.client.askNewPlayer();
    }

    getPlayerData(){
        return { id: this.player.id, x: this.player.getX(), y: this.player.getY() };
    }

    handlePointerDown()
    {
        if (window.isInventoryOpen || !this.gameStarted || this.player.isDead) return;

        // Right-click: Raise Guard / Timed Parry
        if (this.pointer.rightButtonDown()) {
            this.player.mouseDir = this.getMouseDir();
            this.player.aimAngle = this.getWorldAimAngle();
            if (this.player.startDefend(this.time.now)) {
                this.client.updatePlayer(this.player.getData());
            }
            return;
        }

        // Left-click: Attack (cancels guard if holding RMB)
        if (this.pointer.leftButtonDown() && !this.player.isAttacking && this.player.weaponName) {
            if (this.player.isDefending) this.player.stopDefend();
            const aimAngle = this.getWorldAimAngle();
            this.player.mouseDir = this.getMouseDir();
            this.player.aimAngle = aimAngle;
            this.player.startSwing(this.time.now, aimAngle);

            this.player.playAllLayers('attack', this.player.mouseDir, false);
            this.playSfx('sfx_swing_' + Phaser.Math.Between(1, 3), 0.4, 140);

            this.client.updatePlayer(this.player.getData());
        }
    }

    handlePointerUp()
    {
        if (this.gameStarted && this.player && this.player.isDefending && !this.pointer.rightButtonDown()) {
            this.player.stopDefend();
            this.client.updatePlayer(this.player.getData());
        }
    }
}

const config = {
    type: Phaser.AUTO,
    parent: 'phaser-example',
    backgroundColor: '#999999',
    scene: [ Main ],
    scale: {
        mode: Phaser.Scale.ENVELOP,
        autoCenter: Phaser.Scale.CENTER_BOTH,
        width: 1920,
        height: 1080,
    },
    physics: {
        default: 'matter',
        matter: {
            gravity: { y: 0 },
            debug: false
        }
    }
};

const game = new Phaser.Game(config);
