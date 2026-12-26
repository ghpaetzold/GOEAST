(function (root, factory) {
    if (typeof module === 'object' && module.exports) {
        module.exports = factory();
    } else {
        root.WorldGen = factory();
    }
}(typeof self !== 'undefined' ? self : this, function () {

    const WORLD_CONFIG = {
        COLS: 64,
        ROWS: 84,
        TILE_W: 64,
        TILE_H: 32,
        WORLD_W: 64 * 64 + 32,   // 4128 px (West -> East)
        WORLD_H: 84 * 16 + 32    // 1376 px (North -> South)
    };

    const ISO_Y_SCALE = 0.55;

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6D2B79F5) >>> 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function makeNoise2D(seed) {
        const rand = mulberry32(seed);
        const perm = new Uint8Array(512);
        for (let i = 0; i < 256; i++) perm[i] = i;
        for (let i = 255; i > 0; i--) {
            const j = Math.floor(rand() * (i + 1));
            const tmp = perm[i];
            perm[i] = perm[j];
            perm[j] = tmp;
        }
        for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];

        const hash = (x, y) => perm[(perm[x & 255] + (y & 255)) & 255] / 255;
        const smooth = t => t * t * (3 - 2 * t);
        const lerp = (a, b, t) => a + (b - a) * t;

        return (x, y) => {
            const xi = Math.floor(x);
            const yi = Math.floor(y);
            const xf = smooth(x - xi);
            const yf = smooth(y - yi);
            const n00 = hash(xi, yi);
            const n10 = hash(xi + 1, yi);
            const n01 = hash(xi, yi + 1);
            const n11 = hash(xi + 1, yi + 1);
            return lerp(lerp(n00, n10, xf), lerp(n01, n11, xf), yf);
        };
    }

    function fbm(noise, x, y) {
        return noise(x, y) * 0.65 + noise(x * 2.1, y * 2.1) * 0.25 + noise(x * 4.3, y * 4.3) * 0.10;
    }

    function tileToWorld(col, row) {
        return {
            x: col * WORLD_CONFIG.TILE_W + (row % 2 === 1 ? WORLD_CONFIG.TILE_W / 2 : 0) + WORLD_CONFIG.TILE_W / 2,
            y: row * (WORLD_CONFIG.TILE_H / 2) + WORLD_CONFIG.TILE_H / 2
        };
    }

    function worldToTile(x, y) {
        const row = Math.max(0, Math.min(WORLD_CONFIG.ROWS - 1, Math.round((y - WORLD_CONFIG.TILE_H / 2) / (WORLD_CONFIG.TILE_H / 2))));
        const xOff = (row % 2 === 1 ? WORLD_CONFIG.TILE_W / 2 : 0) + WORLD_CONFIG.TILE_W / 2;
        const col = Math.max(0, Math.min(WORLD_CONFIG.COLS - 1, Math.round((x - xOff) / WORLD_CONFIG.TILE_W)));
        return { col, row };
    }

    function getBiomeAt(world, x, y) {
        const { col, row } = worldToTile(x, y);
        return world.tiles[row][col];
    }

    function isWalkableAt(world, x, y) {
        if (x < 48 || x > WORLD_CONFIG.WORLD_W - 48 || y < 48 || y > WORLD_CONFIG.WORLD_H - 48) {
            return false;
        }
        const { col, row } = worldToTile(x, y);
        if (world.bridges && world.bridges[row][col] > 0) return true;
        return world.tiles[row][col] !== 'water';
    }

    function getIsoRectVertices(obs) {
        const hu = obs.halfU || 20;
        const hv = obs.halfV || 20;
        const x = obs.x;
        const y = obs.y;
        return [
            { x: x - hu + hv, y: y - 0.5 * hu - 0.5 * hv }, // Back (N)
            { x: x + hu + hv, y: y + 0.5 * hu - 0.5 * hv }, // Right (E)
            { x: x + hu - hv, y: y + 0.5 * hu + 0.5 * hv }, // Front (S)
            { x: x - hu - hv, y: y - 0.5 * hu + 0.5 * hv }  // Left (W)
        ];
    }

    function isBlockedByObstacle(world, x, y, pad = 0, projectilesOnly = false) {
        if (!world || !world.obstacles) return false;
        for (let i = 0; i < world.obstacles.length; i++) {
            const obs = world.obstacles[i];
            if (projectilesOnly && !obs.blocksProjectiles) continue;
            if (obs.shape === 'isoRect') {
                const dx = x - obs.x;
                const dy = y - obs.y;
                const u = dy + 0.5 * dx;
                const v = dy - 0.5 * dx;
                if (Math.abs(u) <= obs.halfU + pad && Math.abs(v) <= obs.halfV + pad) {
                    return true;
                }
            } else if (obs.radius && obs.radius > 0) {
                const d = Math.hypot(x - obs.x, (y - obs.y) / ISO_Y_SCALE);
                if (d < obs.radius + pad) return true;
            }
        }
        return false;
    }

    // Tiered loot tables compatible with InventoryUI (with Flare 64x64 icon coordinates [col, row] & combat stats)
    const LOOT_POOLS = {
        1: [
            { name: 'Leather Hood',    type: 'helmet',   rarity: 'common',   icon: '🎩', iconCoords: [0, 18], spriteKey: 'leather_hood',    stats: { defense: 3 },                     desc: '+3 Defense' },
            { name: 'Leather Jerkin',  type: 'chest',    rarity: 'common',   icon: '🦺', iconCoords: [1, 18], spriteKey: 'leather_chest',   stats: { defense: 8 },                     desc: '+8 Defense' },
            { name: 'Leather Pants',   type: 'legs',     rarity: 'common',   icon: '👖', iconCoords: [3, 18], spriteKey: 'leather_pants',   stats: { defense: 5 },                     desc: '+5 Defense' },
            { name: 'Leather Gloves',  type: 'hands',    rarity: 'common',   icon: '🥊', iconCoords: [2, 18], spriteKey: 'leather_gloves',  stats: { defense: 1, swingSpeed: 0.06 },   desc: '+1 DEF · +6% Swing Speed' },
            { name: 'Leather Boots',   type: 'shoes',    rarity: 'common',   icon: '🥾', iconCoords: [4, 18], spriteKey: 'leather_boots',   stats: { defense: 2, moveSpeed: 0.10 },    desc: '+2 DEF · +10% Move Speed' },
            { name: 'Wooden Buckler',  type: 'shield',   rarity: 'common',   icon: '🛡️', iconCoords: [0, 15], shieldKey: 'buckler',         stats: { defense: 3 },                     desc: '+3 DEF · Wide parry window' },
            { name: 'Silver Stud',     type: 'earring',  rarity: 'common',   icon: '💍', iconCoords: [6, 24], stats: { swingSpeed: 0.06 },               desc: '+6% Swing Speed' },
            { name: 'Bone Amulet',     type: 'necklace', rarity: 'uncommon', icon: '📿', iconCoords: [7, 26], stats: { maxHealth: 15 },                  desc: '+15 Max Health' },
            { name: 'Spark Rune',      type: 'rune',     rarity: 'common',   icon: '⚡', iconCoords: [7, 8],  stats: { knockback: 0.15 },                desc: '+15% Clash Knockback' }
        ],
        2: [
            { name: 'Chain Coif',      type: 'helmet',   rarity: 'uncommon', icon: '🪖', iconCoords: [0, 19], spriteKey: 'chain_coif',      stats: { defense: 5 },                     desc: '+5 Defense' },
            { name: 'Chain Cuirass',   type: 'chest',    rarity: 'uncommon', icon: '🛡️', iconCoords: [1, 19], spriteKey: 'chain_cuirass',   stats: { defense: 11 },                    desc: '+11 Defense' },
            { name: 'Chain Greaves',   type: 'legs',     rarity: 'uncommon', icon: '👖', iconCoords: [3, 19], spriteKey: 'chain_greaves',   stats: { defense: 7 },                     desc: '+7 Defense' },
            { name: 'Chain Gloves',    type: 'hands',    rarity: 'uncommon', icon: '🧤', iconCoords: [2, 19], spriteKey: 'chain_gloves',    stats: { defense: 3, disarmResist: 0.15 }, desc: '+3 DEF · +15% Disarm Resist' },
            { name: 'Chain Boots',     type: 'shoes',    rarity: 'uncommon', icon: '👢', iconCoords: [4, 19], spriteKey: 'chain_boots',     stats: { defense: 5, moveSpeed: 0.06 },    desc: '+5 DEF · +6% Move Speed' },
            { name: 'Heater Shield',   type: 'shield',   rarity: 'rare',     icon: '🛡️', iconCoords: [2, 15], shieldKey: 'shield',          stats: { defense: 8 },                     desc: '+8 DEF · 128° guard arc' },
            { name: 'Frost Earring',   type: 'earring',  rarity: 'rare',     icon: '❄️', iconCoords: [4, 25], stats: { moveSpeed: 0.08 },                desc: '+8% Move Speed' },
            { name: 'Runed Bracelet',  type: 'bracelet', rarity: 'rare',     icon: '⭕', iconCoords: [2, 25], stats: {},                                 desc: 'Activates up to 6 Socketed Runes' },
            { name: 'Gale Rune',       type: 'rune',     rarity: 'rare',     icon: '💨', iconCoords: [4, 8],  stats: { swingSpeed: 0.12 },               desc: '+12% Swing Speed' }
        ],
        3: [
            { name: 'Plate Helm',      type: 'helmet',   rarity: 'rare',     icon: '🪖', iconCoords: [0, 20], spriteKey: 'plate_helm',      stats: { defense: 8 },                     desc: '+8 Defense' },
            { name: 'Plate Cuirass',   type: 'chest',    rarity: 'epic',     icon: '🛡️', iconCoords: [1, 20], spriteKey: 'plate_cuirass',   stats: { defense: 16 },                    desc: '+16 Defense' },
            { name: 'Plate Greaves',   type: 'legs',     rarity: 'rare',     icon: '🦵', iconCoords: [3, 20], spriteKey: 'plate_greaves',   stats: { defense: 11 },                    desc: '+11 Defense' },
            { name: 'Plate Gauntlets', type: 'hands',    rarity: 'epic',     icon: '🧤', iconCoords: [2, 20], spriteKey: 'plate_gauntlets', stats: { defense: 5, disarmResist: 0.25 }, desc: '+5 DEF · +25% Disarm Resist' },
            { name: 'Plate Boots',     type: 'shoes',    rarity: 'rare',     icon: '👢', iconCoords: [4, 20], spriteKey: 'plate_boots',     stats: { defense: 8, moveSpeed: 0.05 },    desc: '+8 DEF · +5% Move Speed' },
            { name: 'Kite Shield',     type: 'shield',   rarity: 'epic',     icon: '🛡️', iconCoords: [3, 15], shieldKey: 'kite_shield',     stats: { defense: 11 },                    desc: '+11 DEF · 148° guard, -52% poise' },
            { name: 'Ruby Pendant',    type: 'necklace', rarity: 'epic',     icon: '♦️', iconCoords: [5, 26], stats: { maxHealth: 30 },                  desc: '+30 Max Health' },
            { name: 'Ember Rune',      type: 'rune',     rarity: 'epic',     icon: '🔥', iconCoords: [6, 8],  stats: { clashBurn: 8 },                   desc: 'Clashes & Parries burn foes for 8 dmg' },
            { name: 'Titan Rune',      type: 'rune',     rarity: 'epic',     icon: '🪨', iconCoords: [5, 8],  stats: { disarmResist: 0.20, defense: 3 }, desc: '+20% Disarm Resist · +3 DEF' }
        ]
    };

    let lootItemCounter = 1;
    function rollLoot(tier, poiType) {
        const clampedTier = Math.max(1, Math.min(3, tier || 1));
        const pool = LOOT_POOLS[clampedTier];
        const count = poiType === 'chest' ? (clampedTier >= 2 && Math.random() < 0.45 ? 2 : 1) : 1;
        const items = [];
        for (let i = 0; i < count; i++) {
            const tpl = pool[Math.floor(Math.random() * pool.length)];
            items.push({
                ...tpl,
                id: 'loot_' + Date.now() + '_' + (lootItemCounter++)
            });
        }
        return items;
    }

    function generateWorld(seed) {
        const rand = mulberry32(seed);
        const elevNoise = makeNoise2D(seed + 17);
        const tempNoise = makeNoise2D(seed + 101);
        const forestNoise = makeNoise2D(seed + 313);
        const COLS = WORLD_CONFIG.COLS;
        const ROWS = WORLD_CONFIG.ROWS;

        const tiles = Array.from({ length: ROWS }, () => new Array(COLS));
        const roads = Array.from({ length: ROWS }, () => new Uint8Array(COLS));
        const bridges = Array.from({ length: ROWS }, () => new Uint8Array(COLS));

        const spawnCol = 5;
        const spawnRow = Math.floor(ROWS / 2);

        // Exact isometric diamond basis: U is constant along NE<->SW, V is constant along NW<->SE
        const toIsoUV = (c, r) => ({
            u: c + Math.floor((r + 1) / 2),
            v: Math.floor(r / 2) - c
        });

        // Stage 1: Seeded biomes evaluated in isometric (U, V) space (diagonal biome border — zero vertical terrain lines!)
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const { u, v } = toIsoUV(c, r);
                const nx = c / COLS;
                const ny = r / ROWS;
                const blend = fbm(tempNoise, u * 0.055, v * 0.055);
                // Diagonal isometric sweep from NW Grasslands -> SE Ancient Ruins
                const diagProgress = nx + (ny - 0.5) * 0.34 + (blend - 0.5) * 0.36;

                const distFromSpawn = Math.hypot(c - spawnCol, (r - spawnRow) * 0.5);
                if (distFromSpawn < 7.5) {
                    tiles[r][c] = 'grass';
                } else if (diagProgress < 0.54) {
                    tiles[r][c] = 'grass';
                } else {
                    tiles[r][c] = 'ruins';
                }
            }
        }

        // Stage 1b: Carve 2 diagonal isometric rivers (along U = const and V = const, never vertical trenches!)
        // River 1 flows NE -> SW across Mid-West (constant U ~ 42..46, gentle isometric bends)
        const river1U = 41 + Math.floor(rand() * 5);
        // River 2 flows NW -> SE across Mid-East (constant V ~ -24..-18, gentle isometric bends)
        const river2V = -25 + Math.floor(rand() * 6);
        const phase1 = rand() * Math.PI * 2;
        const phase2 = rand() * Math.PI * 2;

        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                const distFromSpawn = Math.hypot(c - spawnCol, (r - spawnRow) * 0.5);
                if (distFromSpawn < 8.5) continue;
                const { u, v } = toIsoUV(c, r);

                // River 1: NE <-> SW isometric diagonal (4 tiles thick so water & bridges look wide and clean)
                const r1Center = river1U + Math.round(Math.sin(v * 0.14 + phase1) * 1.4);
                if (u >= r1Center && u <= r1Center + 3 && c >= 10 && c <= COLS - 8) {
                    tiles[r][c] = 'water';
                }

                // River 2: NW <-> SE isometric diagonal (4 tiles thick so water & bridges look wide and clean)
                const r2Center = river2V + Math.round(Math.sin(u * 0.13 + phase2) * 1.4);
                if (v >= r2Center && v <= r2Center + 3 && c >= 28 && c <= COLS - 5 && r >= 8 && r <= ROWS - 8) {
                    tiles[r][c] = 'water';
                }
            }
        }

        // Stage 1c: Carve 3 spacious, scenic isometric lakes (aligned to U/V diagonals, large enough for boats!)
        const lakeCenters = [
            { c: 16 + Math.floor(rand() * 5), r: 16 + Math.floor(rand() * 12), radU: 4.6, radV: 4.3 },
            { c: 30 + Math.floor(rand() * 8), r: 50 + Math.floor(rand() * 14), radU: 5.2, radV: 4.8 },
            { c: 48 + Math.floor(rand() * 6), r: 22 + Math.floor(rand() * 14), radU: 4.8, radV: 4.5 }
        ];
        lakeCenters.forEach(lk => {
            const centerUV = toIsoUV(lk.c, lk.r);
            for (let r = 4; r < ROWS - 4; r++) {
                for (let c = 10; c < COLS - 4; c++) {
                    const distFromSpawn = Math.hypot(c - spawnCol, (r - spawnRow) * 0.5);
                    if (distFromSpawn < 9.0) continue;
                    const { u, v } = toIsoUV(c, r);
                    const du = (u - centerUV.u) / lk.radU;
                    const dv = (v - centerUV.v) / lk.radV;
                    const n = fbm(elevNoise, u * 0.18, v * 0.18);
                    if (du * du + dv * dv <= 0.82 + (n - 0.5) * 0.55) {
                        tiles[r][c] = 'water';
                    }
                }
            }
        });

        // Stage 1d: 2-pass isometric shoreline smoothing to eliminate 1-tile spikes or vertical stairsteps
        for (let pass = 0; pass < 2; pass++) {
            const copy = tiles.map(row => row.slice());
            for (let r = 1; r < ROWS - 1; r++) {
                const odd = r % 2 === 1;
                for (let c = 1; c < COLS - 1; c++) {
                    const nw = copy[r - 1][odd ? c : c - 1] === 'water' ? 1 : 0;
                    const ne = copy[r - 1][odd ? c + 1 : c] === 'water' ? 1 : 0;
                    const sw = copy[r + 1][odd ? c : c - 1] === 'water' ? 1 : 0;
                    const se = copy[r + 1][odd ? c + 1 : c] === 'water' ? 1 : 0;
                    const wCount = nw + ne + sw + se;
                    if (copy[r][c] === 'water' && wCount <= 1) {
                        tiles[r][c] = (c / COLS < 0.55) ? 'grass' : 'ruins';
                    } else if (copy[r][c] !== 'water' && wCount >= 3) {
                        tiles[r][c] = 'water';
                    }
                }
            }
        }

        const pois = [];
        const obstacles = [];
        const decals = [];

        const isSafeLand = (c, r) => c >= 3 && c < COLS - 3 && r >= 6 && r < ROWS - 6 && tiles[r][c] !== 'water';
        const farFromPois = (c, r, minDist, filterType) => {
            return pois.every(p => {
                if (filterType && p.type !== filterType) return true;
                return Math.hypot(p.col - c, (p.row - r) * 0.5) >= minDist;
            });
        };
        const tierForCol = c => (c / COLS < 0.35 ? 1 : (c / COLS < 0.7 ? 2 : 3));

        // Stage 2: Place 4 Dungeon Entrances (varied Flare styles: crypt_stairs, rift_portal, dungeon_portal)
        const dungeonNames = {
            grass: 'Mossy Crypt',
            ruins: 'Eastern Sanctum'
        };
        const dungeonStyles = ['crypt_stairs', 'dungeon_portal', 'rift_portal', 'crypt_stairs'];
        for (let tries = 0; tries < 400 && pois.filter(p => p.type === 'dungeon').length < 4; tries++) {
            const c = Math.floor(COLS * (0.38 + rand() * 0.54));
            const r = Math.floor(10 + rand() * (ROWS - 20));
            if (isSafeLand(c, r) && farFromPois(c, r, 11, 'dungeon')) {
                const biome = tiles[r][c];
                const pos = tileToWorld(c, r);
                const idx = pois.filter(p => p.type === 'dungeon').length;
                pois.push({
                    id: 'dungeon_' + (idx + 1),
                    type: 'dungeon',
                    visualStyle: dungeonStyles[idx % dungeonStyles.length],
                    col: c,
                    row: r,
                    x: pos.x,
                    y: pos.y,
                    biome,
                    tier: tierForCol(c),
                    title: dungeonNames[biome] || 'Ancient Dungeon'
                });
            }
        }

        // Stage 2b: Carve roads from West spawn to each Dungeon Entrance, stamping simple, straight 1-lane Wooden Bridges across rivers/lakes!
        // bridges[r][c] = 1 -> NW<->SE aligned bridge (planks running \), 2 -> SW<->NE aligned bridge (planks running /)
        const hasNearbyBridge = (tc, tr) => {
            const r0 = Math.max(0, tr - 9);
            const r1 = Math.min(ROWS - 1, tr + 9);
            const c0 = Math.max(0, tc - 3);
            const c1 = Math.min(COLS - 1, tc + 3);
            for (let rr = r0; rr <= r1; rr++) {
                for (let cc = c0; cc <= c1; cc++) {
                    if (bridges[rr][cc] > 0) return true;
                }
            }
            return false;
        };

        const traceBridgeSpan = (startC, startR, dirCode) => {
            // dirCode 1 = NW->SE (+U, goSouth=true); dirCode 2 = SW->NE (-V, goSouth=false)
            const goSouth = dirCode === 1;
            const span = [];
            let tc = startC;
            let tr = startR;
            let guard = 0;
            while (tc > 1 && tc < COLS - 2 && tr > 1 && tr < ROWS - 2 && tiles[tr][tc] === 'water' && guard < 12) {
                span.push({ c: tc, r: tr });
                const odd = tr % 2 === 1;
                if (odd) tc += 1;
                tr += goSouth ? 1 : -1;
                guard++;
            }
            const reachedLand = tr >= 1 && tr < ROWS - 1 && tc >= 1 && tc < COLS - 1 && tiles[tr][tc] !== 'water';
            return { dirCode, span, endC: tc, endR: tr, reachedLand };
        };

        pois.filter(p => p.type === 'dungeon').forEach(d => {
            let c = spawnCol;
            let r = spawnRow;
            for (let step = 0; step < 260 && (c !== d.col || r !== d.row); step++) {
                if (tiles[r][c] === 'water') {
                    // Always test BOTH isometric axes and pick the SHORTEST crossing (strictly perpendicular to the river!)
                    const optSE = traceBridgeSpan(c, r, 1);
                    const optNE = traceBridgeSpan(c, r, 2);
                    let best = null;
                    if (optSE.reachedLand && optNE.reachedLand) {
                        best = optSE.span.length <= optNE.span.length ? optSE : optNE;
                    } else if (optSE.reachedLand) {
                        best = optSE;
                    } else if (optNE.reachedLand) {
                        best = optNE;
                    }

                    if (best && best.span.length >= 2 && best.span.length <= 7) {
                        const tooCloseToExisting = best.span.some(pt => hasNearbyBridge(pt.c, pt.r));
                        if (!tooCloseToExisting) {
                            best.span.forEach(pt => {
                                bridges[pt.r][pt.c] = best.dirCode;
                            });
                        }
                        c = best.endC;
                        r = best.endR;
                        roads[r][c] = 1;
                        continue;
                    }
                    // Fallback: step toward target if water wasn't crossable cleanly here
                    const dc = Math.sign(d.col - c);
                    const dr = Math.sign(d.row - r);
                    if (dc !== 0) c += dc;
                    else if (dr !== 0) r += dr;
                    else break;
                    continue;
                }

                roads[r][c] = 1;
                if (r + 1 < ROWS - 1 && tiles[r + 1][c] !== 'water') roads[r + 1][c] = 1;

                const dc = Math.sign(d.col - c);
                const dr = Math.sign(d.row - r);
                if (rand() < 0.58 && dc !== 0) c += dc;
                else if (dr !== 0) r += dr;
                else c += dc;
            }
            roads[d.row][d.col] = 1;
        });

        // Stage 3: Stamp Hand-Crafted Landmark Prefabs
        const spawnPos = tileToWorld(spawnCol, spawnRow);
        const addObstacle = (spriteKey, x, y, radius, blocksProjectiles = true, offY = 0) => {
            obstacles.push({ shape: 'circle', spriteKey, x, y, radius, blocksProjectiles, offY });
        };
        const addIsoRectObstacle = (spriteKey, x, y, halfU, halfV, blocksProjectiles = true, offY = 0) => {
            obstacles.push({ shape: 'isoRect', spriteKey, x, y, halfU, halfV, blocksProjectiles, offY });
        };

        // 3a. West Spawn Outpost Camp (Log Cabin, Canvas Tent, Campfire, Anvil, Woodpile, Crates, Signpost)
        addIsoRectObstacle('cabin',         spawnPos.x - 130, spawnPos.y - 95,  54, 34, true, -48);
        addIsoRectObstacle('tent',          spawnPos.x + 25,  spawnPos.y - 135, 22, 34, true, -28);
        addObstacle('prop_campfire',        spawnPos.x - 30,  spawnPos.y - 82,  14, false, -14);
        addObstacle('prop_anvil',           spawnPos.x - 85,  spawnPos.y - 38,  14, true, -14);
        addIsoRectObstacle('prop_woodpile', spawnPos.x - 150, spawnPos.y - 20,  18, 14, false, -12);
        addIsoRectObstacle('prop_crates',   spawnPos.x + 80,  spawnPos.y - 115, 18, 14, true, -14);
        addObstacle('prop_sign',            spawnPos.x + 115, spawnPos.y - 52,  10, false, -20);

        // 3b. 2 Ruined Stone Watchtowers in Mid/East Ruins (with a guarded Chest right beside each!)
        let watchtowersPlaced = 0;
        for (let tries = 0; tries < 250 && watchtowersPlaced < 2; tries++) {
            const c = Math.floor(COLS * (0.45 + rand() * 0.45));
            const r = Math.floor(14 + rand() * (ROWS - 28));
            if (!isSafeLand(c, r) || tiles[r][c] === 'grass' || roads[r][c]) continue;
            if (!farFromPois(c, r, 9)) continue;
            const pos = tileToWorld(c, r);
            if (obstacles.some(o => Math.hypot(o.x - pos.x, o.y - pos.y) < 350)) continue;

            addObstacle('watchtower', pos.x, pos.y, 44, true, -78);
            const chestTier = tierForCol(c);
            pois.push({
                id: 'chest_tower_' + (watchtowersPlaced + 1),
                type: 'chest',
                col: c + 1,
                row: r + 3,
                x: pos.x + 52,
                y: pos.y + 42,
                biome: tiles[r][c],
                tier: chestTier,
                title: chestTier >= 3 ? 'Gilded Chest' : 'Iron Chest'
            });
            watchtowersPlaced++;
        }

        // 3c. 2 Raider / Bandit Camps (Tent + Campfire + Crates + Chest)
        let campsPlaced = 0;
        for (let tries = 0; tries < 250 && campsPlaced < 2; tries++) {
            const c = Math.floor(COLS * (0.18 + rand() * 0.48));
            const r = Math.floor(12 + rand() * (ROWS - 24));
            if (!isSafeLand(c, r) || roads[r][c] || !farFromPois(c, r, 8)) continue;
            const pos = tileToWorld(c, r);
            if (Math.hypot(pos.x - spawnPos.x, pos.y - spawnPos.y) < 360) continue;
            if (obstacles.some(o => Math.hypot(o.x - pos.x, o.y - pos.y) < 260)) continue;

            addIsoRectObstacle('tent',        pos.x - 32, pos.y - 24, 22, 34, true, -28);
            addObstacle('prop_campfire',      pos.x + 12, pos.y + 8,  13, false, -14);
            addIsoRectObstacle('prop_crates', pos.x - 42, pos.y + 18, 18, 14, true, -14);
            const chestTier = tierForCol(c);
            pois.push({
                id: 'chest_camp_' + (campsPlaced + 1),
                type: 'chest',
                col: c + 1,
                row: r,
                x: pos.x + 48,
                y: pos.y - 12,
                biome: tiles[r][c],
                tier: chestTier,
                title: chestTier === 1 ? 'Wooden Chest' : 'Iron Chest'
            });
            campsPlaced++;
        }

        // Stage 4: Remaining Treasure Chests (including 1 starter chest near spawn)
        const starterChestPos = tileToWorld(spawnCol + 5, spawnRow - 5);
        if (tiles[spawnRow - 5][spawnCol + 5] !== 'water') {
            pois.push({
                id: 'chest_1',
                type: 'chest',
                col: spawnCol + 5,
                row: spawnRow - 5,
                x: starterChestPos.x,
                y: starterChestPos.y,
                biome: tiles[spawnRow - 5][spawnCol + 5],
                tier: 1,
                title: 'Wooden Chest'
            });
        }

        for (let tries = 0; tries < 500 && pois.filter(p => p.type === 'chest').length < 10; tries++) {
            const c = Math.floor(COLS * (0.15 + rand() * 0.8));
            const r = Math.floor(8 + rand() * (ROWS - 16));
            if (isSafeLand(c, r) && farFromPois(c, r, 6)) {
                const pos = tileToWorld(c, r);
                if (isBlockedByObstacle({ obstacles }, pos.x, pos.y, 45)) continue;
                const tier = tierForCol(c);
                const idx = pois.filter(p => p.type === 'chest').length + 1;
                pois.push({
                    id: 'chest_' + idx,
                    type: 'chest',
                    col: c,
                    row: r,
                    x: pos.x,
                    y: pos.y,
                    biome: tiles[r][c],
                    tier,
                    title: tier === 1 ? 'Wooden Chest' : (tier === 2 ? 'Iron Chest' : 'Gilded Chest')
                });
            }
        }

        // Stage 5: Lootable Corpses
        const starterCorpsePos = tileToWorld(spawnCol + 4, spawnRow + 6);
        if (tiles[spawnRow + 6][spawnCol + 4] !== 'water') {
            pois.push({
                id: 'corpse_1',
                type: 'corpse',
                col: spawnCol + 4,
                row: spawnRow + 6,
                x: starterCorpsePos.x,
                y: starterCorpsePos.y,
                biome: tiles[spawnRow + 6][spawnCol + 4],
                tier: 1,
                title: 'Fallen Adventurer'
            });
        }

        pois.filter(p => p.type === 'dungeon').forEach(d => {
            for (let attempt = 0; attempt < 20; attempt++) {
                const c = Math.round(d.col + (rand() - 0.5) * 6);
                const r = Math.round(d.row + (rand() - 0.5) * 10);
                if (isSafeLand(c, r) && farFromPois(c, r, 2.5)) {
                    const pos = tileToWorld(c, r);
                    const idx = pois.filter(p => p.type === 'corpse').length + 1;
                    pois.push({
                        id: 'corpse_' + idx,
                        type: 'corpse',
                        col: c,
                        row: r,
                        x: pos.x,
                        y: pos.y,
                        biome: tiles[r][c],
                        tier: d.tier,
                        title: 'Fallen Adventurer'
                    });
                    break;
                }
            }
        });

        for (let tries = 0; tries < 300 && pois.filter(p => p.type === 'corpse').length < 10; tries++) {
            const c = Math.floor(COLS * (0.14 + rand() * 0.8));
            const r = Math.floor(8 + rand() * (ROWS - 16));
            if (isSafeLand(c, r) && farFromPois(c, r, 5)) {
                const pos = tileToWorld(c, r);
                if (isBlockedByObstacle({ obstacles }, pos.x, pos.y, 35)) continue;
                const idx = pois.filter(p => p.type === 'corpse').length + 1;
                pois.push({
                    id: 'corpse_' + idx,
                    type: 'corpse',
                    col: c,
                    row: r,
                    x: pos.x,
                    y: pos.y,
                    biome: tiles[r][c],
                    tier: tierForCol(c),
                    title: 'Fallen Adventurer'
                });
            }
        }

        // Stage 6: Clustered Biome Forests (2D forest noise groves with organic jitter — no grid lines!) & Ground Micro-Details
        for (let r = 5; r < ROWS - 5; r += 2) {
            for (let c = 2; c < COLS - 2; c += 2) {
                const biome = tiles[r][c];
                if (biome === 'water' || roads[r][c] || bridges[r][c]) continue;

                const basePos = tileToWorld(c, r);
                const pos = {
                    x: basePos.x + (rand() - 0.5) * 42,
                    y: basePos.y + (rand() - 0.5) * 20
                };
                const jitterTile = worldToTile(pos.x, pos.y);
                if (tiles[jitterTile.row][jitterTile.col] === 'water' || roads[jitterTile.row][jitterTile.col]) continue;
                if (Math.hypot(pos.x - spawnPos.x, pos.y - spawnPos.y) < 220) continue;
                if (pois.some(p => Math.hypot(p.x - pos.x, p.y - pos.y) < 92)) continue;
                if (obstacles.some(o => Math.hypot(o.x - pos.x, o.y - pos.y) < 76)) continue;

                const { u, v } = toIsoUV(c, r);
                const groveVal = fbm(forestNoise, u * 0.11, v * 0.11);
                if (groveVal > 0.55 && rand() < 0.62) {
                    if (biome === 'grass') {
                        const key = rand() < 0.55
                            ? (rand() < 0.5 ? 'tree_oak_1' : 'tree_oak_2')
                            : (rand() < 0.5 ? 'tree_pine_1' : 'tree_pine_2');
                        addObstacle(key, pos.x, pos.y, 14, true, -74);
                    } else if (biome === 'ruins') {
                        if (rand() < 0.65) {
                            const key = rand() < 0.5 ? 'tree_dead_1' : 'tree_dead_2';
                            addObstacle(key, pos.x, pos.y, 13, true, -62);
                        } else {
                            addObstacle('prop_monolith', pos.x, pos.y, 14, true, -32);
                        }
                    }
                } else if (rand() < 0.22) {
                    // Non-blocking ground micro-details
                    if (biome === 'grass') {
                        const pick = rand();
                        const key = pick < 0.35 ? 'prop_fern' : (pick < 0.62 ? 'prop_flowers' : (pick < 0.85 ? 'prop_bush' : (rand() < 0.5 ? 'prop_stump' : 'prop_axe_stump')));
                        decals.push({ spriteKey: key, x: pos.x, y: pos.y, offY: -12 });
                    } else if (biome === 'ruins') {
                        const key = rand() < 0.55 ? 'prop_rock' : 'prop_grave';
                        decals.push({ spriteKey: key, x: pos.x, y: pos.y, offY: -16 });
                    }
                }
            }
        }

        // Stage 7: Floating Rowboats — ONLY in larger lakes (>= 30 connected water tiles + full 2-tile open-water clearance)
        const waterCompId = Array.from({ length: ROWS }, () => new Int32Array(COLS).fill(-1));
        const waterCompSize = [];
        for (let r = 0; r < ROWS; r++) {
            for (let c = 0; c < COLS; c++) {
                if (tiles[r][c] !== 'water' || waterCompId[r][c] !== -1) continue;
                const cid = waterCompSize.length;
                const queue = [[c, r]];
                waterCompId[r][c] = cid;
                let count = 0;
                while (queue.length > 0) {
                    const [qc, qr] = queue.pop();
                    count++;
                    const qOdd = qr % 2 === 1;
                    const nbs = [
                        [qOdd ? qc : qc - 1, qr - 1],
                        [qOdd ? qc + 1 : qc, qr - 1],
                        [qOdd ? qc : qc - 1, qr + 1],
                        [qOdd ? qc + 1 : qc, qr + 1]
                    ];
                    for (const [nc, nr] of nbs) {
                        if (nr < 0 || nr >= ROWS || nc < 0 || nc >= COLS) continue;
                        if (tiles[nr][nc] === 'water' && waterCompId[nr][nc] === -1) {
                            waterCompId[nr][nc] = cid;
                            queue.push([nc, nr]);
                        }
                    }
                }
                waterCompSize.push(count);
            }
        }

        // Helper: score open-water clearance around (c, r) so boats ONLY spawn in the open center of large lakes (>= 45 tiles)
        const getLakeCenterScore = (c, r) => {
            const cid = waterCompId[r][c];
            if (cid < 0 || waterCompSize[cid] < 45) return 0;
            const center = toIsoUV(c, r);
            let open5x5 = 0;
            let open7x7 = 0;
            for (let rr = Math.max(0, r - 6); rr <= Math.min(ROWS - 1, r + 6); rr++) {
                for (let cc = Math.max(0, c - 4); cc <= Math.min(COLS - 1, c + 4); cc++) {
                    const uv = toIsoUV(cc, rr);
                    const du = Math.abs(uv.u - center.u);
                    const dv = Math.abs(uv.v - center.v);
                    const isOpen = tiles[rr][cc] === 'water' && bridges[rr][cc] === 0;
                    if (du <= 2 && dv <= 2) {
                        if (!isOpen) return 0; // Full 5x5 isometric open-water core required!
                        open5x5++;
                    }
                    if (du <= 3 && dv <= 3 && isOpen) open7x7++;
                }
            }
            return open5x5 >= 25 ? open7x7 : 0;
        };

        // Pick the deepest open-water center tile of each qualifying large lake (at most 1 boat per lake, up to 3 total)
        const bestByComp = {};
        for (let r = 8; r < ROWS - 8; r++) {
            for (let c = 8; c < COLS - 8; c++) {
                if (tiles[r][c] !== 'water' || bridges[r][c] > 0) continue;
                const score = getLakeCenterScore(c, r);
                if (score <= 0) continue;
                const cid = waterCompId[r][c];
                if (!bestByComp[cid] || score > bestByComp[cid].score) {
                    bestByComp[cid] = { c, r, score };
                }
            }
        }
        let boatsPlaced = 0;
        Object.values(bestByComp)
            .sort((a, b) => b.score - a.score)
            .forEach(cand => {
                if (boatsPlaced >= 3) return;
                const pos = tileToWorld(cand.c, cand.r);
                if (decals.some(d => d.spriteKey === 'prop_boat' && Math.hypot(d.x - pos.x, d.y - pos.y) < 420)) return;
                decals.push({ spriteKey: 'prop_boat', x: pos.x, y: pos.y, offY: 6 });
                boatsPlaced++;
            });

        return {
            seed,
            config: WORLD_CONFIG,
            tiles,
            roads,
            bridges,
            pois,
            obstacles,
            decals,
            spawn: { col: spawnCol, row: spawnRow, x: spawnPos.x, y: spawnPos.y }
        };
    }

    return {
        WORLD_CONFIG,
        generateWorld,
        tileToWorld,
        worldToTile,
        getBiomeAt,
        isWalkableAt,
        isBlockedByObstacle,
        getIsoRectVertices,
        rollLoot
    };
}));
