// FORGEBREAKER screens: every overlay the game shows over the world —
// the title screen, the character select, the round intro and round-end
// banners, and the match-end card. The world (stage + fighters) keeps
// rendering behind them, so the title already shows the foundry alive.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  function centerText(ctx, text, x, y, font, color) {
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.textAlign = 'left';
  }

  function panel(ctx, x, y, w, h, fill) {
    ctx.fillStyle = fill || 'rgba(8,8,18,0.82)';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.strokeRect(x, y, w, h);
  }

  function statBar(ctx, x, y, w, label, value) {
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText(label, x, y + 4);
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(x + 70, y - 6, w, 10);
    ctx.fillStyle = '#ffd76a';
    ctx.fillRect(x + 70, y - 6, w * (value / 5), 10);
  }

  var Screens = {
    // TITLE: glowing logo, blinking prompt, controls. The stage and two
    // idle fighters animate behind it.
    drawTitle: function (ctx, game) {
      ctx.fillStyle = 'rgba(6,4,16,0.45)';
      ctx.fillRect(0, 0, FB.W, FB.H);
      var glow = 0.7 + Math.sin(game.time * 2) * 0.3;
      ctx.save();
      ctx.shadowColor = '#ff6b1a';
      ctx.shadowBlur = 40 * glow;
      centerText(ctx, 'FORGEBREAKER', 640, 250, 'bold 92px Arial Black, Arial, sans-serif', '#ffb347');
      ctx.restore();
      centerText(ctx, 'FORGEBREAKER', 640, 250, 'bold 92px Arial Black, Arial, sans-serif', '#ffe9c9');
      centerText(ctx, 'A TWO-PLAYER DUEL ON THE MOLTEN VIADUCT', 640, 292, 'bold 19px Arial, sans-serif', '#7df9ff');
      if (Math.floor(game.time * 1.6) % 2 === 0) {
        centerText(ctx, 'PRESS ENTER TO DUEL', 640, 400, 'bold 30px Arial, sans-serif', '#ffffff');
      }
      centerText(ctx, '2 PLAYERS · 1 KEYBOARD · BEST OF 3 · 99 SECONDS', 640, 448, '15px Arial, sans-serif', 'rgba(255,255,255,0.75)');
      panel(ctx, 340, 500, 600, 130);
      centerText(ctx, 'P1 — A/D move · W jump · F light · G heavy · H special · T block', 640, 536, '15px Arial, sans-serif', '#ffffff');
      centerText(ctx, 'P2 — ARROWS move · , light · . heavy · / special · M block', 640, 566, '15px Arial, sans-serif', '#ffffff');
      centerText(ctx, 'Down + Light sweeps low · Air attack dives overhead · Down + Special at full meter fires the SUPER', 640, 600, '14px Arial, sans-serif', '#ffd76a');
    },

    // SELECT: both players pick a fighter. Cards show the fighter, stats
    // and moves; the picked card glows in the player's colour. Mirror
    // match gives the second picker the alt palette.
    drawSelect: function (ctx, game) {
      ctx.fillStyle = 'rgba(6,4,16,0.55)';
      ctx.fillRect(0, 0, FB.W, FB.H);
      centerText(ctx, 'CHOOSE YOUR FIGHTER', 640, 90, 'bold 44px Arial Black, Arial, sans-serif', '#ffffff');
      var sel = game.select;
      var ids = ['vexa', 'bram'];
      for (var side = 0; side < 2; side++) {
        var cursor = side === 0 ? sel.p1Cursor : sel.p2Cursor;
        var id = ids[cursor];
        var spec = FB.ROSTER[id];
        var pal = FB.PALETTES[id];
        var px = side === 0 ? 90 : 700;
        var accent = side === 0 ? '#00e5ff' : '#ff6b1a';
        var picked = side === 0 ? sel.p1 : sel.p2;
        panel(ctx, px, 120, 490, 490, picked ? 'rgba(8,8,18,0.9)' : 'rgba(8,8,18,0.75)');
        ctx.strokeStyle = picked ? accent : 'rgba(255,255,255,0.25)';
        ctx.lineWidth = picked ? 4 : 2;
        ctx.strokeRect(px, 120, 490, 490);
        centerText(ctx, 'PLAYER ' + (side + 1), px + 245, 158, 'bold 18px Arial, sans-serif', accent);
        centerText(ctx, spec.name, px + 245, 208, 'bold 46px Arial Black, Arial, sans-serif', pal.main);
        centerText(ctx, spec.title + '  ·  ' + spec.hp + ' HP', px + 245, 238, '16px Arial, sans-serif', '#ffffff');
        // Live fighter preview, posing idle on the card.
        var prev = game.selectPreview[side];
        if (prev) {
          prev.id = id;
          prev.palette = FB.PALETTES[id];
          prev.bodyH = spec.height;
          prev.bodyW = spec.width;
          ctx.save();
          ctx.translate(px + 245, 420);
          ctx.scale(1.15, 1.15);
          ctx.translate(-prev.x, -prev.y);
          FB.Render.drawFighter(ctx, prev, game.time, false);
          ctx.restore();
        }
        centerText(ctx, spec.desc, px + 245, 452, '14px Arial, sans-serif', 'rgba(255,255,255,0.8)');
        statBar(ctx, px + 90, 486, 260, 'SPEED', spec.stats.speed);
        statBar(ctx, px + 90, 512, 260, 'POWER', spec.stats.power);
        statBar(ctx, px + 90, 538, 260, 'RANGE', spec.stats.range);
        var moves = FB.MOVES[id];
        var shown = [moves[0], moves[1], moves[3], moves[4], moves[6], moves[7]];
        var moveLine = shown.map(function (mv) { return mv.name; }).join('  ·  ');
        centerText(ctx, moveLine, px + 245, 566, '12px Arial, sans-serif', 'rgba(255,255,255,0.75)');
        centerText(ctx, picked ? 'LOCKED IN' : (side === 0 ? 'A/D switch · F confirm' : '←/→ switch · , confirm'), px + 245, 594, 'bold 15px Arial, sans-serif', picked ? accent : '#ffffff');
      }
      centerText(ctx, 'Same fighter twice? The second picker wears the alt colours.', 640, 622, '14px Arial, sans-serif', 'rgba(255,255,255,0.65)');
      centerText(ctx, 'Mirror match: Vexa turns magenta/gold, Bram turns emerald/obsidian.', 640, 646, '14px Arial, sans-serif', 'rgba(255,255,255,0.65)');
    },

    // ROUND_INTRO: ROUND 1 counts down to FIGHT!
    drawIntro: function (ctx, game) {
      var f = game.introFrame;
      ctx.fillStyle = 'rgba(6,4,16,0.35)';
      ctx.fillRect(0, 0, FB.W, FB.H);
      if (f < 60) {
        var scale = 1 + (1 - f / 60) * 0.4;
        ctx.save();
        ctx.translate(640, 320);
        ctx.scale(scale, scale);
        centerText(ctx, 'ROUND ' + game.round, 0, 0, 'bold 84px Arial Black, Arial, sans-serif', '#ffffff');
        ctx.restore();
        centerText(ctx, game.p1.name + '  VS  ' + game.p2.name, 640, 380, 'bold 24px Arial, sans-serif', '#ffd76a');
      } else {
        ctx.save();
        ctx.shadowColor = '#ff6b1a';
        ctx.shadowBlur = 34;
        centerText(ctx, 'FIGHT!', 640, 340, 'bold 110px Arial Black, Arial, sans-serif', '#ff5a4e');
        ctx.restore();
      }
    },

    // ROUND_END: slow-mo K.O.! / TIME OVER banner with the round winner.
    drawRoundEnd: function (ctx, game) {
      ctx.fillStyle = 'rgba(6,4,16,0.35)';
      ctx.fillRect(0, 0, FB.W, FB.H);
      var label = game.roundEndReason === 'timeout' ? 'TIME OVER' : 'K.O.!';
      var color = game.roundEndReason === 'timeout' ? '#ffd76a' : '#ff5a4e';
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = 34;
      centerText(ctx, label, 640, 320, 'bold 110px Arial Black, Arial, sans-serif', color);
      ctx.restore();
      if (game.roundWinner) {
        centerText(ctx, game.roundWinner.name + ' TAKES ROUND ' + game.round, 640, 380, 'bold 28px Arial, sans-serif', '#ffffff');
      } else {
        centerText(ctx, 'DOUBLE K.O. — NO ROUND AWARDED', 640, 380, 'bold 28px Arial, sans-serif', '#ffffff');
      }
    },

    // MATCH_END: winner pose line, final rounds, rematch / select hints.
    drawMatchEnd: function (ctx, game) {
      ctx.fillStyle = 'rgba(6,4,16,0.55)';
      ctx.fillRect(0, 0, FB.W, FB.H);
      var winner = game.matchWinner;
      centerText(ctx, 'PLAYER ' + winner.player + ' WINS', 640, 210, 'bold 76px Arial Black, Arial, sans-serif', '#ffd76a');
      centerText(ctx, winner.name + ' — ' + winner.title + ' — takes the foundry', 640, 262, 'bold 24px Arial, sans-serif', '#ffffff');
      centerText(ctx, 'ROUNDS  ' + game.p1.roundsWon + '  —  ' + game.p2.roundsWon, 640, 330, 'bold 30px Arial, sans-serif', '#ffffff');
      if (Math.floor(game.time * 1.6) % 2 === 0) {
        centerText(ctx, 'PRESS ENTER FOR AN INSTANT REMATCH', 640, 420, 'bold 26px Arial, sans-serif', '#7df9ff');
      }
      centerText(ctx, 'ESC — BACK TO CHARACTER SELECT', 640, 462, '18px Arial, sans-serif', 'rgba(255,255,255,0.75)');
    },
  };

  FB.Screens = Screens;
})();
