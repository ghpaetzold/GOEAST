const CWALK = 0x0001;
const WALK_COLLIDER_RADIUS = 15;

const ISO_Y_SCALE = 0.55;

const WEAPON_CONFIGS = {
    // Blades
    dagger:          { reach: 32, arcDeg: 60,  duration: 170, damage: 8,  knockback: 4,  swingTimeScale: 1.35, category: 'blade' },
    shortsword:      { reach: 42, arcDeg: 80,  duration: 220, damage: 11, knockback: 6,  swingTimeScale: 1.15, category: 'blade' },
    longsword:       { reach: 52, arcDeg: 95,  duration: 270, damage: 14, knockback: 9,  swingTimeScale: 1.0,  category: 'blade' },
    greatsword:      { reach: 66, arcDeg: 125, duration: 360, damage: 20, knockback: 13, swingTimeScale: 0.78, category: 'blade' },
    zweihander:      { reach: 74, arcDeg: 135, duration: 410, damage: 24, knockback: 16, swingTimeScale: 0.68, category: 'blade' },
    // Axes
    hand_axe:        { reach: 40, arcDeg: 85,  duration: 220, damage: 12, knockback: 8,  swingTimeScale: 1.15, category: 'axe' },
    battle_axe:      { reach: 56, arcDeg: 115, duration: 330, damage: 19, knockback: 13, swingTimeScale: 0.85, category: 'axe' },
    infantry_axe:    { reach: 68, arcDeg: 110, duration: 370, damage: 22, knockback: 15, swingTimeScale: 0.75, category: 'axe' },
    // Blunt / Hammers
    club:            { reach: 40, arcDeg: 80,  duration: 240, damage: 10, knockback: 9,  swingTimeScale: 1.08, category: 'blunt' },
    reinforced_club: { reach: 44, arcDeg: 85,  duration: 260, damage: 13, knockback: 11, swingTimeScale: 1.0,  category: 'blunt' },
    mace:            { reach: 48, arcDeg: 90,  duration: 290, damage: 16, knockback: 13, swingTimeScale: 0.92, category: 'blunt' },
    smith_hammer:    { reach: 44, arcDeg: 85,  duration: 280, damage: 15, knockback: 13, swingTimeScale: 0.95, category: 'blunt' },
    war_hammer:      { reach: 60, arcDeg: 110, duration: 360, damage: 21, knockback: 17, swingTimeScale: 0.78, category: 'blunt' },
    maul:            { reach: 68, arcDeg: 125, duration: 420, damage: 26, knockback: 20, swingTimeScale: 0.66, category: 'blunt' }
};

const SHIELD_CONFIGS = {
    buckler:      { blockArcDeg: 100, poiseCostMult: 0.78, defense: 3,  parryBonusMs: 70 },
    iron_buckler: { blockArcDeg: 112, poiseCostMult: 0.70, defense: 5,  parryBonusMs: 85 },
    shield:       { blockArcDeg: 128, poiseCostMult: 0.60, defense: 8,  parryBonusMs: 45 },
    kite_shield:  { blockArcDeg: 148, poiseCostMult: 0.48, defense: 11, parryBonusMs: 25 }
};

const EQUIP_LAYER_ORDER = ['shoes', 'legs', 'chest', 'hands', 'helmet'];

const EMPTY_EQUIP_SPRITES = {
    shoes:  null,
    legs:   null,
    chest:  null,
    hands:  null,
    helmet: null
};

