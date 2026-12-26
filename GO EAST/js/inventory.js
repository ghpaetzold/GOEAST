const EQUIP_SLOT_DEFS = {
    helmet:   { label: 'Helmet',      accepts: 'helmet' },
    chest:    { label: 'Chest Piece', accepts: 'chest' },
    legs:     { label: 'Legs Piece',  accepts: 'legs' },
    hands:    { label: 'Hands Piece', accepts: 'hands' },
    shoes:    { label: 'Shoes',       accepts: 'shoes' },
    weapon:   { label: 'Weapon',      accepts: 'weapon' },
    shield:   { label: 'Off-Hand',    accepts: 'shield' },
    earring1: { label: 'Earring L',   accepts: 'earring' },
    earring2: { label: 'Earring R',   accepts: 'earring' },
    necklace: { label: 'Necklace',    accepts: 'necklace' },
    bracelet: { label: 'Bracelet',    accepts: 'bracelet' },
    rune1:    { label: 'R1',          accepts: 'rune', isRune: true },
    rune2:    { label: 'R2',          accepts: 'rune', isRune: true },
    rune3:    { label: 'R3',          accepts: 'rune', isRune: true },
    rune4:    { label: 'R4',          accepts: 'rune', isRune: true },
    rune5:    { label: 'R5',          accepts: 'rune', isRune: true },
    rune6:    { label: 'R6',          accepts: 'rune', isRune: true }
};

const BAG_SIZE = 36;

