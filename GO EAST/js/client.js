class Client{

    //Startup:
    constructor(){
        //Immediately connect to server
        this.socket = io.connect();

        //Establish events
        this.socket.on('worldInit',function(data){
            game.scene.getScenes(true)[0]?.initWorld(data.seed, data.poiStates);
        });

        this.socket.on('poiUpdated',function(data){
            game.scene.getScenes(true)[0]?.updatePOIState(data.poiId, data.state);
        });

        this.socket.on('lootReceived',function(data){
            game.scene.getScenes(true)[0]?.handleLootReceived(data);
        });

        this.socket.on('startGame',function(data){
            if (game.scene.getScenes(true)[0]){
                game.scene.getScenes(true)[0].startGame(data.id,data.x,data.y);
            }
        });
        
        this.socket.on('newplayer',function(data){
            game.scene.getScenes(true)[0].addEnemy(data.id,data.x,data.y);
        });

        this.socket.on('allplayers',function(data){
            if (game.scene.getScenes(true)[0]){
                for(var i = 0; i < data.length; i++){
                    game.scene.getScenes(true)[0].addEnemy(data[i].id,data[i].x,data[i].y,data[i].label);
                }
            }
        });

        this.socket.on('move',function(data){
            game.movePlayer(data.id,data.x,data.y);
        });

        this.socket.on('removePlayer',function(id){
            game.scene.getScenes(true)[0].removeEnemy(id);
        });

        this.socket.on('bodyHit', function(victimID, damage, x, y, isDeadly){
            game.scene.getScenes(true)[0]?.receiveDamage(victimID, damage, x, y, !!isDeadly);
        });

        this.socket.on('weaponClash', function(data){
            game.scene.getScenes(true)[0]?.handleWeaponClash(
                data.p1ID, data.p2ID, data.x, data.y,
                data.vx1, data.vy1, data.vx2, data.vy2
            );
        });

        this.socket.on('attackParried', function(data){
            game.scene.getScenes(true)[0]?.handleAttackParried(data);
        });

        this.socket.on('attackBlocked', function(data){
            game.scene.getScenes(true)[0]?.handleAttackBlocked(data);
        });

        this.socket.on('weaponDisarmed', function(data){
            game.scene.getScenes(true)[0]?.spawnDroppedWeapon(data);
        });

        this.socket.on('allDroppedWeapons', function(list){
            const scene = game.scene.getScenes(true)[0];
            if (scene && Array.isArray(list)) {
                list.forEach(item => scene.spawnDroppedWeapon(item));
            }
        });

        this.socket.on('weaponPickedUp', function(data){
            game.scene.getScenes(true)[0]?.handleWeaponPickedUp(data);
        });

        this.socket.on('weaponRemoved', function(dropId){
            game.scene.getScenes(true)[0]?.removeDroppedWeapon(dropId);
        });

        this.socket.on('updatePlayers',function(playerData){
            let scene = game.scene.getScenes(true)[0];
            if (scene){
                game.scene.getScenes(true)[0].updateEnemies(playerData);
            }
        });

        this.socket.on('updateMonsters',function(data){
            game.scene.getScenes(true)[0]?.updateMonsters(data.monsters, data.projectiles);
        });

        this.socket.on('monsterDamaged',function(data){
            game.scene.getScenes(true)[0]?.handleMonsterDamaged(data);
        });
    }

    askNewPlayer(){
        /* let playerData = JSON.parse(localStorage.getItem('playerData'));
        console.log('Retrieved: ', playerData);
        if (playerData){
            console.log('loaded!');
            //game.scene.getScenes(true)[0].startGame(playerData.id,playerData.x,playerData.y);
            this.socket.emit('loadplayer', playerData);
        }else{
            this.socket.emit('newplayer');
        } */

        this.socket.emit('newplayer');
    }

    updatePlayer(data){
        this.socket.emit('updatePlayer',data)
    }

    sendClick(){
        this.socket.emit('click',{x:x, y:y});
    }

    /* playerAttack(playerID, mouseDir){
        this.socket.emit('attack', {'playerID': playerID, 'mouseDir': mouseDir})
    } */

    registerBodyHit(attackerID, victimID, x, y){
        this.socket.emit('bodyHit', {'attackerID': attackerID, 'victimID': victimID, x: x, y: y});
    }

    registerWeaponClash(p1ID, p2ID, x, y, vx1, vy1, vx2, vy2){
        this.socket.emit('weaponClash', { p1ID, p2ID, x, y, vx1, vy1, vx2, vy2 });
    }

    requestPickupWeapon(dropId){
        this.socket.emit('pickupWeapon', { dropId });
    }

    interactPOI(poiId){
        this.socket.emit('interactPOI', { poiId });
    }

    registerMonsterHit(monsterId, x, y){
        this.socket.emit('monsterHit', { monsterId, x, y });
    }

    /* savePlayerData(){
        let data = game.scene.getScenes(true)[0].getPlayerData();
        localStorage.clear();
        localStorage.setItem('playerData', JSON.stringify(data));
    } */
}