class Player{
    constructor(scene, id, physics, x, y, texture, weapon, equipSprites = null, shield = null) {
        this.scene = scene;
        this.physics = physics;

        // Connection data
        this.id = id;

        // Character & combat properties
        this.textureName = texture;
        this.weaponName = weapon;
        this.shieldName = shield || null;
        this.weaponConfig = WEAPON_CONFIGS[weapon] || WEAPON_CONFIGS.longsword;
        this.shieldConfig = this.shieldName ? (SHIELD_CONFIGS[this.shieldName] || null) : null;
        this.baseSpeed = 4;
        this.speed = this.baseSpeed;
        this.maxHealth = 100;
        this.health = 100;
        this.maxPoise = 100;
        this.poise = 100;
        this.weaponDamage = this.weaponConfig.damage;
        this.hurtboxRadius = 20; // Ground-plane radius (projects to 2:1 iso ellipse)

        // Computed equipment + bracelet rune stats
        this.stats = {
            defense: 0,
            maxHealthBonus: 0,
            moveSpeedBonus: 0,
            swingSpeedBonus: 0,
            disarmResist: 0,
            knockbackBonus: 0,
            clashBurn: 0,
            activeRunes: []
        };

        this.lastDir = 'S';
        this.mouseDir = 'S';
        this.aimAngle = Math.PI / 2; // Continuous ground-plane aim angle (radians)
        this.buttonDir = 'S';
        this.action = 'stand';

        this.isDead = false;
        this.isAttacking = false;
        this.isDefending = false;
        this.defendStartTime = 0;
        this.parryWindowMs = 200;
        this.guardBrokenUntil = 0;
        this.hitLanded = false;
        this.clashHandled = false;
        this.knockbackUntil = 0;
        this.hitUntil = 0;
        this.hitFlashUntil = 0;
        this._x = x;
        this._y = y;

        // Active swing state (ground-plane angles in radians)
        this.swingStartTime = 0;
        this.swingProgress = 0;
        this.swingAimAngle = this.aimAngle;
        this.currentBladeAngle = this.aimAngle;

        // Single Matter.js body per player: ground walking collider
        this.walkingCollider = this.physics.add.image(x, y, 'follower', {
            isSensor: false,
            label: 'player_walker',
            fixedRotation: true,
            collisionFilter: { category: CWALK, mask: CWALK, group: CWALK }
        });
        this.walkingCollider.setScale(1);
        this.walkingCollider.setAlpha(0.0);
        this.walkingCollider.setCircle(WALK_COLLIDER_RADIUS);
        this.walkingCollider.parentPlayer = this;
        this.walkingCollider.offX = 0;
        this.walkingCollider.offY = 0;

        // Seamless base body sprite (permanent master animation driver, 34-col grid)
        this.body = scene.add.sprite(x, y - 30, 'base_body', 6 * 34);
        this.body.setScale(1);
        this.body.offX = 0;
        this.body.offY = -30;
        this.body.anims.play('base_bodystandS', true);

        // Modular 5-layer equipment overlays (shoes -> legs -> chest -> hands -> helmet)
        // Empty slots stay hidden so the seamless base_body shows through with zero joint seams.
        this.equipSprites = { ...EMPTY_EQUIP_SPRITES, ...(equipSprites || {}) };
        this.partSprites = {};
        EQUIP_LAYER_ORDER.forEach(slot => {
            const key = this.equipSprites[slot];
            const sprite = scene.add.sprite(x, y - 30, key || 'base_body', 6 * 34);
            sprite.setScale(1);
            sprite.setVisible(!!key);
            sprite.offX = 0;
            sprite.offY = -30;
            this.partSprites[slot] = sprite;
        });

        // Weapon sprite (visual only, layered above armor, locked to master frame)
        this.weapon = scene.add.sprite(x, y - 30, this.weaponName || 'longsword', 6 * 34);
        this.weapon.setScale(1);
        this.weapon.setVisible(!!this.weaponName);
        this.weapon.offX = 0;
        this.weapon.offY = -30;

        // Off-hand shield sprite (visual only, locked to master frame)
        this.shield = scene.add.sprite(x, y - 30, this.shieldName || 'buckler', 6 * 34);
        this.shield.setScale(1);
        this.shield.setVisible(!!this.shieldName);
        this.shield.offX = 0;
        this.shield.offY = -30;

        // Sheet overlay effects (e.g. progressive blood)
        this.sheetEffects = { blood: {} };
        this.bloodLevel = null;
        this.nameTag = null;

        this.syncLayerFrames();
        this.updateDepth();

        // Sync all layers the exact instant base_body's animation frame changes (before render!)
        this.body.on('animationstart', this.syncLayerFrames, this);
        this.body.on('animationupdate', this.syncLayerFrames, this);
        this.body.on('animationcomplete', this.controlEndofAnimation, this);
    }

