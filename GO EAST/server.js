class Arbiter{
    constructor(){
        this.registeredCollisions = {}
    }
}

//-----------------------------------------------------------------------------------

//Instantiate basic resources
var express = require('express');
var app = express();
var server = require('http').Server(app);
var io = require('socket.io').listen(server);
var WorldGen = require('./js/worldGen.js');

//Setup paths:
app.use('/css',express.static(__dirname + '/css'));
app.use('/js',express.static(__dirname + '/js'));
app.use('/assets',express.static(__dirname + '/assets'));

//Setup index:
app.get('/',function(req,res){
    res.sendFile(__dirname+'/index.html');
});

//Player ID control
server.lastPlayderID = 0;

//Setup arbiter
var arbiter = new Arbiter();

//Start listening
server.listen(process.env.PORT || 8081,function(){
    console.log('Listening on '+server.address().port);
});

// Permanent player and game data
server.playerData = {};
server.droppedWeapons = {};
let nextDropId = 1;
const recentClashes = {};

const ISO_Y_SCALE = 0.55;
const BOT_SWING_MS = 280;
const BOT_COOLDOWN_MS = 550;
const BOT_RESPAWN_MS = 2500;
const DISARM_CHANCE = 0.55;
const DOUBLE_DISARM_CHANCE = 0.12;
const DEADLY_HIT_CHANCE = 0.01;
const PICKUP_RADIUS = 36;
const CLASH_DEDUP_MS = 220;

function angleToCompass(rad) {
    let deg = (rad * 180) / Math.PI;
    if (deg < 0) deg += 360;
    if (deg >= 337.5 || deg < 22.5) return 'E';
    if (deg >= 22.5 && deg < 67.5) return 'SE';
    if (deg >= 67.5 && deg < 112.5) return 'S';
    if (deg >= 112.5 && deg < 157.5) return 'SW';
    if (deg >= 157.5 && deg < 202.5) return 'W';
    if (deg >= 202.5 && deg < 247.5) return 'NW';
    if (deg >= 247.5 && deg < 292.5) return 'N';
    return 'NE';
}

function createBot(id, label, x, y, aggressive, equipSprites) {
    return {
        id,
        label,
        isBot: true,
        aggressive,
        spawnX: x,
        spawnY: y,
        x,
        y,
        lastDir: 'S',
        mouseDir: aggressive ? 'W' : 'S',
        aimAngle: aggressive ? Math.PI : Math.PI / 2,
        swingAimAngle: aggressive ? Math.PI : Math.PI / 2,
        swingProgress: 0,
        buttonDir: 'S',
        action: 'stand',
        isAttacking: false,
        textureName: 'default_chest',
        weaponName: 'longsword',
        equipSprites,
        bloodLevel: null,
        health: 100,
        weaponDamage: 12,
        isDead: false,
        cycleStart: Date.now()
    };
}

// Generate procedural overworld from a single seed
const WORLD_SEED = randomInt(1000, 99999);
const world = WorldGen.generateWorld(WORLD_SEED);
server.poiStates = {};
world.pois.forEach(poi => {
    if (poi.type === 'chest' || poi.type === 'corpse') {
        server.poiStates[poi.id] = { opened: false, respawnsAt: 0 };
    }
});