class InventoryUI {
    constructor() {
        this.isOpen = false;
        this.dragSource = null;

        this.equipped = {};
        Object.keys(EQUIP_SLOT_DEFS).forEach(key => {
            this.equipped[key] = null;
        });

        this.bag = new Array(BAG_SIZE).fill(null);
        this._lastSyncedWeapon = 'longsword';
        this._lastSyncedShield = null;

        // Default equipped weapon
        this.equipped.weapon = { id: 'wp_longsword', name: 'Longsword', type: 'weapon', rarity: 'uncommon', icon: '⚔️', iconCoords: [2, 12], weaponKey: 'longsword', desc: '14 Dmg · Balanced blade' };

        // All 13 other melee weapons (Blades, Axes, Blunt/Hammers) ready in bag for testing
        this.bag[0]  = { id: 'wp_dagger',     name: 'Dagger',          type: 'weapon', rarity: 'common',   icon: '🗡️', iconCoords: [0, 12], weaponKey: 'dagger',          desc: '8 Dmg · Very fast, short reach' };
        this.bag[1]  = { id: 'wp_short',      name: 'Shortsword',      type: 'weapon', rarity: 'common',   icon: '🗡️', iconCoords: [1, 12], weaponKey: 'shortsword',      desc: '11 Dmg · Quick blade' };
        this.bag[2]  = { id: 'wp_great',      name: 'Greatsword',      type: 'weapon', rarity: 'rare',     icon: '⚔️', iconCoords: [3, 12], weaponKey: 'greatsword',      desc: '20 Dmg · Wide heavy sweep' };
        this.bag[3]  = { id: 'wp_zwei',       name: 'Zweihander',      type: 'weapon', rarity: 'epic',     icon: '⚔️', iconCoords: [4, 12], weaponKey: 'zweihander',      desc: '24 Dmg · Massive reach & cleave' };
        this.bag[4]  = { id: 'wp_handaxe',    name: 'Hand Axe',        type: 'weapon', rarity: 'common',   icon: '🪓', iconCoords: [5, 14], weaponKey: 'hand_axe',        desc: '12 Dmg · Fast chopping axe' };
        this.bag[5]  = { id: 'wp_battleaxe',  name: 'Battle Axe',      type: 'weapon', rarity: 'rare',     icon: '🪓', iconCoords: [7, 14], weaponKey: 'battle_axe',      desc: '19 Dmg · Heavy wide cleave' };
        this.bag[6]  = { id: 'wp_infaxe',     name: 'Infantry Axe',    type: 'weapon', rarity: 'epic',     icon: '🪓', iconCoords: [6, 14], weaponKey: 'infantry_axe',    desc: '22 Dmg · Long reach poleaxe' };
        this.bag[7]  = { id: 'wp_club',       name: 'Club',            type: 'weapon', rarity: 'common',   icon: '🏏', iconCoords: [5, 13], weaponKey: 'club',            desc: '10 Dmg · Simple blunt club' };
        this.bag[8]  = { id: 'wp_rclub',      name: 'Reinforced Club', type: 'weapon', rarity: 'uncommon', icon: '🏏', iconCoords: [6, 13], weaponKey: 'reinforced_club', desc: '13 Dmg · Studded heavy club' };
        this.bag[9]  = { id: 'wp_mace',       name: 'Flanged Mace',    type: 'weapon', rarity: 'uncommon', icon: '🔨', iconCoords: [7, 13], weaponKey: 'mace',            desc: '16 Dmg · High knockback mace' };
        this.bag[10] = { id: 'wp_smith',      name: 'Smith Hammer',    type: 'weapon', rarity: 'uncommon', icon: '🔨', iconCoords: [5, 12], weaponKey: 'smith_hammer',    desc: '15 Dmg · Compact iron hammer' };
        this.bag[11] = { id: 'wp_warham',     name: 'War Hammer',      type: 'weapon', rarity: 'rare',     icon: '🔨', iconCoords: [6, 12], weaponKey: 'war_hammer',      desc: '21 Dmg · Crushing knockback' };
        this.bag[12] = { id: 'wp_maul',       name: 'Heavy Maul',      type: 'weapon', rarity: 'epic',     icon: '🔨', iconCoords: [7, 12], weaponKey: 'maul',            desc: '26 Dmg · Massive slam & knockback' };

        // All 4 Off-Hand Shields (RMB Defend / Timed Parry)
        this.bag[13] = { id: 'sh_buckler',    name: 'Wooden Buckler',  type: 'shield', rarity: 'common',   icon: '🛡️', iconCoords: [0, 15], shieldKey: 'buckler',      stats: { defense: 3 },  desc: '+3 DEF · Wide parry window (+70ms)' };
        this.bag[14] = { id: 'sh_ibuckler',   name: 'Iron Buckler',    type: 'shield', rarity: 'uncommon', icon: '🛡️', iconCoords: [1, 15], shieldKey: 'iron_buckler', stats: { defense: 5 },  desc: '+5 DEF · Best parry window (+85ms)' };
        this.bag[15] = { id: 'sh_heater',     name: 'Heater Shield',   type: 'shield', rarity: 'rare',     icon: '🛡️', iconCoords: [2, 15], shieldKey: 'shield',       stats: { defense: 8 },  desc: '+8 DEF · 128° guard, blocks projectiles' };
        this.bag[16] = { id: 'sh_kite',       name: 'Kite Shield',     type: 'shield', rarity: 'epic',     icon: '🛡️', iconCoords: [3, 15], shieldKey: 'kite_shield',  stats: { defense: 11 }, desc: '+11 DEF · 148° guard, -52% poise drain' };

        // Starter armor, jewelry & runes with real combat stats
        this.bag[17] = { id: 'it_helm1',  name: 'Plate Helm',      type: 'helmet',   rarity: 'rare',     icon: '🪖', iconCoords: [0, 20], spriteKey: 'plate_helm',      stats: { defense: 6 },                    desc: '+6 Defense' };
        this.bag[18] = { id: 'it_chest1', name: 'Leather Jerkin',  type: 'chest',    rarity: 'uncommon', icon: '🦺', iconCoords: [1, 18], spriteKey: 'leather_chest',   stats: { defense: 8 },                    desc: '+8 Defense' };
        this.bag[19] = { id: 'it_chest2', name: 'Plate Cuirass',   type: 'chest',    rarity: 'rare',     icon: '🛡️', iconCoords: [1, 20], spriteKey: 'plate_cuirass',   stats: { defense: 14 },                   desc: '+14 Defense' };
        this.bag[20] = { id: 'it_legs1',  name: 'Plate Greaves',   type: 'legs',     rarity: 'rare',     icon: '🦵', iconCoords: [3, 20], spriteKey: 'plate_greaves',   stats: { defense: 10 },                   desc: '+10 Defense' };
        this.bag[21] = { id: 'it_hands1', name: 'Plate Gauntlets', type: 'hands',    rarity: 'rare',     icon: '🧤', iconCoords: [2, 20], spriteKey: 'plate_gauntlets', stats: { defense: 4, disarmResist: 0.25 },desc: '+4 DEF · +25% Disarm Resist' };
        this.bag[22] = { id: 'it_shoes1', name: 'Leather Boots',   type: 'shoes',    rarity: 'uncommon', icon: '🥾', iconCoords: [4, 18], spriteKey: 'leather_boots',   stats: { defense: 2, moveSpeed: 0.12 },   desc: '+2 DEF · +12% Move Speed' };
        this.bag[23] = { id: 'it_neck',   name: 'Bone Amulet',     type: 'necklace', rarity: 'uncommon', icon: '📿', iconCoords: [7, 26], stats: { maxHealth: 20 },                 desc: '+20 Max Health' };
        this.bag[24] = { id: 'it_ear1',   name: 'Silver Stud',     type: 'earring',  rarity: 'common',   icon: '💍', iconCoords: [6, 24], stats: { swingSpeed: 0.08 },              desc: '+8% Swing Speed' };
        this.bag[25] = { id: 'it_brac',   name: 'Runed Bracelet',  type: 'bracelet', rarity: 'rare',     icon: '⭕', iconCoords: [2, 25], stats: {},                                desc: 'Activates up to 6 Socketed Runes' };
        this.bag[26] = { id: 'it_rune1',  name: 'Ember Rune',      type: 'rune',     rarity: 'epic',     icon: '🔥', iconCoords: [6, 8],  stats: { clashBurn: 8 },                  desc: 'Clashes & Parries burn foes for 8 dmg' };
        this.bag[27] = { id: 'it_rune2',  name: 'Gale Rune',       type: 'rune',     rarity: 'rare',     icon: '💨', iconCoords: [4, 8],  stats: { swingSpeed: 0.12 },              desc: '+12% Swing Speed' };
        this.bag[28] = { id: 'it_rune3',  name: 'Titan Rune',      type: 'rune',     rarity: 'epic',     icon: '🪨', iconCoords: [5, 8],  stats: { disarmResist: 0.20, defense: 3 },desc: '+20% Disarm Resist · +3 DEF' };

        this.buildDOM();
        this.bindGlobalEvents();
        this.render();
    }

