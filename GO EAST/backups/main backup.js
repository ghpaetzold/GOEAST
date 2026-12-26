const CWALK = 0x0001;
const CBODY = 0x0002;

window.onbeforeunload = function(event) {
  // This message might be displayed to the user by the browser,
  // but the exact phrasing is often controlled by the browser.
  //client.savePlayerData();
  return 'If you refresh the page, you start from scratch! Are you sure?';
};

class Main extends Phaser.Scene
{
    constructor ()
    {
        super("Main");
    }

    preload ()
    {
        //Load assets:
        this.load.spritesheet('warrior', 'assets/isometric_hero/main_male.png', { frameWidth: 128, frameHeight: 128 });
        this.load.spritesheet('longsword', 'assets/isometric_hero/longsword.png', { frameWidth: 128, frameHeight: 128 });
        this.load.spritesheet('sparks', 'assets/isometric_hero/sparks.png', { frameWidth: 32, frameHeight: 32 });
        this.load.spritesheet('blood', 'assets/isometric_hero/blood.png', { frameWidth: 64, frameHeight: 64 });
        this.load.image('follower', 'assets/bomb.png');

        //Setup connection variables:
        this.enemies = {};
        this.client = new Client();
    
        //Connect to game!
        this.client.askNewPlayer();
    }

    //Create player with server-given ID and position:
    startGame(id, x, y){
        this.player = new Player(this, id, this.matter, x, y, 'warrior');
        this.player.anims.play('warriorstandN', true);
        this.gameStarted = true;
    }

    //Add players after first connection
    addEnemy(id, x, y){
        if (id!=this.player.id){
            let enemy = new Player(this, id, this.matter, x, y, 'warrior');
            enemy.anims.play('warriorstandN', true);
            this.enemies[id] = enemy;
        }
    }

    //Remove players after disconnect
    removeEnemy(id){
        if (id!=this.player.id){
            this.enemies[id].destroy()
            delete this.enemies[id];
        }
    }

    getButtonDir(player, cursors) {
        //let dir = this.directionMap[[this.cursors.left.isDown,this.cursors.right.isDown,this.cursors.up.isDown,this.cursors.down.isDown]];
        let dir = this.directionMap[[this.AKey.isDown,this.DKey.isDown,this.WKey.isDown,this.SKey.isDown]];
        if (dir === undefined) {
            return [this.player.lastDir, 'stand']
        }else{
            this.player.lastDir = dir;
            return [dir, 'run'];
        }
    }