// Monster archetypes: 25 Flare monsters & bosses across all biomes, aggression levels, and combat styles
const MONSTER_TYPES = {
    // --- Tier I (West Grasslands) ---
    skeleton_weak: {
        name: 'Brittle Skeleton', spriteKey: 'skeleton_weak', tier: 1,
        aggression: 'territorial', style: 'melee', maxHealth: 32, damage: 5, speed: 3.1,
        aggroRange: 100, leashRange: 320, attackRange: 46, preferredRange: 36,
        attackCooldownMs: 1200, attackDurationMs: 280, hurtboxRadius: 19
    },
    antlion_small: {
        name: 'Antlion Larva', spriteKey: 'antlion_small', tier: 1,
        aggression: 'territorial', style: 'melee', maxHealth: 36, damage: 5, speed: 4.0,
        aggroRange: 110, leashRange: 320, attackRange: 42, preferredRange: 34,
        attackCooldownMs: 1000, attackDurationMs: 250, hurtboxRadius: 18
    },
    goblin: {
        name: 'Goblin Scavenger', spriteKey: 'goblin', tier: 1,
        aggression: 'territorial', style: 'melee', maxHealth: 45, damage: 6, speed: 3.4,
        aggroRange: 105, leashRange: 340, attackRange: 44, preferredRange: 36,
        attackCooldownMs: 1150, attackDurationMs: 280, hurtboxRadius: 19
    },
    zombie: {
        name: 'Shambling Zombie', spriteKey: 'zombie', tier: 1,
        aggression: 'aggressive', style: 'melee', maxHealth: 75, damage: 8, speed: 2.1,
        aggroRange: 180, leashRange: 340, attackRange: 46, preferredRange: 36,
        attackCooldownMs: 1350, attackDurationMs: 320, hurtboxRadius: 21
    },
    skeleton_archer: {
        name: 'Skeleton Archer', spriteKey: 'skeleton_archer', tier: 1,
        aggression: 'aggressive', style: 'ranged', maxHealth: 42, damage: 8, speed: 3.0,
        aggroRange: 250, leashRange: 420, attackRange: 235, preferredRange: 170,
        attackCooldownMs: 1550, attackDurationMs: 320, projSpeed: 10.5, projType: 'arrow', hurtboxRadius: 20
    },

    // --- Tier II (Mid Snowplains & Ruins) ---
    skeleton: {
        name: 'Skeleton Warrior', spriteKey: 'skeleton', tier: 2,
        aggression: 'aggressive', style: 'melee', maxHealth: 80, damage: 11, speed: 3.8,
        aggroRange: 215, leashRange: 420, attackRange: 52, preferredRange: 42,
        attackCooldownMs: 950, attackDurationMs: 280, hurtboxRadius: 22
    },
    hobgoblin: {
        name: 'Hobgoblin Bruiser', spriteKey: 'hobgoblin', tier: 2,
        aggression: 'aggressive', style: 'melee', maxHealth: 95, damage: 13, speed: 3.6,
        aggroRange: 220, leashRange: 420, attackRange: 52, preferredRange: 40,
        attackCooldownMs: 1000, attackDurationMs: 290, hurtboxRadius: 22
    },
    hobgoblin_archer: {
        name: 'Hobgoblin Marksman', spriteKey: 'hobgoblin_archer', tier: 2,
        aggression: 'aggressive', style: 'ranged', maxHealth: 68, damage: 11, speed: 3.2,
        aggroRange: 270, leashRange: 440, attackRange: 255, preferredRange: 185,
        attackCooldownMs: 1450, attackDurationMs: 300, projSpeed: 11.5, projType: 'arrow', hurtboxRadius: 20
    },
    antlion: {
        name: 'Antlion', spriteKey: 'antlion', tier: 2,
        aggression: 'aggressive', style: 'melee', maxHealth: 88, damage: 12, speed: 4.1,
        aggroRange: 200, leashRange: 400, attackRange: 48, preferredRange: 38,
        attackCooldownMs: 950, attackDurationMs: 260, hurtboxRadius: 21
    },
    ice_ant: {
        name: 'Frost Ant', spriteKey: 'ice_ant', tier: 2,
        aggression: 'aggressive', style: 'magic', maxHealth: 72, damage: 12, speed: 3.3,
        aggroRange: 245, leashRange: 420, attackRange: 225, preferredRange: 165,
        attackCooldownMs: 1650, attackDurationMs: 340, projSpeed: 9.0, projType: 'frostbolt', hurtboxRadius: 20
    },
    fire_ant: {
        name: 'Cinder Ant', spriteKey: 'fire_ant', tier: 2,
        aggression: 'aggressive', style: 'magic', maxHealth: 76, damage: 13, speed: 3.3,
        aggroRange: 245, leashRange: 420, attackRange: 225, preferredRange: 165,
        attackCooldownMs: 1650, attackDurationMs: 340, projSpeed: 9.0, projType: 'fireball', hurtboxRadius: 20
    },
    zombie_dark: {
        name: 'Risen Ghoul', spriteKey: 'zombie_dark', tier: 2,
        aggression: 'relentless', style: 'melee', maxHealth: 110, damage: 14, speed: 2.8,
        aggroRange: 240, leashRange: 440, attackRange: 48, preferredRange: 38,
        attackCooldownMs: 1100, attackDurationMs: 300, hurtboxRadius: 22
    },
    cursed_grave: {
        name: 'Cursed Grave', spriteKey: 'cursed_grave', tier: 2,
        aggression: 'aggressive', style: 'magic', maxHealth: 95, damage: 13, speed: 0,
        aggroRange: 260, leashRange: 300, attackRange: 250, preferredRange: 0,
        attackCooldownMs: 2000, attackDurationMs: 360, projSpeed: 7.5, projType: 'shadowbolt', hurtboxRadius: 22
    },
    wyvern: {
        name: 'Drake Wyvern', spriteKey: 'wyvern', tier: 2,
        aggression: 'aggressive', style: 'magic', maxHealth: 115, damage: 14, speed: 3.7,
        aggroRange: 265, leashRange: 460, attackRange: 245, preferredRange: 175,
        attackCooldownMs: 1700, attackDurationMs: 360, projSpeed: 9.2, projType: 'fireball', hurtboxRadius: 24
    },
    wyvern_water: {
        name: 'Frost Wyvern', spriteKey: 'wyvern_water', tier: 2,
        aggression: 'aggressive', style: 'magic', maxHealth: 120, damage: 15, speed: 3.7,
        aggroRange: 265, leashRange: 460, attackRange: 250, preferredRange: 180,
        attackCooldownMs: 1700, attackDurationMs: 360, projSpeed: 9.5, projType: 'frostbolt', hurtboxRadius: 24
    },

    // --- Tier III (Far East Ruins & Elites) ---
    antlion_armored: {
        name: 'Armored Antlion', spriteKey: 'antlion_armored', tier: 3,
        aggression: 'relentless', style: 'melee', maxHealth: 145, damage: 16, speed: 3.9,
        aggroRange: 255, leashRange: 460, attackRange: 50, preferredRange: 40,
        attackCooldownMs: 920, attackDurationMs: 260, hurtboxRadius: 23
    },
    goblin_elite: {
        name: 'Goblin Brute', spriteKey: 'goblin_elite', tier: 3,
        aggression: 'relentless', style: 'melee', maxHealth: 130, damage: 18, speed: 4.5,
        aggroRange: 275, leashRange: 480, attackRange: 54, preferredRange: 42,
        attackCooldownMs: 820, attackDurationMs: 260, hurtboxRadius: 23
    },
    skeleton_mage: {
        name: 'Skeleton Mage', spriteKey: 'skeleton_mage', tier: 3,
        aggression: 'relentless', style: 'magic', maxHealth: 90, damage: 16, speed: 3.1,
        aggroRange: 300, leashRange: 480, attackRange: 270, preferredRange: 205,
        attackCooldownMs: 1850, attackDurationMs: 380, projSpeed: 8.5, projType: 'fireball', hurtboxRadius: 20
    },
    minotaur: {
        name: 'Minotaur Ravager', spriteKey: 'minotaur', tier: 3,
        aggression: 'relentless', style: 'melee', maxHealth: 190, damage: 22, speed: 4.0,
        aggroRange: 280, leashRange: 500, attackRange: 62, preferredRange: 48,
        attackCooldownMs: 1050, attackDurationMs: 320, hurtboxRadius: 28
    },
    wyvern_air: {
        name: 'Tempest Wyvern', spriteKey: 'wyvern_air', tier: 3,
        aggression: 'relentless', style: 'magic', maxHealth: 140, damage: 18, speed: 4.1,
        aggroRange: 295, leashRange: 500, attackRange: 265, preferredRange: 195,
        attackCooldownMs: 1550, attackDurationMs: 340, projSpeed: 10.5, projType: 'lightning', hurtboxRadius: 25
    },
    wyvern_fire: {
        name: 'Inferno Wyvern', spriteKey: 'wyvern_fire', tier: 3,
        aggression: 'relentless', style: 'magic', maxHealth: 150, damage: 19, speed: 3.9,
        aggroRange: 295, leashRange: 500, attackRange: 265, preferredRange: 190,
        attackCooldownMs: 1600, attackDurationMs: 360, projSpeed: 9.5, projType: 'fireball', hurtboxRadius: 25
    },

    // --- Dungeon / World Bosses ---
    skeleton_knight_boss: {
        name: 'Bone Sovereign', spriteKey: 'skeleton_knight_boss', tier: 3, isBoss: true,
        aggression: 'relentless', style: 'melee', maxHealth: 260, damage: 24, speed: 3.9,
        aggroRange: 310, leashRange: 520, attackRange: 62, preferredRange: 48,
        attackCooldownMs: 920, attackDurationMs: 300, hurtboxRadius: 26
    },
    skeleton_mage_boss: {
        name: 'Necro Archmage', spriteKey: 'skeleton_mage_boss', tier: 3, isBoss: true,
        aggression: 'relentless', style: 'magic', maxHealth: 210, damage: 22, speed: 3.2,
        aggroRange: 330, leashRange: 520, attackRange: 290, preferredRange: 210,
        attackCooldownMs: 1650, attackDurationMs: 380, projSpeed: 9.5, projType: 'shadowbolt', hurtboxRadius: 24
    },
    skeleton_mage_high_boss: {
        name: 'Lich Overlord', spriteKey: 'skeleton_mage_high_boss', tier: 3, isBoss: true,
        aggression: 'relentless', style: 'magic', maxHealth: 250, damage: 25, speed: 3.3,
        aggroRange: 340, leashRange: 540, attackRange: 300, preferredRange: 215,
        attackCooldownMs: 1550, attackDurationMs: 380, projSpeed: 10.5, projType: 'lightning', hurtboxRadius: 25
    },
    wyvern_air_boss: {
        name: 'Storm Wyvern King', spriteKey: 'wyvern_air_boss', tier: 3, isBoss: true,
        aggression: 'relentless', style: 'magic', maxHealth: 280, damage: 26, speed: 4.2,
        aggroRange: 340, leashRange: 560, attackRange: 295, preferredRange: 205,
        attackCooldownMs: 1450, attackDurationMs: 360, projSpeed: 11.0, projType: 'lightning', hurtboxRadius: 28
    }
};