    // Lock all equipment overlays, weapon, and blood layers to base_body's exact frame (0..255)
    syncLayerFrames() {
        const frameIdx = this.body.frame ? Number(this.body.frame.name) : 0;
        if (Number.isNaN(frameIdx)) return;

        EQUIP_LAYER_ORDER.forEach(slot => {
            const sprite = this.partSprites[slot];
            const key = this.equipSprites[slot];
            if (!key) {
                if (sprite.visible) sprite.setVisible(false);
                return;
            }
            if (!sprite.visible) sprite.setVisible(true);
            if (sprite.texture.key !== key) {
                sprite.setTexture(key, frameIdx);
            } else if (Number(sprite.frame.name) !== frameIdx) {
                sprite.setFrame(frameIdx);
            }
        });

        if (this.weaponName && this.weapon.visible) {
            if (this.weapon.texture.key !== this.weaponName) {
                this.weapon.setTexture(this.weaponName, frameIdx);
            } else if (Number(this.weapon.frame.name) !== frameIdx) {
                this.weapon.setFrame(frameIdx);
            }
        }

        if (this.shieldName && this.shield.visible) {
            if (this.shield.texture.key !== this.shieldName) {
                this.shield.setTexture(this.shieldName, frameIdx);
            } else if (Number(this.shield.frame.name) !== frameIdx) {
                this.shield.setFrame(frameIdx);
            }
        }

        // Map 34-col master frame index to 32-col blood overlay sheet
        const row = Math.floor(frameIdx / 34);
        const col = frameIdx % 34;
        const bloodFrameIdx = row * 32 + Math.min(col, 31);
        Object.keys(this.sheetEffects).forEach(element => {
            const effect = this.sheetEffects[element];
            if (effect.sprite && Number(effect.sprite.frame.name) !== bloodFrameIdx) {
                effect.sprite.setFrame(bloodFrameIdx);
            }
        });
    }

    triggerHitFlinch(durationMs = 150) {
        if (this.isDead) return;

        // Crisp brief red-white impact flash across body + visible armor
        this.body.setTint(0xff9999);
        EQUIP_LAYER_ORDER.forEach(slot => {
            if (this.partSprites[slot]?.visible) {
                this.partSprites[slot].setTint(0xff9999);
            }
        });
        this.scene.time.delayedCall(75, () => {
            this.body?.clearTint();
            EQUIP_LAYER_ORDER.forEach(slot => this.partSprites[slot]?.clearTint());
        });

        // Play Flare's 2-frame [hit] flinch animation (without interrupting an active sword swing)
        if (!this.isAttacking) {
            this.hitUntil = this.scene.time.now + durationMs;
            this.action = 'hit';
            this.playAllLayers('hit', this.mouseDir, false);
        }
    }

    playAllLayers(action, dir, reverse = false) {
        const animKey = 'base_body' + action + dir;
        if (this.scene.anims.exists(animKey)) {
            const baseScale = (action === 'attack' && this.weaponConfig?.swingTimeScale)
                ? this.weaponConfig.swingTimeScale
                : 1;
            const bonusScale = action === 'attack' ? (1 + (this.stats?.swingSpeedBonus || 0)) : 1;
            this.body.anims.timeScale = baseScale * bonusScale;
            if (reverse) {
                this.body.playReverse(animKey, true);
            } else {
                this.body.play(animKey, true);
            }
        }
        this.syncLayerFrames();
    }

    equipShield(shieldName) {
        this.shieldName = shieldName || null;
        this.shieldConfig = this.shieldName ? (SHIELD_CONFIGS[this.shieldName] || null) : null;
        this.shield.setVisible(!!this.shieldName);
        this.syncLayerFrames();
    }

    applyStats(stats) {
        if (!stats) return;
        const prevMax = this.maxHealth;
        this.stats = { ...this.stats, ...stats };
        this.maxHealth = 100 + (this.stats.maxHealthBonus || 0);
        if (this.maxHealth > prevMax) {
            this.health += (this.maxHealth - prevMax);
        }
        this.health = Math.min(this.health, this.maxHealth);
        this.speed = this.baseSpeed * (1 + (this.stats.moveSpeedBonus || 0));
    }

    startDefend(now) {
        if (this.isDead || this.isAttacking) return false;
        if (now < this.guardBrokenUntil || this.poise < 15) return false;
        if (!this.weaponName && !this.shieldName) return false;
        if (!this.isDefending) {
            this.isDefending = true;
            this.defendStartTime = now;
            this.action = 'defend';
            this.playAllLayers('defend', this.mouseDir, false);
        }
        return true;
    }

    stopDefend() {
        this.isDefending = false;
    }

