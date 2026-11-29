// FORGEBREAKER fighters: the roster, the palettes and the Fighter class.
// A Fighter is pure state: position, velocity, health, meter, rounds won,
// and a small state machine (idle / walk / crouch / jump / attack / block /
// hitstun / blockstun / ko). Move lookup lives here — which attack an
// input fires — while the hit itself is resolved in physics.js.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  function moveByKey(fighterId, key) {
    var table = FB.MOVES[fighterId];
    for (var i = 0; i < table.length; i++) {
      if (table[i].key === key) return table[i];
    }
    return null;
  }

  function Fighter(player, fighterId, startX, facing, alt) {
    var spec = FB.ROSTER[fighterId];
    this.player = player;
    this.id = fighterId;
    this.name = spec.name;
    this.title = spec.title;
    this.maxHp = spec.hp;
    this.hp = spec.hp;
    this.walkSpeed = spec.walk;
    this.bodyW = spec.width;
    this.bodyH = spec.height;
    this.x = startX;              // centre x on the bridge deck
    this.y = FB.FLOOR_Y;          // feet y; FLOOR_Y when grounded
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;         // 1 = faces right, -1 = faces left
    this.alt = !!alt;             // mirror-match alt palette
    this.palette = alt ? FB.PALETTES[fighterId + 'Alt'] : FB.PALETTES[fighterId];
    this.meter = 0;
    this.roundsWon = 0;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attack = null;           // move table entry while attacking
    this.attackFrame = 0;
    this.hasHit = false;          // this attack execution already landed
    this.crouching = false;
    this.airborne = false;
    this.lungeVx = 0;             // extra velocity while a lunge move runs
    this.flash = 0;               // hit-flash frames left (render)
    this.walkPhase = 0;           // walk-cycle phase for the legs
    this.idlePhase = Math.random() * 6.28;
    this.landSquash = 0;          // squash-and-stretch frames after landing
    this.koFall = 0;              // fall progress once KO'd
  }

  Fighter.prototype.resetForRound = function (startX, facing) {
    this.x = startX;
    this.y = FB.FLOOR_Y;
    this.vx = 0;
    this.vy = 0;
    this.facing = facing;
    this.hp = this.maxHp;
    this.state = 'idle';
    this.stateFrame = 0;
    this.attack = null;
    this.attackFrame = 0;
    this.hasHit = false;
    this.crouching = false;
    this.airborne = false;
    this.lungeVx = 0;
    this.flash = 0;
    this.koFall = 0;
    // Meter persists across rounds: a comeback super stays earned.
  };

  Fighter.prototype.bodyBox = function () {
    var h = this.crouching && !this.airborne ? this.bodyH * 0.62 : this.bodyH;
    return {
      x: this.x - this.bodyW / 2,
      y: this.y - h,
      w: this.bodyW,
      h: h,
    };
  };

  // The attack this input fires, or null. Priority: air attack, then
  // down+special (super), then crouch attacks, then forward heavy, then
  // standing light / heavy / special. Meter gates specials and supers.
  Fighter.prototype.chooseMove = function (input) {
    if (this.airborne) {
      if (input.light || input.heavy) return moveByKey(this.id, 'airAttack');
      return null;
    }
    if (input.down && input.special) {
      if (this.meter >= FB.SUPER_COST) return moveByKey(this.id, 'super');
      if (this.meter >= FB.SPECIAL_COST) return moveByKey(this.id, 'special');
      return null;
    }
    if (input.down && input.light) return moveByKey(this.id, 'lowLight');
    if (input.down && input.heavy) return moveByKey(this.id, 'lowHeavy');
    if (input.forward && input.heavy) return moveByKey(this.id, 'fwdHeavy');
    if (input.light) return moveByKey(this.id, 'light');
    if (input.heavy) return moveByKey(this.id, 'heavy');
    if (input.special) {
      if (this.meter >= FB.SPECIAL_COST) return moveByKey(this.id, 'special');
      return null;
    }
    return null;
  };

  // Begin an attack: pay its meter, set the lifecycle clock to zero.
  Fighter.prototype.startAttack = function (move) {
    if (move.cost) this.meter = Math.max(0, this.meter - move.cost);
    this.attack = move;
    this.attackFrame = 0;
    this.hasHit = false;
    this.projectileSpawned = false;
    this.state = 'attack';
    this.stateFrame = 0;
    this.crouching = false;
    this.lungeVx = 0;
    if (move.lunge) this.lungeVx = this.facing * 13;
  };

  // Begin or hold a guard. Guard is a state, not an attack: it lasts while
  // the block key is held and the fighter can act.
  Fighter.prototype.startGuard = function () {
    if (this.state !== 'block') {
      this.state = 'block';
      this.stateFrame = 0;
    }
  };

  Fighter.prototype.releaseGuard = function () {
    if (this.state === 'block') {
      this.state = 'idle';
      this.stateFrame = 0;
    }
  };

  // Is this fighter currently guarding against an attack of `height`?
  // Low beats a standing guard; overhead beats a crouching guard; mid is
  // blocked by either stance.
  Fighter.prototype.isGuarding = function (height) {
    if (this.state !== 'block' && this.state !== 'blockstun') return false;
    if (height === 'low') return this.crouching;
    if (height === 'overhead') return !this.crouching;
    return true;
  };

  // Can this fighter act right now (walk, jump, attack, guard)?
  Fighter.prototype.canAct = function () {
    return this.state === 'idle' || this.state === 'walk' ||
      this.state === 'crouch' || this.state === 'block';
  };

  // Enter hitstun after taking a clean hit. Launch pops the fighter up.
  Fighter.prototype.enterHitstun = function (frames, launch) {
    this.state = 'hitstun';
    this.stateFrame = 0;
    this.attack = null;
    this.hitstunFrames = frames;
    this.flash = 6;
    if (launch) {
      this.vy = launch;
      this.airborne = true;
    }
  };

  Fighter.prototype.enterBlockstun = function (frames) {
    this.state = 'blockstun';
    this.stateFrame = 0;
    this.blockstunFrames = frames;
  };

  Fighter.prototype.enterKO = function () {
    this.state = 'ko';
    this.stateFrame = 0;
    this.attack = null;
    this.hp = 0;
    this.koFall = 0;
  };

  // Attack lifecycle progress 0..1 across startup+active+recovery, for
  // the renderer to pose the limbs. Null while not attacking.
  Fighter.prototype.attackProgress = function () {
    if (!this.attack) return null;
    var total = this.attack.startup + this.attack.active + this.attack.recovery;
    return Math.min(1, this.attackFrame / total);
  };

  // True while the current attack is inside its active frames.
  Fighter.prototype.isAttackActive = function () {
    if (!this.attack) return false;
    return this.attackFrame >= this.attack.startup &&
      this.attackFrame < this.attack.startup + this.attack.active;
  };

  FB.Fighter = Fighter;
  FB.moveByKey = moveByKey;
})();