    getMouseDir() {
        let playerMidX = this.player.x;
        let playerMidY = this.player.y;
        let angle = Phaser.Math.Angle.Between(playerMidX, playerMidY, this.pointer.x, this.pointer.y);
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

    getStance() {
        //console.log(this.pointer.leftButtonDown(), this.pointer.rightButtonDown());
        if (this.pointer.leftButtonDown()) {
            return 'attack';
        }else if (this.pointer.rightButtonDown()) {
            return 'bow';
        } else {
            return 'peace';
        }
    }

    updateEnemies(positions){
        console.log(this.enemies);
        let keys = Object.keys(positions);
        keys.forEach(id => {
            if (this.enemies[id]){
                this.enemies[id].x = positions[id][0];
                this.enemies[id].y = positions[id][1];
                //this.enemies[id].reset(positions[id][0],positions[id][1]);
            }
        });
    }

    update ()
    {
        if(this.gameStarted){
            let [bdir, action] = this.getButtonDir();
            let stc = this.getStance();
            this.player.mouseDir = this.getMouseDir();

            //Only move if not attacking or being knocked back
            if (!this.player.isAttacking || this.player.isKnockedBack) {
                if (this.oppositesReverseMap[bdir][this.player.mouseDir]) {
                    this.movePlayer(action, bdir, this.player.mouseDir, true);
                } else {
                    this.movePlayer(action, bdir, this.player.mouseDir, false);
                }
                //Send new position to server:
                this.client.updatePlayer(this.player.id, this.player.x, this.player.y);
            }
        }

        //TESTING DEPTH SORTING
        /* this.playerContainer.depth = this.hitbox.body.y;//+(this.player.height*this.player.scale);
        this.blockp.x = this.hitbox.x;
        this.blockp.y = this.playerContainer.depth;
        console.log('Hitbox: ', this.blockp.x, this.blockp.y);
        this.blockp.depth = this.playerContainer.depth + 100; //Make sure follower is always on top */
        //

        /* this.block.depth = this.block.body.y+(this.block.height*this.block.scale);
        this.blockf.x = this.block.x;
        this.blockf.y = this.block.depth;
        this.blockf.depth = this.block.depth + 1; //Make sure follower is always on top */
        
        //console.log('Depth: ', this.player.depth, this.block.depth);
    }

    movePlayer(action, bdir, mdir, reverse=false){
        let speedMults = this.speedMultipliers[bdir];
        if (action === 'stand'){
            this.player.setVelocity(0,0);
        }else{
            this.player.setVelocity(this.player.speed*speedMults[0],this.player.speed*speedMults[1]);
        }
        if (reverse){
            this.player.playReverse(this.player.textureName+action+mdir, true);
            this.player.weapon.playReverse(this.player.weaponName+action+mdir, true);
        } else{
            this.player.play(this.player.textureName+action+mdir, true);
            this.player.weapon.play(this.player.weaponName+action+mdir, true);
        }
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

    loadIsometricAnims(sheet){
        let compass = ['W', 'NW', 'N', 'NE', 'E', 'SE', 'S', 'SW'];

        //Load all 8 directions of standing animations
        this.standAnims = [];
        let prefix = sheet+'stand';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32;
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: [offset, offset+1, offset+2, offset+3 ] }),
                frameRate: 18,
                repeat: -1,
                yoyo: true
            });
            this.standAnims.push(prefix+compass[i]);
        }
        //Load all 8 directions of running animations
        this.runAnims = [];
        prefix = sheet+'run';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+4;
            let frameseq = [offset, offset+1, offset+2, offset+3, offset+4, offset+5, offset+6, offset+7 ];
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: -1,
                yoyo: false
            });
            this.runAnims.push(prefix+compass[i]);
        }
        //Load all 8 directions of attacking animations
        this.attackAnims = [];
        prefix = sheet+'attack';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+12;
            let frameseq = [offset, offset+1, offset+2, offset+3 ];
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.attackAnims.push(prefix+compass[i]);
        }
        //Load all 8 directions of defend animations
        this.dieAnims = [];
        prefix = sheet+'defend';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+16; //i = line, 32 = frames per line, +16 = starting frame for die animations
            let frameseq = [offset, offset+1];;
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.dieAnims.push(prefix+compass[i]);
        }
        //Load all 8 directions of dying animations
        this.dieAnims = [];
        prefix = sheet+'die';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+18; //i = line, 32 = frames per line, +16 = starting frame for die animations
            let frameseq = [offset, offset+1, offset+2, offset+3, offset+4, offset+5];;
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.dieAnims.push(prefix+compass[i]);
        }
        //Load all 8 directions of getting hit animations
        this.hitAnims = [];
        prefix = sheet+'hit';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+24;
            let frameseq = [offset, offset+1, offset+2, offset+3];;
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.hitAnims.push(prefix+compass[i]);
        }
        //Load all 8 directions of using bow animations
        this.bowAnims = [];
        prefix = sheet+'bow';
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+28;
            let frameseq = [ offset, offset+1, offset+2, offset+3];;
            this.anims.create({
                key: prefix+compass[i],
                frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
                frameRate: 20,
                repeat: 0,
                yoyo: false
            });
            this.bowAnims.push(prefix+compass[i]);
        }
        //Load spinning animation
        prefix = sheet+'spin';
        let frameseq = [];
        for (let i = 0; i < compass.length; i++) {
            let offset = i*32+23;
            frameseq.push(offset);
        }
        this.anims.create({
            key: prefix,
            frames: this.anims.generateFrameNumbers(sheet, { frames: frameseq }),
            frameRate: 120,
            repeat: 1,
            yoyo: false
        });
    }

    loadPlayOnceAnims(){
        //Load sparks animation
        this.anims.create({
            key: 'sparks',
            frames: this.anims.generateFrameNumbers('sparks', { start:0, end:10 }),
            frameRate: 60,
            repeat: 0,
            yoyo: false
        });

        //Load blood animation
        this.anims.create({
            key: 'blood',
            frames: this.anims.generateFrameNumbers('blood', { start:0, end:15 }),
            frameRate: 60,
            repeat: 0,
            yoyo: false
        });
    }

    //Play an animation for effect
    playOnce(name, x, y){
        let s = this.add.sprite(x,y,name,{alpha:1, scale:1});
        s.on('animationcomplete', () => { s.destroy(); }, this);
        s.anims.play(name, false);
    }

    getDirectionMaps() {
        //Data: this.cursors.left.isDown+" "+this.cursors.right.isDown+" "+this.cursors.up.isDown+" "+this.cursors.down.isDown
        let d = {};
        d[[false,false,false,true]] = 'S';
        d[[false,false,true,false]] = 'N';
        d[[false,true,false,false]] = 'E';
        d[[true,false,false,false]] = 'W';
        d[[false,true,true,false]] = 'NE';
        d[[true,false,true,false]] = 'NW';
        d[[false,true,false,true]] = 'SE';
        d[[true,false,false,true]] = 'SW';

        //Opposites map for reversing animations
        let opr = {};
        opr['N'] = {'S':true, 'E':false, 'W':false, 'NE':false, 'NW':false, 'SE':true, 'SW':true};
        opr['S'] = {'N':true, 'E':false, 'W':false, 'NE':true, 'NW':true, 'SE':false, 'SW':false};
        opr['E'] = {'W':true, 'N':false, 'S':false, 'NE':false, 'NW':true, 'SE':false, 'SW':true};
        opr['W'] = {'E':true, 'N':false, 'S':false, 'NE':true, 'NW':false, 'SE':true, 'SW':false};
        opr['NE'] = {'SW':true, 'N':false, 'E':false, 'W':true, 'S':true, 'NW':false, 'SE':false};
        opr['NW'] = {'SE':true, 'N':false, 'E':true, 'W':false, 'S':true, 'NE':false, 'SW':false};
        opr['SE'] = {'NW':true, 'N':true, 'E':false, 'W':true, 'S':false, 'NE':false, 'SW':false};
        opr['SW'] = {'NE':true, 'N':true, 'E':true, 'W':false, 'S':false, 'NW':false, 'SE':false};

        //Simple direct opposites map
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

        // Animation set
        this.loadIsometricAnims('warrior');
        this.loadIsometricAnims('longsword');
        this.loadPlayOnceAnims();

        /* // Player setup
        let startX = this.sys.game.canvas.width/2;
        let startY = this.sys.game.canvas.height/2;
        this.player = new Player(this, this.matter, startX, startY, 'warrior');
        this.player.setSensor(true);
        this.player.anims.play('warriorstandN', true);

        // Block to hit
        this.enemy = new Player(this, this.matter, startX-100, startY-100, 'warrior'); */

        // Input Events
        this.cursors = this.input.keyboard.createCursorKeys();
        this.WKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
        this.AKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
        this.SKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S);
        this.DKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);

        // Mouse setup
        this.pointer = this.input.activePointer;

        // On pointer down, attack
        this.input.on('pointerdown', this.playerAttack, this);

        // Directional setup
        [this.directionMap, this.oppositesReverseMap, this.oppositesSimpleMap] = this.getDirectionMaps();
        this.speedMultipliers = this.getSpeedMultipliers();

        //Create collision handling procedures
        this.matter.world.on('collisionactive', (event) => this.handleActiveCollisions(event));
        this.matter.world.on('collisionstart', (event, bodyA, bodyB) => this.handleCollisionStart(event, bodyA, bodyB));
        this.matter.world.on('collisionend', (event, bodyA, bodyB) => this.handleCollisionEnd(event, bodyA, bodyB));
    }

    getPlayerData(){
        let data = {id: this.player.id, x: this.player.x, y: this.player.y};
        return data;
    }

    handleActiveCollisions(event) {
        event.pairs.forEach(pair => {
            const { bodyA, bodyB } = pair;
            //Handle two attack sensors colliding:
            if (bodyA.label.includes("attack") && bodyB.label.includes("attack")) {
                let player1 = bodyA.parentPlayer;
                let player2 = bodyB.parentPlayer;
                //Filter same player hits
                if (player1!==player2){
                    //Check to see if the sensor is the one from the mouse direction
                    if ("player_attack_"+player1.mouseDir==bodyA.label && "player_attack_"+player2.mouseDir==bodyB.label){
                        //Check to see if player is actually attacking
                        if (player1.isAttacking && player2.isAttacking) {
                            if (player1.mouseDir === this.oppositesSimpleMap[player2.mouseDir]) {
                                this.playOnce('sparks',pair.contacts[0].vertex.x,pair.contacts[0].vertex.y);
                                player1.setVelocity(-this.speedMultipliers[player1.mouseDir][0]*bodyA.parentPlayer.speed*2,
                                                    -this.speedMultipliers[player1.mouseDir][1]*bodyA.parentPlayer.speed*2);
                                player2.setVelocity(-this.speedMultipliers[player2.mouseDir][0]*bodyB.parentPlayer.speed*2,
                                                    -this.speedMultipliers[player2.mouseDir][1]*bodyB.parentPlayer.speed*2);
                                this.enemy.x=400;
                                this.enemy.y=400;
                            }
                        }
                    }
                }
            // Handle players walking into each other
            } else if (bodyA.label.includes("walker") && bodyB.label.includes("walker")) {
                    //Handle two walking bodies colliding:
                    let player1 = bodyA.parentPlayer;
                    let player2 = bodyB.parentPlayer;
                    if (player1!==player2){
                        //console.log("1: ", player1);
                        //console.log("2: ", player2);
                        //Simple collision response: just stop both players
                        //player1.speed=1;
                        //player2.speed=1;
                    }
            } else if ((bodyA.label.includes("body") && bodyB.label.includes("attack"))||(bodyA.label.includes("attack") && bodyB.label.includes("body"))) {
                //Handle a hit from an attacker, first identify it
                let attacker = bodyA.parentPlayer;
                let attackerBody = bodyA;
                let victim = bodyB.parentPlayer;
                if (bodyA.label.includes("body")){
                    attacker = bodyB.parentPlayer;
                    attackerBody = bodyB;
                    victim = bodyA.parentPlayer;
                }
                //Filter self attacks
                if (attacker!==victim){
                    //Check if collision is the one intended by the mouse position
                    if ("player_attack_"+attacker.mouseDir==attackerBody.label && !attacker.hitLanded){
                        if (attacker.isAttacking) {
                            this.playOnce('blood',pair.contacts[0].vertex.x,pair.contacts[0].vertex.y);
                            attacker.hitLanded = true;
                        }
                    }
                }
            }
        });
    }

    //Handle all collisions starts in the game
    handleCollisionStart(event, bodyA, bodyB){
        /* if (bodyA.label.includes("walker") && bodyB.label.includes("walker")) {
            console.log("Collision started between two walking bodies:", bodyA.label, bodyB.label);
            //Handle two walking bodies colliding:
            let player1 = bodyA.parentPlayer;
            let player2 = bodyB.parentPlayer;
            if (player1!==player2){
                console.log("1: ", player1);
                console.log("2: ", player2);
                //Simple collision response: just stop both players
                //player1.setVelocity(0,0);
                //player2.setVelocity(0,0);
                player1.speed=2;
                player2.speed=2;
            }
        } */
    }

    //Handle all collisions end in the game
    handleCollisionEnd(event, bodyA, bodyB){
/*         if (bodyA.label.includes("walker") && bodyB.label.includes("walker")) {
            console.log("Collision ended between two walking bodies:", bodyA.label, bodyB.label);
            //Handle two walking bodies colliding:
            let player1 = bodyA.parentPlayer;
            let player2 = bodyB.parentPlayer;
            if (player1!==player2){
                player1.speed=10;
                player2.speed=10;
            }
        } */
    }

    playerAttack()
    {
        // If left button is down, attack
        if (this.pointer.leftButtonDown()) {
            this.player.isAttacking = true;
            this.player.play(this.player.textureName+'attack'+this.player.mouseDir, true);
            this.player.weapon.play(this.player.weaponName+'attack'+this.player.mouseDir, true);

            // Send to client:
            this.client.playerAttack(this.player.playerID, this.player.mouseDir);

            //Make enemy attack in the opposite direction
            /* this.enemy.isAttacking = true;
            this.enemy.mouseDir = this.oppositesSimpleMap[this.player.mouseDir];
            this.enemy.play(this.enemy.textureName+'attack'+this.oppositesSimpleMap[this.player.mouseDir], true);
            this.enemy.weapon.play(this.player.weaponName+'attack'+this.oppositesSimpleMap[this.player.mouseDir], true); */
        }
        
    }
}



const config = {
    type: Phaser.AUTO,
    parent: 'phaser-example',
	backgroundColor: '#999999',
    // pixelArt: true,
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
            debug: true
        }
    }
};

const game = new Phaser.Game(config);
