// FORGEBREAKER config: every tunable number in one place.
// Canvas, arena, physics, timer, meter and the full move tables for both
// fighters. Moves are data: each entry is one attack with its frame
// lifecycle (startup / active / recovery in 60 fps ticks), reach, damage,
// knockback, height class and meter cost. The combat code in physics.js
// reads only this table, so tuning a move never touches the engine.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  FB.W = 1280;
  FB.H = 720;
  FB.FLOOR_Y = 600;          // y of the bridge deck the fighters stand on
  FB.ARENA_LEFT = 70;        // fighters may not walk past these walls
  FB.ARENA_RIGHT = 1210;
  FB.GRAVITY = 0.9;          // px per tick squared, applied while airborne
  FB.JUMP_VY = -17;          // launch velocity of a jump
  FB.FIXED_DT = 1 / 60;      // fixed-step tick length in seconds
  FB.ROUND_TIME = 99;        // seconds on the round timer
  FB.ROUNDS_TO_WIN = 2;      // first to two rounds takes the match
  FB.INTRO_FRAMES = 90;      // ROUND 1 banner before FIGHT!
  FB.END_FRAMES = 120;       // slow-mo banner after a KO or time over

  FB.HITSTOP = { light: 4, heavy: 7, special: 12, super: 12 };
  FB.METER_MAX = 100;
  FB.SPECIAL_COST = 35;
  FB.SUPER_COST = 100;
  FB.METER_ON_HIT = 8;       // attacker meter for landing a normal
  FB.METER_ON_BLOCKED = 4;   // attacker meter for a blocked normal
  FB.METER_ON_TAKEN = 6;     // defender meter for taking damage
  FB.CHIP_SPECIAL = 0.20;    // specials and supers chip for 20% when blocked

  // Height classes decide the guard game:
  //   mid      — blocked by a standing or a crouching guard
  //   low      — beats a standing guard, loses to a crouching guard
  //   overhead — beats a crouching guard, loses to a standing guard
  FB.HEIGHT = { MID: 'mid', LOW: 'low', OVERHEAD: 'overhead' };

  // One move table per fighter. Fields:
  //   key: input that fires it (light, heavy, special, lowLight, lowHeavy,
  //        fwdHeavy, airAttack, super)
  //   name, height, startup, active, recovery, reach (px from fighter edge),
  //   damage, knockback (px per tick), launch (extra upward velocity),
  //   kind (light/heavy/special/super, drives hitstop and sound),
  //   cost (meter), projectile / lunge / pillar (special behaviour).
  FB.MOVES = {
    vexa: [
      { key: 'light',    name: 'Arc Jab',        height: 'mid',      startup: 4,  active: 3,  recovery: 7,  reach: 78,  damage: 50,  knockback: 4,  launch: 0, kind: 'light' },
      { key: 'heavy',    name: 'Plasma Kick',    height: 'mid',      startup: 9,  active: 4,  recovery: 15, reach: 105, damage: 95,  knockback: 9,  launch: 0, kind: 'heavy' },
      { key: 'lowLight', name: 'Low Spark',      height: 'low',      startup: 5,  active: 3,  recovery: 8,  reach: 82,  damage: 45,  knockback: 3,  launch: 0, kind: 'light' },
      { key: 'lowHeavy', name: 'Slide Sweep',    height: 'low',      startup: 10, active: 5,  recovery: 19, reach: 115, damage: 85,  knockback: 11, launch: 0, kind: 'heavy' },
      { key: 'fwdHeavy', name: 'Volt Uppercut',  height: 'mid',      startup: 7,  active: 6,  recovery: 20, reach: 85,  damage: 110, knockback: 12, launch: -11, kind: 'heavy' },
      { key: 'airAttack',name: 'Diving Kick',    height: 'overhead', startup: 6,  active: 8,  recovery: 10, reach: 88,  damage: 75,  knockback: 6,  launch: 0, kind: 'light' },
      { key: 'special',  name: 'Arc Bolt',       height: 'mid',      startup: 11, active: 4,  recovery: 18, reach: 70,  damage: 100, knockback: 8,  launch: 0, kind: 'special', cost: 35, projectile: true },
      { key: 'super',    name: 'Overdrive Surge',height: 'mid',      startup: 10, active: 10, recovery: 24, reach: 160, damage: 220, knockback: 18, launch: 0, kind: 'super', cost: 100, lunge: true },
      { key: 'guard',    name: 'Aegis Guard',    height: 'mid',      startup: 1,  active: 999, recovery: 3, reach: 0, damage: 0, knockback: 0, launch: 0, kind: 'guard' },
    ],
    bram: [
      { key: 'light',    name: 'Iron Jab',       height: 'mid',      startup: 6,  active: 4,  recovery: 9,  reach: 92,  damage: 65,  knockback: 6,  launch: 0, kind: 'light' },
      { key: 'heavy',    name: 'Piston Kick',    height: 'mid',      startup: 12, active: 5,  recovery: 18, reach: 125, damage: 120, knockback: 13, launch: 0, kind: 'heavy' },
      { key: 'lowLight', name: 'Anvil Tap',      height: 'low',      startup: 7,  active: 4,  recovery: 10, reach: 95,  damage: 55,  knockback: 4,  launch: 0, kind: 'light' },
      { key: 'lowHeavy', name: 'Slag Sweep',     height: 'low',      startup: 13, active: 6,  recovery: 22, reach: 132, damage: 105, knockback: 14, launch: 0, kind: 'heavy' },
      { key: 'fwdHeavy', name: 'Furnace Uppercut', height: 'mid',    startup: 10, active: 6,  recovery: 23, reach: 100, damage: 135, knockback: 15, launch: -12, kind: 'heavy' },
      { key: 'airAttack',name: 'Hammer Drop',    height: 'overhead', startup: 8,  active: 9,  recovery: 12, reach: 102, damage: 95,  knockback: 9,  launch: 0, kind: 'light' },
      { key: 'special',  name: 'Molten Charge',  height: 'mid',      startup: 13, active: 8,  recovery: 21, reach: 130, damage: 135, knockback: 16, launch: 0, kind: 'special', cost: 35, lunge: true },
      { key: 'super',    name: 'Crucible Quake', height: 'mid',      startup: 12, active: 10, recovery: 26, reach: 195, damage: 255, knockback: 22, launch: -6, kind: 'super', cost: 100, pillar: true },
      { key: 'guard',    name: 'Bastion Guard',  height: 'mid',      startup: 1,  active: 999, recovery: 4, reach: 0, damage: 0, knockback: 0, launch: 0, kind: 'guard' },
    ],
  };

  // Zero hand collision: the two players never share a key.
  // P1 on the left hand (A/D/W/S + F/G/H/T), P2 on arrows + comma row.
  FB.KEYS = {
    p1: {
      left: 'KeyA', right: 'KeyD', up: 'KeyW', down: 'KeyS',
      light: 'KeyF', heavy: 'KeyG', special: 'KeyH', block: 'KeyT',
      confirm: ['Enter', 'KeyF'],
    },
    p2: {
      left: 'ArrowLeft', right: 'ArrowRight', up: 'ArrowUp', down: 'ArrowDown',
      light: ['Comma', 'Numpad1'], heavy: ['Period', 'Numpad2'],
      special: ['Slash', 'Numpad3'], block: ['KeyM', 'Numpad0'],
      confirm: ['Enter', 'Slash'],
    },
  };

  // Keys the page must never let scroll or otherwise steal.
  FB.SWALLOW_KEYS = [
    'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown',
    'Space', 'Slash', 'Comma', 'Period',
  ];

  FB.ROSTER = {
    vexa: {
      id: 'vexa', name: 'VEXA', title: 'Arc-Runner',
      hp: 1000, walk: 6.2, height: 148, width: 54,
      desc: 'Fast rushdown zoner. Plasma gauntlets, kinetic scarf.',
      stats: { speed: 5, power: 3, range: 4 },
    },
    bram: {
      id: 'bram', name: 'BRAM', title: 'Kiln-Warden',
      hp: 1150, walk: 4.7, height: 168, width: 72,
      desc: 'Heavy bruiser. Furnace pauldrons, forge-gauntlets.',
      stats: { speed: 2, power: 5, range: 3 },
    },
  };

  // Palettes: base colours per fighter, plus the mirror-match alt palette
  // the loser-side fighter wears when both players pick the same fighter.
  FB.PALETTES = {
    vexa: {
      main: '#00e5ff', glow: '#7df9ff', dark: '#0a2a4a', trim: '#ffffff',
      skin: '#1b2b3a', visor: '#aefcff',
    },
    vexaAlt: {
      main: '#ff2fb3', glow: '#ffb3e2', dark: '#3d0a2e', trim: '#ffd76a',
      skin: '#2b1b2e', visor: '#ffe9a8',
    },
    bram: {
      main: '#ff6b1a', glow: '#ffb347', dark: '#3a0f08', trim: '#ffd9a0',
      skin: '#2e211a', visor: '#ffe08a',
    },
    bramAlt: {
      main: '#19c37d', glow: '#8affc1', dark: '#08231a', trim: '#e8e8e8',
      skin: '#1a2620', visor: '#c8ffe0',
    },
  };
})();
