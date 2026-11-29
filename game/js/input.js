// FORGEBREAKER input: dual-player keyboard state with edge detection.
// Two players share one keyboard and never share a key (see config.js),
// so both can hold keys at once with no hand collision. Each frame the
// game reads held() for movement and pressed() for one-shot actions
// (attacks, jump, confirm); pressed() is true only on the frame the key
// went down. A mouse click counts as a confirm for menu screens.
(function () {
  'use strict';

  var FB = window.FB || (window.FB = {});

  var down = {};        // code -> true while the physical key is held
  var pressedEdge = {}; // code -> true only on the frame it went down
  var clickEdge = false;
  var anyKeyEdge = false;

  function codeList(entry) {
    return Array.isArray(entry) ? entry : [entry];
  }

  function bindFor(player) {
    return FB.KEYS[player === 1 ? 'p1' : 'p2'];
  }

  function isDown(code) { return !!down[code]; }

  var Input = {
    // Call once at boot: installs the listeners and unlocks audio on the
    // first keypress (browsers require a gesture before sound may play).
    init: function () {
      window.addEventListener('keydown', function (e) {
        if (FB.SWALLOW_KEYS.indexOf(e.code) !== -1) e.preventDefault();
        if (e.repeat) return;
        if (!down[e.code]) {
          pressedEdge[e.code] = true;
          anyKeyEdge = true;
        }
        down[e.code] = true;
        if (FB.Audio) FB.Audio.unlock();
      });
      window.addEventListener('keyup', function (e) {
        down[e.code] = false;
      });
      window.addEventListener('blur', function () {
        down = {};
      });
      window.addEventListener('mousedown', function () {
        clickEdge = true;
        anyKeyEdge = true;
        if (FB.Audio) FB.Audio.unlock();
      });
    },

    // Held-state for one action of one player (1 or 2).
    held: function (player, action) {
      var keys = codeList(bindFor(player)[action]);
      for (var i = 0; i < keys.length; i++) {
        if (isDown(keys[i])) return true;
      }
      return false;
    },

    // Edge (just pressed this frame) for one action of one player.
    pressed: function (player, action) {
      var keys = codeList(bindFor(player)[action]);
      for (var i = 0; i < keys.length; i++) {
        if (pressedEdge[keys[i]]) return true;
      }
      return false;
    },

    // Edge for one raw physical key code (used where two players share a
    // key, such as Enter confirming the select one player at a time).
    pressedCode: function (code) { return !!pressedEdge[code]; },

    // Any key or click went down this frame (menu advance).
    anyPressed: function () { return anyKeyEdge || clickEdge; },

    // A mouse click went down this frame.
    clickPressed: function () { return clickEdge; },

    // End-of-frame housekeeping: edges live exactly one tick.
    endFrame: function () {
      pressedEdge = {};
      clickEdge = false;
      anyKeyEdge = false;
    },
  };

  FB.Input = Input;
})();
