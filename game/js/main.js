// FORGEBREAKER main: the state machine and the fixed-step game loop.
// Phases: TITLE -> SELECT -> ROUND_INTRO -> FIGHT -> ROUND_END (then the
// next ROUND_INTRO or MATCH_END) -> rematch or back to SELECT. The loop
// runs on requestAnimationFrame with an accumulator: each tick is exactly
// 1/60 s, clamped to 0.05 s of wall time per frame so a slow frame never
// spirals. Hitstop freezes the fighters and the timer while sparks, shake
// and flashes keep playing. ?shot=title|select|fight|block|ko jumps to a
// posed scene for screenshots; window.__game exposes live state for tests.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  var canvas = document.getElementById('game');
  var ctx = canvas.getContext('2d');

  var escapePressed = false;
  window.addEventListener('keydown', function (e) {
    if (e.code === 'Escape') escapePressed = true;
  });

  function newGame() {
    var game = {
      canvas: canvas,
      ctx: ctx,
      phase: 'TITLE',
      time: 0,
      round: 1,
      timerFrames: FB.ROUND_TIME * 60,
      hitstop: 0,
      shake: 0,
      flashFrames: 0,
      projectiles: [],
      sparks: [],
      rings: [],
      floaters: [],
      embers: [],
      introFrame: 0,
      endFrame: 0,
      roundEndReason: null,
      roundWinner: null,
      matchWinner: null,
      select: { p1Cursor: 0, p2Cursor: 1, p1: null, p2: null },
      selectPreview: [],
      p1: new FB.Fighter(1, 'vexa', 380, 1, false),
      p2: new FB.Fighter(2, 'bram', 900, -1, false),
    };
    game.effects = {
      hitSpark: function (defender, move) { FB.Effects.hitSpark(game, defender, move); },
      blockSpark: function (defender, move) { FB.Effects.blockSpark(game, defender, move); },
    };
    return game;
  }

  var game = newGame();

  // ---------- match setup ----------

  function startMatch(p1Id, p2Id) {
    var mirror = p1Id === p2Id;
    game.p1 = new FB.Fighter(1, p1Id, 380, 1, false);
    game.p2 = new FB.Fighter(2, p2Id, 900, -1, mirror);
    game.round = 1;
    game.projectiles = [];
    game.sparks = [];
    game.rings = [];
    game.floaters = [];
    resetRound();
  }

  function resetRound() {
    game.p1.resetForRound(380, 1);
    game.p2.resetForRound(900, -1);
    game.timerFrames = FB.ROUND_TIME * 60;
    game.projectiles = [];
    game.introFrame = 0;
    game.endFrame = 0;
    game.roundEndReason = null;
    game.roundWinner = null;
    game.phase = 'ROUND_INTRO';
  }

  function endRound(reason) {
    game.roundEndReason = reason;
    game.phase = 'ROUND_END';
    game.endFrame = 0;
    game.projectiles = [];
    var winner = null;
    if (reason === 'ko') {
      if (game.p1.hp <= 0 && game.p2.hp <= 0) {
        // Same-frame double KO: no round is awarded and the round is
        // replayed, so a tied match cannot end on a mutual KO.
        winner = null;
      } else if (game.p1.hp <= 0) {
        winner = game.p2;
        game.p1.enterKO();
      } else {
        winner = game.p1;
        game.p2.enterKO();
      }
    } else {
      // Timeout: the fighter with more health takes the round.
      if (game.p1.hp === game.p2.hp) winner = null;
      else winner = game.p1.hp > game.p2.hp ? game.p1 : game.p2;
    }
    game.roundWinner = winner;
    if (winner) winner.roundsWon++;
    FB.Audio.ko();
    game.shake = 12;
  }

  function finishRoundEnd() {
    if (game.roundWinner === null) {
      // No round awarded: replay the same round number.
      resetRound();
      return;
    }
    if (game.p1.roundsWon >= FB.ROUNDS_TO_WIN || game.p2.roundsWon >= FB.ROUNDS_TO_WIN) {
      game.matchWinner = game.p1.roundsWon >= FB.ROUNDS_TO_WIN ? game.p1 : game.p2;
      game.phase = 'MATCH_END';
    } else {
      game.round++;
      resetRound();
    }
  }

  function enterSelect() {
    game.phase = 'SELECT';
    game.select = { p1Cursor: 0, p2Cursor: 1, p1: null, p2: null };
    game.selectPreview = [
      new FB.Fighter(1, 'vexa', 335, 1, false),
      new FB.Fighter(2, 'bram', 945, -1, false),
    ];
    game.selectPreview[0].state = 'idle';
    game.selectPreview[1].state = 'idle';
  }

  // ---------- per-phase input ----------

  function stepTitle() {
    var I = FB.Input;
    if (I.pressed(1, 'confirm') || I.pressed(2, 'confirm') || I.clickPressed() || I.anyPressed()) {
      FB.Audio.uiConfirm();
      enterSelect();
    }
  }

  function stepSelect() {
    var I = FB.Input;
    var sel = game.select;
    if (escapePressed) { game.phase = 'TITLE'; return; }
    // Enter is shared by both players: one press confirms one player.
    var enterEdge = I.pressedCode('Enter');
    if (!sel.p1) {
      if (I.pressed(1, 'left') || I.pressed(1, 'right')) {
        sel.p1Cursor = 1 - sel.p1Cursor;
        FB.Audio.uiMove();
      }
      if (I.pressedCode('KeyF') || enterEdge) {
        sel.p1 = sel.p1Cursor === 0 ? 'vexa' : 'bram';
        FB.Audio.uiConfirm();
        enterEdge = false;
      }
    }
    if (!sel.p2) {
      if (I.pressed(2, 'left') || I.pressed(2, 'right')) {
        sel.p2Cursor = 1 - sel.p2Cursor;
        FB.Audio.uiMove();
      }
      if (I.pressedCode('Comma') || I.pressedCode('Slash') || enterEdge) {
        sel.p2 = sel.p2Cursor === 0 ? 'vexa' : 'bram';
        FB.Audio.uiConfirm();
      }
    }
    if (sel.p1 && sel.p2) startMatch(sel.p1, sel.p2);
  }

  function stepIntro() {
    game.introFrame++;
    if (game.introFrame === 60) FB.Audio.roundStart();
    if (game.introFrame >= FB.INTRO_FRAMES) game.phase = 'FIGHT';
  }

  function stepFight() {
    // Posed screenshot scenes freeze the combat clock: the pose the
    // ?shot= hook set up holds while the stage keeps animating.
    if (game.frozen) return;
    var result = FB.Physics.updateFight(game);
    if (result === 'ko') endRound('ko');
    else if (result === 'timeout') endRound('timeout');
  }

  function stepRoundEnd() {
    game.endFrame++;
    // Slow-mo: fighters drift but the banner holds the frame.
    if (game.endFrame >= FB.END_FRAMES) finishRoundEnd();
  }

  function stepMatchEnd() {
    var I = FB.Input;
    if (escapePressed) { enterSelect(); return; }
    if (I.pressed(1, 'confirm') || I.pressed(2, 'confirm') || I.clickPressed()) {
      FB.Audio.uiConfirm();
      startMatch(game.p1.id, game.p2.id);
    }
  }

  function step() {
    game.time += FB.FIXED_DT;
    switch (game.phase) {
      case 'TITLE': stepTitle(); break;
      case 'SELECT': stepSelect(); break;
      case 'ROUND_INTRO': stepIntro(); break;
      case 'FIGHT': stepFight(); break;
      case 'ROUND_END': stepRoundEnd(); break;
      case 'MATCH_END': stepMatchEnd(); break;
    }
    // Consumed after the phase read it, so one Escape press acts once.
    escapePressed = false;
    FB.Input.endFrame();
  }

  function render() {
    FB.Render.draw(game);
    switch (game.phase) {
      case 'TITLE': FB.Screens.drawTitle(ctx, game); break;
      case 'SELECT': FB.Screens.drawSelect(ctx, game); break;
      case 'ROUND_INTRO': FB.Screens.drawIntro(ctx, game); break;
      case 'ROUND_END': FB.Screens.drawRoundEnd(ctx, game); break;
      case 'MATCH_END': FB.Screens.drawMatchEnd(ctx, game); break;
    }
  }

  // ---------- screenshot poses ----------

  // ?shot= poses a real game state for screenshots: the same code paths
  // a player reaches by playing, frozen at a readable moment.
  function applyShotParam() {
    var q = new URLSearchParams(window.location.search);
    var shot = q.get('shot');
    if (!shot) return;
    if (shot === 'title') {
      game.phase = 'TITLE';
      return;
    }
    if (shot === 'select') {
      enterSelect();
      game.select.p1 = 'vexa';
      game.select.p2 = 'bram';
      return;
    }
    if (shot === 'fight' || shot === 'block' || shot === 'ko') {
      startMatch('vexa', 'bram');
      game.phase = 'FIGHT';
      game.frozen = true;
      game.timerFrames = 82 * 60;
      game.p1.x = 560;
      game.p2.x = 690;
      game.p1.facing = 1;
      game.p2.facing = -1;
    }
    if (shot === 'fight') {
      // Vexa mid Plasma Kick, Bram reeling from the hit.
      game.p1.startAttack(FB.moveByKey('vexa', 'heavy'));
      game.p1.attackFrame = game.p1.attack.startup;
      game.p2.hp = Math.floor(game.p2.maxHp * 0.78);
      game.p2.meter = 100;
      game.p1.meter = 62;
      game.p2.enterHitstun(18, 0);
      game.p2.flash = 0;
      FB.Effects.hitSpark(game, game.p2, FB.moveByKey('vexa', 'heavy'));
    }
    if (shot === 'block') {
      // Bram holding his guard hex-shield as Vexa's Arc Bolt arrives.
      game.p2.startGuard();
      game.p2.crouching = false;
      game.p1.startAttack(FB.moveByKey('vexa', 'special'));
      game.p1.attackFrame = game.p1.attack.startup;
      game.p1.meter = 65;
      game.p2.meter = 45;
      game.projectiles.push({
        owner: 1, x: 612, y: game.p1.y - game.p1.bodyH * 0.62,
        vx: 12, damage: 100, kind: 'special', height: 'mid',
        knockback: 8, life: 90, dead: false,
      });
      FB.Effects.blockSpark(game, game.p2, FB.moveByKey('vexa', 'special'));
    }
    if (shot === 'ko') {
      // Match over: Vexa takes it 2–0, Bram flat on the deck.
      game.p1.roundsWon = 2;
      game.p2.hp = 0;
      game.p2.enterKO();
      game.p2.koFall = 1;
      game.p1.meter = 100;
      game.p2.meter = 30;
      game.matchWinner = game.p1;
      game.phase = 'MATCH_END';
    }
  }

  // ---------- loop ----------

  var last = 0;
  var acc = 0;
  function frame(ts) {
    if (!last) last = ts;
    var dt = Math.min((ts - last) / 1000, 0.05);
    last = ts;
    acc += dt;
    while (acc >= FB.FIXED_DT) {
      step();
      acc -= FB.FIXED_DT;
    }
    render();
    requestAnimationFrame(frame);
  }

  FB.Input.init();
  applyShotParam();

  // Live state for playtests and debugging: phase, health, meter, rounds.
  window.__game = {
    get phase() { return game.phase; },
    get round() { return game.round; },
    get timer() { return Math.ceil(game.timerFrames / 60); },
    get p1() {
      return { hp: game.p1.hp, meter: Math.floor(game.p1.meter), rounds: game.p1.roundsWon, state: game.p1.state, x: Math.round(game.p1.x) };
    },
    get p2() {
      return { hp: game.p2.hp, meter: Math.floor(game.p2.meter), rounds: game.p2.roundsWon, state: game.p2.state, x: Math.round(game.p2.x) };
    },
    get select() { return { p1: game.select.p1, p2: game.select.p2 }; },
    game: game,
  };

  requestAnimationFrame(frame);
})();