    isInParryWindow(now) {
        if (!this.isDefending) return false;
        const bonus = this.shieldConfig ? this.shieldConfig.parryBonusMs : 0;
        return (now - this.defendStartTime) <= (this.parryWindowMs + bonus);
    }

    getGuardArcDeg() {
        return this.shieldConfig ? this.shieldConfig.blockArcDeg : 88;
    }

    drainPoise(amount, now) {
        const mult = this.shieldConfig ? this.shieldConfig.poiseCostMult : 1.0;
        this.poise = Math.max(0, this.poise - amount * mult);
        if (this.poise <= 0) {
            this.isDefending = false;
            this.guardBrokenUntil = now + 950;
            this.triggerHitFlinch(300);
            return true; // guard broken!
        }
        return false;
    }

    regeneratePoise(dtMs, now) {
        if (this.isDead || now < this.guardBrokenUntil) return;
        const rate = this.isDefending ? 4 : 28; // per second
        this.poise = Math.min(this.maxPoise, this.poise + (rate * dtMs) / 1000);
    }

    setEquipmentSprites(newMap) {
        if (!newMap) return;
        let anyChanged = false;

        EQUIP_LAYER_ORDER.forEach(slot => {
            const desired = newMap[slot] || null;
            if (this.equipSprites[slot] !== desired) {
                this.equipSprites[slot] = desired;
                anyChanged = true;
            }
        });

        if (anyChanged) {
            this.syncLayerFrames();
        }
    }

    setLabel(text) {
        if (this.nameTag) {
            this.nameTag.setText(text);
            return;
        }
        this.nameTag = this.scene.add.text(this.getX(), this.getY() - 82, text, {
            fontSize: '13px',
            fontFamily: 'monospace',
            color: '#ffffff',
            backgroundColor: '#00000088',
            padding: { x: 4, y: 2 }
        }).setOrigin(0.5, 0.5).setDepth(10001);
    }

    disarm() {
        this.weaponName = null;
        this.isAttacking = false;
        this.hitLanded = false;
        this.clashHandled = false;
        this.swingProgress = 0;
        this.weapon.setVisible(false);
    }

    equipWeapon(weaponName) {
        if (!weaponName) {
            this.disarm();
            return;
        }
        this.weaponName = weaponName;
        this.weaponConfig = WEAPON_CONFIGS[weaponName] || WEAPON_CONFIGS.longsword;
        this.weaponDamage = this.weaponConfig.damage;
        this.weapon.setVisible(true);
        this.syncLayerFrames();
    }

    respawn(x, y, isStatic = false) {
        this.isDead = false;
        this.isAttacking = false;
        this.isDefending = false;
        this.guardBrokenUntil = 0;
        this.hitLanded = false;
        this.clashHandled = false;
        this.knockbackUntil = 0;
        this.health = this.maxHealth;
        this.poise = this.maxPoise;
        this.action = 'stand';
        this.setBloodOverlay(null);
        if (!this.weaponName) {
            this.equipWeapon('longsword');
        }

        if (this.walkingCollider && this.walkingCollider.body) {
            this.walkingCollider.setSensor(false);
            this.walkingCollider.setStatic(isStatic);
            this.walkingCollider.setVelocity(0, 0);
        }

        this.setXY(x, y);
        this.playAllLayers('stand', this.mouseDir, false);
    }

    startSwing(now, aimAngle) {
        this.isAttacking = true;
        this.hitLanded = false;
        this.clashHandled = false;
        this.action = 'attack';
        this.swingStartTime = now;
        this.swingProgress = 0;
        this.swingAimAngle = aimAngle;
        const halfArc = Phaser.Math.DegToRad(this.weaponConfig.arcDeg) / 2;
        this.currentBladeAngle = aimAngle - halfArc;
    }

    updateSwing(now) {
        if (!this.isAttacking) {
            this.swingProgress = 0;
            return;
        }
        const elapsed = now - this.swingStartTime;
        const effDuration = this.weaponConfig.duration / (1 + (this.stats?.swingSpeedBonus || 0));
        const t = Phaser.Math.Clamp(elapsed / effDuration, 0, 1);
        this.swingProgress = t;
        const halfArc = Phaser.Math.DegToRad(this.weaponConfig.arcDeg) / 2;
        this.currentBladeAngle = (this.swingAimAngle - halfArc) + t * (halfArc * 2);
    }

