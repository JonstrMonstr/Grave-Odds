// ============================================================================
// GRAVE ODDS — Exact 8x30 Transparent Overworld Sprite Atlas Loader
// Loads "public/overworld.png" (1024x3840 = 8 cols x 30 rows of 128x128 RGBA cells).
// Columns: 0=down idle, 1=down walk, 2=up idle, 3=up walk,
//          4=left idle, 5=left walk, 6=right idle, 7=right walk.
// Slices exact untouched atlas pixels directly (alpha intact, no recoloring,
// no constructed sprites, no fallback).
// ============================================================================
(function (root) {
  "use strict";

  const CELL = 128;
  const COLS = 8;
  const ROWS = 30;
  const ATLAS_URL = "public/overworld.png";

  // Exact 0-based row order matching public/overworld.png
  const ROW_IDS = [
    "player",       // 0
    "elena",        // 1
    "toby",         // 2
    "billy_doyle",  // 3
    "mr_vance",     // 4
    "mr_gray",      // 5
    "morris",       // 6
    "dolly",        // 7
    "rick",         // 8
    "hank",         // 9
    "sunny",        // 10
    "gus",          // 11
    "marge",        // 12
    "sal",          // 13
    "flo",          // 14
    "art",          // 15
    "mae_diner",    // 16
    "vera",         // 17
    "otis",         // 18
    "mina",         // 19
    "val",          // 20
    "rex",          // 21
    "iris",         // 22
    "lou",          // 23
    "mae_dealer",   // 24
    "ed",           // 25
    "sue",          // 26
    "bea",          // 27
    "nora",         // 28
    "dante"         // 29
  ];

  const ROW_INDEX = {};
  for (let i = 0; i < ROW_IDS.length; i++) ROW_INDEX[ROW_IDS[i]] = i;

  const DIR_COL_BASE = {
    down: 0,
    up: 2,
    left: 4,
    right: 6
  };

  // Name & kind resolution -> exact row ID (every NPC mapped to their own row)
  const NAME_TO_ID = {
    "PLAYER":      "player",
    "YOU":         "player",
    "ELENA":       "elena",
    "TOBY":        "toby",
    "BILLY":       "billy_doyle",
    "BILLY DOYLE": "billy_doyle",
    "VANCE":       "mr_vance",
    "MR. VANCE":   "mr_vance",
    "GRAY":        "mr_gray",
    "MR. GRAY":    "mr_gray",
    "MORRIS":      "morris",
    "DOLLY":       "dolly",
    "RICK":        "rick",
    "HANK":        "hank",
    "SUNNY":       "sunny",
    "GUS":         "gus",
    "MARGE":       "marge",
    "SAL":         "sal",
    "FLO":         "flo",
    "ART":         "art",
    "VERA":        "vera",
    "OTIS":        "otis",
    "MINA":        "mina",
    "VAL":         "val",
    "REX":         "rex",
    "IRIS":        "iris",
    "LOU":         "lou",
    "ED":          "ed",
    "SUE":         "sue",
    "BEA":         "bea",
    "NORA":        "nora",
    "DANTE":       "dante"
  };

  const KIND_TO_ID = {
    "player":      "player",
    "elena":       "elena",
    "toby":        "toby",
    "billy":       "billy_doyle",
    "billy_doyle": "billy_doyle",
    "vance":       "mr_vance",
    "mr_vance":    "mr_vance",
    "gray":        "mr_gray",
    "mr_gray":     "mr_gray",
    "morris":      "morris",
    "dolly":       "dolly",
    "rick":        "rick",
    "hank":        "hank",
    "sunny":       "sunny",
    "chef":        "gus",
    "gus":         "gus",
    "prep":        "marge",
    "marge":       "marge",
    "sal":         "sal",
    "flo":         "flo",
    "art":         "art",
    "mae_diner":   "mae_diner",
    "vera":        "vera",
    "otis":        "otis",
    "mina":        "mina",
    "val":         "val",
    "rex":         "rex",
    "iris":        "iris",
    "lou":         "lou",
    "mae_dealer":  "mae_dealer",
    "ed":          "ed",
    "sue":         "sue",
    "bea":         "bea",
    "nora":        "nora",
    "dante":       "dante",
    // Generic event/floor roles -> fitting atlas rows (never recolored)
    "dpatronA":    "sal",
    "dpatronB":    "flo",
    "dpatronC":    "art",
    "dpatronD":    "mae_diner",
    "cashier":     "mina",
    "dealer":      "lou",
    "patron":      "ed",
    "neighbor":    "art",
    "stranger":    "sal",
    "officer":     "rex",
    "tech":        "rick",
    "buyer":       "dante",
    "bookie":      "dante"
  };

  let _atlasImg = null;
  let _atlasReady = false;
  let _atlasFailed = false;
  // Pre-rendered derived opposite-leg walk-B canvases: _sideWalkB[row] = { left: Canvas, right: Canvas }
  let _sideWalkB = null;

  // Measure sprite vertical bounds and leg/waist horizontal pivot in a 128x128 cell
  // so mirroring the bottom ~28% leg region aligns seamlessly under the hips for every character
  // (including off-center silhouettes like Sunny's ponytail or Rick's cap brim).
  function measureLegMirrorParams(c, row) {
    let minY = CELL, maxY = -1;
    try {
      const data = c.getImageData(0, 0, CELL, CELL).data;
      for (let y = 0; y < CELL; y++) {
        const rowOff = y * CELL * 4;
        for (let x = 0; x < CELL; x++) {
          if (data[rowOff + x * 4 + 3] > 20) {
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      if (maxY < minY) {
        return { legTop: row === 2 ? 98 : 89, pivotX: CELL / 2 };
      }
      const sprH = maxY - minY + 1;
      const legTop = Math.round(maxY - sprH * 0.28);

      // Compute feet horizontal midpoint in bottom 12px of the sprite
      let fl = CELL, fr = -1;
      const footStart = Math.max(legTop, maxY - 12);
      const footEnd = Math.max(footStart, maxY - 2);
      for (let y = footStart; y <= footEnd; y++) {
        const rowOff = y * CELL * 4;
        for (let x = 0; x < CELL; x++) {
          if (data[rowOff + x * 4 + 3] > 20) {
            if (x < fl) fl = x;
            if (x > fr) fr = x;
          }
        }
      }
      const feetMid = fr >= fl ? (fl + fr) / 2 : CELL / 2;

      // Match the contiguous waist/hip segment at y = legTop - 1 closest to feetMid
      const seamY = Math.max(0, legTop - 1);
      const seamOff = seamY * CELL * 4;
      let bestMid = feetMid;
      let bestDist = 1e9;
      let segStart = -1;
      for (let x = 0; x <= CELL; x++) {
        const solid = x < CELL && data[seamOff + x * 4 + 3] > 20;
        if (solid && segStart < 0) {
          segStart = x;
        } else if (!solid && segStart >= 0) {
          const sm = (segStart + x - 1) / 2;
          const dist = Math.abs(sm - feetMid);
          if (dist < bestDist) {
            bestDist = dist;
            bestMid = sm;
          }
          segStart = -1;
        }
      }
      const pivotX = Math.abs(bestMid - feetMid) <= 6 ? bestMid : feetMid;
      return { legTop, pivotX };
    } catch (e) {
      return { legTop: row === 2 ? 98 : 89, pivotX: CELL / 2 };
    }
  }

  function createDerivedSideWalkB(img, row, col) {
    if (typeof document === "undefined") return null;
    const cvs = document.createElement("canvas");
    cvs.width = CELL;
    cvs.height = CELL;
    const c = cvs.getContext("2d", { willReadFrequently: true });
    if (!c) return null;
    c.imageSmoothingEnabled = false;
    // 1. Draw the normal side walk frame (head, torso, arms, facing direction unchanged)
    c.drawImage(img, col * CELL, row * CELL, CELL, CELL, 0, 0, CELL, CELL);
    // 2. Determine bottom ~28-30% leg region and horizontal mirror pivot
    const params = measureLegMirrorParams(c, row);
    const legTop = params.legTop;
    const pivotX = params.pivotX;
    // 3. Clear only the leg region and redraw it horizontally mirrored, clipped to the leg region
    c.clearRect(0, legTop, CELL, CELL - legTop);
    c.save();
    c.beginPath();
    c.rect(0, legTop, CELL, CELL - legTop);
    c.clip();
    c.translate(Math.round(pivotX * 2), 0);
    c.scale(-1, 1);
    c.drawImage(img, col * CELL, row * CELL, CELL, CELL, 0, 0, CELL, CELL);
    c.restore();
    return cvs;
  }

  function buildSideWalkBFrames(img) {
    const out = new Array(ROWS);
    for (let row = 0; row < ROWS; row++) {
      out[row] = {
        left: createDerivedSideWalkB(img, row, DIR_COL_BASE.left + 1),
        right: createDerivedSideWalkB(img, row, DIR_COL_BASE.right + 1)
      };
    }
    _sideWalkB = out;
  }

  function loadAtlas() {
    if (typeof Image === "undefined") return;
    const img = new Image();
    img.onload = function () {
      _atlasImg = img;
      buildSideWalkBFrames(img);
      _atlasReady = true;
      _atlasFailed = false;
    };
    img.onerror = function () {
      _atlasImg = null;
      _sideWalkB = null;
      _atlasReady = false;
      _atlasFailed = true;
    };
    img.src = ATLAS_URL;
  }

  function resolveOverworldId(kind, name, mapId) {
    if (name) {
      const up = String(name).trim().toUpperCase();
      if (up === "MAE") return mapId === "diner" ? "mae_diner" : "mae_dealer";
      if (NAME_TO_ID[up]) return NAME_TO_ID[up];
    }
    if (kind) {
      if (ROW_INDEX[kind] !== undefined) return kind;
      if (KIND_TO_ID[kind]) return KIND_TO_ID[kind];
      const upk = String(kind).trim().toUpperCase();
      if (NAME_TO_ID[upk]) return NAME_TO_ID[upk];
    }
    return "player";
  }

  // Returns source rectangle { img, sx, sy, sw, sh } with native alpha intact.
  // beat 0/2 = idle, beat 1 = walk A (atlas), beat 3 = walk B
  // (for left/right beat 3, returns the pre-rendered leg-mirrored offscreen canvas).
  function getSpriteSlice(charId, dir, stepOrWalk) {
    if (!_atlasReady || !_atlasImg || _atlasFailed) return null;
    const id = ROW_INDEX[charId] !== undefined ? charId : resolveOverworldId(charId);
    const row = ROW_INDEX[id];
    if (row === undefined) return null;
    const beat = typeof stepOrWalk === "boolean" ? (stepOrWalk ? 1 : 0) : ((stepOrWalk | 0) & 3);
    if (beat === 3 && (dir === "left" || dir === "right") && _sideWalkB && _sideWalkB[row] && _sideWalkB[row][dir]) {
      return {
        img: _sideWalkB[row][dir],
        sx: 0,
        sy: 0,
        sw: CELL,
        sh: CELL
      };
    }
    const base = DIR_COL_BASE[dir] !== undefined ? DIR_COL_BASE[dir] : 0;
    const isWalk = beat === 1 || beat === 3;
    const col = base + (isWalk ? 1 : 0);
    return {
      img: _atlasImg,
      sx: col * CELL,
      sy: row * CELL,
      sw: CELL,
      sh: CELL
    };
  }

  loadAtlas();

  root.GraveOverworld = {
    CELL,
    COLS,
    ROWS,
    ATLAS_URL,
    ROW_IDS,
    ROW_INDEX,
    DIR_COL_BASE,
    isReady: function () { return _atlasReady && !_atlasFailed; },
    isFailed: function () { return _atlasFailed; },
    resolveOverworldId,
    getSpriteSlice
  };
})(typeof window !== "undefined" ? window : globalThis);