server.monsters = {};
server.projectiles = [];
let nextMonsterId = 1;
let nextProjectileId = 1;

function spawnMonster(typeKey, x, y) {
    const def = MONSTER_TYPES[typeKey];
    if (!def) return null;
    const id = 'mob_' + (nextMonsterId++);
    const mob = {
        id,
        typeKey,
        name: def.name,
        spriteKey: def.spriteKey,
        tier: def.tier,
        isBoss: !!def.isBoss,
        aggression: def.aggression,
        style: def.style,
        spawnX: x,
        spawnY: y,
        x,
        y,
        mouseDir: 'S',
        aimAngle: Math.PI / 2,
        action: 'stand',
        health: def.maxHealth,
        maxHealth: def.maxHealth,
        damage: def.damage,
        hurtboxRadius: def.hurtboxRadius,
        isDead: false,
        respawnsAt: 0,
        provokedBy: null,
        attackingUntil: 0,
        nextAttackAt: 0,
        hitUntil: 0,
        attackHitSent: false
    };
    server.monsters[id] = mob;
    return mob;
}

function populateMonsters() {
    // 3 quick-access monsters just East of the West spawn clearing so all 3 styles can be tested immediately
    const quickSpots = [
        { type: 'goblin',          dx: 430, dy: -110 },
        { type: 'skeleton_archer', dx: 520, dy: 90 },
        { type: 'skeleton_mage',   dx: 680, dy: -20 }
    ];
    quickSpots.forEach(s => {
        const mx = world.spawn.x + s.dx;
        const my = world.spawn.y + s.dy;
        if (WorldGen.isWalkableAt(world, mx, my)) {
            spawnMonster(s.type, mx, my);
        }
    });

    // Guard each of the 4 Dungeon Entrances with a unique Boss + tier escort
    const bossPool = ['skeleton_knight_boss', 'skeleton_mage_boss', 'wyvern_air_boss', 'skeleton_mage_high_boss'];
    world.pois.filter(p => p.type === 'dungeon').forEach((d, dIdx) => {
        const bossKey = bossPool[dIdx % bossPool.length];
        const escortKey = d.tier >= 3 ? 'minotaur' : (dIdx % 2 === 1 ? 'wyvern_water' : 'hobgoblin');
        const bx = d.x - 75, by = d.y + 40;
        const ex = d.x + 80, ey = d.y - 35;
        if (WorldGen.isWalkableAt(world, bx, by)) spawnMonster(bossKey, bx, by);
        if (WorldGen.isWalkableAt(world, ex, ey)) spawnMonster(escortKey, ex, ey);
    });

    // Scatter biome-matched monsters across the map (all 25 types represented!)
    const { WORLD_W, WORLD_H } = world.config;
    const biomePools = {
        grassWest: ['skeleton_weak', 'antlion_small', 'goblin', 'zombie', 'skeleton_archer', 'antlion'],
        grassMid:  ['hobgoblin', 'hobgoblin_archer', 'skeleton', 'ice_ant', 'wyvern_water', 'zombie_dark'],
        ruinsMid:  ['hobgoblin', 'hobgoblin_archer', 'fire_ant', 'cursed_grave', 'skeleton', 'wyvern', 'wyvern_water'],
        ruinsEast: ['antlion_armored', 'goblin_elite', 'skeleton_mage', 'minotaur', 'wyvern_fire', 'wyvern_air', 'cursed_grave']
    };

    for (let tries = 0; tries < 420 && Object.keys(server.monsters).length < 40; tries++) {
        const mx = randomInt(580, WORLD_W - 130);
        const my = randomInt(130, WORLD_H - 130);
        if (!WorldGen.isWalkableAt(world, mx, my) || WorldGen.isBlockedByObstacle(world, mx, my, 20)) continue;

        const tooClose = Object.values(server.monsters).some(m => Math.hypot(m.x - mx, m.y - my) < 125);
        if (tooClose) continue;

        const biome = WorldGen.getBiomeAt(world, mx, my);
        const nx = mx / WORLD_W;
        let pool;
        if (biome === 'grass') pool = nx < 0.34 ? biomePools.grassWest : biomePools.grassMid;
        else pool = nx < 0.68 ? biomePools.ruinsMid : biomePools.ruinsEast;

        const typeKey = pool[Math.floor(Math.random() * pool.length)];
        spawnMonster(typeKey, mx, my);
    }
}

