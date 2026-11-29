// FORGEBREAKER render: the foundry stage, the fighters, the HUD and the
// effects. Everything is Canvas 2D vector art drawn fresh every frame —
// no image files. Fighters are articulated silhouettes: two-segment legs
// and arms, torso, head and visor, plus Vexa's kinetic scarf and Bram's
// furnace pauldrons and chest core. Poses come from the fighter state and
// the current attack's frame lifecycle, so a jab reads as a jab and a
// sweep reads as a sweep at a glance.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  // ---------- effects (sparks, rings, floating text, embers) ----------

  var Effects = {
    // A star-burst of hot sparks at the point of impact, coloured by the
    // attacker's palette; supers add a shockwave ring.
    hitSpark: function (game, defender, move) {
      var box = defender.bodyBox();
      var cx = box.x + box.w / 2;
      var cy = box.y + box.h * 0.4;
      var pal = move && move.kind === 'super' ? '#ffd76a' : '#ffffff';
      var n = move && move.kind === 'light' ? 10 : 18;
      for (var i = 0; i < n; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 2 + Math.random() * 7;
        game.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1,
          life: 14 + Math.random() * 10, maxLife: 24,
          color: i % 3 === 0 ? pal : (i % 3 === 1 ? '#ffb347' : '#ffe08a'),
          size: 2 + Math.random() * 3,
        });
      }
      if (move && (move.kind === 'special' || move.kind === 'super')) {
        game.rings.push({ x: cx, y: cy, r: 6, life: 18, maxLife: 18, color: pal });
      }
      game.floaters.push({
        x: cx, y: cy - 30, text: move ? move.name : 'HIT',
        life: 40, maxLife: 40, color: '#ffffff', size: 20,
      });
      game.flashFrames = 3;
    },

    // A blocked hit: cool blue-white hex shards and a BLOCKED tag.
    blockSpark: function (game, defender, move) {
      var box = defender.bodyBox();
      var cx = defender.facing === 1 ? box.x + box.w : box.x;
      var cy = box.y + box.h * 0.55;
      for (var i = 0; i < 12; i++) {
        var a = Math.random() * Math.PI * 2;
        var sp = 2 + Math.random() * 5;
        game.sparks.push({
          x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
          life: 12 + Math.random() * 8, maxLife: 20,
          color: i % 2 ? '#7df9ff' : '#ffffff', size: 2 + Math.random() * 2,
        });
      }
      game.floaters.push({
        x: box.x + box.w / 2, y: box.y - 34, text: 'BLOCKED',
        life: 34, maxLife: 34, color: '#7df9ff', size: 17,
      });
    },
  };

  function updateEffects(game, dt) {
    var i, s;
    for (i = game.sparks.length - 1; i >= 0; i--) {
      s = game.sparks[i];
      s.x += s.vx; s.y += s.vy; s.vy += 0.25; s.life--;
      if (s.life <= 0) game.sparks.splice(i, 1);
    }
    for (i = game.rings.length - 1; i >= 0; i--) {
      s = game.rings[i];
      s.r += 6; s.life--;
      if (s.life <= 0) game.rings.splice(i, 1);
    }
    for (i = game.floaters.length - 1; i >= 0; i--) {
      s = game.floaters[i];
      s.y -= 0.7; s.life--;
      if (s.life <= 0) game.floaters.splice(i, 1);
    }
    if (game.flashFrames > 0) game.flashFrames--;
    if (game.shake > 0) game.shake *= 0.86;
    if (game.shake < 0.3) game.shake = 0;
    // Ambient embers rise from the slag below the deck, forever.
    if (game.embers.length < 46 && Math.random() < 0.5) {
      game.embers.push({
        x: 40 + Math.random() * (FB.W - 80),
        y: FB.H + 6,
        vy: -(0.5 + Math.random() * 1.4),
        vx: (Math.random() - 0.5) * 0.4,
        life: 200 + Math.random() * 160,
        size: 1 + Math.random() * 2.4,
      });
    }
    for (i = game.embers.length - 1; i >= 0; i--) {
      s = game.embers[i];
      s.x += s.vx + Math.sin((game.time + s.life) * 0.05) * 0.3;
      s.y += s.vy;
      s.life--;
      if (s.life <= 0 || s.y < -10) game.embers.splice(i, 1);
    }
  }

  // ---------- stage ----------

  function drawStage(ctx, game) {
    var t = game.time;
    // Twilight sky.
    var sky = ctx.createLinearGradient(0, 0, 0, FB.H);
    sky.addColorStop(0, '#120e2e');
    sky.addColorStop(0.45, '#3a1c4d');
    sky.addColorStop(0.72, '#8a3b2e');
    sky.addColorStop(1, '#1a0b12');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, FB.W, FB.H);

    // Low molten sun on the horizon.
    var sun = ctx.createRadialGradient(640, 520, 10, 640, 520, 260);
    sun.addColorStop(0, 'rgba(255,190,90,0.85)');
    sun.addColorStop(0.35, 'rgba(255,110,40,0.35)');
    sun.addColorStop(1, 'rgba(255,110,40,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(340, 240, 600, 560);
    ctx.fillStyle = '#ffd9a0';
    ctx.beginPath();
    ctx.arc(640, 522, 46, 0, Math.PI * 2);
    ctx.fill();

    // Foundry skyline: smokestacks, furnace hall, glowing windows.
    ctx.fillStyle = '#1c1230';
    ctx.fillRect(0, 380, FB.W, 220);
    var stacks = [120, 300, 940, 1120];
    for (var i = 0; i < stacks.length; i++) {
      var sx = stacks[i];
      var sh = 150 + (i % 2) * 50;
      ctx.fillStyle = '#241740';
      ctx.fillRect(sx, 600 - sh - 120, 54, sh + 120);
      ctx.fillRect(sx - 6, 600 - sh - 132, 66, 14);
      // Smoke puffs drifting up from each stack.
      for (var p = 0; p < 3; p++) {
        var ph = ((t * 14 + p * 53 + i * 31) % 160);
        ctx.fillStyle = 'rgba(120,110,150,' + (0.20 - ph / 800) + ')';
        ctx.beginPath();
        ctx.arc(sx + 27 + Math.sin(ph * 0.05 + i) * 14, 600 - sh - 140 - ph, 12 + ph * 0.12, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Furnace windows: hot orange slits in the hall.
    for (var w = 0; w < 7; w++) {
      var flick = 0.55 + Math.sin(t * 3 + w * 2.1) * 0.2;
      ctx.fillStyle = 'rgba(255,' + Math.floor(120 + flick * 80) + ',40,' + flick + ')';
      ctx.fillRect(420 + w * 62, 470, 34, 66);
      ctx.fillStyle = 'rgba(20,8,20,0.85)';
      ctx.fillRect(420 + w * 62, 470, 34, 8);
    }

    // Far bridge girders.
    ctx.fillStyle = '#2c1c34';
    ctx.fillRect(0, 560, FB.W, 14);
    ctx.fillRect(0, 560, FB.W, 4);

    // Molten slag under-light below the deck.
    var slag = ctx.createLinearGradient(0, FB.FLOOR_Y, 0, FB.H);
    slag.addColorStop(0, '#3d1408');
    slag.addColorStop(0.25, '#7a2408');
    slag.addColorStop(1, '#160404');
    ctx.fillStyle = slag;
    ctx.fillRect(0, FB.FLOOR_Y, FB.W, FB.H - FB.FLOOR_Y);
    // Bubbling slag highlights.
    for (var b = 0; b < 10; b++) {
      var bx = (b * 137 + 40) % FB.W;
      var pulse = 0.25 + Math.sin(t * 2 + b * 1.7) * 0.15;
      ctx.fillStyle = 'rgba(255,120,30,' + pulse + ')';
      ctx.beginPath();
      ctx.ellipse(bx, FB.FLOOR_Y + 46 + (b % 3) * 26, 26 + (b % 4) * 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Riveted steel deck.
    var deck = ctx.createLinearGradient(0, FB.FLOOR_Y - 26, 0, FB.FLOOR_Y + 8);
    deck.addColorStop(0, '#4a4a58');
    deck.addColorStop(0.5, '#33333f');
    deck.addColorStop(1, '#1e1e28');
    ctx.fillStyle = deck;
    ctx.fillRect(0, FB.FLOOR_Y - 26, FB.W, 34);
    ctx.fillStyle = '#6a6a7a';
    ctx.fillRect(0, FB.FLOOR_Y - 26, FB.W, 3);
    ctx.fillStyle = '#191922';
    for (var r = 0; r < 32; r++) {
      ctx.beginPath();
      ctx.arc(20 + r * 40, FB.FLOOR_Y - 8, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---------- fighters ----------

  // Limb helper: a thick round-capped line from (x1,y1) to (x2,y2).
  function limb(ctx, x1, y1, x2, y2, width, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Draw one fighter. Local space: origin at the feet, facing right.
  // `ghost` draws a flat dark silhouette (floor reflection).
  function drawFighter(ctx, f, time, ghost) {
    var pal = ghost ? null : f.palette;
    var main = ghost ? '#000000' : pal.main;
    var dark = ghost ? '#000000' : pal.dark;
    var trim = ghost ? '#000000' : pal.trim;
    var glow = ghost ? '#000000' : pal.glow;
    var skin = ghost ? '#000000' : pal.skin;

    var h = f.bodyH;
    var crouch = f.crouching && !f.airborne;
    var walkSwing = f.state === 'walk' ? Math.sin(f.walkPhase) : 0;
    var idleBob = Math.sin(time * 2.2 + f.idlePhase) * 2;
    var squash = f.landSquash > 0 ? 1 - (f.landSquash / 5) * 0.12 : 1;
    var stretch = f.airborne ? 1.04 : 1;

    ctx.save();
    ctx.translate(f.x, f.y);
    if (f.state === 'ko') {
      // Fallen: rotate the whole body onto the deck.
      ctx.rotate(f.facing * -Math.PI / 2 * f.koFall);
      ctx.translate(0, -6 * f.koFall);
    }
    ctx.scale(f.facing, 1);
    ctx.scale(1, squash * stretch);

    var hipY = -h * 0.48;
    var shoulderY = -h * 0.82;
    var headY = -h * 0.94;
    if (crouch) { hipY += 18; shoulderY += 22; headY += 20; }
    if (f.state === 'hitstun') { shoulderY -= 4; }
    var lean = 0;
    if (f.state === 'hitstun') lean = -8;
    if (f.state === 'walk') lean = 4;
    var bobY = f.airborne ? 0 : idleBob;
    shoulderY += bobY;
    headY += bobY;

    // Attack pose: where the striking limb goes, from the move key and
    // the lifecycle phase (wind-up -> active smear -> recovery).
    var prog = f.attackProgress();
    var atk = f.attack;
    var armReach = 0, armUp = 0, legReach = 0, legUp = 0, bodyLean = 0;
    if (atk && prog !== null) {
      var active = prog >= atk.startup / (atk.startup + atk.active + atk.recovery) &&
        prog < (atk.startup + atk.active) / (atk.startup + atk.active + atk.recovery);
      var ext = active ? 1 : (prog < 0.4 ? prog / 0.4 * 0.55 : 1 - (prog - 0.4) / 0.6 * 0.5);
      if (atk.key === 'light' || atk.key === 'lowLight') { armReach = 46 * ext; armUp = atk.key === 'lowLight' ? 26 : 0; }
      if (atk.key === 'heavy' || atk.key === 'lowHeavy') { legReach = 62 * ext; legUp = atk.key === 'lowHeavy' ? 30 : 6; bodyLean = -6 * ext; }
      if (atk.key === 'fwdHeavy') { armReach = 18 * ext; armUp = -58 * ext; bodyLean = -8 * ext; }
      if (atk.key === 'airAttack') { legReach = 40 * ext; legUp = 34 * ext; }
      if (atk.key === 'special') { armReach = 50 * ext; armUp = -6; }
      if (atk.key === 'super') { armReach = 58 * ext; armUp = -20; bodyLean = 8 * ext; }
      if (atk.key === 'guard') { armReach = 10; }
    }
    shoulderY += bodyLean * 0.4;
    headY += bodyLean * 0.4;

    var hipX = 0;
    var shoulderX = 2 + bodyLean;
    var headX = 4 + bodyLean;

    // Back leg, then front leg (two segments each).
    var backSwing = f.airborne ? -14 : -walkSwing * 16;
    var frontSwing = f.airborne ? 18 : walkSwing * 16;
    if (crouch) { backSwing = -8; frontSwing = 10; }
    if (f.state === 'hitstun') { backSwing = -20; frontSwing = -8; }
    limb(ctx, hipX, hipY, hipX - 14 + backSwing, -h * 0.24, 13, dark);
    limb(ctx, hipX - 14 + backSwing, -h * 0.24, hipX - 20 + backSwing * 1.4, 0, 11, dark);
    limb(ctx, hipX, hipY, hipX + 16 + frontSwing + legReach * 0.4, -h * 0.24 - legUp * 0.5, 14, skin);
    limb(ctx, hipX + 16 + frontSwing + legReach * 0.4, -h * 0.24 - legUp * 0.5, hipX + 26 + frontSwing + legReach, -legUp, 12, skin);

    // Torso: tapered plate from hips to shoulders.
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(hipX - 20, hipY + 4);
    ctx.lineTo(shoulderX - 24, shoulderY);
    ctx.lineTo(shoulderX + 24, shoulderY);
    ctx.lineTo(hipX + 20, hipY + 4);
    ctx.closePath();
    ctx.fill();
    // Chest trim / core.
    if (f.id === 'bram') {
      ctx.fillStyle = ghost ? '#000000' : glow;
      ctx.beginPath();
      ctx.arc(shoulderX, shoulderY + (hipY - shoulderY) * 0.45, 9 + Math.sin(time * 4) * 1.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = trim;
      ctx.fillRect(shoulderX - 16, shoulderY + 10, 32, 4);
    }

    // Pauldrons for Bram, slim shoulder pads for Vexa.
    var padR = f.id === 'bram' ? 17 : 11;
    ctx.fillStyle = main;
    ctx.beginPath();
    ctx.arc(shoulderX - 22, shoulderY + 2, padR, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(shoulderX + 20, shoulderY + 2, padR - 2, 0, Math.PI * 2);
    ctx.fill();
    if (f.id === 'bram' && !ghost) {
      // Horned furnace pauldrons: small spikes.
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.moveTo(shoulderX - 30, shoulderY - 8);
      ctx.lineTo(shoulderX - 40, shoulderY - 26);
      ctx.lineTo(shoulderX - 18, shoulderY - 14);
      ctx.closePath();
      ctx.fill();
    }

    // Back arm, then front (striking) arm.
    limb(ctx, shoulderX - 16, shoulderY + 6, shoulderX - 30, shoulderY + 34, 11, dark);
    limb(ctx, shoulderX - 30, shoulderY + 34, shoulderX - 26, shoulderY + 58, 10, dark);
    var handX = shoulderX + 22 + armReach;
    var handY = shoulderY + 30 + armUp;
    if (f.state === 'block') {
      handX = shoulderX + 26;
      handY = shoulderY + 22;
    }
    limb(ctx, shoulderX + 16, shoulderY + 6, shoulderX + 26 + armReach * 0.6, shoulderY + 26 + armUp * 0.6, 12, skin);
    limb(ctx, shoulderX + 26 + armReach * 0.6, shoulderY + 26 + armUp * 0.6, handX, handY, 11, skin);
    // Gauntlet glow at the striking fist.
    if (!ghost) {
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(handX, handY, atk && atk.kind !== 'guard' ? 10 : 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = main;
      ctx.beginPath();
      ctx.arc(handX, handY, atk && atk.kind !== 'guard' ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Head with glowing visor.
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(headX, headY, 15, 0, Math.PI * 2);
    ctx.fill();
    if (f.id === 'bram' && !ghost) {
      ctx.fillStyle = main;
      ctx.beginPath();
      ctx.moveTo(headX - 14, headY - 8);
      ctx.lineTo(headX - 24, headY - 26);
      ctx.lineTo(headX - 6, headY - 14);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(headX + 14, headY - 8);
      ctx.lineTo(headX + 24, headY - 26);
      ctx.lineTo(headX + 6, headY - 14);
      ctx.closePath();
      ctx.fill();
    }
    if (!ghost) {
      ctx.fillStyle = glow;
      ctx.fillRect(headX + 2, headY - 4, 14, 5);
    }

    // Vexa's kinetic scarf: a fluttering ribbon trailing behind.
    if (f.id === 'vexa') {
      ctx.strokeStyle = ghost ? '#000000' : main;
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(headX - 8, headY + 8);
      var wave = Math.sin(time * 6 + f.idlePhase) * 8;
      ctx.quadraticCurveTo(headX - 34, headY + 4 + wave, headX - 56, headY + 16 + wave * 1.6);
      ctx.stroke();
    }

    // Active-frame smear arc: the readable telegraph of a strike.
    if (atk && f.isAttackActive() && !ghost) {
      ctx.strokeStyle = glow;
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 5;
      ctx.beginPath();
      var ax = shoulderX + 20;
      var ay = shoulderY + 20 + armUp;
      ctx.arc(ax, ay, 44, -0.9, 0.9);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Hit flash: the body blinks white for a few frames after a hit.
    if (f.flash > 0 && !ghost) {
      ctx.globalAlpha = clamp(f.flash / 6, 0, 1) * 0.55;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(headX, headY - 60, 46, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Guard hex-shield in front of a blocking fighter.
    if (f.state === 'block' && !ghost) {
      var gx = shoulderX + 44;
      var gy = shoulderY + 34;
      ctx.strokeStyle = '#7df9ff';
      ctx.lineWidth = 3;
      ctx.globalAlpha = 0.9;
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        var ang = Math.PI / 3 * k - Math.PI / 6;
        var px = gx + Math.cos(ang) * 34;
        var py = gy + Math.sin(ang) * 40;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = 'rgba(125,249,255,0.18)';
      ctx.fill();
      ctx.globalAlpha = 1;
    }

    ctx.restore();

    // Contact shadow on the deck.
    if (!ghost && f.state !== 'ko') {
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(f.x, FB.FLOOR_Y + 4, 46, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawProjectile(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    var g = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, '#7df9ff');
    g.addColorStop(1, 'rgba(0,229,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eafcff';
    ctx.beginPath();
    ctx.ellipse(0, 0, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------- HUD ----------

  function bar(ctx, x, y, w, h, frac, color, flip) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
    ctx.fillStyle = '#2a0a12';
    ctx.fillRect(x, y, w, h);
    var fw = Math.max(0, w * clamp(frac, 0, 1));
    ctx.fillStyle = color;
    if (flip) ctx.fillRect(x + w - fw, y, fw, h);
    else ctx.fillRect(x, y, fw, h);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(x, y, w, 2);
  }

  function drawHUD(ctx, game) {
    var p1 = game.p1, p2 = game.p2;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';

    // Health bars.
    bar(ctx, 40, 26, 480, 22, p1.hp / p1.maxHp, '#00e5ff', false);
    bar(ctx, 760, 26, 480, 22, p2.hp / p2.maxHp, '#ff6b1a', true);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.fillText(p1.name, 40, 70);
    ctx.textAlign = 'right';
    ctx.fillText(p2.name, 1240, 70);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '13px Arial, sans-serif';
    ctx.fillText(p1.title, 40, 88);
    ctx.textAlign = 'right';
    ctx.fillText(p2.title, 1240, 88);
    ctx.textAlign = 'left';

    // Round pips.
    for (var i = 0; i < FB.ROUNDS_TO_WIN; i++) {
      ctx.fillStyle = i < p1.roundsWon ? '#ffd76a' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(52 + i * 22, 104, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i < p2.roundsWon ? '#ffd76a' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(1228 - i * 22, 104, 7, 0, Math.PI * 2); ctx.fill();
    }

    // Timer in the middle.
    var secs = Math.ceil(game.timerFrames / 60);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath();
    ctx.arc(640, 44, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fillStyle = secs <= 10 ? '#ff5a4e' : '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(secs), 640, 55);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.font = '11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('ROUND ' + game.round, 640, 92);
    ctx.textAlign = 'left';

    // Meter bars, bottom corners. Full meter glows: SUPER READY.
    var m1 = p1.meter / FB.METER_MAX;
    var m2 = p2.meter / FB.METER_MAX;
    bar(ctx, 40, 668, 300, 14, m1, m1 >= 1 ? '#ffd76a' : '#00b3d8', false);
    bar(ctx, 940, 668, 300, 14, m2, m2 >= 1 ? '#ffd76a' : '#ff8c2e', true);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText(p1.meter >= FB.SUPER_COST ? 'SUPER READY — DOWN + SPECIAL' : 'METER ' + Math.floor(p1.meter), 40, 660);
    ctx.textAlign = 'right';
    ctx.fillText(p2.meter >= FB.SUPER_COST ? 'SUPER READY — DOWN + SPECIAL' : 'METER ' + Math.floor(p2.meter), 1240, 660);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.6)';
    ctx.font = '12px Arial, sans-serif';
    ctx.fillText('P1  A/D move · F light · G heavy · H special · T block', 40, 700);
    ctx.textAlign = 'right';
    ctx.fillText('P2  ←/→ move · , light · . heavy · / special · M block', 1240, 700);
    ctx.textAlign = 'left';
  }

  // ---------- top-level draw ----------

  function draw(game) {
    var ctx = game.ctx;
    updateEffects(game, FB.FIXED_DT);
    ctx.save();
    if (game.shake > 0) {
      ctx.translate((Math.random() - 0.5) * game.shake, (Math.random() - 0.5) * game.shake);
    }
    drawStage(ctx, game);

    // Floor reflections: flat dark ghosts of both fighters under the deck.
    // Mirrored about y = FLOOR_Y + 8 and squashed to 45% height.
    ctx.save();
    ctx.globalAlpha = 0.10;
    ctx.translate(0, (FB.FLOOR_Y + 8) * 1.45);
    ctx.scale(1, -0.45);
    drawFighter(ctx, game.p1, game.time, true);
    drawFighter(ctx, game.p2, game.time, true);
    ctx.restore();

    drawFighter(ctx, game.p2, game.time, false);
    drawFighter(ctx, game.p1, game.time, false);

    for (var i = 0; i < game.projectiles.length; i++) drawProjectile(ctx, game.projectiles[i]);

    // Sparks, rings, floating combat text.
    for (var s = 0; s < game.sparks.length; s++) {
      var sp = game.sparks[s];
      ctx.globalAlpha = clamp(sp.life / sp.maxLife, 0, 1);
      ctx.fillStyle = sp.color;
      ctx.fillRect(sp.x - sp.size / 2, sp.y - sp.size / 2, sp.size, sp.size);
    }
    ctx.globalAlpha = 1;
    for (var r = 0; r < game.rings.length; r++) {
      var rg = game.rings[r];
      ctx.globalAlpha = clamp(rg.life / rg.maxLife, 0, 1) * 0.8;
      ctx.strokeStyle = rg.color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(rg.x, rg.y, rg.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    for (var f = 0; f < game.floaters.length; f++) {
      var fl = game.floaters[f];
      ctx.globalAlpha = clamp(fl.life / fl.maxLife, 0, 1);
      ctx.fillStyle = fl.color;
      ctx.font = 'bold ' + fl.size + 'px Arial, sans-serif';
      ctx.fillText(fl.text, fl.x, fl.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    drawHUD(ctx, game);

    // White hit flash on the frames right after a big hit lands.
    if (game.flashFrames > 0) {
      ctx.fillStyle = 'rgba(255,255,255,' + (game.flashFrames * 0.05) + ')';
      ctx.fillRect(0, 0, FB.W, FB.H);
    }
    ctx.restore();
  }

  FB.Effects = Effects;
  FB.Render = { draw: draw, drawFighter: drawFighter, drawStage: drawStage };
})();