    buildDOM() {
        // HUD Toggle Button
        this.hudBtn = document.createElement('button');
        this.hudBtn.id = 'inv-hud-btn';
        this.hudBtn.type = 'button';
        this.hudBtn.innerHTML = '<span>🎒 Inventory</span><span class="inv-key-hint">Tab</span>';
        this.hudBtn.addEventListener('pointerdown', e => e.stopPropagation());
        this.hudBtn.addEventListener('click', e => {
            e.stopPropagation();
            this.toggle();
        });
        document.body.appendChild(this.hudBtn);

        // Modal Overlay
        this.overlay = document.createElement('div');
        this.overlay.id = 'inv-overlay';
        this.overlay.addEventListener('pointerdown', e => e.stopPropagation());
        this.overlay.addEventListener('click', e => {
            if (e.target === this.overlay) this.close();
        });

        this.overlay.innerHTML = `
            <div id="inv-panel" role="dialog" aria-label="Inventory">
                <div class="inv-header">
                    <h2 class="inv-title">Character &amp; Bag</h2>
                    <div class="inv-header-right">
                        <span>Click or drag to equip &middot; Tab / Esc to close</span>
                        <button type="button" class="inv-close-btn" id="inv-close-btn" aria-label="Close">&times;</button>
                    </div>
                </div>
                <div class="inv-body">
                    <!-- Left: Equipped Items -->
                    <div class="inv-section inv-section-equip">
                        <div class="inv-section-header">
                            <span class="inv-section-title">Equipped</span>
                        </div>
                        <div class="equip-doll">
                            <div class="inv-slot" data-zone="equip" data-slot="earring1"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="helmet"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="earring2"></div>

                            <div class="inv-slot" data-zone="equip" data-slot="hands"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="chest"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="necklace"></div>

                            <div class="inv-slot" data-zone="equip" data-slot="weapon"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="legs"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="shield"></div>

                            <div class="equip-spacer"></div>
                            <div class="inv-slot" data-zone="equip" data-slot="shoes"></div>
                            <div class="equip-spacer"></div>
                        </div>

                        <div class="bracelet-group">
                            <div class="bracelet-group-title" id="inv-bracelet-title">Bracelet &amp; Runes (Equip Bracelet to activate)</div>
                            <div class="bracelet-row">
                                <div class="inv-slot slot-bracelet" data-zone="equip" data-slot="bracelet"></div>
                                <div class="bracelet-divider"></div>
                                <div class="rune-slots">
                                    <div class="inv-slot slot-rune" data-zone="equip" data-slot="rune1"></div>
                                    <div class="inv-slot slot-rune" data-zone="equip" data-slot="rune2"></div>
                                    <div class="inv-slot slot-rune" data-zone="equip" data-slot="rune3"></div>
                                    <div class="inv-slot slot-rune" data-zone="equip" data-slot="rune4"></div>
                                    <div class="inv-slot slot-rune" data-zone="equip" data-slot="rune5"></div>
                                    <div class="inv-slot slot-rune" data-zone="equip" data-slot="rune6"></div>
                                </div>
                            </div>
                        </div>
                        <div id="inv-stats-bar" class="inv-stats-bar"></div>
                    </div>

                    <!-- Right: Bag Storage Slots -->
                    <div class="inv-section inv-section-bag">
                        <div class="inv-section-header">
                            <span class="inv-section-title">Bag</span>
                            <span class="inv-bag-count" id="inv-bag-count">0 / ${BAG_SIZE}</span>
                        </div>
                        <div class="bag-grid" id="inv-bag-grid"></div>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(this.overlay);

        // Populate bag slots
        this.bagGrid = this.overlay.querySelector('#inv-bag-grid');
        this.bagCountEl = this.overlay.querySelector('#inv-bag-count');
        for (let i = 0; i < BAG_SIZE; i++) {
            const slotEl = document.createElement('div');
            slotEl.className = 'inv-slot slot-bag';
            slotEl.dataset.zone = 'bag';
            slotEl.dataset.slot = String(i);
            this.bagGrid.appendChild(slotEl);
        }

        // Close button
        this.overlay.querySelector('#inv-close-btn').addEventListener('click', () => this.close());

        // Tooltip
        this.tooltip = document.createElement('div');
        this.tooltip.id = 'inv-tooltip';
        document.body.appendChild(this.tooltip);

        // Wire slot interactions
        this.overlay.querySelectorAll('.inv-slot').forEach(slotEl => {
            this.bindSlotEvents(slotEl);
        });
    }

    bindGlobalEvents() {
        window.addEventListener('keydown', e => {
            if (e.key === 'Tab') {
                e.preventDefault();
                this.toggle();
            } else if (e.key === 'Escape' && this.isOpen) {
                e.preventDefault();
                this.close();
            }
        });
    }

    bindSlotEvents(slotEl) {
        const zone = slotEl.dataset.zone;
        const slot = slotEl.dataset.slot;

        slotEl.addEventListener('click', () => {
            if (zone === 'bag') {
                this.quickEquipFromBag(Number(slot));
            } else {
                this.quickUnequipToBag(slot);
            }
        });

        slotEl.addEventListener('dragstart', e => {
            const item = this.getItem(zone, slot);
            if (!item) {
                e.preventDefault();
                return;
            }
            this.dragSource = { zone, slot };
            e.dataTransfer.effectAllowed = 'move';
            this.hideTooltip();
        });

        slotEl.addEventListener('dragover', e => {
            if (!this.dragSource) return;
            const item = this.getItem(this.dragSource.zone, this.dragSource.slot);
            if (item && this.canAccept(zone, slot, item)) {
                e.preventDefault();
                slotEl.classList.add('drag-over');
            }
        });

        slotEl.addEventListener('dragleave', () => {
            slotEl.classList.remove('drag-over');
        });

        slotEl.addEventListener('drop', e => {
            e.preventDefault();
            slotEl.classList.remove('drag-over');
            if (!this.dragSource) return;
            this.moveOrSwap(this.dragSource, { zone, slot });
            this.dragSource = null;
        });

        slotEl.addEventListener('dragend', () => {
            this.dragSource = null;
            this.overlay.querySelectorAll('.drag-over').forEach(el => el.classList.remove('drag-over'));
        });

        slotEl.addEventListener('mouseenter', e => this.showTooltip(e, zone, slot));
        slotEl.addEventListener('mousemove', e => this.positionTooltip(e));
        slotEl.addEventListener('mouseleave', () => this.hideTooltip());
    }

    getItem(zone, slot) {
        return zone === 'bag' ? this.bag[Number(slot)] : this.equipped[slot];
    }

    setItem(zone, slot, item) {
        if (zone === 'bag') {
            this.bag[Number(slot)] = item;
        } else {
            this.equipped[slot] = item;
        }
    }

    canAccept(zone, slot, item) {
        if (!item) return true;
        if (zone === 'bag') return true;
        const def = EQUIP_SLOT_DEFS[slot];
        return !!def && def.accepts === item.type;
    }

    moveOrSwap(src, dst) {
        if (src.zone === dst.zone && src.slot === dst.slot) return;
        const srcItem = this.getItem(src.zone, src.slot);
        const dstItem = this.getItem(dst.zone, dst.slot);
        if (!srcItem) return;
        if (!this.canAccept(dst.zone, dst.slot, srcItem)) return;
        if (dstItem && !this.canAccept(src.zone, src.slot, dstItem)) return;

        this.setItem(dst.zone, dst.slot, srcItem);
        this.setItem(src.zone, src.slot, dstItem);
        this.render();
    }

    addItem(item) {
        if (!item) return false;
        const emptyIndex = this.bag.findIndex(slot => !slot);
        if (emptyIndex === -1) return false;
        this.bag[emptyIndex] = item;
        this.render();
        return true;
    }

    quickEquipFromBag(bagIndex) {
        const item = this.bag[bagIndex];
        if (!item) return;

        // Find matching equipment slots (prefer an empty one first)
        const matchingSlots = Object.keys(EQUIP_SLOT_DEFS).filter(
            k => EQUIP_SLOT_DEFS[k].accepts === item.type
        );
        if (matchingSlots.length === 0) return;

        const targetSlot = matchingSlots.find(k => !this.equipped[k]) || matchingSlots[0];
        const prevEquipped = this.equipped[targetSlot];
        this.equipped[targetSlot] = item;
        this.bag[bagIndex] = prevEquipped;
        this.hideTooltip();
        this.render();
    }

    quickUnequipToBag(equipSlot) {
        const item = this.equipped[equipSlot];
        if (!item) return;

        const emptyIndex = this.bag.findIndex(slot => !slot);
        if (emptyIndex === -1) return; // Bag is full

        this.bag[emptyIndex] = item;
        this.equipped[equipSlot] = null;
        this.hideTooltip();
        this.render();
    }

    getEquippedSpriteMap() {
        return {
            helmet: this.equipped.helmet?.spriteKey || null,
            chest:  this.equipped.chest?.spriteKey  || null,
            legs:   this.equipped.legs?.spriteKey   || null,
            hands:  this.equipped.hands?.spriteKey  || null,
            shoes:  this.equipped.shoes?.spriteKey  || null
        };
    }

    getEquippedWeaponKey() {
        return this.equipped.weapon?.weaponKey || null;
    }

    getEquippedShieldKey() {
        return this.equipped.shield?.shieldKey || null;
    }

    computeStats() {
        const totals = {
            defense: 0,
            maxHealthBonus: 0,
            moveSpeedBonus: 0,
            swingSpeedBonus: 0,
            disarmResist: 0,
            knockbackBonus: 0,
            clashBurn: 0,
            activeRunes: []
        };
        const hasBracelet = !!this.equipped.bracelet;

        Object.keys(EQUIP_SLOT_DEFS).forEach(slot => {
            const item = this.equipped[slot];
            if (!item) return;
            const isRune = !!EQUIP_SLOT_DEFS[slot].isRune;
            if (isRune && !hasBracelet) return;
            if (isRune) totals.activeRunes.push(item.name);

            const st = item.stats || {};
            if (st.defense) totals.defense += st.defense;
            if (st.maxHealth) totals.maxHealthBonus += st.maxHealth;
            if (st.moveSpeed) totals.moveSpeedBonus += st.moveSpeed;
            if (st.swingSpeed) totals.swingSpeedBonus += st.swingSpeed;
            if (st.disarmResist) totals.disarmResist = Math.min(0.85, totals.disarmResist + st.disarmResist);
            if (st.knockback) totals.knockbackBonus += st.knockback;
            if (st.clashBurn) totals.clashBurn += st.clashBurn;
        });

        return totals;
    }

    syncToPlayer() {
        const stats = this.computeStats();

        const brTitle = this.overlay?.querySelector('#inv-bracelet-title');
        if (brTitle) {
            brTitle.textContent = this.equipped.bracelet
                ? `Bracelet & Runes (Active: ${stats.activeRunes.length}/6)`
                : 'Bracelet & Runes (Equip Bracelet to activate Runes)';
            brTitle.style.color = this.equipped.bracelet ? '#a78bfa' : '#a9987e';
        }

        const statsEl = this.overlay?.querySelector('#inv-stats-bar');
        if (statsEl) {
            const hp = 100 + stats.maxHealthBonus;
            const spd = Math.round((1 + stats.moveSpeedBonus) * 100);
            const atk = Math.round((1 + stats.swingSpeedBonus) * 100);
            const res = Math.round(stats.disarmResist * 100);
            statsEl.innerHTML = `<span>DEF <b>${stats.defense}</b></span><span>HP <b>${hp}</b></span><span>SPD <b>${spd}%</b></span><span>ATK <b>${atk}%</b></span><span>RES <b>${res}%</b></span>` + (stats.clashBurn > 0 ? `<span style="color:#fb923c">BURN <b>+${stats.clashBurn}</b></span>` : '');
        }

        if (typeof game !== 'undefined' && game.scene) {
            const scene = game.scene.getScenes(true)[0];
            if (scene && typeof scene.setPlayerEquipment === 'function') {
                scene.setPlayerEquipment(this.getEquippedSpriteMap(), stats);
            }
            const desiredWeapon = this.getEquippedWeaponKey();
            if (scene && typeof scene.setPlayerWeapon === 'function' && desiredWeapon !== this._lastSyncedWeapon) {
                this._lastSyncedWeapon = desiredWeapon;
                scene.setPlayerWeapon(desiredWeapon);
            }
            const desiredShield = this.getEquippedShieldKey();
            if (scene && typeof scene.setPlayerShield === 'function' && desiredShield !== this._lastSyncedShield) {
                this._lastSyncedShield = desiredShield;
                scene.setPlayerShield(desiredShield);
            }
        }
    }

    render() {
        this.overlay.querySelectorAll('.inv-slot').forEach(slotEl => {
            const zone = slotEl.dataset.zone;
            const slot = slotEl.dataset.slot;
            const item = this.getItem(zone, slot);

            slotEl.classList.remove('has-item', 'rarity-common', 'rarity-uncommon', 'rarity-rare', 'rarity-epic');
            slotEl.draggable = !!item;

            if (item) {
                slotEl.classList.add('has-item', 'rarity-' + (item.rarity || 'common'));
                const labelText = zone === 'equip' ? EQUIP_SLOT_DEFS[slot].label : item.name;
                const isRuneSlot = zone === 'equip' && EQUIP_SLOT_DEFS[slot]?.isRune;
                let iconHtml;
                if (Array.isArray(item.iconCoords)) {
                    const size = isRuneSlot ? 32 : 42;
                    const bgW = size * 8;
                    const bgH = size * 32;
                    const posX = -(item.iconCoords[0] * size);
                    const posY = -(item.iconCoords[1] * size);
                    iconHtml = `<span class="inv-sprite-icon" style="width:${size}px;height:${size}px;background-size:${bgW}px ${bgH}px;background-position:${posX}px ${posY}px;"></span>`;
                } else {
                    iconHtml = `<span class="inv-item-icon">${item.icon}</span>`;
                }
                slotEl.innerHTML = `${iconHtml}<span class="inv-slot-label">${labelText}</span>`;
            } else {
                const placeholder = zone === 'equip' ? EQUIP_SLOT_DEFS[slot].label : '';
                slotEl.innerHTML = placeholder ? `<span class="inv-slot-label">${placeholder}</span>` : '';
            }
        });

        const used = this.bag.filter(Boolean).length;
        this.bagCountEl.textContent = `${used} / ${BAG_SIZE}`;
        this.syncToPlayer();
    }

    showTooltip(e, zone, slot) {
        const item = this.getItem(zone, slot);
        if (!item) {
            this.hideTooltip();
            return;
        }
        const hint = zone === 'bag' ? 'Click to equip' : 'Click to unequip';
        this.tooltip.innerHTML = `
            <div class="tt-name">${item.name}</div>
            <div class="tt-type">${item.rarity || 'common'} ${item.type}</div>
            <div class="tt-desc">${item.desc || ''}</div>
            <div class="tt-hint">${hint}</div>
        `;
        this.tooltip.style.display = 'block';
        this.positionTooltip(e);
    }

    positionTooltip(e) {
        if (this.tooltip.style.display !== 'block') return;
        const pad = 14;
        const x = Math.min(window.innerWidth - 235, e.clientX + pad);
        const y = Math.min(window.innerHeight - 110, e.clientY + pad);
        this.tooltip.style.left = x + 'px';
        this.tooltip.style.top = y + 'px';
    }

    hideTooltip() {
        this.tooltip.style.display = 'none';
    }

    open() {
        this.isOpen = true;
        window.isInventoryOpen = true;
        this.overlay.classList.add('open');
    }

    close() {
        this.isOpen = false;
        window.isInventoryOpen = false;
        this.overlay.classList.remove('open');
        this.hideTooltip();
    }

    toggle() {
        if (this.isOpen) {
            this.close();
        } else {
            this.open();
        }
    }
}

window.isInventoryOpen = false;
window.addEventListener('DOMContentLoaded', () => {
    window.inventoryUI = new InventoryUI();
});