populateMonsters();

function isBlockedByGuard(defender, attackerX, attackerY) {
    if (!defender || defender.isDead || !defender.isDefending) return false;
    if (typeof defender.aimAngle !== 'number') return false;
    const dx = attackerX - defender.x;
    const dy = (attackerY - defender.y) / ISO_Y_SCALE;
    const incomingAngle = Math.atan2(dy, dx);
    let diff = incomingAngle - defender.aimAngle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const halfArc = ((defender.guardArcDeg || 90) * Math.PI / 180) / 2;
    return Math.abs(diff) <= halfArc;
}

function mitigateDamage(rawDmg, defense) {
    const def = Math.max(0, defense || 0);
    return Math.max(2, Math.round(rawDmg * (100 / (100 + def * 4))));
}

function updateMonstersAndProjectiles() {
    const now = Date.now();
    const humans = Object.values(server.playerData).filter(p => p && !p.isBot && !p.isDead && typeof p.x === 'number');

    // 1. Update monsters AI
    Object.values(server.monsters).forEach(mob => {
        const def = MONSTER_TYPES[mob.typeKey];

        if (mob.isDead) {
            if (mob.respawnsAt > 0 && now >= mob.respawnsAt) {
                mob.isDead = false;
                mob.health = mob.maxHealth;
                mob.x = mob.spawnX;
                mob.y = mob.spawnY;
                mob.action = 'stand';
                mob.provokedBy = null;
                mob.attackingUntil = 0;
                mob.respawnsAt = 0;
            }
            return;
        }

        const homeDist = Math.hypot(mob.x - mob.spawnX, (mob.y - mob.spawnY) / ISO_Y_SCALE);

        // Pick target based on aggression level
        let target = null;
        let targetDist = Infinity;

        if (mob.provokedBy) {
            const prov = server.playerData[mob.provokedBy];
            if (prov && !prov.isDead) {
                const d = Math.hypot(prov.x - mob.x, (prov.y - mob.y) / ISO_Y_SCALE);
                if (d <= def.leashRange && homeDist <= def.leashRange) {
                    target = prov;
                    targetDist = d;
                } else {
                    mob.provokedBy = null;
                }
            } else {
                mob.provokedBy = null;
            }
        }

        if (!target && homeDist <= def.leashRange) {
            for (const h of humans) {
                const d = Math.hypot(h.x - mob.x, (h.y - mob.y) / ISO_Y_SCALE);
                if (d <= def.aggroRange && d < targetDist) {
                    target = h;
                    targetDist = d;
                }
            }
        }

        // Brief hit flinch reaction when struck (does not interrupt an ongoing attack)
        if (now < mob.hitUntil && now >= mob.attackingUntil) {
            mob.action = 'hit';
            return;
        }

        // Ongoing attack animation / windup
        if (now < mob.attackingUntil) {
            // Trigger attack impact halfway through the animation
            if (!mob.attackHitSent && now >= mob.attackingUntil - def.attackDurationMs * 0.45) {
                mob.attackHitSent = true;
                if (mob.style === 'melee') {
                    if (target && !target.isDead) {
                        const d = Math.hypot(target.x - mob.x, (target.y - mob.y) / ISO_Y_SCALE);
                        if (d <= def.attackRange + 18) {
                            if (isBlockedByGuard(target, mob.x, mob.y)) {
                                if (target.isParrying) {
                                    const burn = target.stats?.clashBurn || 0;
                                    io.emit('attackParried', { defenderID: target.id, attackerID: mob.id, x: target.x, y: target.y - 22, isMonster: true, burnDamage: burn });
                                    mob.hitUntil = now + 550;
                                    mob.nextAttackAt = now + 1100;
                                    if (burn > 0) {
                                        mob.health = Math.max(0, mob.health - burn);
                                        io.emit('monsterDamaged', { monsterId: mob.id, damage: burn, health: mob.health, x: mob.x, y: mob.y - 22, isDeadly: false });
                                        if (mob.health <= 0) {
                                            mob.isDead = true;
                                            mob.action = 'die';
                                            mob.respawnsAt = now + 25000;
                                        }
                                    }
                                } else {
                                    io.emit('attackBlocked', { defenderID: target.id, attackerID: mob.id, x: target.x, y: target.y - 22, poiseDamage: Math.round(mob.damage * 1.8) });
                                }
                            } else {
                                const finalDmg = mitigateDamage(mob.damage, target.stats?.defense || 0);
                                io.emit('bodyHit', target.id, finalDmg, target.x, target.y - 22, false);
                            }
                        }
                    }
                } else {
                    // Spawn ranged arrow or magic fireball projectile
                    const speed = def.projSpeed || 9;
                    const vx = Math.cos(mob.aimAngle) * speed;
                    const vy = Math.sin(mob.aimAngle) * speed * ISO_Y_SCALE;
                    server.projectiles.push({
                        id: 'proj_' + (nextProjectileId++),
                        ownerId: mob.id,
                        type: def.projType || 'arrow',
                        x: mob.x + Math.cos(mob.aimAngle) * 18,
                        y: mob.y + Math.sin(mob.aimAngle) * 18 * ISO_Y_SCALE,
                        vx,
                        vy,
                        angle: Math.atan2(vy, vx),
                        damage: mob.damage,
                        traveled: 0,
                        maxRange: def.attackRange + 110
                    });
                }
            }
            return;
        }

        // No target -> return home if wandered away, else stand guard
        if (!target) {
            if (homeDist > 12) {
                const dx = mob.spawnX - mob.x;
                const dy = mob.spawnY - mob.y;
                const len = Math.hypot(dx, dy) || 1;
                const step = def.speed;
                const nx = mob.x + (dx / len) * Math.min(step, len);
                const ny = mob.y + (dy / len) * Math.min(step, len);
                if (WorldGen.isWalkableAt(world, nx, ny) && !WorldGen.isBlockedByObstacle(world, nx, ny, 12)) {
                    mob.x = nx;
                    mob.y = ny;
                }
                mob.mouseDir = angleToCompass(Math.atan2(dy, dx));
                mob.aimAngle = Math.atan2(dy / ISO_Y_SCALE, dx);
                mob.action = 'run';
            } else {
                mob.action = 'stand';
                if (mob.health < mob.maxHealth) {
                    mob.health = Math.min(mob.maxHealth, mob.health + 1);
                }
            }
            return;
        }

        // Face target
        const dx = target.x - mob.x;
        const dy = target.y - mob.y;
        mob.aimAngle = Math.atan2(dy / ISO_Y_SCALE, dx);
        mob.mouseDir = angleToCompass(Math.atan2(dy, dx));

        // Attack if in range and off cooldown
        if (targetDist <= def.attackRange && now >= mob.nextAttackAt) {
            mob.attackingUntil = now + def.attackDurationMs;
            mob.nextAttackAt = now + def.attackCooldownMs;
            mob.attackHitSent = false;
            mob.action = mob.style === 'melee' ? 'attack' : (mob.style === 'ranged' ? 'bow' : 'cast');
            return;
        }

        // Movement: chase if too far, or kite backward for ranged/magic if player rushes in (stationary mobs skip)
        if (def.speed <= 0) {
            mob.action = 'stand';
            return;
        }
        let moveDir = 0;
        if (targetDist > def.preferredRange) {
            moveDir = 1;
        } else if (mob.style !== 'melee' && targetDist < def.preferredRange * 0.62) {
            moveDir = -0.8;
        }

        if (moveDir !== 0) {
            const len = Math.hypot(dx, dy) || 1;
            const step = def.speed * moveDir;
            const nx = mob.x + (dx / len) * step;
            const ny = mob.y + (dy / len) * step;
            if (WorldGen.isWalkableAt(world, nx, ny) && !WorldGen.isBlockedByObstacle(world, nx, ny, 12)) {
                mob.x = nx;
                mob.y = ny;
                mob.action = 'run';
            } else {
                mob.action = 'stand';
            }
        } else {
            mob.action = 'stand';
        }
    });

    // 2. Update projectiles
    for (let i = server.projectiles.length - 1; i >= 0; i--) {
        const p = server.projectiles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.traveled += Math.hypot(p.vx, p.vy / ISO_Y_SCALE);

        let hit = false;
        for (const h of humans) {
            const d = Math.hypot(h.x - p.x, (h.y - p.y) / ISO_Y_SCALE);
            if (d <= 24) {
                const blockedProj = isBlockedByGuard(h, p.x - p.vx * 3, p.y - p.vy * 3) && (h.shieldName || h.isParrying);
                if (blockedProj) {
                    io.emit('attackBlocked', {
                        defenderID: h.id,
                        attackerID: p.ownerId,
                        x: p.x,
                        y: p.y - 22,
                        poiseDamage: h.isParrying ? 0 : Math.round(p.damage * 1.4),
                        isParry: !!h.isParrying
                    });
                } else {
                    const finalDmg = mitigateDamage(p.damage, h.stats?.defense || 0);
                    io.emit('bodyHit', h.id, finalDmg, p.x, p.y - 22, false);
                }
                hit = true;
                break;
            }
        }

        if (!hit && WorldGen.isBlockedByObstacle(world, p.x, p.y, 4, true)) {
            hit = true;
        }

        if (hit || p.traveled >= p.maxRange || p.x < 20 || p.x > world.config.WORLD_W - 20 || p.y < 20 || p.y > world.config.WORLD_H - 20) {
            server.projectiles.splice(i, 1);
        }
    }
}

