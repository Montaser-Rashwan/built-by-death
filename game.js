/* كل موتة بتبني — Built by Death
   Plain HTML5 canvas game. No frameworks, no build step, no external assets.
   Every death leaves a solid block where the player died; the level builds itself out of your failures. */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) { module.exports = api; }
  else {
    root.BBD = api;
    if (root.document) {
      if (root.document.readyState === 'loading') {
        root.document.addEventListener('DOMContentLoaded', function () { api.boot(); });
      } else { api.boot(); }
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  /* ------------------------------------------------------------------ *
   *  Tuning
   * ------------------------------------------------------------------ */
  var TILE = 24;            // grid unit
  var FLOOR_Y = 348;        // top surface of the ground
  var VIEW_H = 392;         // logical height of the viewport
  var PW = 22, PH = 28;     // player box
  var BLOCK = 24;           // death block size
  var RUN = 232;            // auto-run speed px/s
  var GRAV = 1950;
  var HOLD_GRAV = 1280;     // lighter gravity while holding jump and rising
  var JUMP_V = -645;
  var MAX_HOLD = 0.22;
  var MAX_FALL = 1500;
  var COYOTE = 0.09;        // grace after leaving a ledge
  var STEP_UP = 24;         // you walk up your own one-block steps instead of stopping dead        // grace after leaving a ledge
  var DEAD_TIME = 0.45;     // freeze before respawn
  var KILL_Y = FLOOR_Y + 48;// falling below this is death
  var MAX_BLOCKS = 700;
  var MAX_COLUMN = 4;       // bodies in one column before the pile sinks: never a prison
  var STUCK_HINT = 1.4;     // seconds blocked by your own blocks before the hint

  /* ------------------------------------------------------------------ *
   *  Level authoring helpers (tile units; y counts up from the floor)
   * ------------------------------------------------------------------ */
  function F(x, w) {                                   // floor slab
    return { x: x * TILE, y: FLOOR_Y, w: w * TILE, h: 260 };
  }
  function S(x, y, w, h) {                             // solid box, y = tiles above floor to its bottom
    return { x: x * TILE, y: FLOOR_Y - y * TILE - h * TILE, w: w * TILE, h: h * TILE };
  }
  function K(x, w, y) {                                // spike strip sitting at y tiles above the floor
    y = y || 0;
    return { x: x * TILE, y: FLOOR_Y - y * TILE - 12, w: w * TILE, h: 12 };
  }
  function EX(x, y) {                                  // exit door, y = tiles above floor
    y = y || 0;
    return { x: x * TILE, y: FLOOR_Y - y * TILE - 3 * TILE, w: 2 * TILE, h: 3 * TILE };
  }

  /* ------------------------------------------------------------------ *
   *  Levels: 12 hand-designed rooms, each teaching one idea
   * ------------------------------------------------------------------ */
  var LEVELS = [
    { // 1 — jump at all
      name: { en: 'First Steps', ar: 'الخطوة الأولى' },
      hint: { en: 'Tap or press Space to jump. Hold for a higher jump.', ar: 'اضغط على الشاشة أو المسافة للقفز. استمر بالضغط لقفزة أعلى.' },
      width: 44,
      solids: [F(0, 18), F(22, 22)],
      spikes: [K(30, 2)],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(40)
    },
    { // 2 — a gap wider than a jump fills with your bodies
      name: { en: 'The Pit', ar: 'الحفرة' },
      hint: { en: 'That gap is wider than your jump. Your body will fill it.', ar: 'الفجوة أوسع من قفزتك. جسدك هو اللي هيملاها.' },
      width: 52,
      solids: [F(0, 16), F(25, 27)],
      spikes: [],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(48)
    },
    { // 3 — a wall you stack against
      name: { en: 'The Wall', ar: 'الجدار' },
      hint: { en: 'Hit the wall and your fall becomes a step.', ar: 'اضرب الجدار، ووقعتك بتتحول لدرجة.' },
      width: 46,
      solids: [F(0, 46), S(22, 0, 4, 1), S(26, 0, 1, 6.5)],
      spikes: [],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(42)
    },
    { // 4 — one body is not enough
      name: { en: 'Two Bodies', ar: 'جسدان' },
      hint: { en: 'One body is not enough here.', ar: 'جسد واحد مش كفاية هنا.' },
      width: 58,
      solids: [F(0, 18), F(35, 23)],
      spikes: [],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(54)
    },
    { // 5 — the pile you made earlier is the step you need now
      name: { en: 'The Step', ar: 'الدرجة' },
      hint: { en: 'The pit you filled is the stair you climb.', ar: 'الحفرة اللي مليتها هي السلم اللي هتطلع بيه.' },
      width: 62,
      solids: [F(0, 20), S(28, 0, 34, 1)],
      spikes: [],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(56, 2)
    },
    { // 6 — you cannot clear all the spikes in one jump
      name: { en: 'Spikes', ar: 'الشوك' },
      hint: { en: 'You cannot clear all the spikes in one jump. Make a stone of yourself.', ar: 'مش هتعدي الشوك كله بقفزة واحدة. اعمل من نفسك حجر.' },
      width: 54,
      solids: [F(0, 54)],
      spikes: [K(20, 9)],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(50)
    },
    { // 7 — too many blocks trap you
      name: { en: 'The Tunnel', ar: 'النفق' },
      hint: { en: 'Low ceiling: tap lightly. Your blocks can seal this tunnel.', ar: 'سقف واطي: اضغط خفيف. بلوكاتك ممكن تسد النفق.' },
      width: 50,
      solids: [F(0, 50), S(15, 2.5, 11, 6)],
      spikes: [K(21, 2)],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(46)
    },
    { // 8 — build a bridge out of failure
      name: { en: 'The Chasm', ar: 'الهاوية' },
      hint: { en: 'Build your bridge out of failure.', ar: 'ابني كوبري من فشلك.' },
      width: 68,
      solids: [F(0, 20), F(40, 28)],
      spikes: [],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(63)
    },
    { // 9 — step by step up a tall wall
      name: { en: 'The Tall Wall', ar: 'الجدار العالي' },
      hint: { en: 'Climb the wall on your own bodies, then do not fall.', ar: 'اطلع الجدار على جثثك، وبعدها خلي بالك من الحفرة.' },
      width: 52,
      solids: [F(0, 34), S(22, 0, 4, 1), S(26, 0, 1, 6.5), F(40, 12)],
      spikes: [],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(47)
    },
    { // 10 — two gaps, one small island
      name: { en: 'The Split', ar: 'الشق' },
      hint: { en: 'Two gaps, one island, and spikes on it.', ar: 'فجوتين وجزيرة واحدة، وعليها شوك.' },
      width: 62,
      solids: [F(0, 16), F(24, 8), F(40, 22)],
      spikes: [K(26, 3)],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(56)
    },
    { // 11 — a spike floor you must raise until you can leave
      name: { en: 'The Spike Floor', ar: 'أرضية الشوك' },
      hint: { en: 'Fill the spike floor until you can climb out.', ar: 'املأ أرضية الشوك لحد ما تقدر تطلع منها.' },
      width: 58,
      solids: [F(0, 18), F(30, 28)],
      spikes: [K(18, 12, -2)],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(52)
    },
    { // 12 — everything at once
      name: { en: 'Everything', ar: 'كل حاجة' },
      hint: { en: 'Pit, wall, spikes. All of it is yours now.', ar: 'حفرة، جدار، شوك. كله بقى ملكك.' },
      width: 78,
      solids: [F(0, 16), F(24, 10), F(44, 34), S(52, 0, 1, 5)],
      spikes: [K(28, 2)],
      start: [3 * TILE, FLOOR_Y - PH],
      exit: EX(72)
    }
  ];

  /* ------------------------------------------------------------------ *
   *  Core: pure game logic, no DOM. Used by the page and by the tests.
   * ------------------------------------------------------------------ */
  function hitRect(ax, ay, aw, ah, b) {
    return ax < b.x + b.w && ax + aw > b.x && ay < b.y + b.h && ay + ah > b.y;
  }

  function Core(levelIndex, blocks) {
    this.setLevel(levelIndex, blocks);
  }

  /* ---- solvability: can the player still reach the exit? ----
     Real physics, real geometry, a search over standing spots. Used after every
     placement and on load, so a pile can never wall the exit off. */

  /* every place the player could stand: a surface top with room to fit */
  Core.prototype.standingSpots = function () {
    var rects = this.level.solids.concat(this.blocks);
    var maxX = this.level.width * TILE;
    var step = (rects.length > 60) ? 24 : 12;
    var spots = [];
    for (var x = 0; x + PW <= maxX; x += step) {
      for (var i = 0; i < rects.length; i++) {
        var r = rects[i];
        if (x + PW <= r.x || x >= r.x + r.w) continue;
        var y = r.y - PH;
        if (y < -240) continue;
        if (this.solidHit(x, y)) continue;
        if (this.spikeHit(x, y)) continue;
        spots.push({ x: x, y: y });
      }
    }
    spots.push({ x: this.level.start[0], y: this.level.start[1] });
    return spots;
  };

  /* run one jump with the real physics from a standing spot; returns where it lands */
  Core.prototype.simulateJump = function (x, y, hold) {
    var savedP = this.p, savedState = this.state, savedDeaths = this.deaths;
    var savedPrev = this.prevJump, savedCoyote = this.coyote, savedHeld = this.jumpHeld, savedRising = this.rising;
    var savedTime = this.time, savedBlocks = this.blocks.length, savedLast = this.lastBlock, savedCause = this.deathCause;
    this.sim = true;
    this.p = { x: x, y: y, vy: 0, onGround: true };
    this.state = 'run';
    this.prevJump = false;
    this.coyote = 0;
    this.jumpHeld = 0;
    this.rising = false;
    var t = 0, dt = 1 / 120, out = null, guard = 0;
    while (t < 2.6 && guard++ < 320) {
      this.substep(dt, t < hold);
      t += dt;
      if (this.state === 'dead') { out = null; break; }
      if (hitRect(this.p.x, this.p.y, PW, PH, this.exitZone)) { out = { x: this.p.x, y: this.p.y, win: true }; break; }
      if (t > 0.09 && this.p.onGround) { out = { x: this.p.x, y: this.p.y }; break; }
    }
    this.p = savedP;
    this.state = savedState;
    this.deaths = savedDeaths;
    this.prevJump = savedPrev;
    this.coyote = savedCoyote;
    this.jumpHeld = savedHeld;
    this.rising = savedRising;
    this.time = savedTime;
    this.lastBlock = savedLast;
    this.deathCause = savedCause;
    if (this.blocks.length > savedBlocks) this.blocks.length = savedBlocks;
    this.sim = false;
    return out;
  };

  /* breadth-first search over standing spots, jumping with the real physics */
  Core.prototype.reachExit = function () {
    var spots = this.standingSpots();
    var byKey = {}, i;
    for (i = 0; i < spots.length; i++) {
      var k = Math.round(spots[i].x / 12) + ':' + Math.round(spots[i].y);
      if (!byKey[k]) byKey[k] = spots[i];
    }
    var start = { x: this.level.start[0], y: this.level.start[1] };
    var seen = {}, queue = [start], guard = 0;
    seen[Math.round(start.x / 12) + ':' + Math.round(start.y)] = 1;
    while (queue.length && guard++ < 700) {
      var cur = queue.shift();
      if (cur.x >= this.exitZone.x) return true;
      var nx = cur.x + 12, nk = Math.round(nx / 12) + ':' + Math.round(cur.y);
      if (byKey[nk] && !seen[nk]) { seen[nk] = 1; queue.push(byKey[nk]); }
      for (var h = 0; h < 3; h++) {
        var land = this.simulateJump(cur.x, cur.y, h === 0 ? 0 : (h === 1 ? 0.06 : 0.22));
        if (!land) continue;
        if (land.win) return true;
        var lk = Math.round(land.x / 12) + ':' + Math.round(land.y);
        if (!seen[lk]) { seen[lk] = 1; queue.push({ x: land.x, y: land.y }); }
      }
    }
    return false;
  };

  var emptyReach = {};
  /* is this level beatable with no blocks at all? (some levels need bodies by design) */
  Core.prototype.levelSolvableWithoutBlocks = function () {
    var key = String(this.levelIndex);
    if (emptyReach[key] === undefined) {
      var saved = this.blocks;
      this.blocks = [];
      emptyReach[key] = this.reachExit();
      this.blocks = saved;
    }
    return emptyReach[key];
  };

  /* the newest body crumbles until the exit is reachable again */
  Core.prototype.enforceSolvable = function () {
    if (!this.levelSolvableWithoutBlocks()) return false;
    var guard = 0;
    while (this.blocks.length && !this.reachExit() && guard++ < 10) {
      var newest = this.blocks[0], idx = 0;
      for (var i = 1; i < this.blocks.length; i++) {
        if (this.blocks[i].born >= newest.born) { newest = this.blocks[i]; idx = i; }
      }
      this.blocks.splice(idx, 1);
      this.lastRemoved = newest;
    }
    if (this.blocks.length && !this.reachExit()) {
      this.blocks.length = 0;   // last resort: the level must never be a dead end
      this.wiped = true;
    }
    return true;
  };

  /* runtime guarantee: a body pressing on the player crumbles rather than trapping them */
  Core.prototype.unstick = function () {
    var px = this.p.x, py = this.p.y, found = null, i, b;
    /* first: whatever is pressing on the player right now */
    for (i = 0; i < this.blocks.length; i++) {
      b = this.blocks[i];
      if (hitRect(px + PW, py - 20, 26, PH + 28, b) && (!found || b.born > found.born)) found = b;
    }
    /* otherwise: the newest body standing anywhere just ahead of them */
    if (!found) {
      for (i = 0; i < this.blocks.length; i++) {
        b = this.blocks[i];
        if (b.x > px - 24 && b.x < px + 120 && b.y > py - 140 && (!found || b.born > found.born)) found = b;
      }
    }
    if (found) {
      this.blocks.splice(this.blocks.indexOf(found), 1);
      for (var j = 0; j < this.blocks.length; j++) {
        var b2 = this.blocks[j];
        if (b2.x === found.x && b2.y < found.y) b2.y += BLOCK;
      }
      this.crumbled = found;
      this.blockedTime = 0;
      return true;
    }
    return false;
  };

  /* a column may never grow past a jump, including blocks loaded from storage */
  Core.prototype.pruneColumns = function () {
    var seenX = {}, changed = false;
    for (var i = 0; i < this.blocks.length; i++) seenX[this.blocks[i].x] = 1;
    for (var x in seenX) {
      if (!Object.prototype.hasOwnProperty.call(seenX, x)) continue;
      var px = parseInt(x, 10), guard = 0;
      while (this.columnAt(px).length > MAX_COLUMN && guard++ < 40) {
        if (this.capColumn(px)) changed = true; else break;
      }
    }
    return changed;
  };

  Core.prototype.setLevel = function (levelIndex, blocks) {
    this.levelIndex = levelIndex;
    this.level = LEVELS[levelIndex];
    // the goal is the whole last two tiles, floor to sky, so no jump can sail over it
    this.exitZone = { x: this.level.exit.x, y: -800, w: this.level.exit.w, h: 1600 };
    this.blocks = (blocks || []).map(function (b) { return { x: b.x, y: b.y, w: BLOCK, h: BLOCK, born: b.born || 0 }; });
    this.deaths = 0;
    this.time = 0;
    this.winTime = 0;
    this.lastBlock = null;
    this.deathCause = null;
    this.blockedTime = 0;
    this.sim = false;
    this.pruneColumns();
    this.enforceSolvable();
    this.respawn();
  };

  Core.prototype.respawn = function () {
    this.p = { x: this.level.start[0], y: this.level.start[1], vy: 0, onGround: false };
    this.state = 'run';
    this.deadTimer = 0;
    this.coyote = 0;
    this.jumpHeld = 0;
    this.rising = false;
    this.prevJump = false;
    this.blockedTime = 0;
    this.won = false;
  };

  Core.prototype.restart = function () {
    this.deaths = 0;
    this.time = 0;
    this.winTime = 0;
    this.lastBlock = null;
    this.deathCause = null;
    this.respawn();
  };

  Core.prototype.clearBlocks = function () {
    this.blocks.length = 0;
    this.lastBlock = null;
  };

  Core.prototype.blockAt = function (x, y) {
    for (var i = 0; i < this.blocks.length; i++) {
      if (this.blocks[i].x === x && this.blocks[i].y === y) return this.blocks[i];
    }
    return null;
  };

  /* snap a death point onto the block lattice: flush on the floor and on other blocks */
  Core.prototype.snapBlock = function (cx, cy) {
    var bx = Math.round((cx - BLOCK / 2) / BLOCK) * BLOCK;
    var k = Math.round((FLOOR_Y - (cy - BLOCK / 2)) / BLOCK);
    return { x: bx, y: FLOOR_Y - k * BLOCK };
  };

  /* A block is supported when something solid sits right under it. */
  Core.prototype.supported = function (x, y) {
    var probe = { x: x, y: y + BLOCK, w: BLOCK, h: 3 }, i;
    for (i = 0; i < this.level.solids.length; i++) if (hitRect(probe.x, probe.y, probe.w, probe.h, this.level.solids[i])) return true;
    for (i = 0; i < this.blocks.length; i++) if (hitRect(probe.x, probe.y, probe.w, probe.h, this.blocks[i])) return true;
    return false;
  };

  Core.prototype.cellSolid = function (x, y) {
    for (var i = 0; i < this.level.solids.length; i++) if (hitRect(x, y, BLOCK, BLOCK, this.level.solids[i])) return true;
    return false;
  };

  /* the body drops from the death point until it rests on something (or the bottom of the fall) */
  Core.prototype.restY = function (x, y) {
    var yy = Math.min(y, KILL_Y);
    while (yy < KILL_Y && !this.supported(x, yy)) yy += BLOCK;
    if (yy > KILL_Y) yy = KILL_Y;
    while (this.blockAt(x, yy) && yy > -720) yy -= BLOCK;
    return yy;
  };

  /* the blocks standing in one column, bottom first */
  Core.prototype.columnAt = function (x) {
    var col = [];
    for (var i = 0; i < this.blocks.length; i++) if (this.blocks[i].x === x) col.push(this.blocks[i]);
    col.sort(function (a, b) { return b.y - a.y; });
    return col;
  };

  /* a column may never grow past a jump: the oldest body dissolves and the rest sink a slot */
  Core.prototype.capColumn = function (x) {
    var col = this.columnAt(x);
    if (col.length < MAX_COLUMN) return false;
    var oldest = col[0], i;
    for (i = 1; i < col.length; i++) if (col[i].born < oldest.born) oldest = col[i];
    var idx = this.blocks.indexOf(oldest);
    if (idx >= 0) this.blocks.splice(idx, 1);
    for (i = 0; i < this.blocks.length; i++) {
      var b = this.blocks[i];
      if (b.x === x && b.y < oldest.y) b.y += BLOCK;
    }
    this.sankAt = { x: x, y: oldest.y };
    return true;
  };

  Core.prototype.die = function (cause) {
    if (this.state !== 'run') return;
    if (this.sim) { this.state = 'dead'; this.deathCause = cause; return; }
    var cx = this.p.x + PW / 2;
    var cy = this.p.y + PH / 2;
    this.deathCause = cause;
    this.deaths++;
    this.state = 'dead';
    this.deadTimer = DEAD_TIME;
    var wasReachable = this.reachExit();
    var s = this.snapBlock(cx, cy);
    var by, guard = 0;
    if (cause === 'wall') {
      // a body that hits a wall crumples back and piles up on the ground in front of it,
      // leaving a low mound you can walk up instead of a tower you cannot climb
      s.x -= BLOCK;
      this.capColumn(s.x);
      by = this.restY(s.x, FLOOR_Y - BLOCK);
      while ((this.blockAt(s.x, by) || this.cellSolid(s.x, by)) && guard++ < 24) {
        s.x -= BLOCK;
        this.capColumn(s.x);
        by = this.restY(s.x, FLOOR_Y - BLOCK);
      }
    } else {
      this.capColumn(s.x);
      by = this.restY(s.x, s.y);
      while ((this.blockAt(s.x, by) || this.cellSolid(s.x, by)) && guard++ < 24) {
        s.x -= BLOCK;
        this.capColumn(s.x);
        by = this.restY(s.x, s.y);
      }
    }
    var spawn = { x: this.level.start[0] - TILE, y: this.level.start[1] - TILE, w: PW + 2 * TILE, h: PH + 2 * TILE };
    var free = !this.blockAt(s.x, by) && !this.cellSolid(s.x, by) && this.blocks.length < MAX_BLOCKS;
    if (free && !hitRect(spawn.x, spawn.y, spawn.w, spawn.h, { x: s.x, y: by, w: BLOCK, h: BLOCK })) {
      var b = { x: s.x, y: by, w: BLOCK, h: BLOCK, fromY: s.y, born: this.time };
      this.blocks.push(b);
      this.lastBlock = b;
    } else {
      this.lastBlock = null;
    }
    if (wasReachable && !this.reachExit()) {
      // this body closed the route: it crumbles instead of trapping the player
      if (this.lastBlock) {
        var li = this.blocks.indexOf(this.lastBlock);
        if (li >= 0) this.blocks.splice(li, 1);
        this.crumbled = this.lastBlock;
        this.lastBlock = null;
      }
      this.enforceSolvable();
    }
  };

  Core.prototype.solidHit = function (x, y) {
    var lv = this.level, i;
    for (i = 0; i < lv.solids.length; i++) if (hitRect(x, y, PW, PH, lv.solids[i])) return { kind: 'geo', r: lv.solids[i] };
    for (i = 0; i < this.blocks.length; i++) if (hitRect(x, y, PW, PH, this.blocks[i])) return { kind: 'block', r: this.blocks[i] };
    return null;
  };

  Core.prototype.spikeHit = function (x, y) {
    var sp = this.level.spikes;
    for (var i = 0; i < sp.length; i++) if (hitRect(x, y, PW, PH, sp[i])) return sp[i];
    return null;
  };

  Core.prototype.step = function (dt, jump) {
    if (!(dt > 0)) return;
    var n = Math.max(1, Math.ceil(dt / 0.008));
    var sub = dt / n;
    for (var i = 0; i < n; i++) this.substep(sub, jump);
  };

  Core.prototype.substep = function (dt, jump) {
    if (this.state === 'won') { this.winTime += dt; this.time += dt; return; }
    if (this.state === 'dead') {
      this.time += dt;
      this.deadTimer -= dt;
      if (this.deadTimer <= 0) this.respawn();
      this.prevJump = jump;
      return;
    }
    this.time += dt;
    var p = this.p;
    var pressed = jump && !this.prevJump;
    this.prevJump = jump;

    /* ---- jump ---- */
    if (pressed && (p.onGround || this.coyote > 0)) {
      p.vy = JUMP_V;
      p.onGround = false;
      this.coyote = 0;
      this.jumpHeld = 0;
      this.rising = true;
    }
    if (this.rising) {
      if (!jump || p.vy >= 0) {
        // letting go early cuts the jump short: a tap is a small hop, a hold is a full leap
        if (!jump && p.vy < 0) p.vy *= 0.36;
        this.rising = false;
      } else {
        this.jumpHeld += dt;
      }
    }
    var g = (this.rising && this.jumpHeld <= MAX_HOLD) ? HOLD_GRAV : GRAV;

    /* ---- horizontal (auto-run) ---- */
    var nx = p.x + RUN * dt;
    var hx = this.solidHit(nx, p.y);
    if (hx) {
      var feet = p.y + PH, top = hx.r.y, lift = feet - top;
      var canStep = (p.onGround || this.coyote > 0) && lift > 0 && lift <= STEP_UP + 0.01 &&
                    !this.solidHit(nx, top - PH) && !this.spikeHit(nx, top - PH);
      if (canStep) {
        p.y = top - PH;
        p.x = nx;
        p.vy = 0;
        p.onGround = true;
        this.blockedTime = 0;
      } else if (hx.kind === 'geo') { this.die('wall'); return; }
      else { this.blockedTime += dt; }   // a taller pile of your own blocks stops you; it does not kill you
    } else {
      p.x = nx;
      this.blockedTime = 0;
    }

    /* ---- vertical ---- */
    p.vy = Math.min(MAX_FALL, p.vy + g * dt);
    var ny = p.y + p.vy * dt;
    var wasGround = p.onGround;
    p.onGround = false;
    if (p.vy > 0) {
      var down = this.solidHit(p.x, ny);
      if (down) {
        p.y = down.r.y - PH;
        p.vy = 0;
        p.onGround = true;
        this.coyote = 0;
      } else { p.y = ny; }
    } else if (p.vy < 0) {
      var up = this.solidHit(p.x, ny);
      if (up) { p.y = up.r.y + up.r.h; p.vy = 0; this.rising = false; }
      else { p.y = ny; }
    } else { p.y = ny; }

    if (p.onGround) { this.coyote = COYOTE; }
    else if (wasGround && this.coyote > 0) { this.coyote = Math.max(0, this.coyote - dt); }

    /* ---- hazards ---- */
    if (this.spikeHit(p.x, p.y)) { this.die('spike'); return; }
    if (p.y > KILL_Y) { this.die('fall'); return; }
    if (hitRect(p.x, p.y, PW, PH, this.exitZone)) {
      this.state = 'won';
      this.won = true;
      this.winTime = 0;
    }
  };

  /* ------------------------------------------------------------------ *
   *  Text — every visible string lives here, in both languages
   * ------------------------------------------------------------------ */
  var STR = {
    ar: {
      dir: 'rtl', htmlLang: 'ar', langButton: 'EN', soundOn: 'الصوت', soundOff: 'الصوت مقفول',
      gameName: 'مومياء',
      hook: 'مومياء — كل موتة بتبني طريقك.',
      title1: '', title2: 'مومياء',
      tagline: 'مش هتعدي المستوى وأنت سليم. كل موتة بتسيب بلوك في مكانها، وبلوكاتك هي اللي بتبني الطريق.',
      play: 'ابدأ', playAgain: 'العب من الأول', resume: 'كمّل', restart: 'أعد المستوى',
      clearOne: 'امسح بلوكات المستوى', clearAll: 'امسح كل البلوكات', menu: 'القائمة الرئيسية',
      next: 'المستوى اللي بعده', back: 'رجوع',
      levelPill: 'المستوى {n}/{m}', levelAria: 'المستوى {n}',
      deathsTip: 'عدد الموتات', deathsWord: 'موتة',
      startHint: 'هتموت كتير. ده طبيعي — كل جسد بيتحول لبلوك ثابت في المستوى.',
      pauseTitle: 'وقفة', pauseStat: 'الموتات هنا: {n} · البلوكات: {b}',
      winTitle: 'خلصت المستوى', winStat: 'موتاتك في المستوى: {n}',
      finalTitle: 'خلصت الـ 12 مستوى',
      finalSub: 'المستوى اتبنى من فشلك: {n} موتة في الرحلة كلها.',
      finalStat: 'تقدر ترجع أي مستوى وتلعب تاني ببلوكاتك.',
      stuck: 'محبوس؟ دوس زر مسح البلوكات اللي فوق.',
      clearedOne: 'مسحت بلوكات المستوى ده', clearedAll: 'مسحت كل البلوكات',
      clearBtn: 'امسح بلوكات المستوى', undo: 'تراجع', undone: 'رجّعت البلوكات',
      noBlocks: 'مفيش بلوكات في المستوى ده',
      crumbled: 'بلوك من بلوكاتك انهار علشان الطريق يفضل مفتوح',
      locked: 'مقفول', done: 'خلصته',
      levelN: 'المستوى {n}',
      tapHint: 'اضغط في أي مكان للقفز',
      muted: 'الصوت اتقفل', unmuted: 'الصوت اتفتح',
      langSwitched: 'اتحولت للعربي'
    },
    en: {
      dir: 'ltr', htmlLang: 'en', langButton: 'ع', soundOn: 'Sound on', soundOff: 'Sound off',
      gameName: 'Mummy',
      hook: 'Mummy — every death builds your path.',
      title1: '', title2: 'Mummy',
      tagline: 'You will not finish this clean. Every death leaves a block exactly where you fell, and your blocks are the path.',
      play: 'Play', playAgain: 'Start over', resume: 'Resume', restart: 'Restart level',
      clearOne: 'Clear this level\'s blocks', clearAll: 'Clear all blocks', menu: 'Main menu',
      next: 'Next level', back: 'Back',
      levelPill: 'Level {n}/{m}', levelAria: 'Level {n}',
      deathsTip: 'Deaths', deathsWord: 'deaths',
      startHint: 'You will die a lot. That is the point: every body becomes a solid block.',
      pauseTitle: 'Paused', pauseStat: 'Deaths here: {n} · Blocks: {b}',
      winTitle: 'Level clear', winStat: 'Deaths in this level: {n}',
      finalTitle: 'All 12 levels cleared',
      finalSub: 'The game was built out of your failures: {n} deaths in total.',
      finalStat: 'You can go back to any level and play it again with your blocks.',
      stuck: 'Stuck? Tap the clear-blocks button at the top.',
      clearedOne: 'Level blocks cleared', clearedAll: 'All blocks cleared',
      clearBtn: 'Clear this level\'s blocks', undo: 'Undo', undone: 'Blocks restored',
      noBlocks: 'No blocks in this level',
      crumbled: 'One of your blocks crumbled so the path stays open',
      locked: 'Locked', done: 'Cleared',
      levelN: 'Level {n}',
      tapHint: 'Tap anywhere to jump',
      muted: 'Sound off', unmuted: 'Sound on',
      langSwitched: 'Switched to English'
    }
  };

  function fmt(s, o) {
    return String(s).replace(/\{(\w+)\}/g, function (m, k) { return (o && o[k] != null) ? o[k] : m; });
  }

  /* ------------------------------------------------------------------ *
   *  Storage — localStorage with a safe fallback
   * ------------------------------------------------------------------ */
  var KEY = 'bbd.v1';
  var Store = {
    data: null,
    load: function () {
      var d = { blocks: {}, done: {}, unlocked: 1, deaths: {}, lang: null, muted: false };
      try {
        var raw = root.localStorage && root.localStorage.getItem(KEY);
        if (raw) {
          var p = JSON.parse(raw);
          if (p && typeof p === 'object') {
            d.blocks = (p.blocks && typeof p.blocks === 'object') ? p.blocks : {};
            d.done = (p.done && typeof p.done === 'object') ? p.done : {};
            d.deaths = (p.deaths && typeof p.deaths === 'object') ? p.deaths : {};
            d.unlocked = Math.max(1, Math.min(LEVELS.length, p.unlocked | 0 || 1));
            d.lang = (p.lang === 'ar' || p.lang === 'en') ? p.lang : null;
            d.muted = !!p.muted;
          }
        }
      } catch (e) { /* private mode, quota, bad json: run with defaults */ }
      this.data = d;
      return d;
    },
    save: function () {
      try { root.localStorage && root.localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
    },
    blocks: function (levelIndex) {
      var arr = this.data.blocks[String(levelIndex + 1)];
      if (!Array.isArray(arr)) return [];
      var out = [];
      for (var i = 0; i < arr.length; i++) {
        var b = arr[i];
        if (b && typeof b.x === 'number' && typeof b.y === 'number') out.push({ x: b.x, y: b.y });
      }
      return out;
    },
    setBlocks: function (levelIndex, blocks) {
      this.data.blocks[String(levelIndex + 1)] = blocks.map(function (b) { return { x: b.x, y: b.y }; });
      this.save();
    }
  };

  /* ------------------------------------------------------------------ *
   *  Sound — generated with the Web Audio API, nothing downloaded
   * ------------------------------------------------------------------ */
  var Sound = {
    ctx: null, muted: false, noiseBuf: null,
    ensure: function () {
      if (!this.ctx) {
        var AC = root.AudioContext || root.webkitAudioContext;
        if (!AC) return null;
        try { this.ctx = new AC(); } catch (e) { return null; }
      }
      if (this.ctx.state === 'suspended' && this.ctx.resume) { try { this.ctx.resume(); } catch (e) {} }
      return this.ctx;
    },
    noise: function () {
      if (this.noiseBuf) return this.noiseBuf;
      var c = this.ctx, len = Math.floor(c.sampleRate * 0.35);
      var buf = c.createBuffer(1, len, c.sampleRate);
      var d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      this.noiseBuf = buf;
      return buf;
    },
    blip: function (type, f0, f1, dur, vol, delay) {
      var c = this.ensure(); if (!c || this.muted) return;
      var t = c.currentTime + (delay || 0);
      var o = c.createOscillator(), g = c.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(c.destination);
      o.start(t); o.stop(t + dur + 0.02);
    },
    death: function () {
      var c = this.ensure(); if (!c || this.muted) return;
      var t = c.currentTime;
      var src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      src.buffer = this.noise();
      f.type = 'lowpass';
      f.frequency.setValueAtTime(2200, t);
      f.frequency.exponentialRampToValueAtTime(260, t + 0.18);
      g.gain.setValueAtTime(0.22, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      src.connect(f); f.connect(g); g.connect(c.destination);
      src.start(t); src.stop(t + 0.24);
      this.blip('square', 440, 70, 0.22, 0.1, 0);
    },
    land: function () { this.blip('sine', 190, 70, 0.11, 0.13, 0); },
    jump: function () { this.blip('triangle', 320, 480, 0.07, 0.05, 0); },
    win: function () { this.blip('sine', 520, 520, 0.1, 0.1, 0); this.blip('sine', 780, 780, 0.16, 0.1, 0.1); },
    click: function () { this.blip('sine', 420, 300, 0.05, 0.05, 0); }
  };

  /* ------------------------------------------------------------------ *
   *  Renderer — flat shapes on canvas
   * ------------------------------------------------------------------ */
  var COL = {
    bg: '#0b0d12', bg2: '#12151d', bg3: '#0e1118',
    solid: '#2a3140', solidTop: '#4c5666', solidDark: '#1b2029',
    accent: '#ff4d6a', accentDim: '#7e2a3a', accentSoft: '#ff8a9c',
    ink: '#eef1f7', dim: '#8b93a3'
  };

  /* a mummy's stone sarcophagus: sharp shoulders, a lid seam, a flared base.
     Deliberately a different silhouette from the living mummy so a pile never reads as players. */
  function drawSarcophagus(ctx, x, y, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    /* stone body: wide sharp shoulders, tapering to a flared foot */
    ctx.beginPath();
    ctx.moveTo(x + 2, y + 1.5);
    ctx.lineTo(x + 22, y + 1.5);
    ctx.lineTo(x + 23, y + 5);
    ctx.lineTo(x + 19, y + 21);
    ctx.lineTo(x + 21, y + 23);
    ctx.lineTo(x + 3, y + 23);
    ctx.lineTo(x + 5, y + 21);
    ctx.lineTo(x + 1, y + 5);
    ctx.closePath();
    ctx.fillStyle = '#9a8d76';
    ctx.fill();
    ctx.strokeStyle = '#57503f';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    /* lid seam down the middle */
    ctx.strokeStyle = 'rgba(70,63,49,0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 12, y + 2.5);
    ctx.lineTo(x + 12, y + 21.5);
    ctx.stroke();
    /* carved face: eye slots and a nose ridge */
    ctx.fillStyle = '#4c4536';
    ctx.fillRect(x + 6, y + 4.5, 3.6, 2.2);
    ctx.fillRect(x + 14.4, y + 4.5, 3.6, 2.2);
    ctx.fillRect(x + 11.2, y + 7.5, 1.6, 4);
    /* gold band across the chest */
    ctx.fillStyle = '#d8a83f';
    ctx.fillRect(x + 3.2, y + 13.5, 17.6, 2.2);
    /* stone shading */
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(x + 4, y + 2.5, 16, 1.4);
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.fillRect(x + 5, y + 19, 14, 1.6);
    ctx.restore();
  }

  function Renderer(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1; this.w = 0; this.h = 0; this.scale = 1; this.viewW = 800;
    this.bg = null;
    this.resize();
  }

  Renderer.prototype.resize = function () {
    var dpr = Math.min(2.5, root.devicePixelRatio || 1);
    var w = this.canvas.clientWidth || root.innerWidth || 800;
    var h = this.canvas.clientHeight || root.innerHeight || 432;
    this.dpr = dpr; this.w = w; this.h = h;
    this.canvas.width = Math.max(1, Math.round(w * dpr));
    this.canvas.height = Math.max(1, Math.round(h * dpr));
    this.scale = h / VIEW_H;
    this.viewW = w / this.scale;
    this.bg = null;
  };

  function roundRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  Renderer.prototype.draw = function (g) {
    var ctx = this.ctx, s = this.scale * this.dpr, now = g.now;
    var core = g.core, lv = core.level;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    /* sky */
    if (!this.bg) {
      var grd = ctx.createLinearGradient(0, 0, 0, this.h);
      grd.addColorStop(0, '#0d1017');
      grd.addColorStop(0.55, COL.bg);
      grd.addColorStop(1, '#080a0e');
      this.bg = grd;
    }
    ctx.fillStyle = this.bg;
    ctx.fillRect(0, 0, this.w, this.h);

    /* parallax dots */
    var camX = g.cam.x, vw = this.viewW;
    ctx.save();
    ctx.fillStyle = 'rgba(120,140,180,0.10)';
    var step = 96, off = -((camX * 0.35) % step);
    for (var gx = off - step; gx < vw + step; gx += step) {
      for (var gy = 40; gy < VIEW_H - 40; gy += 96) {
        var px = Math.round((gx + (gy % 192 === 0 ? 48 : 0)) * s);
        ctx.fillRect(px, Math.round(gy * s), Math.max(1, Math.round(2 * s)), Math.max(1, Math.round(2 * s)));
      }
    }
    ctx.restore();

    /* world transform */
    ctx.setTransform(s, 0, 0, s, -camX * s, 0);

    var lvW = lv.width * TILE;

    /* the void under the floor: pits read as chasms */
    ctx.fillStyle = COL.bg3;
    ctx.fillRect(camX - 40, FLOOR_Y, vw + 80, VIEW_H - FLOOR_Y + 60);
    var vg = ctx.createLinearGradient(0, FLOOR_Y, 0, VIEW_H);
    vg.addColorStop(0, 'rgba(255,77,106,0.16)');
    vg.addColorStop(0.45, 'rgba(255,77,106,0.05)');
    vg.addColorStop(1, 'rgba(255,77,106,0.00)');
    ctx.fillStyle = vg;
    ctx.fillRect(camX - 40, FLOOR_Y, vw + 80, VIEW_H - FLOOR_Y + 60);

    /* solids */
    var i, r;
    for (i = 0; i < lv.solids.length; i++) {
      r = lv.solids[i];
      if (r.x + r.w < camX - 60 || r.x > camX + vw + 60) continue;
      ctx.fillStyle = COL.solid;
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = COL.solidTop;
      ctx.fillRect(r.x, r.y, r.w, 3);
    }

    /* spikes */
    for (i = 0; i < lv.spikes.length; i++) {
      r = lv.spikes[i];
      if (r.x + r.w < camX - 60 || r.x > camX + vw + 60) continue;
      ctx.fillStyle = COL.accentDim;
      ctx.fillRect(r.x, r.y + r.h - 3, r.w, 3);
      ctx.fillStyle = COL.accent;
      ctx.beginPath();
      var unit = 12;
      for (var sx = r.x; sx < r.x + r.w - 0.01; sx += unit) {
        ctx.moveTo(sx, r.y + r.h);
        ctx.lineTo(sx + unit / 2, r.y);
        ctx.lineTo(sx + unit, r.y + r.h);
        ctx.closePath();
      }
      ctx.fill();
    }

    /* exit door */
    var ex = lv.exit;
    if (ex.x + ex.w > camX - 80 && ex.x < camX + vw + 80) {
      var pulse = 0.5 + 0.5 * Math.sin(now * 3.2);
      ctx.save();
      ctx.shadowColor = 'rgba(255,77,106,' + (0.35 + 0.35 * pulse) + ')';
      ctx.shadowBlur = 22;
      ctx.fillStyle = 'rgba(255,77,106,0.13)';
      roundRect(ctx, ex.x, ex.y, ex.w, ex.h, 8);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = COL.accent;
      ctx.lineWidth = 2.5;
      roundRect(ctx, ex.x + 1, ex.y + 1, ex.w - 2, ex.h - 2, 8);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,77,106,' + (0.55 + 0.35 * pulse) + ')';
      var arrowY = ex.y + ex.h * 0.5;
      ctx.beginPath();
      ctx.moveTo(ex.x + ex.w * 0.34, arrowY - 7);
      ctx.lineTo(ex.x + ex.w * 0.34, arrowY + 7);
      ctx.lineTo(ex.x + ex.w * 0.66, arrowY);
      ctx.closePath();
      ctx.fill();
    }

    /* death blocks */
    var anim = g.blockAnims;
    for (i = 0; i < core.blocks.length; i++) {
      var b = core.blocks[i];
      if (b.x + BLOCK < camX - 60 || b.x > camX + vw + 60) continue;
      var age = now - (b.born || 0);
      var dy = 0, alpha = 1;
      if (age >= 0 && age < 0.17) {
        var t = age / 0.17;
        var from = (typeof b.fromY === 'number') ? b.fromY : b.y - 46;
        dy = (from - b.y) * (1 - t * t);
        alpha = 0.4 + 0.6 * t;
      }
      drawSarcophagus(ctx, b.x, b.y + dy, alpha);
    }

    /* particles + rings */
    for (i = 0; i < g.fx.length; i++) {
      var f = g.fx[i];
      var k = f.life / f.max;
      if (f.kind === 'ring') {
        ctx.strokeStyle = 'rgba(255,77,106,' + (0.5 * k) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(f.x, f.y, 6 + (1 - k) * 26, 0, Math.PI * 2);
        ctx.stroke();
      } else if (f.kind === 'strip') {
        ctx.save();
        ctx.translate(f.x, f.y);
        ctx.rotate(f.rot);
        ctx.fillStyle = 'rgba(239,230,210,' + (0.9 * k) + ')';
        ctx.fillRect(-f.s / 2, -1.5, f.s, 3);
        ctx.restore();
      } else {
        ctx.fillStyle = (f.dust ? 'rgba(214,204,182,' : 'rgba(255,138,156,') + (0.85 * k) + ')';
        ctx.fillRect(f.x - f.s / 2, f.y - f.s / 2, f.s, f.s);
      }
    }

    /* player: a small mummy */
    var p = core.p;
    if (core.state !== 'dead') {
      var runT = core.time;
      var phase = Math.sin(runT * 16);
      var air = !p.onGround;
      var sq = g.squash || 0;
      var sx = 1 + 0.20 * sq, sy = 1 - 0.24 * sq;
      var cx2 = p.x + PW / 2, byY = p.y + PH;
      /* drawn a touch larger than the physics box so the silhouette reads at phone size */
      var MX = p.x - 1.5, MW = PW + 3, MY = p.y - 2.5, MH = PH - 4.5;
      ctx.save();
      ctx.translate(cx2, byY);
      ctx.scale(sx, sy);
      ctx.translate(-cx2, -byY);

      /* trailing bandage end */
      ctx.strokeStyle = '#e3d6ba';
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(MX + 4, MY + 14);
      ctx.quadraticCurveTo(
        MX - 8, MY + 11 + Math.sin(runT * 9) * 4,
        MX - 11 - Math.abs(phase) * 2, MY + 16 + Math.sin(runT * 11) * 4
      );
      ctx.stroke();

      /* legs */
      ctx.fillStyle = '#e3d6ba';
      if (air) {
        ctx.fillRect(p.x + 3, p.y + PH - 6, 6, 5);
        ctx.fillRect(p.x + 13, p.y + PH - 4, 6, 4);
      } else {
        var l1 = 3 + Math.max(0, phase) * 4, l2 = 3 + Math.max(0, -phase) * 4;
        ctx.fillRect(p.x + 3, p.y + PH - l1, 6, l1);
        ctx.fillRect(p.x + 13, p.y + PH - l2, 6, l2);
      }

      /* body, with a dark edge so it never washes into the background */
      ctx.fillStyle = '#f6efdd';
      roundRect(ctx, MX, MY, MW, MH, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(28,24,18,0.55)';
      ctx.lineWidth = 1.2;
      roundRect(ctx, MX, MY, MW, MH, 5);
      ctx.stroke();

      /* bandage wraps */
      ctx.strokeStyle = 'rgba(112,96,70,0.95)';
      ctx.lineWidth = 1.6;
      for (var bi = 0; bi < 4; bi++) {
        var yy2 = MY + 4.5 + bi * 4.8;
        ctx.beginPath();
        ctx.moveTo(MX + 1.5, yy2);
        ctx.lineTo(MX + MW - 1.5, yy2 + 1.8);
        ctx.stroke();
      }
      /* darker gaps */
      ctx.fillStyle = 'rgba(74,64,48,1)';
      ctx.fillRect(MX + 3.5, MY + 11, 3.4, 2.2);
      ctx.fillRect(MX + 15, MY + 18, 3.4, 2.2);

      /* two glowing eyes */
      ctx.save();
      ctx.shadowColor = 'rgba(255,214,120,1)';
      ctx.shadowBlur = 13;
      ctx.fillStyle = '#fffdf4';
      ctx.fillRect(MX + 5, MY + 4, 4.6, 3.4);
      ctx.fillRect(MX + 13, MY + 4, 4.6, 3.4);
      ctx.restore();
      ctx.restore();
    } else {
      /* falling apart: the body unwinds */
      var pd = core.p;
      var dt2 = 1 - core.deadTimer / DEAD_TIME;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - dt2 * 1.5);
      ctx.translate(pd.x + PW / 2, pd.y + PH / 2);
      ctx.rotate(dt2 * 0.9);
      ctx.fillStyle = '#efe6d2';
      roundRect(ctx, -PW / 2, -PH / 2, PW, PH - 7, 5);
      ctx.fill();
      ctx.restore();
    }
  };

  /* ------------------------------------------------------------------ *
   *  Game — DOM, input, screens, loop
   * ------------------------------------------------------------------ */
  var $ = function (id) { return document.getElementById(id); };

  function Game() {
    this.canvas = $('c');
    this.renderer = new Renderer(this.canvas);
    this.store = Store;
    this.store.load();
    this.d = this.store.data;
    this.lang = this.d.lang || ((root.navigator && /^ar/i.test(root.navigator.language || '')) ? 'ar' : 'en');
    this.muted = !!this.d.muted;
    Sound.muted = this.muted;
    this.levelIndex = Math.max(0, Math.min(LEVELS.length - 1, (this.d.unlocked | 0) - 1));
    this.deathsBase = (this.d.deaths[String(this.levelIndex + 1)] | 0);
    this.core = new Core(this.levelIndex, this.store.blocks(this.levelIndex));
    this.cam = { x: 0 };
    this.fx = [];
    this.now = 0;
    this.mode = 'menu';
    this.jump = false;
    this.winTimer = -1;
    this.stuckShown = false;
    this.lastSave = 0;
    this.bindEvents();
    this.applyLang();
    this.buildGrid();
    this.showScreen('start');
    this.startLoop();
  }

  Game.prototype.t = function () { return STR[this.lang]; };

  /* ---------- language ---------- */
  Game.prototype.applyLang = function () {
    var t = this.t();
    document.documentElement.lang = t.htmlLang;
    document.documentElement.dir = t.dir;
    document.title = t.gameName;
    $('tTitle').innerHTML = escapeHtml(t.title1) + '<span class="accent">' + escapeHtml(t.title2) + '</span>';
    $('tHook').textContent = t.hook;
    $('tTagline').textContent = t.tagline;
    $('btnPlay').textContent = t.play;
    $('tStartHint').textContent = t.startHint;
    $('tPause').textContent = t.pauseTitle;
    $('btnResume').textContent = t.resume;
    $('btnRestart').textContent = t.restart;
    $('btnClearOne').textContent = t.clearOne;
    $('btnClearAll').textContent = t.clearAll;
    $('btnMenu').textContent = t.menu;
    $('tWordmarkWin').textContent = t.gameName;
    $('tWordmarkFinal').textContent = t.gameName;
    $('tWinTitle').textContent = t.winTitle;
    $('btnNext').textContent = t.next;
    $('btnAgain').textContent = t.playAgain;
    $('btnWinMenu').textContent = t.menu;
    $('tFinalTitle').textContent = t.finalTitle;
    $('btnFinalAgain').textContent = t.playAgain;
    $('btnFinalMenu').textContent = t.menu;
    $('btnLang').textContent = t.langButton;
    $('btnClear').setAttribute('aria-label', t.clearBtn);
    $('btnClear').setAttribute('title', t.clearBtn);
    $('btnClear').style.display = 'inline-flex';
    $('btnLang').setAttribute('aria-label', this.lang === 'ar' ? 'Switch to English' : 'التبديل للعربية');
    $('btnPause').setAttribute('aria-label', t.pauseTitle);
    $('btnMute').setAttribute('aria-label', this.muted ? t.soundOff : t.soundOn);
    $('icoSound').style.display = this.muted ? 'none' : 'block';
    $('icoMuted').style.display = this.muted ? 'block' : 'none';
    this.updateHud();
    this.buildGrid();
    if (this.mode === 'paused') this.updatePauseStat();
    if (this.mode === 'won') this.updateWinStat();
    if (this.mode === 'final') this.updateFinalStat();
  };

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  /* ---------- HUD ---------- */
  Game.prototype.updateHud = function () {
    var t = this.t();
    $('hudLevel').textContent = fmt(t.levelPill, { n: this.core.levelIndex + 1, m: LEVELS.length });
    $('hudDeaths').textContent = String((this.deathsBase | 0) + this.core.deaths);
    $('hudDeaths').parentNode.setAttribute('title', t.deathsTip);
  };

  Game.prototype.updatePauseStat = function () {
    $('tPauseStat').textContent = fmt(this.t().pauseStat, { n: this.core.deaths, b: this.core.blocks.length });
  };

  Game.prototype.updateWinStat = function () {
    $('tWinStat').textContent = fmt(this.t().winStat, { n: (this.deathsBase | 0) + this.core.deaths });
  };

  Game.prototype.updateFinalStat = function () {
    var total = 0, k;
    for (k in this.d.deaths) if (Object.prototype.hasOwnProperty.call(this.d.deaths, k)) total += this.d.deaths[k] | 0;
    $('tFinalSub').textContent = fmt(this.t().finalSub, { n: total });
    $('tFinalStat').textContent = this.t().finalStat;
  };

  /* ---------- level grid on the start screen ---------- */
  Game.prototype.buildGrid = function () {
    var grid = $('levelGrid'), t = this.t(), i;
    grid.innerHTML = '';
    for (i = 0; i < LEVELS.length; i++) {
      var n = i + 1;
      var unlocked = n <= (this.d.unlocked | 0);
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lvl' + (unlocked ? '' : ' locked') + (this.d.done[n] ? ' done' : '') + (i === this.levelIndex ? ' cur' : '');
      b.setAttribute('aria-label', fmt(t.levelAria, { n: n }) + (unlocked ? '' : ' — ' + t.locked));
      b.innerHTML = '<span>' + n + '</span>' + (this.d.deaths[n] ? '<span class="d">' + (this.d.deaths[n] | 0) + '</span>' : '');
      if (unlocked) {
        b.addEventListener('click', function (idx) { return function () { Sound.click(); this.startLevel(idx); }.bind(this); }(i));
      } else {
        b.disabled = true;
      }
      grid.appendChild(b);
    }
  };

  /* ---------- screens ---------- */
  Game.prototype.showScreen = function (name) {
    var ids = ['scrStart', 'scrPause', 'scrWin', 'scrFinal'];
    for (var i = 0; i < ids.length; i++) $(ids[i]).classList.remove('on');
    var hud = $('hud');
    if (hud) hud.style.display = (name === 'none') ? 'flex' : 'none';
    if (name === 'start') $('scrStart').classList.add('on');
    if (name === 'pause') $('scrPause').classList.add('on');
    if (name === 'win') $('scrWin').classList.add('on');
    if (name === 'final') $('scrFinal').classList.add('on');
  };

  var toastTimer = null;
  Game.prototype.toast = function (msg, warn, ms) {
    var el = $('toast');
    var msgEl = $('toastMsg');
    if (msgEl) msgEl.textContent = msg; else el.textContent = msg;
    el.classList.toggle('warn', !!warn);
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, ms || (warn ? 3200 : 4200));
  };

  /* ---------- flow ---------- */
  Game.prototype.startLevel = function (idx) {
    this.levelIndex = idx;
    this.deathsBase = (this.d.deaths[String(idx + 1)] | 0);
    this.core = new Core(idx, this.store.blocks(idx));
    this.fx.length = 0;
    this.winTimer = -1;
    this.stuckShown = false;
    this.jump = false;
    this.mode = 'playing';
    this.showScreen('none');
    var lv = LEVELS[idx];
    this.toast((lv.hint && lv.hint[this.lang]) || '', false);
    this.updateHud();
    this.buildGrid();
    this.cam.x = Math.max(0, Math.min(this.core.level.width * TILE - this.renderer.viewW, this.core.p.x - this.renderer.viewW * 0.34));
    Sound.ensure();
  };

  Game.prototype.pause = function () {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.jump = false;
    this.updatePauseStat();
    this.showScreen('pause');
  };

  Game.prototype.resume = function () {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.showScreen('none');
  };

  Game.prototype.restart = function () {
    this.deathsBase = (this.d.deaths[String(this.levelIndex + 1)] | 0);
    this.core.restart();
    this.fx.length = 0;
    this.winTimer = -1;
    this.stuckShown = false;
    this.mode = 'playing';
    this.showScreen('none');
    this.updateHud();
  };

  Game.prototype.clearOne = function () {
    this.deathsBase = (this.d.deaths[String(this.levelIndex + 1)] | 0);
    this.core.clearBlocks();
    this.store.setBlocks(this.levelIndex, []);
    this.core.restart();
    this.fx.length = 0;
    this.mode = 'playing';
    this.showScreen('none');
    this.toast(this.t().clearedOne, false);
    this.updateHud();
  };

  var undoFn = null, undoTimer = null;
  Game.prototype.showUndo = function (fn) {
    undoFn = fn;
    var b = $('toastUndo');
    if (!b) return;
    b.textContent = this.t().undo;
    b.hidden = false;
    if (undoTimer) clearTimeout(undoTimer);
    undoTimer = setTimeout(function () { undoFn = null; b.hidden = true; }, 7000);
  };

  Game.prototype.clearOneWithUndo = function () {
    var t = this.t();
    if (!this.core.blocks.length) { this.toast(t.noBlocks, false); return; }
    var prev = this.core.blocks.map(function (b) { return { x: b.x, y: b.y, w: b.w, h: b.h, born: b.born }; });
    var lvl = this.levelIndex;
    this.clearOne();
    var self = this;
    this.toast(t.clearedOne, false, 7000);
    this.showUndo(function () {
      if (self.levelIndex !== lvl) return;
      self.core.blocks = prev;
      self.store.setBlocks(lvl, prev);
      self.core.restart();
      self.updateHud();
      self.toast(t.undone, false);
    });
  };

  Game.prototype.clearAll = function () {
    this.d.blocks = {};
    this.store.save();
    this.core.clearBlocks();
    this.core.restart();
    this.fx.length = 0;
    this.mode = 'playing';
    this.showScreen('none');
    this.toast(this.t().clearedAll, false);
    this.updateHud();
  };

  Game.prototype.toMenu = function () {
    this.mode = 'menu';
    this.jump = false;
    this.deathsBase = (this.d.deaths[String(this.levelIndex + 1)] | 0);
    this.core = new Core(this.levelIndex, this.store.blocks(this.levelIndex));
    this.buildGrid();
    this.showScreen('start');
    this.updateHud();
  };

  Game.prototype.nextLevel = function () {
    if (this.levelIndex + 1 >= LEVELS.length) { this.mode = 'final'; this.updateFinalStat(); this.showScreen('final'); return; }
    this.startLevel(this.levelIndex + 1);
  };

  Game.prototype.toggleLang = function () {
    this.lang = this.lang === 'ar' ? 'en' : 'ar';
    this.d.lang = this.lang;
    this.store.save();
    this.applyLang();
    if (this.mode === 'playing') this.toast((LEVELS[this.levelIndex].hint || {})[this.lang] || '', false);
  };

  Game.prototype.toggleMute = function () {
    this.muted = !this.muted;
    this.d.muted = this.muted;
    this.store.save();
    Sound.muted = this.muted;
    this.applyLang();
    if (!this.muted) { Sound.ensure(); Sound.click(); }
  };

  /* ---------- persistence ---------- */
  Game.prototype.persistLevel = function () {
    this.store.setBlocks(this.levelIndex, this.core.blocks);
    this.d.deaths[String(this.levelIndex + 1)] = (this.deathsBase | 0) + this.core.deaths;
    this.store.save();
  };

  Game.prototype.onWin = function () {
    var n = this.levelIndex + 1;
    this.d.done[n] = 1;
    if ((this.d.unlocked | 0) < Math.min(LEVELS.length, n + 1)) this.d.unlocked = Math.min(LEVELS.length, n + 1);
    this.persistLevel();
    this.buildGrid();
    Sound.win();
    if (n >= LEVELS.length) {
      this.mode = 'final';
      this.updateFinalStat();
      this.showScreen('final');
    } else {
      this.mode = 'won';
      this.updateWinStat();
      this.showScreen('win');
    }
  };

  /* ---------- events ---------- */
  Game.prototype.bindEvents = function () {
    var self = this;
    var jumpKeys = { ' ': 1, 'Spacebar': 1, 'ArrowUp': 1, 'KeyW': 1, 'Enter': 1 };

    root.addEventListener('keydown', function (e) {
      if (jumpKeys[e.code] || jumpKeys[e.key]) {
        if (self.mode === 'playing') { e.preventDefault(); self.jump = true; }
        else if (self.mode === 'menu' && e.code === 'Enter') { self.startLevel(self.levelIndex); }
      } else if (e.code === 'Escape' || e.key === 'Escape') {
        if (self.mode === 'playing') self.pause();
        else if (self.mode === 'paused') self.resume();
      } else if (e.code === 'KeyP') {
        if (self.mode === 'playing') self.pause(); else if (self.mode === 'paused') self.resume();
      }
    });
    root.addEventListener('keyup', function (e) {
      if (jumpKeys[e.code] || jumpKeys[e.key]) self.jump = false;
    });

    var press = function (e) {
      if (self.mode !== 'playing') return;
      e.preventDefault();
      self.jump = true;
    };
    var release = function () { self.jump = false; };

    this.canvas.addEventListener('pointerdown', press);
    root.addEventListener('pointerup', release);
    root.addEventListener('pointercancel', release);
    root.addEventListener('blur', release);

    document.addEventListener('visibilitychange', function () {
      if (document.hidden && self.mode === 'playing') self.pause();
    });

    root.addEventListener('resize', function () { self.renderer.resize(); });
    root.addEventListener('orientationchange', function () { setTimeout(function () { self.renderer.resize(); }, 120); });

    $('btnPlay').addEventListener('click', function () { Sound.click(); self.startLevel(self.levelIndex); });
    $('btnPause').addEventListener('click', function () { Sound.click(); if (self.mode === 'playing') self.pause(); else if (self.mode === 'paused') self.resume(); });
    $('btnMute').addEventListener('click', function () { self.toggleMute(); });
    $('btnClear').addEventListener('click', function () { Sound.click(); self.clearOneWithUndo(); });
    $('toastUndo').addEventListener('click', function (e) {
      e.stopPropagation();
      var f = undoFn; undoFn = null; $('toastUndo').hidden = true;
      if (f) f();
    });
    $('btnLang').addEventListener('click', function () { Sound.click(); self.toggleLang(); });
    $('btnResume').addEventListener('click', function () { Sound.click(); self.resume(); });
    $('btnRestart').addEventListener('click', function () { Sound.click(); self.restart(); });
    $('btnClearOne').addEventListener('click', function () { Sound.click(); self.clearOne(); });
    $('btnClearAll').addEventListener('click', function () { Sound.click(); self.clearAll(); });
    $('btnMenu').addEventListener('click', function () { Sound.click(); self.toMenu(); });
    $('btnNext').addEventListener('click', function () { Sound.click(); self.nextLevel(); });
    $('btnAgain').addEventListener('click', function () {
      Sound.click();
      self.deathsBase = (self.d.deaths[String(self.levelIndex + 1)] | 0);
      self.core.restart();
      self.mode = 'playing';
      self.showScreen('none');
      self.updateHud();
    });
    $('btnWinMenu').addEventListener('click', function () { Sound.click(); self.toMenu(); });
    $('btnFinalAgain').addEventListener('click', function () { Sound.click(); self.startLevel(0); });
    $('btnFinalMenu').addEventListener('click', function () { Sound.click(); self.toMenu(); });
  };

  /* ---------- update ---------- */
  Game.prototype.update = function (dt) {
    this.now += dt;
    var core = this.core;

    if (this.mode === 'playing') {
      var before = core.deaths;
      var wasGround = core.p.onGround;
      core.step(dt, this.jump);
      /* landing squash + a puff of dust */
      if (core.state === 'run' && core.p.onGround && !wasGround) {
        this.squash = 1;
        for (var di = 0; di < 5; di++) {
          this.fx.push({ kind: 'p', x: core.p.x + PW / 2 + (Math.random() * 2 - 1) * 8, y: core.p.y + PH - 1,
            vx: (Math.random() * 2 - 1) * 70, vy: -20 - Math.random() * 50, s: 2 + Math.random() * 2,
            life: 0.25 + Math.random() * 0.2, max: 0.45, dust: true });
        }
      }
      if (this.squash > 0) this.squash = Math.max(0, this.squash - dt * 7);
      /* dust while running */
      if (core.state === 'run' && core.p.onGround) {
        this.runDust = (this.runDust || 0) + dt;
        if (this.runDust > 0.1) {
          this.runDust = 0;
          this.fx.push({ kind: 'p', x: core.p.x + 2, y: core.p.y + PH - 2, vx: -30 - Math.random() * 30,
            vy: -10 - Math.random() * 25, s: 1.5 + Math.random() * 1.5, life: 0.22, max: 0.22, dust: true });
        }
      }
      /* a coffin crumbling under the cap */
      if (core.sankAt && core.sankAt !== this.lastSank) {
        this.lastSank = core.sankAt;
        for (var ci = 0; ci < 8; ci++) {
          this.fx.push({ kind: 'p', x: core.sankAt.x + BLOCK / 2 + (Math.random() * 2 - 1) * 10,
            y: core.sankAt.y + (Math.random() * 2 - 1) * 10,
            vx: (Math.random() * 2 - 1) * 80, vy: -20 - Math.random() * 60, s: 2 + Math.random() * 2,
            life: 0.35 + Math.random() * 0.25, max: 0.6, dust: true });
        }
      }
      if (core.deaths > before) {
        var px = core.p.x + PW / 2, py = core.p.y + PH / 2;
        this.spawnDeathFx(px, py);
        Sound.death();
        if (core.lastBlock) {
          var lb = core.lastBlock;
          this.fx.push({ kind: 'ring', x: lb.x + BLOCK / 2, y: lb.y + BLOCK / 2, life: 0.45, max: 0.45 });
          Sound.land();
        }
        this.persistLevel();
        this.updateHud();
      }
      if (core.state === 'won' && this.winTimer < 0) this.winTimer = 0.55;
      if (this.winTimer >= 0) {
        this.winTimer -= dt;
        if (this.winTimer <= 0) { this.winTimer = -1; this.onWin(); }
      }
      if (core.blockedTime > 1.1) {
        if (core.unstick()) {
          this.persistLevel();
          this.toast(this.t().crumbled, false);
        }
      }
    }

    /* camera */
    var viewW = this.renderer.viewW;
    var lvW = core.level.width * TILE;
    var target = core.p.x + PW / 2 - viewW * 0.34;
    if (lvW <= viewW) target = (lvW - viewW) / 2;
    else target = Math.max(0, Math.min(lvW - viewW, target));
    this.cam.x += (target - this.cam.x) * Math.min(1, dt * 11);

    /* fx */
    for (var i = this.fx.length - 1; i >= 0; i--) {
      var f = this.fx[i];
      f.life -= dt;
      if (f.life <= 0) { this.fx.splice(i, 1); continue; }
      if (f.kind !== 'ring') { f.x += f.vx * dt; f.y += f.vy * dt; f.vy += 900 * dt; }
      if (f.kind === 'strip') { f.rot += f.vr * dt; }
    }
  };

  Game.prototype.spawnDeathFx = function (x, y) {
    for (var s2 = 0; s2 < 5; s2++) {
      this.fx.push({
        kind: 'strip', x: x, y: y,
        vx: (Math.random() * 2 - 1) * 120, vy: -40 - Math.random() * 120,
        s: 7 + Math.random() * 8, rot: Math.random() * 6.28, vr: (Math.random() * 2 - 1) * 8,
        life: 0.5 + Math.random() * 0.3, max: 0.8
      });
    }
    for (var i = 0; i < 14; i++) {
      var a = Math.random() * Math.PI * 2, sp = 60 + Math.random() * 170;
      this.fx.push({
        kind: 'p', x: x, y: y,
        vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 90,
        s: 2 + Math.random() * 3, life: 0.42 + Math.random() * 0.3, max: 0.72
      });
    }
  };

  Game.prototype.startLoop = function () {
    var self = this, last = 0;
    var frame = function (ts) {
      if (!last) last = ts;
      var dt = Math.min(0.05, Math.max(0, (ts - last) / 1000));
      last = ts;
      self.update(dt);
      self.renderer.draw(self);
      root.requestAnimationFrame(frame);
    };
    root.requestAnimationFrame(frame);
  };

  /* ------------------------------------------------------------------ *
   *  Boot
   * ------------------------------------------------------------------ */
  function boot() {
    if (!root.document || root.__BBDGame) return;
    try {
      root.__BBDGame = new Game();
      root.__BBD = {
        game: root.__BBDGame, Core: Core, LEVELS: LEVELS, TILE: TILE,
        FLOOR_Y: FLOOR_Y, BLOCK: BLOCK, PW: PW, PH: PH, KILL_Y: KILL_Y, STR: STR
      };
    } catch (err) {
      if (root.console) root.console.error('boot failed', err);
    }
  }

  return {
    boot: boot, Core: Core, LEVELS: LEVELS, STR: STR,
    TILE: TILE, FLOOR_Y: FLOOR_Y, BLOCK: BLOCK, PW: PW, PH: PH, KILL_Y: KILL_Y, RUN: RUN
  };
});
