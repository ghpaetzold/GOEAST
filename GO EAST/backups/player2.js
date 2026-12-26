class PlayerTest{
    constructor(scene, id, physics, x, y, texture, weapon) {
        // Enable physics for this sprite if needed
        this.scene = scene;
        this.physics = physics;

        //Setup connection data
        this.id = id;

        // Set custom properties or methods
        this.textureName = texture;
        this.weaponName = weapon;
        this.speed = 4;
        this.health = 100;
        this.lastDir = 'S';
        this.mouseDir = 'S';
        this.isAttacking = false;
        this.hitLanded = false;
        this.isKnockedBack = false;
        this.depth = this.y+this.height/2;

        // Create main body
        this.body = scene.add.sprite(x, y, this.textureName);
        this.physics.add.gameObject(this.body, {mass:0, label:'player_body'});
        this.body.setScale(1);
        this.body.setSensor(true);
        this.body.setFixedRotation();
        this.body.anims.play(this.textureName+'standS', true);

        // Weapon setup
        this.weapon = scene.add.sprite(x, y, this.weaponName);
        this.physics.add.gameObject(this.weapon, {mass:0, label:'player_weapon'});
        this.weapon.setScale(1);
        this.weapon.setSensor(true);
        this.weapon.setFixedRotation();
        this.weapon.anims.play(this.weaponName+'standS', true);

        //Setup list for easy movement
        this.colliders = this.buildColliders(x, y);

        // Add a circle collider to player for walking
        this.walkingCollider = this.physics.add.circle(x, y+30, 10, 
            {isSensor: true, label:'player_walker', isStatic: true, fixedRotation: true, collisionFilter:{category:CWALK, mask:CWALK, group:CWALK}});
        this.walkingCollider.parentPlayer = this;
        this.walkingCollider.offX = 0;
        this.walkingCollider.offY = 30;


        // Setup movement behavior
        this.body.on('animationcomplete', this.controlEndofAnimation, this);
    }

    buildColliders(x, y){
        let colliders = [];

        // Add a body collider for damage
        this.bodyCollider = this.scene.add.sprite(x, y+3, '');
        this.bodyCollider.height = 20;
        this.bodyCollider.width = 10;
        this.bodyCollider.offX = 0;
        this.bodyCollider.offY = 3;
        this.bodyCollider.setAlpha(0.0);
        this.physics.add.gameObject(this.bodyCollider, {isSensor: true, fixedRotation: true, label:'player_hitbox',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.bodyCollider);

        // W attacker
        this.attackWBox = this.scene.add.sprite(x-15, y, '');
        this.attackWBox.height = 10;
        this.attackWBox.width = 30;
        this.attackWBox.offX = -15;
        this.attackWBox.offY = 0;
        this.attackWBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackWBox, {isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackWBox);

        // E attacker
        this.attackEBox = this.scene.add.sprite(x+15, y, '');
        this.attackEBox.height = 10;
        this.attackEBox.width = 30;
        this.attackEBox.offX = 15;
        this.attackEBox.offY = 0;
        this.attackEBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackEBox, {isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackEBox);

        // N attacker
        this.attackNBox = this.scene.add.sprite(x, y-10, '');
        this.attackNBox.height = 15;
        this.attackNBox.width = 10;
        this.attackNBox.offX = 0;
        this.attackNBox.offY = -10;
        this.attackNBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackNBox, {isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackNBox);

        // S attacker
        this.attackSBox = this.scene.add.sprite(x, y+10, '');
        this.attackSBox.height = 15;
        this.attackSBox.width = 10;
        this.attackSBox.offX = 0;
        this.attackSBox.offY = 10;
        this.attackSBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackSBox, {isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackSBox);

        // NW attacker
        this.attackNWBox = this.scene.add.sprite(x-15, y-10, '');
        this.attackNWBox.height = 20;
        this.attackNWBox.width = 10;
        this.attackNWBox.offX = -15;
        this.attackNWBox.offY = -10;
        this.attackNWBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackNWBox, {angle: -45, isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackNWBox);

        // NE attacker
        this.attackNEBox = this.scene.add.sprite(x+15, y-10, '');
        this.attackNEBox.height = 20;
        this.attackNEBox.width = 10;
        this.attackNEBox.offX = 15;
        this.attackNEBox.offY = -10;
        this.attackNEBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackNEBox, {angle: 45, isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackNEBox);

        // SW attacker
        this.attackSWBox = this.scene.add.sprite(x-10, y+10, '');
        this.attackSWBox.height = 10;
        this.attackSWBox.width = 30;
        this.attackSWBox.offX = -10;
        this.attackSWBox.offY = 10;
        this.attackSWBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackSWBox, {angle: -95, isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackSWBox);

        // SE attacker
        this.attackSEBox = this.scene.add.sprite(x+10, y+10, '');
        this.attackSEBox.height = 10;
        this.attackSEBox.width = 30;
        this.attackSEBox.offX = 10;
        this.attackSEBox.offY = 10;
        this.attackSEBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackSEBox, {angle: 95, isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackSEBox);

        //Register parent player to all
        this.attackWBox.parentPlayer = this;
        this.attackEBox.parentPlayer = this;
        this.attackNBox.parentPlayer = this;
        this.attackSBox.parentPlayer = this;
        this.attackNWBox.parentPlayer = this;
        this.attackNEBox.parentPlayer = this;
        this.attackSWBox.parentPlayer = this;
        this.attackSEBox.parentPlayer = this;

        //Create sensor map to access attack boxes
        this.sensorMap = {
            'W': this.attackWBox,
            'E': this.attackEBox,
            'N': this.attackNBox,
            'S': this.attackSBox,
            'NW': this.attackNWBox,
            'NE': this.attackNEBox,
            'SW': this.attackSWBox,
            'SE': this.attackSEBox
        };

        return colliders;
    }

    setXY(x, y){
        this.body.x = x;
        this.body.y = y;
        this.weapon.x = x;
        this.weapon.y = y;
        this.walkingCollider.position.x = x + this.walkingCollider.offX;
        this.walkingCollider.position.y = y + this.walkingCollider.offY;

        this.colliders.forEach(element => {
            element.x = x + element.offX;
            element.y = y + element.offY;
        });
    }

    getXY(){
        return [this.body.x, this.body.y]
    }

    destroyElements(){
        this.moveList.forEach(element => {
            this.physics.world.remove(element);
        });
        this.body.destroy();
        this.weapon.destroy();
    }

    movePlayer(action, bdir, mdir, reverse=false){
        let speedMults = this.speedMultipliers[bdir];
        if (action === 'stand'){
            this.body.setVelocity(0,0);
        }else{
            this.body.setVelocity(this.speed*speedMults[0],this.speed*speedMults[1]);
        }
        if (reverse){
            this.body.playReverse(this.textureName+action+mdir, true);
            this.weapon.playReverse(this.weaponName+action+mdir, true);
        } else{
            this.body.play(this.textureName+action+mdir, true);
            this.weapon.play(this.weaponName+action+mdir, true);
        }
    }

    controlEndofAnimation()
    {
        let animKey = this.body.anims.currentAnim.key;
        if (animKey.includes('attack')) {
            this.isAttacking = false;
            this.hitLanded = false;
        }
    }
}