function getMonsterSnapshots() {
    const out = {};
    Object.keys(server.monsters).forEach(id => {
        const m = server.monsters[id];
        out[id] = {
            id: m.id,
            name: m.name,
            spriteKey: m.spriteKey,
            tier: m.tier,
            isBoss: !!m.isBoss,
            aggression: m.aggression,
            style: m.style,
            x: m.x,
            y: m.y,
            mouseDir: m.mouseDir,
            action: m.action,
            health: m.health,
            maxHealth: m.maxHealth,
            hurtboxRadius: m.hurtboxRadius,
            isDead: m.isDead
        };
    });
    return out;
}

const simulatedBots = {
    bot_passive: createBot('bot_passive', 'Dummy (Passive)', world.spawn.x + 150, world.spawn.y - 40, false, {
        helmet: 'leather_hood',
        chest:  'leather_chest',
        legs:   'leather_pants',
        hands:  'leather_gloves',
        shoes:  'leather_boots'
    }),
    bot_attacker: createBot('bot_attacker', 'Bot (Attacker)', world.spawn.x + 300, world.spawn.y + 30, true, {
        helmet: 'plate_helm',
        chest:  'plate_cuirass',
        legs:   'plate_greaves',
        hands:  'plate_gauntlets',
        shoes:  'plate_boots'
    })
};

