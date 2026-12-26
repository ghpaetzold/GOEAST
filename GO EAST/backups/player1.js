class Player extends Phaser.GameObjects.Sprite {
    constructor(scene, id, physics, x, y, texture, frame) {
        super(scene, x, y, texture, frame);

        // Add this Game Object to the Scene's display list and update list
        scene.add.existing(this);

        // Enable physics for this sprite if needed
        this.physics = physics;
        this.physics.add.gameObject(this, {mass:0, label:'player'});

        //Setup connection data
        this.id = id;

        //Setup elements storage
        this.childElements = [];

        // Set custom properties or methods
        this.textureName = texture;
        this.setScale(1);
        this.setSensor(true);
        this.setFixedRotation();
        this.speed = 4;
        this.health = 100;
        this.weaponName = 'longsword';
        this.lastDir = 'S';
        this.mouseDir = 'S';
        this.isAttacking = false;
        this.hitLanded = false;
        this.isKnockedBack = false;
        this.depth = this.y+this.height/2;
        this.anims.play(this.textureName+'standN', true);

        // Weapon setup
        this.weapon = scene.add.sprite(x, y, this.weaponName);
        this.physics.add.gameObject(this.weapon, {mass:0, label:'player_weapon'});
        this.weapon.setScale(1);
        this.weapon.anims.play(this.weaponName+'standN', true);
        this.weapon.setSensor(true);

        // Add a body collider for damage
        this.bodyCollider = this.physics.add.rectangle(this.x, this.y, 10, 20,
            {isSensor: false, density:0.01, mass:1, restitution: 0, frictionAir: 1, label:'player_body',
            friction: 0, frictionStatic: 0, slop: 1, fixedRotation: true, collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.bodyCollider.parentPlayer = this;
        this.childElements.push(this.bodyCollider);

        // Add a circle collider to player for walking
        this.walkingCollider = this.physics.add.circle(this.x, this.y, 10,
            {isSensor: false, density:0.01, mass:20, restitution: 0, frictionAir: 1, label:'player_walker',
            friction: 1, frictionStatic: 0, slop: 1, fixedRotation: true, collisionFilter:{category:CWALK, mask:CWALK, group:CWALK}});
        this.walkingCollider.parentPlayer = this;
        this.childElements.push(this.walkingCollider);

        //Join player and weapon in a constraint
        this.childElements.push(this.physics.add.constraint(this, this.weapon, 0, 1, {pointA: {x: 0, y: 0},pointB: {x: 0, y: 0}}));
        
        //Join player and body collider in a constraint
        this.childElements.push(this.physics.add.constraint(this.bodyCollider, this, 0, 1, {pointA: {x: 0, y: 0},pointB: {x: 0, y: +3}}));

        //Join player and walking collider in a constraint
        this.childElements.push(this.physics.add.constraint(this.walkingCollider, this, 0, 1, {pointA: {x: 0, y: 0},pointB: {x: 0, y: +30}}));

        // Add sensors for attacking
        this.attackWBox = this.physics.add.rectangle(this.x, this.y, 30, 10, {isSensor: true, fixedRotation: true, label:'player_attack_W',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackEBox = this.physics.add.rectangle(this.x, this.y, 30, 10, {isSensor: true, fixedRotation: true, label:'player_attack_E',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackNBox = this.physics.add.rectangle(this.x, this.y, 10, 15, {isSensor: true, fixedRotation: true, label:'player_attack_N',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackSBox = this.physics.add.rectangle(this.x, this.y, 10, 15, {isSensor: true, fixedRotation: true, label:'player_attack_S',
            collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackNWBox = this.physics.add.rectangle(this.x, this.y, 10, 20, {isSensor: true, fixedRotation: true, label:'player_attack_NW',
            angle: -45, collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackNEBox = this.physics.add.rectangle(this.x, this.y, 10, 20, {isSensor: true, fixedRotation: true, label:'player_attack_NE',
            angle: 45, collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackSWBox = this.physics.add.rectangle(this.x, this.y, 10, 30, {isSensor: true, fixedRotation: true, label:'player_attack_SW',
            angle: 95, collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackSEBox = this.physics.add.rectangle(this.x, this.y, 10, 30, {isSensor: true, fixedRotation: true, label:'player_attack_SE',
            angle: -95, collisionFilter:{category:CBODY, mask:CBODY, group:CBODY}});
        this.attackWBox.parentPlayer = this;
        this.attackEBox.parentPlayer = this;
        this.attackNBox.parentPlayer = this;
        this.attackSBox.parentPlayer = this;
        this.attackNWBox.parentPlayer = this;
        this.attackNEBox.parentPlayer = this;
        this.attackSWBox.parentPlayer = this;
        this.attackSEBox.parentPlayer = this;
        this.childElements.push(this.attackWBox);
        this.childElements.push(this.attackEBox);
        this.childElements.push(this.attackNBox);
        this.childElements.push(this.attackSBox);
        this.childElements.push(this.attackNWBox);
        this.childElements.push(this.attackNEBox);
        this.childElements.push(this.attackSWBox);
        this.childElements.push(this.attackSEBox);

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

        //Join player and attack sensors in constraints
        this.childElements.push(this.physics.add.constraint(this.attackWBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: -15, y: 0 }}));
        this.childElements.push(this.physics.add.constraint(this.attackEBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: +15, y: 0 }}));
        this.childElements.push(this.physics.add.constraint(this.attackNBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: 0, y: -10 }}));
        this.childElements.push(this.physics.add.constraint(this.attackSBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: 0, y: +10 }}));
        this.childElements.push(this.physics.add.constraint(this.attackNWBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: -15, y: -10 }}));
        this.childElements.push(this.physics.add.constraint(this.attackNEBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: +15, y: -10 }}));
        this.childElements.push(this.physics.add.constraint(this.attackSWBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: -10, y: +10 }}));
        this.childElements.push(this.physics.add.constraint(this.attackSEBox, this, 0, 1, {pointA: { x: 0, y: 0 }, pointB: { x: +10, y: +10 }}));

        // Setup movement behavior
        this.on('animationcomplete', this.controlEndofAnimation, this);
    }

    setXY(x, y){
        this.x = x;
        this.y = y;
        this.weapon.x = x;
        this.weapon.y = y;
        this.childElements.forEach(element => {
            element.x = x;
            element.y = y;
        });
    }

    destroyElements(){
        this.childElements.forEach(element => {
            this.physics.world.remove(element);
        });
        this.weapon.destroy();
    }

    movePlayer(action, bdir, mdir, reverse=false){
        let speedMults = this.speedMultipliers[bdir];
        if (action === 'stand'){
            this.setVelocity(0,0);
        }else{
            this.setVelocity(this.speed*speedMults[0],this.speed*speedMults[1]);
        }
        if (reverse){
            this.playReverse(this.textureName+action+mdir, true);
            this.weapon.playReverse(this.weaponName+action+mdir, true);
        } else{
            this.play(this.textureName+action+mdir, true);
            this.weapon.play(this.weaponName+action+mdir, true);
        }
    }

    controlEndofAnimation()
    {
        let animKey = this.anims.currentAnim.key;
        if (animKey.includes('attack')) {
            this.isAttacking = false;
            this.hitLanded = false;
        }
        /* else if (animKey.includes('hit')) {
            this.isKnockedBack = false;
        } */
    }
}