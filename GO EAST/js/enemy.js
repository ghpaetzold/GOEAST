class Enemy{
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
        
        // Create the walker, all follow him
        this.walkingCollider = this.physics.add.image(x, y, 'follower',
            {isSensor: false, label:'player_walker', fixedRotation: true, collisionFilter:{category:CWALK, mask:CWALK, group:CWALK}});
        this.walkingCollider.setScale(1);
        this.walkingCollider.setAlpha(0.0);
        this.walkingCollider.setCircle(10);
        this.walkingCollider.setStatic(true);
        this.walkingCollider.parentPlayer = this;
        this.walkingCollider.offX = 0;
        this.walkingCollider.offY = 0;

        // Create main body
        this.body = scene.add.sprite(x, y, this.textureName);
        this.physics.add.gameObject(this.body, {mass:0, label:'player_body'});
        this.body.setScale(1);
        this.body.setSensor(true);
        this.body.setFixedRotation();
        this.body.anims.play(this.textureName+'standS', true);
        this.body.parentPlayer = this;
        this.body.body.parentPlayer = this;
        this.body.offX = 0;
        this.body.offY = -30;

        // Weapon setup
        this.weapon = scene.add.sprite(x, y, this.weaponName);
        this.physics.add.gameObject(this.weapon, {mass:0, label:'player_weapon'});
        this.weapon.setScale(1);
        this.weapon.setSensor(true);
        this.weapon.setFixedRotation();
        this.weapon.anims.play(this.weaponName+'standS', true);
        this.weapon.parentPlayer = this;
        this.weapon.body.parentPlayer = this;
        this.weapon.offX = 0;
        this.weapon.offY = -30;

        //Setup list for easy movement
        this.colliders = this.buildColliders(x, y);

        /* // Add a circle collider to player for walking
        this.walkingCollider = this.physics.add.circle(x, y+30, 10, 
            {isSensor: false, label:'player_walker', fixedRotation: true, collisionFilter:{category:CWALK, mask:CWALK, group:CWALK}});
        this.walkingCollider.parentPlayer = this;
        this.walkingCollider.offX = 0;
        this.walkingCollider.offY = 30; */

        // Create tween for movement
        /* this.moveTween = this.scene.tweens.add({
            targets: [this.body, this.weapon, this.walkingCollider],
            x: x,
            y: y,
            ease: 'Linear',
            repeat: 0,
            yoyo: false,
            duration: 100
        }); */

        // Setup movement behavior
        this.body.on('animationcomplete', this.controlEndofAnimation, this);
    }

    buildColliders(x, y){
        let colliders = [];

        // Add a body collider for damage
        this.bodyCollider = this.scene.add.sprite(x, y-27, '');
        this.bodyCollider.height = 20;
        this.bodyCollider.width = 10;
        this.bodyCollider.offX = 0;
        this.bodyCollider.offY = -27;
        this.bodyCollider.setAlpha(0.0);
        this.physics.add.gameObject(this.bodyCollider, {isSensor: true, fixedRotation: true, label:'player_hitbox',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.bodyCollider);
        this.bodyCollider.body.parentPlayer = this;

        // W attacker
        this.attackWBox = this.scene.add.sprite(x-15, y-30, '');
        this.attackWBox.height = 10;
        this.attackWBox.width = 30;
        this.attackWBox.offX = -15;
        this.attackWBox.offY = -30;
        this.attackWBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackWBox, {isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackWBox);
        this.attackWBox.body.parentPlayer = this;

        // E attacker
        this.attackEBox = this.scene.add.sprite(x+15, y-30, '');
        this.attackEBox.height = 10;
        this.attackEBox.width = 30;
        this.attackEBox.offX = 15;
        this.attackEBox.offY = -30;
        this.attackEBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackEBox, {isSensor: true, fixedRotation: true, label:'player_attack_E',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackEBox);
        this.attackEBox.body.parentPlayer = this;

        // N attacker
        this.attackNBox = this.scene.add.sprite(x, y-40, '');
        this.attackNBox.height = 15;
        this.attackNBox.width = 10;
        this.attackNBox.offX = 0;
        this.attackNBox.offY = -40;
        this.attackNBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackNBox, {isSensor: true, fixedRotation: true, label:'player_attack_N',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackNBox);
        this.attackNBox.body.parentPlayer = this;

        // S attacker
        this.attackSBox = this.scene.add.sprite(x, y-20, '');
        this.attackSBox.height = 15;
        this.attackSBox.width = 10;
        this.attackSBox.offX = 0;
        this.attackSBox.offY = -20;
        this.attackSBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackSBox, {isSensor: true, fixedRotation: true, label:'player_attack_S',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackSBox);
        this.attackSBox.body.parentPlayer = this;

        // NW attacker
        this.attackNWBox = this.scene.add.sprite(x-15, y-40, '');
        this.attackNWBox.height = 20;
        this.attackNWBox.width = 10;
        this.attackNWBox.offX = -15;
        this.attackNWBox.offY = -40;
        this.attackNWBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackNWBox, {angle: -45, isSensor: true, fixedRotation: true, label:'player_attack_NW',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackNWBox);
        this.attackNWBox.body.parentPlayer = this;

        // NE attacker
        this.attackNEBox = this.scene.add.sprite(x+15, y-40, '');
        this.attackNEBox.height = 20;
        this.attackNEBox.width = 10;
        this.attackNEBox.offX = 15;
        this.attackNEBox.offY = -40;
        this.attackNEBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackNEBox, {angle: 45, isSensor: true, fixedRotation: true, label:'player_attack_NE',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackNEBox);
        this.attackNEBox.body.parentPlayer = this;

        // SW attacker
        this.attackSWBox = this.scene.add.sprite(x-10, y-20, '');
        this.attackSWBox.height = 10;
        this.attackSWBox.width = 30;
        this.attackSWBox.offX = -10;
        this.attackSWBox.offY = -20;
        this.attackSWBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackSWBox, {angle: -95, isSensor: true, fixedRotation: true, label:'player_attack_SW',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackSWBox);
        this.attackSWBox.body.parentPlayer = this;

        // SE attacker
        this.attackSEBox = this.scene.add.sprite(x+10, y-20, '');
        this.attackSEBox.height = 10;
        this.attackSEBox.width = 30;
        this.attackSEBox.offX = 10;
        this.attackSEBox.offY = -20;
        this.attackSEBox.setAlpha(0.0);
        this.physics.add.gameObject(this.attackSEBox, {angle: 95, isSensor: true, fixedRotation: true, label:'player_attack_SE',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        colliders.push(this.attackSEBox);
        this.attackSEBox.body.parentPlayer = this;

        //Register parent player to all
        this.bodyCollider.parentPlayer = this;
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

    update(){
        this.setXY(this.getX(), this.getY());
    }
    
    getData(){
        let data = {};
        data.id = this.id;
        data.x = this.getX();
        data.y = this.getY();
        data.bodyKey = this.body.anims.currentAnim.key;
        data.weaponKey = this.weapon.anims.currentAnim.key;
        return data;
    }

    setVelocity(x,y){
        this.walkingCollider.setVelocity(x,y);
    }

    setXY(x, y){
        this.walkingCollider.x = x + this.walkingCollider.offX;
        this.walkingCollider.y = y + this.walkingCollider.offY;
        this.body.x = x + this.body.offX;
        this.body.y = y + this.body.offY;
        this.weapon.x = x + this.weapon.offX;
        this.weapon.y = y + this.weapon.offY;

        this.colliders.forEach(element => {
            element.x = x + element.offX;
            element.y = y + element.offY;
        });
    }

    getXY(){
        return [this.walkingCollider.x, this.walkingCollider.y];
    }

    getX(){
        return this.walkingCollider.x;
    }

    getY(){
        return this.walkingCollider.y;
    }

    destroyElements(){
        this.colliders.forEach(element => {
            this.physics.world.remove(element);
        });
        this.body.destroy();
        this.weapon.destroy();
        this.physics.world.remove(this.walkingCollider);
    }

    /* movePlayer(action, bdir, mdir, reverse=false){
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
    } */

    controlEndofAnimation()
    {
        let animKey = this.body.anims.currentAnim.key;
        if (animKey.includes('attack')) {
            this.isAttacking = false;
            this.hitLanded = false;
        }
    }
}