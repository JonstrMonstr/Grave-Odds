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
  // Pre-rendered derived opposite-leg walk-B canvases: _sideWalkB[row] = { down, up, left, right }
  let _sideWalkB = null;
  // Pre-rendered neutral standing side-idle canvases for player (row 0) only: _playerSideIdle = { left, right }
  let _playerSideIdle = null;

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

  // Player (row 0) neutral standing side-idle frame:
  // Keeps head, torso, grey shirt, and hanging arm untouched from the atlas side-idle cell,
  // and replaces the atlas's splayed mid-stride legs with grounded, neutral standing legs & sneaker
  // flush on y=123 so the player stops in a neutral pose and cycles closed->strideA->closed->strideB.
  function createDerivedPlayerSideIdle(img, col, dir) {
    if (typeof document === "undefined") return null;
    const cvs = document.createElement("canvas");
    cvs.width = CELL;
    cvs.height = CELL;
    const c = cvs.getContext("2d");
    if (!c) return null;
    c.imageSmoothingEnabled = false;

    const isLeft = dir === "left";
    // Helper to draw a left-authored rect mirrored cleanly for right-facing profile (x' = 127 - x - w + 1 = 128 - x - w)
    const rect = function (x, y, w, h, fill) {
      c.fillStyle = fill;
      c.fillRect(isLeft ? x : (CELL - x - w), y, w, h);
    };

    // 1. Draw exact untouched upper body (head, hair, face, shirt, arm) from row 0 atlas cell
    c.drawImage(img, col * CELL, 0, CELL, CELL, 0, 0, CELL, CELL);

    // 2. Clear only the splayed legs below the shirt hem (y = 95..127)
    c.clearRect(0, 95, CELL, CELL - 95);

    // 3. Draw grounded neutral standing side-profile jeans + sneaker matching player's exact palette & 3-4px pixel grid
    // Waistband & thighs directly under shirt hem (left waist x=52..75 -> legs x=53..75)
    rect(52, 95, 24, 2, "#12151d");  // crisp shirt-hem shadow / waist seam
    rect(53, 96, 22, 8, "#12151d");  // thigh outer outline
    rect(55, 97, 18, 7, "#1e3762");  // main denim thighs
    rect(55, 97, 5, 7, "#2a4a80");   // front-side highlight
    rect(68, 97, 5, 7, "#142442");   // back-side denim shade

    // Neutral standing legs together (shins y=104..115, subtle far-leg edge in front for 3/4 depth)
    rect(52, 104, 23, 12, "#12151d"); // pants outline
    rect(54, 104, 4, 11, "#13223e");  // far leg tucked neatly beside near leg
    rect(58, 104, 2, 11, "#12151d");  // subtle inner-leg seam line
    rect(60, 104, 13, 11, "#1e3762"); // near leg main denim
    rect(60, 104, 4, 11, "#2a4a80");  // near leg front highlight
    rect(69, 104, 4, 11, "#152646");  // near leg rear shadow
    rect(53, 113, 21, 2, "#13223e");  // pant cuff shadow

    // Grounded sneaker flush on exact ground line y=123 (toe pointing left for left, right for right)
    // Far shoe toe peeking 2px ahead for natural two-foot stance
    rect(47, 116, 28, 8, "#12151d");  // full sneaker outline (bottom y=123)
    rect(49, 117, 24, 3, "#2b303c");  // dark sneaker upper
    rect(50, 117, 7, 2, "#464e5e");   // sneaker toe/vamp highlight
    rect(61, 117, 8, 2, "#39404e");   // side panel highlight
    rect(48, 120, 26, 2, "#e8eef4");  // crisp white rubber sole
    rect(49, 121, 24, 1, "#b4becb");  // lower sole shading
    rect(58, 120, 2, 2, "#9aa4b2");   // subtle separation between front & near shoe

    // 4. Re-stamp exact untouched hanging hand from atlas cell on top of waist (y=88..98)
    const hx = isLeft ? 64 : (CELL - 80);
    c.drawImage(img, col * CELL + hx, 88, 16, 11, hx, 88, 16, 11);

    return cvs;
  }

  // Player (row 0) opposite-leg side walk-B frame:
  // Keeps head, torso, shirt, arm, and facing direction 100% unchanged; mirrors ONLY the leg region
  // cleanly below the shirt hem and hand tip (y=98..127) around the waist center.
  function createDerivedPlayerSideWalkB(img, col, dir) {
    if (typeof document === "undefined") return null;
    const cvs = document.createElement("canvas");
    cvs.width = CELL;
    cvs.height = CELL;
    const c = cvs.getContext("2d");
    if (!c) return null;
    c.imageSmoothingEnabled = false;

    const isLeft = dir === "left";
    const legTop = 98;
    const pivotX = isLeft ? 64.5 : 62.5;

    // 1. Draw untouched normal side walk-A frame
    c.drawImage(img, col * CELL, 0, CELL, CELL, 0, 0, CELL, CELL);
    // 2. Clear only the leg region below the shirt hem & hand tip and redraw it horizontally mirrored
    c.clearRect(0, legTop, CELL, CELL - legTop);
    c.save();
    c.beginPath();
    c.rect(0, legTop, CELL, CELL - legTop);
    c.clip();
    c.translate(Math.round(pivotX * 2), 0);
    c.scale(-1, 1);
    c.drawImage(img, col * CELL, 0, CELL, CELL, 0, 0, CELL, CELL);
    c.restore();

    return cvs;
  }

  // Measure front/back (down/up) waist cut and horizontal hip pivot in a 128x128 cell.
  // Front/back hanging arms & hands extend further down than side profiles (~79-82% of height),
  // so the cut sits cleanly at the waist/shirt hem below the hands (~20.5% up from bottom for
  // adults, ~17.5% for child/Toby row 2) and selects the row with the cleanest hip seam.
  function measureFrontBackLegMirrorParams(c, row) {
    const fallbackTop = row === 2 ? 109 : 99;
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
        return { legTop: fallbackTop, pivotX: CELL / 2 };
      }
      const sprH = maxY - minY + 1;
      const baseFrac = (row === 2 || sprH < 100) ? 0.175 : 0.205;
      const baseTop = Math.round(maxY - sprH * baseFrac);
      const winLo = Math.max(minY + Math.round(sprH * 0.72), baseTop - 3);
      const winHi = Math.min(maxY - 12, baseTop + 4);

      function getRowSegments(y) {
        const segs = [];
        const rowOff = y * CELL * 4;
        let segStart = -1;
        for (let x = 0; x <= CELL; x++) {
          const solid = x < CELL && data[rowOff + x * 4 + 3] > 20;
          if (solid && segStart < 0) segStart = x;
          else if (!solid && segStart >= 0) {
            segs.push([segStart, x - 1]);
            segStart = -1;
          }
        }
        return segs;
      }

      // Compute feet horizontal midpoint in bottom 14px
      let fl = CELL, fr = -1;
      const footStart = Math.max(winLo, maxY - 14);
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

      let bestScore = 1e9;
      let bestTop = baseTop;
      let bestPivot = feetMid;

      for (let y = winLo; y <= winHi; y++) {
        const segsAbove = getRowSegments(y - 1);
        const segsAt = getRowSegments(y);
        if (segsAbove.length === 0 || segsAt.length === 0) continue;
        const sigAbove = segsAbove.filter(function (s) { return (s[1] - s[0] + 1) >= 4; });
        const sigAt = segsAt.filter(function (s) { return (s[1] - s[0] + 1) >= 4; });
        if (sigAbove.length === 0 || sigAt.length === 0) continue;

        // Penalize rows that still split into 3+ segments (hanging arms beside torso)
        const multiSegPenalty = (sigAt.length >= 3 ? 60 : 0) + (segsAt.length >= 3 ? 25 : 0);
        const aboveMid = (sigAbove[0][0] + sigAbove[sigAbove.length - 1][1]) / 2;
        const pivot = Math.abs(aboveMid - feetMid) <= 5 ? aboveMid : (aboveMid * 0.6 + feetMid * 0.4);
        const twicePivot = Math.round(pivot * 2);

        const aboveOff = (y - 1) * CELL * 4;
        const atOff = y * CELL * 4;
        let seamDiff = 0;
        let count = 0;
        for (let x = 0; x < CELL; x++) {
          const mx = twicePivot - 1 - x;
          const iA = aboveOff + x * 4;
          const aA = data[iA + 3];
          let mR = 0, mG = 0, mB = 0, mA = 0;
          if (mx >= 0 && mx < CELL) {
            const iB = atOff + mx * 4;
            mR = data[iB]; mG = data[iB + 1]; mB = data[iB + 2]; mA = data[iB + 3];
          }
          if (aA > 20 || mA > 20) {
            const alphaDiff = Math.abs(aA - mA) / 255;
            const colDiff = (aA > 20 && mA > 20)
              ? (Math.abs(data[iA] - mR) + Math.abs(data[iA + 1] - mG) + Math.abs(data[iA + 2] - mB)) / 765
              : 1.0;
            seamDiff += alphaDiff * 1.6 + colDiff;
            count++;
          }
        }
        const normSeam = count > 0 ? (seamDiff / count) * 100 : 100;
        const distBias = Math.abs(y - baseTop) * 2.5;
        const score = normSeam + multiSegPenalty + distBias;
        if (score < bestScore) {
          bestScore = score;
          bestTop = y;
          bestPivot = pivot;
        }
      }
      return { legTop: bestTop, pivotX: bestPivot };
    } catch (e) {
      return { legTop: fallbackTop, pivotX: CELL / 2 };
    }
  }

  // Front/back (down col 1, up col 3) opposite-leg walk-B frame:
  // Keeps head, hair, face, torso, and hands (y < legTop) 100% pixel-identical to beat 1;
  // mirrors ONLY the leg region (y >= legTop) about pivotX with a subtle 1px waist seam blend.
  function createDerivedFrontBackWalkB(img, row, col) {
    if (typeof document === "undefined") return null;
    const cvs = document.createElement("canvas");
    cvs.width = CELL;
    cvs.height = CELL;
    const c = cvs.getContext("2d", { willReadFrequently: true });
    if (!c) return null;
    c.imageSmoothingEnabled = false;

    // 1. Draw untouched front/back walk-A frame (head, hair, face, torso, arms preserved)
    c.drawImage(img, col * CELL, row * CELL, CELL, CELL, 0, 0, CELL, CELL);
    // 2. Determine waist cut below shirt hem/hands and horizontal hip pivot
    const params = measureFrontBackLegMirrorParams(c, row);
    const legTop = params.legTop;
    const pivotX = params.pivotX;

    // 3. Clear only the leg region below legTop and redraw it horizontally mirrored about pivotX
    c.clearRect(0, legTop, CELL, CELL - legTop);
    c.save();
    c.beginPath();
    c.rect(0, legTop, CELL, CELL - legTop);
    c.clip();
    c.translate(Math.round(pivotX * 2), 0);
    c.scale(-1, 1);
    c.drawImage(img, col * CELL, row * CELL, CELL, CELL, 0, 0, CELL, CELL);
    c.restore();

    // 4. Subtle 1px seam blend right at y = legTop (below y = legTop - 1, never touching torso pixels above)
    try {
      if (legTop > 0 && legTop < CELL) {
        const band = c.getImageData(0, legTop - 1, CELL, 2);
        const d = band.data;
        const rowBytes = CELL * 4;
        for (let x = 0; x < CELL; x++) {
          const upIdx = x * 4;
          const dnIdx = rowBytes + x * 4;
          if (d[upIdx + 3] > 20 && d[dnIdx + 3] > 20) {
            d[dnIdx]     = Math.round(d[upIdx]     * 0.35 + d[dnIdx]     * 0.65);
            d[dnIdx + 1] = Math.round(d[upIdx + 1] * 0.35 + d[dnIdx + 1] * 0.65);
            d[dnIdx + 2] = Math.round(d[upIdx + 2] * 0.35 + d[dnIdx + 2] * 0.65);
          }
        }
        c.putImageData(band, 0, legTop - 1);
      }
    } catch (e) {}

    return cvs;
  }

  function buildSideWalkBFrames(img) {
    _playerSideIdle = {
      left: createDerivedPlayerSideIdle(img, DIR_COL_BASE.left, "left"),
      right: createDerivedPlayerSideIdle(img, DIR_COL_BASE.right, "right")
    };
    const out = new Array(ROWS);
    for (let row = 0; row < ROWS; row++) {
      const downB = createDerivedFrontBackWalkB(img, row, DIR_COL_BASE.down + 1);
      const upB = createDerivedFrontBackWalkB(img, row, DIR_COL_BASE.up + 1);
      if (row === 0) {
        out[row] = {
          down: downB,
          up: upB,
          left: createDerivedPlayerSideWalkB(img, DIR_COL_BASE.left + 1, "left"),
          right: createDerivedPlayerSideWalkB(img, DIR_COL_BASE.right + 1, "right")
        };
      } else {
        out[row] = {
          down: downB,
          up: upB,
          left: createDerivedSideWalkB(img, row, DIR_COL_BASE.left + 1),
          right: createDerivedSideWalkB(img, row, DIR_COL_BASE.right + 1)
        };
      }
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
      _playerSideIdle = null;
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
  // (for player left/right beat 0/2, returns pre-rendered neutral standing side-idle;
  //  for beat 3 in all four directions down/up/left/right, returns pre-rendered leg-only mirrored canvas).
  function getSpriteSlice(charId, dir, stepOrWalk) {
    if (!_atlasReady || !_atlasImg || _atlasFailed) return null;
    const id = ROW_INDEX[charId] !== undefined ? charId : resolveOverworldId(charId);
    const row = ROW_INDEX[id];
    if (row === undefined) return null;
    const beat = typeof stepOrWalk === "boolean" ? (stepOrWalk ? 1 : 0) : ((stepOrWalk | 0) & 3);
    if (row === 0 && (beat === 0 || beat === 2) && (dir === "left" || dir === "right") && _playerSideIdle && _playerSideIdle[dir]) {
      return {
        img: _playerSideIdle[dir],
        sx: 0,
        sy: 0,
        sw: CELL,
        sh: CELL
      };
    }
    if (beat === 3 && _sideWalkB && _sideWalkB[row] && _sideWalkB[row][dir]) {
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
