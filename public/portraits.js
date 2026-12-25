// ============================================================================
// GRAVE ODDS — Exact Sprite-Atlas Portrait Loader & Feature-Only Expressions
// Loads /portraits.png (2048x1024 = 8x4 grid of 256x256 portrait cells).
// Base portraits are sliced pixel-for-pixel from portraits.png.
// Expression variants erase ONLY the original brow/eye/mouth area with
// surrounding face-sampled skin pixels and draw pixel-matched replacements.
// ============================================================================
(function (root) {
  "use strict";

  const CELL = 256;
  const COLS = 8;
  const ROWS = 4;
  const ATLAS_URL = "public/portraits.png";

  // Exact 0-based (col, row) atlas coordinates matching portraits.png
  const ATLAS_CELLS = {
    // Row 0
    elena:       [0, 0],
    toby:        [1, 0],
    billy:       [2, 0],
    vance:       [3, 0],
    gray:        [4, 0],
    morris:      [5, 0],
    dolly:       [6, 0],
    rick:        [7, 0],
    // Row 1
    hank:        [0, 1],
    sunny:       [1, 1],
    gus:         [2, 1],
    marge:       [3, 1],
    sal:         [4, 1],
    flo:         [5, 1],
    art:         [6, 1],
    mae_diner:   [7, 1],
    // Row 2
    vera:        [0, 2],
    otis:        [1, 2],
    mina:        [2, 2],
    val:         [3, 2],
    rex:         [4, 2],
    iris:        [5, 2],
    lou:         [6, 2],
    mae_dealer:  [7, 2],
    // Row 3
    ed:          [0, 3],
    sue:         [1, 3],
    bea:         [2, 3],
    nora:        [3, 3],
    dante:       [4, 3]
  };

  // Which expression each character already displays verbatim in portraits.png
  const BASE_EXPRESSION = {
    elena: "happy",
    toby:  "happy",
    billy: "smug",
    vance: "polite",
    gray:  "friendly"
  };

  // Speaker label -> atlas character ID (generic event speakers reuse fitting atlas portraits)
  const SPEAKER_MAP = {
    "ELENA":       "elena",
    "TOBY":        "toby",
    "BILLY":       "billy",
    "BILLY DOYLE": "billy",
    "VANCE":       "vance",
    "MR. VANCE":   "vance",
    "PHONE":       "vance",
    "MR. GRAY":    "gray",
    "GRAY":        "gray",
    "MORRIS":      "morris",
    "PAWN":        "morris",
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
    "DANTE":       "dante",
    // Generic event speakers -> fitting atlas portraits
    "NEIGHBOR":    "art",
    "CASINO":      "lou",
    "DEALER":      "lou",
    "CASHIER":     "mina",
    "OFFICER":     "rex",
    "TECH":        "rick",
    "STRANGER":    "sal",
    "PATRON":      "sal",
    "OLD PAL":     "sal",
    "BUYER":       "dante",
    "BOOKIE":      "dante",
    "SHOOTER":     "ed",
    "LOAN":        "gray"
  };

  const NO_PORTRAIT_SPEAKERS = new Set([
    "", "YOU", "INFO", "SYSTEM", "NOTE", "MORNING", "TOWN", "LUCKY!"
  ]);

  // --- Atlas image loader (no fallback drawn portraits ever!) ---
  let _atlasImg = null;
  let _atlasReady = false;
  let _atlasFailed = false;
  const _cache = new Map();
  const _bboxCache = new Map();

  function loadAtlas() {
    if (typeof Image === "undefined") return;
    const img = new Image();
    img.onload = function () {
      _atlasImg = img;
      _atlasReady = true;
      _atlasFailed = false;
      _cache.clear();
      _bboxCache.clear();
    };
    img.onerror = function () {
      _atlasImg = null;
      _atlasReady = false;
      _atlasFailed = true;
      _cache.clear();
      _bboxCache.clear();
    };
    img.src = ATLAS_URL;
  }
  loadAtlas();

  // --- Low-level pixel utilities for seamless feature-only expression edits ---
  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function getPx(data, x, y) {
    const ix = Math.max(0, Math.min(CELL - 1, Math.round(x)));
    const iy = Math.max(0, Math.min(CELL - 1, Math.round(y)));
    const i = (iy * CELL + ix) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  }

  function setBlock(data, x, y, size, rgb, alpha) {
    const a = alpha === undefined ? 1 : alpha;
    const x0 = Math.round(x), y0 = Math.round(y);
    for (let dy = 0; dy < size; dy++) {
      const yy = y0 + dy;
      if (yy < 0 || yy >= CELL) continue;
      for (let dx = 0; dx < size; dx++) {
        const xx = x0 + dx;
        if (xx < 0 || xx >= CELL) continue;
        const i = (yy * CELL + xx) * 4;
        if (a >= 0.999) {
          data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255;
        } else {
          data[i] = Math.round(rgb[0] * a + data[i] * (1 - a));
          data[i + 1] = Math.round(rgb[1] * a + data[i + 1] * (1 - a));
          data[i + 2] = Math.round(rgb[2] * a + data[i + 2] * (1 - a));
          data[i + 3] = 255;
        }
      }
    }
  }

  function isSkinLike(rgb, ref, tol) {
    const t = tol || 88;
    return (
      Math.abs(rgb[0] - ref[0]) +
      Math.abs(rgb[1] - ref[1]) +
      Math.abs(rgb[2] - ref[2])
    ) < t;
  }

  function sampleCleanSkin(snap, x, y, ref) {
    // Average a small 3-point neighborhood of skin-like pixels to avoid stripe artifacts
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    for (let dy = -2; dy <= 2; dy += 2) {
      for (let dx = -2; dx <= 2; dx += 2) {
        const p = getPx(snap, x + dx, y + dy);
        if (isSkinLike(p, ref, 72)) {
          sr += p[0]; sg += p[1]; sb += p[2]; cnt++;
        }
      }
    }
    if (cnt === 0) return ref;
    return [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)];
  }

  // Smooth elliptical skin-matched feature eraser.
  // Fully removes original brow/eye/mouth pixels inside (cx, cy, rx, ry) using
  // smoothly blended skin sampled from the clean perimeter — zero rectangular
  // seams, zero vertical stripes, and optional chin/hair outline preservation.
  function eraseSkinOval(data, cx, cy, rx, ry, refPt, mode) {
    const snap = new Uint8ClampedArray(data);
    const ref = sampleCleanSkin(snap, refPt[0], refPt[1], getPx(snap, refPt[0], refPt[1]));
    const dir = mode || "bi";
    const x0 = Math.floor((cx - rx) / 2) * 2;
    const x1 = Math.ceil((cx + rx) / 2) * 2;
    const y0 = Math.floor((cy - ry) / 2) * 2;
    const y1 = Math.ceil((cy + ry) / 2) * 2;

    for (let y = y0; y <= y1; y += 2) {
      const ny = (y + 1 - cy) / ry;
      const ny2 = ny * ny;
      if (ny2 > 1.0) continue;
      const spanX = rx * Math.sqrt(Math.max(0, 1.0 - ny2));
      const lx = Math.floor(cx - spanX) - 3;
      const rxEdge = Math.ceil(cx + spanX) + 3;
      const cL = sampleCleanSkin(snap, lx, y, ref);
      const cR = sampleCleanSkin(snap, rxEdge, y, ref);

      for (let x = x0; x <= x1; x += 2) {
        const nx = (x + 1 - cx) / rx;
        const d2 = nx * nx + ny2;
        if (d2 > 1.0) continue;
        const tx = Math.max(0, Math.min(1, (nx + 1) * 0.5));
        const ty = Math.max(0, Math.min(1, (ny + 1) * 0.5));
        let rgb;
        if (dir === "h") {
          rgb = [
            Math.round(cL[0] + (cR[0] - cL[0]) * tx),
            Math.round(cL[1] + (cR[1] - cL[1]) * tx),
            Math.round(cL[2] + (cR[2] - cL[2]) * tx)
          ];
        } else if (dir === "ref") {
          rgb = ref;
        } else {
          const spanY = ry * Math.sqrt(Math.max(0, 1.0 - nx * nx));
          const cT = sampleCleanSkin(snap, x, Math.floor(cy - spanY) - 3, ref);
          const cB = sampleCleanSkin(snap, x, Math.ceil(cy + spanY) + 3, ref);
          if (dir === "v") {
            rgb = [
              Math.round(cT[0] + (cB[0] - cT[0]) * ty),
              Math.round(cT[1] + (cB[1] - cT[1]) * ty),
              Math.round(cT[2] + (cB[2] - cT[2]) * ty)
            ];
          } else {
            // Smooth bilinear blend of horizontal and vertical skin edges
            const hr = cL[0] + (cR[0] - cL[0]) * tx;
            const hg = cL[1] + (cR[1] - cL[1]) * tx;
            const hb = cL[2] + (cR[2] - cL[2]) * tx;
            const vr = cT[0] + (cB[0] - cT[0]) * ty;
            const vg = cT[1] + (cB[1] - cT[1]) * ty;
            const vb = cT[2] + (cB[2] - cT[2]) * ty;
            rgb = [
              Math.round((hr + vr) * 0.5),
              Math.round((hg + vg) * 0.5),
              Math.round((hb + vb) * 0.5)
            ];
          }
        }
        setBlock(data, x, y, 2, rgb, 1);
      }
    }
  }

  // Rectangular skin eraser with clean neighborhood sampling (for broad eye+brow regions strictly inside face)
  function eraseSkinBox(data, x0, y0, x1, y1, refPt, mode) {
    const snap = new Uint8ClampedArray(data);
    const ref = sampleCleanSkin(snap, refPt[0], refPt[1], getPx(snap, refPt[0], refPt[1]));
    const dir = mode || "bi";
    for (let y = y0; y <= y1; y += 2) {
      const ty = (y - y0) / Math.max(1, y1 - y0);
      const cL = sampleCleanSkin(snap, x0 - 3, y, ref);
      const cR = sampleCleanSkin(snap, x1 + 3, y, ref);
      for (let x = x0; x <= x1; x += 2) {
        const tx = (x - x0) / Math.max(1, x1 - x0);
        let rgb;
        if (dir === "ref") {
          rgb = ref;
        } else if (dir === "h") {
          rgb = [
            Math.round(cL[0] + (cR[0] - cL[0]) * tx),
            Math.round(cL[1] + (cR[1] - cL[1]) * tx),
            Math.round(cL[2] + (cR[2] - cL[2]) * tx)
          ];
        } else {
          const cT = sampleCleanSkin(snap, x, y0 - 3, ref);
          const cB = sampleCleanSkin(snap, x, y1 + 3, ref);
          if (dir === "v") {
            rgb = [
              Math.round(cT[0] + (cB[0] - cT[0]) * ty),
              Math.round(cT[1] + (cB[1] - cT[1]) * ty),
              Math.round(cT[2] + (cB[2] - cT[2]) * ty)
            ];
          } else {
            rgb = [
              Math.round(((cL[0] + (cR[0] - cL[0]) * tx) + (cT[0] + (cB[0] - cT[0]) * ty)) * 0.5),
              Math.round(((cL[1] + (cR[1] - cL[1]) * tx) + (cT[1] + (cB[1] - cT[1]) * ty)) * 0.5),
              Math.round(((cL[2] + (cR[2] - cL[2]) * tx) + (cT[2] + (cB[2] - cT[2]) * ty)) * 0.5)
            ];
          }
        }
        setBlock(data, x, y, 2, rgb, 1);
      }
    }
  }

  // Crisp pixel-art quadratic curve (2px or 3px snapped pixel blocks, zero muddy AA)
  function pxCurve(data, x0, y0, cx, cy, x1, y1, hex, thick, alpha) {
    const rgb = Array.isArray(hex) ? hex : hexToRgb(hex);
    const sz = thick || 2;
    const len = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
    const steps = Math.max(8, Math.ceil(len * 1.4));
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, mt = 1 - t;
      const x = mt * mt * x0 + 2 * mt * t * cx + t * t * x1;
      const y = mt * mt * y0 + 2 * mt * t * cy + t * t * y1;
      const gx = Math.round(x / 2) * 2;
      const gy = Math.round(y / 2) * 2;
      setBlock(data, gx, gy, sz, rgb, alpha);
    }
  }

  function pxLine(data, x0, y0, x1, y1, hex, thick, alpha) {
    pxCurve(data, x0, y0, (x0 + x1) * 0.5, (y0 + y1) * 0.5, x1, y1, hex, thick, alpha);
  }

  function pxEllipse(data, cx, cy, rx, ry, hex, alpha) {
    const rgb = Array.isArray(hex) ? hex : hexToRgb(hex);
    const x0 = Math.floor((cx - rx) / 2) * 2;
    const x1 = Math.ceil((cx + rx) / 2) * 2;
    const y0 = Math.floor((cy - ry) / 2) * 2;
    const y1 = Math.ceil((cy + ry) / 2) * 2;
    for (let y = y0; y <= y1; y += 2) {
      const dy = (y + 1 - cy) / ry;
      for (let x = x0; x <= x1; x += 2) {
        const dx = (x + 1 - cx) / rx;
        if (dx * dx + dy * dy <= 1.0) setBlock(data, x, y, 2, rgb, alpha);
      }
    }
  }

  function pxRect(data, x, y, w, h, hex, alpha) {
    const rgb = Array.isArray(hex) ? hex : hexToRgb(hex);
    const x0 = Math.round(x / 2) * 2, y0 = Math.round(y / 2) * 2;
    const x1 = Math.round((x + w) / 2) * 2, y1 = Math.round((y + h) / 2) * 2;
    for (let yy = y0; yy < y1; yy += 2) {
      for (let xx = x0; xx < x1; xx += 2) setBlock(data, xx, yy, 2, rgb, alpha);
    }
  }

  // Pixel-art eye helper matching the atlas look (crisp ink upper lash, white sclera, colored iris, catchlight)
  function drawPixelEye(data, cx, cy, rx, ry, irisHex, irisHiHex, inkHex, lashAngle) {
    const ink = inkHex || "#181012";
    pxEllipse(data, cx, cy, rx, ry, "#ffffff");
    pxRect(data, cx - rx + 2, cy - ry, rx * 2 - 4, 2, "#d8dee8");
    const irx = Math.max(3, Math.round(rx * 0.48));
    const iry = Math.max(3, Math.round(ry * 0.85));
    pxEllipse(data, cx, cy, irx, iry, irisHex);
    if (irisHiHex) pxEllipse(data, cx, cy + 2, Math.max(2, irx - 2), Math.max(2, iry - 3), irisHiHex);
    pxEllipse(data, cx, cy, Math.max(2, Math.round(irx * 0.5)), Math.max(2, Math.round(iry * 0.5)), "#100c10");
    setBlock(data, Math.round((cx - irx * 0.45) / 2) * 2, Math.round((cy - iry * 0.45) / 2) * 2, 2, [255, 255, 255], 1);
    const yL = cy - ry + (lashAngle || 0);
    const yR = cy - ry - (lashAngle || 0);
    pxCurve(data, cx - rx - 1, yL + 2, cx, cy - ry - 1, cx + rx + 1, yR + 2, ink, 3);
    pxCurve(data, cx - rx + 2, cy + ry, cx, cy + ry + 1, cx + rx - 2, cy + ry, "#a07258", 2, 0.55);
  }

  // ==========================================================================
  // FEATURE-ONLY EXPRESSION OVERLAYS (brows, eyes, mouth ONLY — zero double features!)
  // Every coordinate measured directly from 2x zoomed pixel grids of portraits.png.
  // ==========================================================================
  function applyExpression(data, charId, expr) {
    const baseExpr = BASE_EXPRESSION[charId] || "neutral";
    if (!expr || expr === baseExpr) return;

    // ------------------------------------------------------------------------
    // 1. ELENA (col 0, row 0) — base in atlas is warm smiling ("happy")
    //    Brows: L(72..92, 74..84), R(106..136, 66..80)
    //    Eyes:  L(74..96, 86..102), R(112..136, 80..98)
    //    Lips:  (96..126, 112..126) — chin outline sits safely below at y=132+
    // ------------------------------------------------------------------------
    if (charId === "elena") {
      const lipSkin = [110, 110];
      const browSkin = [102, 74];
      const browCol = "#3c1610";
      const lipCol = "#cf424a";
      const lipDark = "#781a24";
      const lipHi = "#f49c9e";

      if (expr === "neutral") {
        // Erase original red smiling lips cleanly inside cheek/chin (never hits jaw!)
        eraseSkinOval(data, 110, 119, 17, 9, lipSkin, "bi");
        // Calm relaxed closed rosy lips
        pxCurve(data, 100, 119, 110, 120, 121, 118, lipCol, 4);
        pxCurve(data, 101, 119, 110, 120, 120, 118, lipDark, 2);
        setBlock(data, 108, 121, 2, hexToRgb(lipHi), 0.75);
      } else if (expr === "worried") {
        // Erase ONLY brows strictly inside forehead skin (never touches hair!) + lips
        eraseSkinOval(data, 82, 79, 11, 6, [84, 72], "bi");
        eraseSkinOval(data, 121, 73, 16, 8, browSkin, "bi");
        eraseSkinOval(data, 110, 119, 17, 9, lipSkin, "bi");
        // Worried upturned-inner brows
        pxCurve(data, 73, 82, 81, 79, 90, 74, browCol, 3);
        pxCurve(data, 108, 70, 120, 73, 134, 78, browCol, 3);
        // Subtle worried under-eye shadow
        pxCurve(data, 78, 102, 86, 104, 94, 102, "#c88e74", 2, 0.5);
        pxCurve(data, 114, 98, 124, 100, 134, 97, "#c88e74", 2, 0.5);
        // Small downturned worried rosy lips
        pxCurve(data, 100, 122, 110, 117, 121, 121, lipCol, 4);
        pxCurve(data, 101, 122, 110, 118, 120, 121, lipDark, 2);
        setBlock(data, 108, 121, 2, hexToRgb(lipHi), 0.65);
      } else if (expr === "angry") {
        // Erase brows + very top edge of upper lids strictly inside forehead skin + lips
        eraseSkinOval(data, 82, 81, 11, 8, [84, 72], "bi");
        eraseSkinOval(data, 121, 76, 16, 10, browSkin, "bi");
        eraseSkinOval(data, 110, 119, 17, 9, lipSkin, "bi");
        // Narrowed fierce upper lash lines
        pxCurve(data, 74, 88, 84, 90, 94, 92, "#1c0e0e", 3);
        pxCurve(data, 110, 88, 122, 84, 135, 82, "#1c0e0e", 3);
        // Steep furrowed angry V-brows + bridge crease
        pxCurve(data, 73, 76, 82, 80, 93, 86, browCol, 4);
        pxCurve(data, 107, 83, 120, 75, 134, 69, browCol, 4);
        pxLine(data, 98, 78, 100, 85, "#c08268", 2);
        pxLine(data, 104, 77, 102, 84, "#c08268", 2);
        // Tight downturned angry lips
        pxCurve(data, 99, 123, 110, 116, 122, 122, lipCol, 4);
        pxCurve(data, 99, 123, 110, 117, 122, 122, lipDark, 2);
      }
      return;
    }

    // ------------------------------------------------------------------------
    // 2. TOBY (col 1, row 0) — base in atlas is huge open smile ("happy")
    //    Eyes:  L(80..104, 118..148), R(132..156, 118..148)
    //    Mouth: (96..144, 158..186) — black chin outline starts at y=188!
    // ------------------------------------------------------------------------
    if (charId === "toby") {
      const skinPt = [118, 154];
      const ink = "#2a1210";
      const browCol = "#4a2414";

      if (expr === "neutral") {
        // Oval erase strictly inside chin (y:153..185, never hits y>=188 chin outline!)
        eraseSkinOval(data, 121, 169, 28, 16, skinPt, "h");
        // Gentle calm closed smile
        pxCurve(data, 108, 169, 120, 173, 132, 169, ink, 3);
        pxLine(data, 115, 177, 125, 177, "#d49670", 2, 0.6);
      } else if (expr === "worried") {
        eraseSkinOval(data, 121, 169, 28, 16, skinPt, "h");
        // Subtle worried upturned inner brows right at top of eye rims (inside forehead skin)
        eraseSkinOval(data, 92, 119, 12, 4, [118, 130], "ref");
        eraseSkinOval(data, 144, 119, 12, 4, [118, 130], "ref");
        pxCurve(data, 80, 122, 91, 119, 102, 116, browCol, 3);
        pxCurve(data, 134, 116, 145, 119, 156, 122, browCol, 3);
        // Small downturned worried mouth
        pxCurve(data, 108, 174, 120, 167, 132, 174, ink, 3);
        pxLine(data, 115, 179, 125, 179, "#d49670", 2, 0.55);
      } else if (expr === "angry") {
        eraseSkinOval(data, 121, 169, 28, 16, skinPt, "h");
        // Crop top of eyes with skin oval strictly inside eye bounds
        eraseSkinOval(data, 92, 121, 13, 8, [118, 134], "ref");
        eraseSkinOval(data, 144, 121, 13, 8, [118, 134], "ref");
        // Fierce angry V-brows slashing inward
        pxCurve(data, 80, 119, 93, 124, 106, 130, browCol, 4);
        pxCurve(data, 156, 119, 143, 124, 130, 130, browCol, 4);
        pxLine(data, 82, 125, 105, 132, ink, 2);
        pxLine(data, 154, 125, 131, 132, ink, 2);
        // Tight angry frown
        pxCurve(data, 106, 175, 120, 167, 134, 175, ink, 3);
        pxLine(data, 115, 180, 125, 180, "#d49670", 2, 0.65);
      }
      return;
    }

    // ------------------------------------------------------------------------
    // 3. BILLY DOYLE (col 2, row 0) — base in atlas is "smug"
    //    Brows: L(68..98, 82..98), R(108..142, 80..98)
    //    Eyes:  L(72..96, 98..112), R(114..138, 98..112)
    //    Mouth: (88..134, 134..152) — chin hand begins below y=156
    // ------------------------------------------------------------------------
    if (charId === "billy") {
      const skinBrow = [104, 86];
      const skinMouth = [106, 128];
      const browCol = "#787c8c";
      const browHi = "#b8bcc8";
      const ink = "#1c1212";

      if (expr === "annoyed") {
        // Tight inside-face erasures (zero temple/sideburn clipping!)
        eraseSkinBox(data, 68, 82, 140, 112, skinBrow, "bi");
        eraseSkinOval(data, 110, 143, 24, 10, skinMouth, "bi");
        // Narrowed glaring eyes
        drawPixelEye(data, 84, 105, 10, 5, "#4c5464", "#8a94a8", ink, -2);
        drawPixelEye(data, 126, 105, 10, 5, "#4c5464", "#8a94a8", ink, 2);
        // Steep scowling silver V-brows + deep furrow
        pxCurve(data, 68, 88, 84, 92, 100, 100, browCol, 6);
        pxCurve(data, 70, 88, 84, 91, 98, 98, browHi, 2);
        pxCurve(data, 68, 92, 84, 96, 100, 103, ink, 2);
        pxCurve(data, 140, 88, 126, 92, 110, 100, browCol, 6);
        pxCurve(data, 138, 88, 126, 91, 112, 98, browHi, 2);
        pxCurve(data, 140, 92, 126, 96, 110, 103, ink, 2);
        pxLine(data, 102, 93, 102, 103, "#a87454", 2);
        pxLine(data, 107, 93, 107, 103, "#a87454", 2);
        // Tight downturned annoyed frown
        pxCurve(data, 92, 148, 109, 140, 126, 148, ink, 3);
        pxLine(data, 102, 151, 116, 151, "#be8662", 2, 0.65);
      } else if (expr === "impressed") {
        eraseSkinBox(data, 68, 82, 140, 112, skinBrow, "bi");
        eraseSkinOval(data, 110, 143, 24, 10, skinMouth, "bi");
        // Wider open appreciative eyes
        drawPixelEye(data, 84, 105, 10, 6, "#4c5464", "#98a4ba", ink, 0);
        drawPixelEye(data, 126, 105, 10, 6, "#4c5464", "#98a4ba", ink, 0);
        // Raised approving arched silver brows
        pxCurve(data, 70, 92, 84, 83, 98, 90, browCol, 5);
        pxCurve(data, 72, 90, 84, 82, 96, 88, browHi, 2);
        pxCurve(data, 112, 90, 126, 83, 139, 92, browCol, 5);
        pxCurve(data, 114, 88, 126, 82, 137, 90, browHi, 2);
        // Genuine confident upward smile with slight teeth gleam
        pxCurve(data, 90, 139, 109, 150, 128, 138, ink, 3);
        pxCurve(data, 96, 142, 109, 147, 122, 142, "#f8f4ea", 2);
        pxCurve(data, 92, 140, 109, 145, 126, 139, ink, 2);
      }
      return;
    }

    // ------------------------------------------------------------------------
    // 4. MR. VANCE (col 3, row 0) — base in atlas is "polite"
    //    Eyes/Brows: L(92..112, 76..90), R(116..144, 74..90) strictly under hat brim
    //    Mouth: (110..136, 108..122) strictly RIGHT of cigarette (x=108) & LEFT of scar!
    // ------------------------------------------------------------------------
    if (charId === "vance") {
      if (expr === "threatening") {
        const skinEye = [118, 92];
        const skinMouth = [118, 104];
        const ink = "#121012";
        // Erase eyes strictly below hat brim + mouth strictly right of cigarette
        eraseSkinBox(data, 94, 76, 144, 92, skinEye, "ref");
        eraseSkinOval(data, 123, 115, 14, 8, skinMouth, "h");
        // Subtle moody brow shadow cast from fedora brim
        pxRect(data, 94, 76, 50, 5, "#281c1a", 0.35);
        // Razor-narrow menacing ice-blue eyes with clear sclera & cold blue glint
        drawPixelEye(data, 102, 86, 7, 4, "#4b7da8", "#c8e8ff", ink, -2);
        drawPixelEye(data, 130, 85, 10, 4, "#4b7da8", "#c8e8ff", ink, 2);
        // Sharp furrowed dark brows angled fiercely inward
        pxCurve(data, 94, 77, 102, 79, 111, 84, ink, 3);
        pxCurve(data, 144, 75, 132, 78, 117, 84, ink, 3);
        // Crisp clenched-teeth snarl right beside his cigarette (cigarette untouched!)
        pxRect(data, 111, 112, 22, 8, "#221010");
        pxRect(data, 113, 114, 18, 4, "#f2ece0");
        pxLine(data, 113, 116, 131, 116, "#5c4a40", 2, 0.7);
        pxCurve(data, 110, 112, 122, 110, 134, 115, ink, 2);
        pxCurve(data, 111, 119, 122, 121, 133, 119, ink, 2);
      }
      return;
    }

    // ------------------------------------------------------------------------
    // 5. MR. GRAY (col 4, row 0) — base in atlas is big toothy grin ("friendly")
    //    Brows: L(66..94, 82..94), R(108..142, 82..94)
    //    Eyes:  L(70..92, 94..108), R(112..136, 94..108)
    //    Grin:  (78..138, 126..150) — bright cheek skin sits cleanly at [74, 116]
    // ------------------------------------------------------------------------
    if (charId === "gray") {
      if (expr === "cold") {
        const skinBrow = [102, 84];
        const skinMouth = [74, 116];
        const ink = "#1a1416";
        const browCol = "#222632";
        // Erase original brows, eyes, and ENTIRE wide grin using clean bright cheek skin
        eraseSkinBox(data, 66, 82, 142, 110, skinBrow, "bi");
        eraseSkinOval(data, 108, 138, 33, 13, skinMouth, "ref");
        // Cold half-lidded deadpan eyes
        drawPixelEye(data, 82, 101, 9, 4, "#2c1e1a", "#664c42", ink, -1);
        drawPixelEye(data, 122, 101, 10, 4, "#2c1e1a", "#664c42", ink, 1);
        // Flat heavy dark brows pressing down over eyes
        pxCurve(data, 66, 91, 81, 90, 95, 94, browCol, 5);
        pxCurve(data, 140, 91, 124, 90, 108, 94, browCol, 5);
        pxLine(data, 100, 91, 100, 99, "#ba7e5a", 2);
        // Thin icy unsmiling flat/slightly-downturned mouth + subtle chin shadow
        pxCurve(data, 88, 139, 108, 136, 128, 140, ink, 3);
        pxLine(data, 98, 145, 118, 145, "#d29468", 2, 0.7);
      }
      return;
    }

    // ------------------------------------------------------------------------
    // 6. OTHER STOIC / NEUTRAL NPCs — "happy" smiling overlays (neutral = literal atlas)
    //    All coordinates & skin samples verified directly against portraits.png.
    // ------------------------------------------------------------------------
    if (expr === "happy") {
      if (charId === "morris") {
        // Mouth: x:142..166, y:122..136
        eraseSkinOval(data, 154, 129, 13, 8, [154, 118], "bi");
        pxCurve(data, 144, 127, 154, 134, 165, 126, "#3a1e16", 3);
      } else if (charId === "rick") {
        // Mouth: x:112..148, y:140..150
        eraseSkinOval(data, 130, 145, 19, 7, [130, 136], "h");
        pxCurve(data, 116, 142, 130, 150, 145, 141, "#4a2418", 3);
      } else if (charId === "marge") {
        // Red lips: x:132..160, y:148..160
        eraseSkinOval(data, 146, 154, 16, 7, [146, 142], "bi");
        pxCurve(data, 133, 151, 146, 159, 159, 150, "#cf383c", 4);
        pxCurve(data, 134, 151, 146, 156, 158, 150, "#70181c", 2);
      } else if (charId === "mae_diner") {
        // Red lips: x:120..144, y:134..148
        eraseSkinOval(data, 132, 141, 14, 8, [132, 128], "bi");
        pxCurve(data, 120, 138, 132, 146, 144, 137, "#cc2e36", 4);
        pxCurve(data, 121, 138, 132, 143, 143, 137, "#6c1418", 2);
      } else if (charId === "vera") {
        // Mauve-rose lips: x:74..104, y:134..148
        eraseSkinOval(data, 89, 141, 16, 8, [88, 128], "bi");
        pxCurve(data, 76, 138, 89, 146, 102, 138, "#cc5464", 4);
        pxCurve(data, 77, 138, 89, 143, 101, 138, "#7c2432", 2);
      } else if (charId === "mina") {
        // Mouth: x:96..118, y:136..148
        eraseSkinOval(data, 107, 142, 12, 7, [107, 130], "bi");
        pxCurve(data, 97, 139, 107, 147, 118, 139, "#4c221c", 3);
      } else if (charId === "rex") {
        // Mouth-only subtle approving smirk (pure bright cheek skin [90, 104])
        eraseSkinOval(data, 106, 117, 20, 7, [90, 104], "ref");
        pxCurve(data, 90, 117, 106, 122, 123, 113, "#3a1e16", 3);
        pxLine(data, 98, 123, 112, 123, "#c48454", 2, 0.55);
      } else if (charId === "iris") {
        // Rose lips: x:118..142, y:134..148 — delicate sleek upturned smile
        eraseSkinOval(data, 130, 141, 13, 8, [130, 128], "bi");
        pxCurve(data, 121, 139, 130, 145, 139, 138, "#cf6070", 3);
        pxCurve(data, 122, 139, 130, 143, 138, 138, "#7e2a38", 2);
      } else if (charId === "ed") {
        // Anxious brows: L(68..96, 88..102), R(106..134, 88..102) — strictly ABOVE eyes!
        // Forehead skin cleanly at [102, 98]; mouth skin cleanly at [108, 138]!
        eraseSkinOval(data, 82, 95, 15, 7, [102, 98], "ref");
        eraseSkinOval(data, 120, 95, 15, 7, [102, 98], "ref");
        eraseSkinOval(data, 109, 152, 22, 9, [108, 138], "h");
        // Relieved gently arched happy brows
        pxCurve(data, 71, 98, 82, 92, 93, 96, "#4a2414", 3);
        pxCurve(data, 109, 96, 120, 92, 131, 98, "#4a2414", 3);
        // Warm relieved happy smile (no anxious clenched grimace!)
        pxCurve(data, 94, 148, 109, 158, 124, 148, "#2a1210", 3);
        pxLine(data, 103, 160, 115, 160, "#d4986a", 2, 0.6);
      } else if (charId === "nora") {
        // Deep wine lips: x:104..132, y:124..138 — graceful warm upturned smile
        eraseSkinOval(data, 118, 131, 14, 8, [118, 120], "bi");
        pxCurve(data, 107, 129, 118, 136, 129, 128, "#9e203e", 3);
        pxCurve(data, 108, 129, 118, 134, 128, 128, "#521020", 2);
      }
    }
  }

  // --- Speaker -> Atlas Character ID ---
  function resolvePortraitId(speaker, explicitId, mapId) {
    if (explicitId && ATLAS_CELLS[explicitId]) return explicitId;
    const key = String(speaker || "").trim().toUpperCase();
    if (!key || NO_PORTRAIT_SPEAKERS.has(key)) return null;
    if (key === "MAE") {
      return mapId === "diner" ? "mae_diner" : "mae_dealer";
    }
    return SPEAKER_MAP[key] || null;
  }

  // --- Dynamic Context + Line-Tone Expression Resolver ---
  function resolveExpression(charId, explicitExpr, text, ctxInfo) {
    if (explicitExpr) return explicitExpr;
    const t = String(text || "").toLowerCase();
    const info = ctxInfo || {};
    const happy = typeof info.happiness === "number" ? info.happiness : 70;
    const hr = typeof info.hour === "number" ? info.hour : 12;
    const isLate = hr >= 22 || hr < 6;

    if (charId === "elena" || charId === "toby") {
      if (/without saying a word|don't even know who you are|tell me you didn't|pawn|sold|sell it to morris|really have to sell|packed our bags|refused|mad at us/.test(t)) {
        if (/please|terrified|miss|quiet|cold|hollow|empty|stare at the cables|almost beat|are we getting|where do we go|bare/.test(t) && !/without saying|don't even know|tell me you didn't/.test(t)) {
          return "worried";
        }
        return "angry";
      }
      if (happy <= 15) return "angry";
      if (/beat this|believe in you|bonus|pizza|over half|sleep again|lucky clover|sparkly|smile|brighten|movie|ice cream|flowers|together|free at last|glad|great|thanks|thank/.test(t)) {
        return "happy";
      }
      if (/please|scares|terrified|miss|empty|bare|gone|leave|hole|broken|dead|dripping|clogged|hurts|weird|tired|thunder|vance|ten dollars|waiting|quiet|missing|not waiting|roof over|how are we|no hot water|draft|peeling|snapped|flat/.test(t)) {
        return "worried";
      }
      if (happy < 40 || isLate) return "worried";
      if (happy >= 70) return "happy";
      return "neutral";
    }

    if (charId === "billy") {
      if (/three times|take this chip|kept me seated|respect|impressive/.test(t) || info.billyWins >= 3 || info.highestFloor >= 3) {
        if (/fold|scared|walk away|no cash|already gave/.test(t)) return "annoyed";
        return "impressed";
      }
      if (/fold|scared|walk away|no cash|already gave|nothing left/.test(t) || info.billyWins >= 1 || info.paceStatus === "AHEAD OF PACE") {
        return "annoyed";
      }
      return "smug";
    }

    if (charId === "vance") {
      if (/insults|begging|lose everything|another mark|taking|midnight|no extensions|mr\. gray|slip now|collected|burned|won't save you/.test(t)) {
        return "threatening";
      }
      if (/still breathing|progress|ten million|suggest you get|quiet evening/.test(t) && !info.houseLost && info.day < 25) {
        return "polite";
      }
      if (info.houseLost || info.day >= 25 || info.paceStatus === "BEHIND PACE" || info.paceStatus === "IN TROUBLE" || info.paceStatus === "CRITICAL" || info.paceStatus === "DANGER") {
        return "threatening";
      }
      return "polite";
    }

    if (charId === "gray") {
      if (/no cash on hand|compounds|counts against you/.test(t)) return "cold";
      if (/paid in full|pleasure|good day|quiet in here|thank you|wise restraint/.test(t) && !info.sharkMaxed && !info.sharkOverdue) {
        return "friendly";
      }
      if (info.sharkMaxed || info.sharkOverdue) return "cold";
      return "friendly";
    }

    if (/welcome|hey honey|hey sugar|hey!|hello|best|good luck|hot plates|comeback|nice|worth every|smells great|extra juice|bonus|comp night|keep 'em fed|glad|pie|enjoy|smile|lucky|won|great|hi\b|warm|pull up/.test(t)) {
      return "happy";
    }
    return "neutral";
  }

  // --- Non-background bounding box scanner & centered bottom-aligned framing ---
  function isCreamBgPixel(r, g, b) {
    // Matches both the outer atlas margin (#faf6eb) and each cell's warm cream paper interior
    return r >= 232 && g >= 218 && b >= 195 && (r - b) <= 45 && (r - g) <= 22 && g >= b - 4;
  }

  function computeCellBBox(data) {
    // Pass 1: Find vertical bounds (minY..maxY) using solid character pixels
    // (ignores faint beige tile-border seams at the top edge of pasted sprites)
    const rowSolid = new Int32Array(CELL);
    for (let y = 0; y < CELL; y++) {
      const rowOff = y * CELL * 4;
      for (let x = 0; x < CELL; x++) {
        const i = rowOff + x * 4;
        if (data[i + 3] <= 20) continue;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        if (isCreamBgPixel(r, g, b)) continue;
        const lum = (r + g + b) / 3;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum < 178 || chroma > 45) rowSolid[y]++;
      }
    }
    let minY = CELL - 1, maxY = 0;
    for (let y = 0; y < CELL; y++) {
      if (rowSolid[y] >= 4) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
    if (maxY < minY) {
      return { minX: 0, minY: 0, maxX: CELL - 1, maxY: CELL - 1, bw: CELL, bh: CELL, bgRgb: [250, 246, 235] };
    }

    // Pass 2: Find horizontal bounds (minX..maxX) within [minY..maxY] using all non-cream pixels
    // (preserves delicate details like Vance's light grey cigarette smoke while excluding top seams)
    const colCnt = new Int32Array(CELL);
    for (let y = minY; y <= maxY; y++) {
      const rowOff = y * CELL * 4;
      for (let x = 0; x < CELL; x++) {
        const i = rowOff + x * 4;
        if (data[i + 3] > 20 && !isCreamBgPixel(data[i], data[i + 1], data[i + 2])) {
          colCnt[x]++;
        }
      }
    }
    let minX = CELL - 1, maxX = 0;
    for (let x = 0; x < CELL; x++) {
      if (colCnt[x] >= 4) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
    if (maxX < minX) {
      return { minX: 0, minY: 0, maxX: CELL - 1, maxY: CELL - 1, bw: CELL, bh: CELL, bgRgb: [250, 246, 235] };
    }

    // Sample the cell's clean interior cream background color from upper corners of the bbox
    let sr = 0, sg = 0, sb = 0, cnt = 0;
    const sampleRects = [
      [minX, minY, Math.min(maxX, minX + 20), Math.min(maxY, minY + 20)],
      [Math.max(minX, maxX - 20), minY, maxX, Math.min(maxY, minY + 20)]
    ];
    for (let rIdx = 0; rIdx < sampleRects.length; rIdx++) {
      const [sx0, sy0, sx1, sy1] = sampleRects[rIdx];
      for (let y = sy0; y <= sy1; y += 2) {
        for (let x = sx0; x <= sx1; x += 2) {
          const i = (y * CELL + x) * 4;
          const r = data[i], g = data[i + 1], b = data[i + 2];
          if (isCreamBgPixel(r, g, b)) {
            sr += r; sg += g; sb += b; cnt++;
          }
        }
      }
    }
    const bgRgb = cnt > 0
      ? [Math.round(sr / cnt), Math.round(sg / cnt), Math.round(sb / cnt)]
      : [250, 246, 235];

    return {
      minX,
      minY,
      maxX,
      maxY,
      bw: maxX - minX + 1,
      bh: maxY - minY + 1,
      bgRgb
    };
  }

  function computePortraitPlacement(bbox) {
    // Fill frame height (leaving a subtle 6px top breathing margin matching Elena/Vance),
    // preserve aspect ratio without clipping side props, center horizontally, and bottom-align flush.
    const topPad = 6;
    const targetH = CELL - topPad;
    const scale = Math.min(CELL / bbox.bw, targetH / bbox.bh);
    const dw = Math.round(bbox.bw * scale);
    const dh = Math.round(bbox.bh * scale);
    const dx = Math.round((CELL - dw) * 0.5);
    const dy = CELL - dh;
    return { dx, dy, dw, dh, scale };
  }

  // --- Slice 256x256 cell from portraits.png, apply feature-only expression in raw cell space,
  //     then trim to non-background bbox, scale preserving aspect ratio, center & bottom-align ---
  function getPortraitCanvas(charId, expr) {
    if (!charId || !_atlasReady || !_atlasImg || _atlasFailed) return null;
    const cell = ATLAS_CELLS[charId];
    if (!cell) return null;
    const e = expr || (BASE_EXPRESSION[charId] || "neutral");
    const baseExpr = BASE_EXPRESSION[charId] || "neutral";
    const cacheKey = charId + ":" + e;
    const cached = _cache.get(cacheKey);
    if (cached) return cached;

    if (typeof document === "undefined" || !document.createElement) return null;

    // 1. Slice raw 256x256 cell from atlas
    const raw = document.createElement("canvas");
    raw.width = CELL;
    raw.height = CELL;
    const rg = raw.getContext("2d");
    rg.imageSmoothingEnabled = false;
    rg.drawImage(_atlasImg, cell[0] * CELL, cell[1] * CELL, CELL, CELL, 0, 0, CELL, CELL);

    let bbox = _bboxCache.get(charId);
    try {
      const imgData = rg.getImageData(0, 0, CELL, CELL);
      // 2. Compute & cache bbox from unmodified base pixels so expressions never jitter
      if (!bbox) {
        bbox = computeCellBBox(imgData.data);
        _bboxCache.set(charId, bbox);
      }
      // 3. Apply expression overlays in raw 256x256 cell coordinates BEFORE trim-and-center
      //    so every brow/eye/mouth transforms identically with the character face!
      if (e !== baseExpr) {
        applyExpression(imgData.data, charId, e);
        rg.putImageData(imgData, 0, 0);
      }
    } catch (err) {
      // If pixel readback is ever unavailable, fall back to full raw cell
      bbox = null;
    }

    if (!bbox) {
      _cache.set(cacheKey, raw);
      return raw;
    }

    // 4. Draw trimmed character bounding box centered horizontally & bottom-aligned flush
    const out = document.createElement("canvas");
    out.width = CELL;
    out.height = CELL;
    const og = out.getContext("2d");
    og.imageSmoothingEnabled = false;
    og.fillStyle = "rgb(" + bbox.bgRgb[0] + "," + bbox.bgRgb[1] + "," + bbox.bgRgb[2] + ")";
    og.fillRect(0, 0, CELL, CELL);
    const p = computePortraitPlacement(bbox);
    og.drawImage(raw, bbox.minX, bbox.minY, bbox.bw, bbox.bh, p.dx, p.dy, p.dw, p.dh);

    _cache.set(cacheKey, out);
    return out;
  }

  root.GravePortraits = {
    PW: CELL,
    PH: CELL,
    COLS,
    ROWS,
    ATLAS_URL,
    ATLAS_CELLS,
    ALL_IDS: Object.keys(ATLAS_CELLS),
    isReady: function () { return _atlasReady && !_atlasFailed; },
    resolvePortraitId,
    resolveExpression,
    applyExpression,
    isCreamBgPixel,
    computeCellBBox,
    computePortraitPlacement,
    getPortraitCanvas
  };
})(typeof window !== "undefined" ? window : globalThis);