    // Returns the active blade as a 2D line segment in ground-plane world coordinates
    getBladeSegment() {
        const gx = this.getX();
        const gy = this.getY() / ISO_Y_SCALE;
        const reach = this.weaponConfig.reach;
        return {
            x1: gx,
            y1: gy,
            x2: gx + Math.cos(this.currentBladeAngle) * reach,
            y2: gy + Math.sin(this.currentBladeAngle) * reach
        };
    }

    getGroundPosition() {
        return {
            x: this.getX(),
            y: this.getY() / ISO_Y_SCALE
        };
    }

    applyKnockback(vx, vy, durationMs = 160) {
        if (this.isDead) return;
        this.knockbackUntil = this.scene.time.now + durationMs;
        this.setVelocity(vx, vy);
    }

    isKnockedBack(now) {
        return now < this.knockbackUntil;
    }

    updateDepth() {
        // Dead bodies stay flat on the ground underneath all living entities;
        // alive entities sort by ground-plane Y so Southern characters render in front of Northern ones.
        const base = this.isDead ? 14 : (100 + this.getY());
        this.body.setDepth(base);
        EQUIP_LAYER_ORDER.forEach((slot, idx) => {
            this.partSprites[slot]?.setDepth(base + (idx + 1) * 0.1);
        });
        this.weapon?.setDepth(base + 0.65);
        this.shield?.setDepth(base + 0.68);
        Object.keys(this.sheetEffects).forEach(element => {
            this.sheetEffects[element]?.sprite?.setDepth(base + 0.75);
        });
    }

    setBloodOverlay(level) {
        // Legacy static blood overlay sheets replaced by dynamic silhouette staining, drips & ground trails
        this.bloodLevel = level || null;
    }

    damage(amount) {
        if (this.isDead) return;
        this.health -= amount;
        this.hitFlashUntil = this.scene ? this.scene.time.now + 120 : 0;
        if (this.health <= 0) {
            this.die();
            return;
        }
        this.triggerHitFlinch();
    }

    // 4-Stage diegetic injury visuals:
    // Stage 1 Healthy (70-100%) | Stage 2 Wounded (40-69%) | Stage 3 Critical (18-39%) | Stage 4 Dying (1-17%)
    updateInjuryVisuals(time) {
        const layers = [this.body, ...EQUIP_LAYER_ORDER.map(s => this.partSprites[s])];
        if (this.isDead) {
            layers.forEach(sp => {
                if (!sp) return;
                sp.clearTint();
                sp.setScale(1, 1);
                sp.setRotation(0);
            });
            return;
        }

        const hpRatio = Phaser.Math.Clamp(this.health / Math.max(1, this.maxHealth), 0, 1);

        // 1. Hit flash or 4-stage silhouette crimson staining
        if (time < this.hitFlashUntil) {
            layers.forEach(sp => sp?.setTint(0xff6b6b));
        } else if (hpRatio < 0.70) {
            const severity = Phaser.Math.Clamp((0.70 - hpRatio) / 0.70, 0, 1);
            const dyingBoost = hpRatio < 0.18 ? 0.16 : 0;
            const total = Math.min(1, severity + dyingBoost);
            const r = Math.round(255 - total * 48);
            const gb = Math.round(255 - total * 165);
            const tint = (r << 16) | (gb << 8) | gb;
            layers.forEach(sp => sp?.setTint(tint));
        } else {
            layers.forEach(sp => sp?.clearTint());
        }

        // 2. Stage 3 Critical: heavy breathing | Stage 4 Dying: ragged faster breathing + organic wounded sway/tremor
        if (hpRatio < 0.18) {
            const dyingInt = (0.18 - hpRatio) / 0.18;
            const breath = 1 + (0.030 + dyingInt * 0.018) * (0.5 + 0.5 * Math.sin(time * 0.0125));
            const sway = Math.sin(time * 0.0052) * (0.042 + dyingInt * 0.022) + Math.sin(time * 0.031) * 0.010;
            layers.forEach(sp => {
                if (!sp) return;
                sp.setScale(1, breath);
                sp.setRotation(sway);
            });
        } else if (hpRatio < 0.40) {
            const critInt = (0.40 - hpRatio) / 0.22;
            const breath = 1 + (0.016 + critInt * 0.014) * (0.5 + 0.5 * Math.sin(time * 0.0085));
            layers.forEach(sp => {
                if (!sp) return;
                sp.setScale(1, breath);
                sp.setRotation(0);
            });
        } else {
            layers.forEach(sp => {
                if (!sp) return;
                sp.setScale(1, 1);
                sp.setRotation(0);
            });
        }
    }