Object.keys(simulatedBots).forEach(id => {
    server.playerData[id] = simulatedBots[id];
});

function disarmEntity(victim, opponent, clashX, clashY) {
    if (!victim || victim.isDead || !victim.weaponName) return;

    const now = Date.now();
    const dropId = 'drop_' + (nextDropId++);
    const weaponName = victim.weaponName;

    // Direction directly away from the opponent in ground-plane space (behind the victim)
    let awayAngle;
    if (opponent && typeof opponent.x === 'number' && typeof victim.x === 'number') {
        const dx = victim.x - opponent.x;
        const dy = (victim.y - opponent.y) / ISO_Y_SCALE;
        awayAngle = Math.hypot(dx, dy) > 0.01 ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
    } else {
        awayAngle = Math.random() * Math.PI * 2;
    }

    // Pick a landing spot anywhere within the 180-degree hemisphere (sides + back of victim, never toward enemy)
    let endX = victim.x;
    let endY = victim.y;
    for (let attempt = 0; attempt < 8; attempt++) {
        const spread = (Math.random() - 0.5) * Math.PI; // [-90°, +90°] around awayAngle
        const launchAngle = awayAngle + spread;
        const distance = 135 + Math.random() * 95;

        const candX = Math.max(80, Math.min(world.config.WORLD_W - 80, victim.x + Math.cos(launchAngle) * distance));
        const candY = Math.max(80, Math.min(world.config.WORLD_H - 80, victim.y + Math.sin(launchAngle) * distance * ISO_Y_SCALE));
        if (WorldGen.isWalkableAt(world, candX, candY)) {
            endX = candX;
            endY = candY;
            break;
        }
    }

    const flightMs = 750;
    const peakHeight = 75 + Math.random() * 35;

    victim.weaponName = null;
    victim.isAttacking = false;
    victim.swingProgress = 0;

    const drop = {
        dropId,
        ownerID: victim.id,
        victimID: victim.id,
        weaponName,
        startX: clashX,
        startY: clashY,
        endX,
        endY,
        peakHeight,
        flightMs,
        createdAt: now,
        landedAt: now + flightMs
    };

    server.droppedWeapons[dropId] = drop;
    io.emit('weaponDisarmed', drop);
}

function removeOwnedDrops(ownerID) {
    Object.keys(server.droppedWeapons).forEach(dropId => {
        if (server.droppedWeapons[dropId].ownerID == ownerID) {
            delete server.droppedWeapons[dropId];
            io.emit('weaponRemoved', dropId);
        }
    });
}

function updateBots() {
    const now = Date.now();
    const attacker = simulatedBots.bot_attacker;
    if (!attacker || attacker.isDead) return;

    // If the attacking bot was disarmed, walk over to retrieve its own dropped weapon
    if (!attacker.weaponName) {
        attacker.isAttacking = false;
        attacker.swingProgress = 0;
        const ownDrop = Object.values(server.droppedWeapons).find(d => d.ownerID === attacker.id);
        if (ownDrop) {
            const dx = ownDrop.endX - attacker.x;
            const dy = ownDrop.endY - attacker.y;
            const groundDist = Math.hypot(dx, dy / ISO_Y_SCALE);
            const screenAngle = Math.atan2(dy, dx);
            attacker.mouseDir = angleToCompass(screenAngle);
            attacker.aimAngle = Math.atan2(dy / ISO_Y_SCALE, dx);

            if (now >= ownDrop.landedAt && groundDist <= PICKUP_RADIUS) {
                delete server.droppedWeapons[ownDrop.dropId];
                attacker.weaponName = ownDrop.weaponName;
                attacker.action = 'stand';
                attacker.cycleStart = now;
                io.emit('weaponPickedUp', {
                    dropId: ownDrop.dropId,
                    pickerID: attacker.id,
                    weaponName: ownDrop.weaponName
                });
            } else if (groundDist > 4) {
                const step = 6; // pixels per 50ms tick
                const len = Math.hypot(dx, dy) || 1;
                attacker.x += (dx / len) * Math.min(step, len);
                attacker.y += (dy / len) * Math.min(step, len);
                attacker.action = 'run';
            } else {
                attacker.action = 'stand';
            }
        } else {
            attacker.action = 'stand';
        }
        return;
    }

    // Aim toward the nearest alive human player if one exists
    let nearest = null;
    let bestDist = Infinity;
    Object.keys(server.playerData).forEach(id => {
        const p = server.playerData[id];
        if (!p || p.isBot || p.isDead) return;
        const d = Math.hypot(p.x - attacker.x, (p.y - attacker.y) / ISO_Y_SCALE);
        if (d < bestDist) {
            bestDist = d;
            nearest = p;
        }
    });

    if (nearest && !attacker.isAttacking) {
        const dx = nearest.x - attacker.x;
        const dy = (nearest.y - attacker.y) / ISO_Y_SCALE;
        attacker.aimAngle = Math.atan2(dy, dx);
        const screenAngle = Math.atan2(nearest.y - attacker.y, nearest.x - attacker.x);
        attacker.mouseDir = angleToCompass(screenAngle);
    }

    const cycleLen = BOT_SWING_MS + BOT_COOLDOWN_MS;
    const phase = (now - attacker.cycleStart) % cycleLen;
    if (phase < BOT_SWING_MS) {
        if (!attacker.isAttacking) {
            attacker.swingAimAngle = attacker.aimAngle;
        }
        attacker.isAttacking = true;
        attacker.action = 'attack';
        attacker.swingProgress = phase / BOT_SWING_MS;
    } else {
        attacker.isAttacking = false;
        attacker.action = 'stand';
        attacker.swingProgress = 0;
    }
}

