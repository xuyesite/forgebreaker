// FORGEBREAKER physics: the fixed-step combat engine. One tick is 1/60 s.
// This file owns movement, gravity, body push, attack hitboxes, guard
// integrity, damage, chip, meter, knockback, hitstop, projectiles and the
// round timer. The state machine in main.js calls updateFight once per
// tick while a round is live; hitstop freezes fighters and the timer while
// sparks, shake and flashes keep playing.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  function boxesOverlap(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x &&
      a.y < b.y + b.h && a.y + a.h > b.y;
  }

  // Read one player's keys into a facing-relative input bundle. Forward is
  // always "toward the opponent", so the same code works for both sides.
  function readPlayerInput(player, fighter) {
    var I = FB.Input;
    var left = I.held(player, 'left');
    var right = I.held(player, 'right');
    var forward = fighter.facing === 1 ? right : left;
    var back = fighter.facing === 1 ? left : right;
    return {
      left: left,
      right: right,
      up: I.held(player, 'up'),
      down: I.held(player, 'down'),
      forward: forward,
      back: back,
      light: I.pressed(player, 'light'),
      heavy: I.pressed(player, 'heavy'),
      special: I.pressed(player, 'special'),
      block: I.held(player, 'block'),
      jumpPressed: I.pressed(player, 'up'),
    };
  }

  // The attack hitbox, projected from the attacker's facing. A low attack
  // sweeps the legs, a mid attack covers the torso, an overhead comes down
  // from above; the box always starts at the attacker's front edge.
  function activeHitbox(f) {
    var m = f.attack;
    var w = m.reach;
    var x0 = f.facing === 1 ? f.x + f.bodyW / 2 : f.x - f.bodyW / 2 - w;
    var y, h;
    if (m.height === 'low') { y = f.y - 46; h = 46; }
    else if (m.height === 'overhead') { y = f.y - f.bodyH; h = f.bodyH - 20; }
    else { y = f.y - f.bodyH * 0.92; h = f.bodyH * 0.8; }
    if (m.pillar) { x0 = f.facing === 1 ? f.x + f.bodyW / 2 : f.x - f.bodyW / 2 - 70; w = 70; y = f.y - 260; h = 260; }
    return { x: x0, y: y, w: w, h: h };
  }

  // Resolve one clean or blocked hit. Chip from normals is 0, from
  // specials and supers 20%, and chip can never KO (health stops at 1).
  // Blockstun is always shorter than the attacker's recovery on heavy and
  // special moves, so guard spam is punishable.
  function applyHit(game, attacker, defender, move) {
    var blocked = defender.isGuarding(move.height);
    var stun, damage;
    if (blocked) {
      damage = (move.kind === 'special' || move.kind === 'super')
        ? Math.floor(move.damage * FB.CHIP_SPECIAL) : 0;
      if (damage > 0) defender.hp = Math.max(1, defender.hp - damage);
      stun = move.kind === 'light' ? 6 : move.kind === 'heavy' ? 12 : 16;
      defender.enterBlockstun(stun);
      defender.vx = (defender.x < attacker.x ? -1 : 1) * (move.knockback * 0.5);
      attacker.meter = clamp(attacker.meter + FB.METER_ON_BLOCKED, 0, FB.METER_MAX);
      game.effects.blockSpark(defender, move);
      FB.Audio.block();
    } else {
      damage = move.damage;
      defender.hp = Math.max(0, defender.hp - damage);
      stun = move.kind === 'light' ? 12 : move.kind === 'heavy' ? 18 : 24;
      defender.enterHitstun(stun, move.launch || 0);
      defender.vx = (defender.x < attacker.x ? -1 : 1) * move.knockback;
      if (move.launch) defender.vy = move.launch;
      attacker.meter = clamp(attacker.meter + FB.METER_ON_HIT, 0, FB.METER_MAX);
      defender.meter = clamp(defender.meter + FB.METER_ON_TAKEN, 0, FB.METER_MAX);
      game.hitstop = FB.HITSTOP[move.kind] || 4;
      game.effects.hitSpark(defender, move);
      game.shake = move.kind === 'light' ? 4 : move.kind === 'heavy' ? 7 : 11;
      if (move.kind === 'light') FB.Audio.hitLight();
      else if (move.kind === 'heavy') FB.Audio.hitHeavy();
      else FB.Audio.hitSpecial();
    }
    attacker.hasHit = true;
  }

  // One active attack frame against the opponent's body box.
  function resolveAttack(game, attacker, defender) {
    if (!attacker.isAttackActive() || attacker.hasHit) return;
    if (defender.state === 'ko') return;
    var hb = activeHitbox(attacker);
    if (!boxesOverlap(hb, defender.bodyBox())) return;
    applyHit(game, attacker, defender, attacker.attack);
  }

  function spawnProjectile(game, owner, move) {
    var dir = owner.facing;
    game.projectiles.push({
      owner: owner.player,
      x: owner.x + dir * (owner.bodyW / 2 + 20),
      y: owner.y - owner.bodyH * 0.62,
      vx: dir * 12,
      damage: move.damage,
      kind: move.kind,
      height: move.height,
      knockback: move.knockback,
      life: 90,
      dead: false,
    });
    FB.Audio.hitSpecial();
  }

  function updateProjectiles(game) {
    var foeByPlayer = { 1: game.p2, 2: game.p1 };
    for (var i = 0; i < game.projectiles.length; i++) {
      var p = game.projectiles[i];
      if (p.dead) continue;
      p.x += p.vx;
      p.life--;
      if (p.life <= 0 || p.x < 20 || p.x > FB.W - 20) { p.dead = true; continue; }
      var foe = foeByPlayer[p.owner];
      var box = { x: p.x - 14, y: p.y - 12, w: 28, h: 24 };
      if (foe.state !== 'ko' && boxesOverlap(box, foe.bodyBox())) {
        var fake = { height: p.height, kind: p.kind, damage: p.damage, knockback: p.knockback, launch: 0 };
        applyHit(game, p.owner === 1 ? game.p1 : game.p2, foe, fake);
        p.dead = true;
      }
    }
    game.projectiles = game.projectiles.filter(function (p) { return !p.dead; });
  }

  // Keep the fighters from walking through each other: push both apart
  // along x until their body boxes just touch.
  function separateBodies(a, b) {
    var ab = a.bodyBox();
    var bb = b.bodyBox();
    if (!boxesOverlap(ab, bb)) return;
    var overlap = Math.min(ab.x + ab.w, bb.x + bb.w) - Math.max(ab.x, bb.x);
    if (overlap <= 0) return;
    var push = overlap / 2 + 0.5;
    if (a.x < b.x) { a.x -= push; b.x += push; }
    else { a.x += push; b.x -= push; }
    a.x = clamp(a.x, FB.ARENA_LEFT, FB.ARENA_RIGHT);
    b.x = clamp(b.x, FB.ARENA_LEFT, FB.ARENA_RIGHT);
  }

  // One fighter's per-tick update while a round is live.
  function updateFighter(game, self, foe, input) {
    self.stateFrame++;
    if (self.attack) self.attackFrame++;
    if (self.flash > 0) self.flash--;
    if (self.landSquash > 0) self.landSquash--;

    // Facing always tracks the opponent while grounded and free.
    if (!self.airborne && self.canAct()) {
      self.facing = foe.x >= self.x ? 1 : -1;
    }

    switch (self.state) {
      case 'idle':
      case 'walk':
      case 'crouch': {
        self.crouching = !!input.down && !self.airborne;
        if (input.block && !input.down) {
          self.startGuard();
          break;
        }
        if (input.block && input.down) {
          self.startGuard();
          self.crouching = true;
          break;
        }
        var move = self.chooseMove(input);
        if (move) {
          self.startAttack(move);
          break;
        }
        if (input.jumpPressed && !self.airborne) {
          self.vy = FB.JUMP_VY;
          self.airborne = true;
          self.state = 'jump';
          self.stateFrame = 0;
          FB.Audio.jump();
          break;
        }
        if (input.down) {
          self.state = 'crouch';
          self.vx = 0;
        } else if (input.left || input.right) {
          self.state = 'walk';
          var dir = input.left ? -1 : 1;
          self.vx = dir * self.walkSpeed;
          self.walkPhase += 0.35;
        } else {
          self.state = 'idle';
          self.vx = 0;
        }
        break;
      }
      case 'jump': {
        var airMove = self.chooseMove(input);
        if (airMove) {
          self.startAttack(airMove);
          break;
        }
        var adir = 0;
        if (input.left) adir = -1;
        if (input.right) adir = 1;
        self.vx = adir * self.walkSpeed * 0.85;
        break;
      }
      case 'attack': {
        var m = self.attack;
        var total = m.startup + m.active + m.recovery;
        // A projectile leaves the hand the moment the move goes active.
        if (m.projectile && !self.projectileSpawned && self.attackFrame >= m.startup) {
          self.projectileSpawned = true;
          spawnProjectile(game, self, m);
        }
        if (self.lungeVx !== 0 && self.attackFrame <= m.startup + m.active) {
          self.vx = self.lungeVx;
        } else if (self.lungeVx !== 0) {
          self.lungeVx = 0;
          self.vx = 0;
        }
        if (self.attackFrame >= total) {
          self.attack = null;
          self.vx = 0;
          self.state = self.airborne ? 'jump' : 'idle';
          self.stateFrame = 0;
        }
        break;
      }
      case 'block': {
        if (!input.block) { self.releaseGuard(); break; }
        self.crouching = !!input.down;
        self.vx = 0;
        break;
      }
      case 'hitstun': {
        if (self.stateFrame >= (self.hitstunFrames || 12)) {
          self.state = self.airborne ? 'jump' : 'idle';
          self.stateFrame = 0;
        }
        break;
      }
      case 'blockstun': {
        if (self.stateFrame >= (self.blockstunFrames || 8)) {
          self.state = input.block ? 'block' : 'idle';
          self.stateFrame = 0;
        }
        break;
      }
      case 'ko':
        self.koFall = Math.min(1, self.koFall + 0.06);
        self.vx = 0;
        break;
    }

    // Gravity and ground.
    if (self.airborne || self.y < FB.FLOOR_Y) {
      self.vy += FB.GRAVITY;
      self.y += self.vy;
      if (self.y >= FB.FLOOR_Y) {
        self.y = FB.FLOOR_Y;
        self.vy = 0;
        if (self.airborne) {
          self.airborne = false;
          self.landSquash = 5;
          if (self.state === 'jump') { self.state = 'idle'; self.stateFrame = 0; }
          if (self.state === 'attack' && !self.attack) { self.state = 'idle'; self.stateFrame = 0; }
          FB.Audio.land();
        }
      }
    }

    // Horizontal motion with decay, then the arena walls.
    self.x += self.vx;
    if (self.state === 'hitstun' || self.state === 'blockstun') {
      self.vx *= 0.82;
      if (Math.abs(self.vx) < 0.2) self.vx = 0;
    }
    self.x = clamp(self.x, FB.ARENA_LEFT, FB.ARENA_RIGHT);
  }

  // One fixed tick of a live round. Returns 'fight', 'ko' or 'timeout'.
  function updateFight(game) {
    if (game.hitstop > 0) {
      game.hitstop--;
      return 'fight';
    }
    var in1 = readPlayerInput(1, game.p1);
    var in2 = readPlayerInput(2, game.p2);
    updateFighter(game, game.p1, game.p2, in1);
    updateFighter(game, game.p2, game.p1, in2);
    separateBodies(game.p1, game.p2);
    resolveAttack(game, game.p1, game.p2);
    resolveAttack(game, game.p2, game.p1);
    updateProjectiles(game);

    // Round timer: one tick is 1/60 s.
    game.timerFrames--;
    if (game.timerFrames <= 0) {
      game.timerFrames = 0;
      return 'timeout';
    }
    if (game.p1.hp <= 0 || game.p2.hp <= 0) return 'ko';
    return 'fight';
  }

  FB.Physics = {
    updateFight: updateFight,
    readPlayerInput: readPlayerInput,
    activeHitbox: activeHitbox,
    applyHit: applyHit,
    boxesOverlap: boxesOverlap,
    clamp: clamp,
  };
})();