    die() {
        this.isDead = true;
        this.isAttacking = false;
        this.isDefending = false;
        this.action = 'die';
        this.setVelocity(0, 0);
        if (this.walkingCollider && this.walkingCollider.body) {
            this.walkingCollider.setSensor(true);
            this.walkingCollider.setStatic(true);
        }
        this.playAllLayers('die', this.mouseDir, false);
        this.updateDepth();
    }

    update() {
        this.setXY(this.getX(), this.getY());
        this.syncLayerFrames();
    }

    // Serializable network snapshot (no Phaser Sprite references)
    getData() {
        return {
            id: this.id,
            x: this.getX(),
            y: this.getY(),
            lastDir: this.lastDir,
            mouseDir: this.mouseDir,
            aimAngle: this.aimAngle,
            swingAimAngle: this.swingAimAngle,
            swingProgress: this.swingProgress,
            buttonDir: this.buttonDir,
            action: this.action,
            isAttacking: this.isAttacking,
            isDefending: this.isDefending,
            isParrying: this.isInParryWindow(this.scene.time.now),
            guardArcDeg: this.getGuardArcDeg(),
            textureName: this.textureName,
            weaponName: this.weaponName,
            shieldName: this.shieldName,
            equipSprites: { ...this.equipSprites },
            stats: { ...this.stats },
            health: this.health,
            maxHealth: this.maxHealth,
            bloodLevel: this.bloodLevel,
            health: this.health,
            maxHealth: this.maxHealth,
            weaponDamage: this.weaponDamage,
            isDead: this.isDead
        };
    }

    setVelocity(x, y) {
        if (this.walkingCollider && this.walkingCollider.body) {
            this.walkingCollider.setVelocity(x, y);
        }
    }

    setXY(x, y) {
        this._x = x;
        this._y = y;
        if (this.walkingCollider && this.walkingCollider.body) {
            this.walkingCollider.x = x;
            this.walkingCollider.y = y;
        }

        this.body.x = x + this.body.offX;
        this.body.y = y + this.body.offY;

        EQUIP_LAYER_ORDER.forEach(slot => {
            const sprite = this.partSprites[slot];
            sprite.x = x + sprite.offX;
            sprite.y = y + sprite.offY;
        });

        this.weapon.x = x + this.weapon.offX;
        this.weapon.y = y + this.weapon.offY;
        this.shield.x = x + this.shield.offX;
        this.shield.y = y + this.shield.offY;

        Object.keys(this.sheetEffects).forEach(element => {
            const effect = this.sheetEffects[element];
            effect.sprite?.setX(x + effect.sprite.offX);
            effect.sprite?.setY(y + effect.sprite.offY);
        });

        if (this.nameTag) {
            this.nameTag.setPosition(x, y - 82);
        }

        this.updateDepth();
    }

    getXY() {
        return [this.getX(), this.getY()];
    }

    getX() {
        if (this.walkingCollider && this.walkingCollider.body) {
            this._x = this.walkingCollider.x;
        }
        return this._x;
    }

    getY() {
        if (this.walkingCollider && this.walkingCollider.body) {
            this._y = this.walkingCollider.y;
        }
        return this._y;
    }

    destroyElements() {
        this.destroyColliders();
        this.body.destroy();
        EQUIP_LAYER_ORDER.forEach(slot => {
            this.partSprites[slot]?.destroy();
        });
        this.weapon.destroy();
        this.shield?.destroy();
        this.nameTag?.destroy();
        Object.keys(this.sheetEffects).forEach(element => {
            const effect = this.sheetEffects[element];
            effect.sprite?.destroy();
            delete this.sheetEffects[element];
        });
    }

    destroyColliders() {
        if (this.walkingCollider && this.walkingCollider.body) {
            this.physics.world.remove(this.walkingCollider.body);
            this.walkingCollider.destroy();
        }
    }

    controlEndofAnimation() {
        const animKey = this.body.anims.currentAnim?.key || '';
        if (animKey.includes('attack')) {
            this.isAttacking = false;
            this.hitLanded = false;
            this.clashHandled = false;
            this.swingProgress = 0;
        }
    }
}