function damageBot(bot, amount) {
    if (bot.isDead) return;
    bot.health -= amount;
    if (bot.health <= 0) {
        bot.health = 0;
        bot.isDead = true;
        bot.isAttacking = false;
        bot.swingProgress = 0;
        bot.action = 'die';
        removeOwnedDrops(bot.id);
        setTimeout(() => {
            bot.health = 100;
            bot.bloodLevel = null;
            bot.isDead = false;
            bot.isAttacking = false;
            bot.swingProgress = 0;
            bot.weaponName = 'longsword';
            bot.action = 'stand';
            bot.x = bot.spawnX;
            bot.y = bot.spawnY;
            bot.cycleStart = Date.now();
        }, BOT_RESPAWN_MS);
    } else if (bot.health <= 25) {
        bot.bloodLevel = 'blood_25';
    } else if (bot.health <= 50) {
        bot.bloodLevel = 'blood_50';
    } else if (bot.health <= 75) {
        bot.bloodLevel = 'blood_75';
    }
}

//Connected!
io.on('connection',function(socket){

    //New player opened the game's homepage:
    socket.on('newplayer',function(){
        socket.player = {
            id: server.lastPlayderID++,
            x: world.spawn.x + randomInt(-55, 55),
            y: world.spawn.y + randomInt(-45, 45)
        };
        server.playerData[socket.player.id] = {x: socket.player.x, y: socket.player.y};
        socket.emit('worldInit', { seed: WORLD_SEED, poiStates: server.poiStates });
        socket.emit('startGame',socket.player);
        socket.emit('allplayers',getAllPlayers());
        socket.emit('allDroppedWeapons', Object.values(server.droppedWeapons));
        socket.broadcast.emit('newplayer',socket.player);
    });

    //Handle attacks:
    socket.on('attack',function(data){
        console.log('Player attacked! ', data)
    })

    socket.on('updatePlayer',function(data){
        if(server.playerData[data.id]){
            if (data.isDead && !server.playerData[data.id].isDead) {
                removeOwnedDrops(data.id);
            }
            server.playerData[data.id] = data;
        }
    });

    socket.on('bodyHit', function(data){
        let attacker = server.playerData[data.attackerID];
        let victim = server.playerData[data.victimID];
        if (!attacker || !victim) return;

        // Check victim's active RMB guard / timed parry
        if (isBlockedByGuard(victim, attacker.x, attacker.y)) {
            const rawDmg = attacker.weaponDamage || 10;
            if (victim.isParrying) {
                const burn = victim.stats?.clashBurn || 0;
                io.emit('attackParried', { defenderID: victim.id, attackerID: attacker.id, x: data.x, y: data.y, isMonster: false, burnDamage: burn });
                // High disarm chance on Timed Parry (mitigated by attacker's Disarm Resist)
                const atkResist = attacker.stats?.disarmResist || 0;
                if (Math.random() < 0.78 * (1 - atkResist)) {
                    disarmEntity(attacker, victim, data.x, data.y + 22);
                }
                // Ember Rune burn on parry
                if (burn > 0) {
                    if (attacker.isBot) damageBot(attacker, burn);
                    io.emit('bodyHit', attacker.id, burn, attacker.x, attacker.y - 22, false);
                }
            } else {
                io.emit('attackBlocked', { defenderID: victim.id, attackerID: attacker.id, x: data.x, y: data.y, poiseDamage: Math.round(rawDmg * 1.9) });
            }
            return;
        }

        const isDeadly = Math.random() < DEADLY_HIT_CHANCE;
        let rawDmg = attacker.weaponDamage || 10;
        let damage = isDeadly ? 9999 : mitigateDamage(rawDmg, victim.stats?.defense || 0);
        if (victim.isBot) {
            damageBot(victim, damage);
        }
        io.emit('bodyHit', victim.id, damage, data.x, data.y, isDeadly);
    });

    socket.on('weaponClash', function(data){
        const now = Date.now();
        const pairKey = [String(data.p1ID), String(data.p2ID)].sort().join(':');
        if (recentClashes[pairKey] && now - recentClashes[pairKey] < CLASH_DEDUP_MS) {
            return;
        }
        recentClashes[pairKey] = now;

        io.emit('weaponClash', data);

        // Chance to disarm one (or both) players on weapon-on-weapon clash (respecting Disarm Resist)
        const p1 = server.playerData[data.p1ID];
        const p2 = server.playerData[data.p2ID];
        if (!p1 || !p2) return;

        const r1 = p1.stats?.disarmResist || 0;
        const r2 = p2.stats?.disarmResist || 0;
        const roll = Math.random();
        if (roll < DOUBLE_DISARM_CHANCE) {
            if (Math.random() < (1 - r1)) disarmEntity(p1, p2, data.x, data.y + 22);
            if (Math.random() < (1 - r2)) disarmEntity(p2, p1, data.x, data.y + 22);
        } else if (roll < DISARM_CHANCE) {
            if (Math.random() < 0.5) {
                if (Math.random() < (1 - r1)) disarmEntity(p1, p2, data.x, data.y + 22);
            } else {
                if (Math.random() < (1 - r2)) disarmEntity(p2, p1, data.x, data.y + 22);
            }
        }

        // Ember Rune burn procs on weapon clash
        if (p1.stats?.clashBurn > 0) {
            if (p2.isBot) damageBot(p2, p1.stats.clashBurn);
            io.emit('bodyHit', p2.id, p1.stats.clashBurn, p2.x, p2.y - 22, false);
        }
        if (p2.stats?.clashBurn > 0) {
            if (p1.isBot) damageBot(p1, p2.stats.clashBurn);
            io.emit('bodyHit', p1.id, p2.stats.clashBurn, p1.x, p1.y - 22, false);
        }
    });

    socket.on('pickupWeapon', function(data){
        if (!socket.player || !data || !data.dropId) return;
        const drop = server.droppedWeapons[data.dropId];
        const player = server.playerData[socket.player.id];
        if (!drop || !player || player.isDead || player.weaponName) return;

        // Prevent weapon stealing: only the original owner may pick it up
        if (drop.ownerID != socket.player.id) return;
        if (Date.now() < drop.landedAt) return;

        const dist = Math.hypot(player.x - drop.endX, (player.y - drop.endY) / ISO_Y_SCALE);
        if (dist > PICKUP_RADIUS) return;

        delete server.droppedWeapons[data.dropId];
        player.weaponName = drop.weaponName;
        io.emit('weaponPickedUp', {
            dropId: drop.dropId,
            pickerID: socket.player.id,
            weaponName: drop.weaponName
        });
    });

    socket.on('monsterHit', function(data){
        if (!socket.player || !data || !data.monsterId) return;
        const attacker = server.playerData[socket.player.id];
        const mob = server.monsters[data.monsterId];
        if (!attacker || attacker.isDead || !mob || mob.isDead) return;

        const isDeadly = Math.random() < DEADLY_HIT_CHANCE;
        const dmg = isDeadly ? mob.health : (attacker.weaponDamage || 12);
        mob.health = Math.max(0, mob.health - dmg);
        mob.provokedBy = socket.player.id;
        if (mob.health > 0) {
            mob.hitUntil = Date.now() + 145;
        }

        io.emit('monsterDamaged', { monsterId: mob.id, damage: dmg, health: mob.health, x: data.x, y: data.y, isDeadly });

        if (mob.health <= 0) {
            mob.isDead = true;
            mob.action = 'die';
            mob.provokedBy = null;
            mob.respawnsAt = Date.now() + 25000;

            // Bosses always drop 2 Tier-3 items; normal mobs have 65% drop chance
            if (mob.isBoss) {
                const items = [...WorldGen.rollLoot(3, 'chest'), ...WorldGen.rollLoot(3, 'monster')];
                socket.emit('lootReceived', { poiTitle: mob.name, items });
            } else if (Math.random() < 0.65) {
                const items = WorldGen.rollLoot(mob.tier, 'monster');
                socket.emit('lootReceived', { poiTitle: mob.name, items });
            }
        }
    });

    socket.on('interactPOI', function(data){
        if (!socket.player || !data || !data.poiId) return;
        const player = server.playerData[socket.player.id];
        if (!player || player.isDead) return;

        const poi = world.pois.find(p => p.id === data.poiId);
        if (!poi) return;

        const dist = Math.hypot(player.x - poi.x, (player.y - poi.y) / ISO_Y_SCALE);
        if (dist > 85) return;

        if (poi.type === 'chest' || poi.type === 'corpse') {
            const st = server.poiStates[poi.id];
            if (!st || st.opened) return;

            st.opened = true;
            st.respawnsAt = Date.now() + (poi.type === 'chest' ? 90000 : 60000);
            const items = WorldGen.rollLoot(poi.tier, poi.type);

            io.emit('poiUpdated', { poiId: poi.id, state: st });
            socket.emit('lootReceived', { poiId: poi.id, poiTitle: poi.title, items });
        }
    });

    socket.on('disconnect', function(){
        if (socket.player){
            removeOwnedDrops(socket.player.id);
            io.emit('removePlayer',socket.player.id);
            delete server.playerData[socket.player.id]
        }
    });
});

//Sends all player info for all connected players (including simulated bots):
function getAllPlayers(){
    var players = [];
    Object.keys(simulatedBots).forEach(function(id){
        var bot = simulatedBots[id];
        players.push({ id: bot.id, x: bot.x, y: bot.y, label: bot.label });
    });
    Object.keys(io.sockets.connected).forEach(function(socketID){
        var player = io.sockets.connected[socketID].player;
        if(player) players.push(player);
    });
    return players;
}

function randomInt (low, high) {
    return Math.floor(Math.random() * (high - low) + low);
}

// Update bots, POI respawns, and broadcast player states at 20 ticks per second
setInterval(() => {
    const now = Date.now();
    Object.keys(server.poiStates).forEach(poiId => {
        const st = server.poiStates[poiId];
        if (st.opened && st.respawnsAt > 0 && now >= st.respawnsAt) {
            st.opened = false;
            st.respawnsAt = 0;
            io.emit('poiUpdated', { poiId, state: st });
        }
    });
    updateBots();
    updateMonstersAndProjectiles();
    io.emit('updatePlayers', server.playerData);
    io.emit('updateMonsters', { monsters: getMonsterSnapshots(), projectiles: server.projectiles });
}, 1000 / 20);
