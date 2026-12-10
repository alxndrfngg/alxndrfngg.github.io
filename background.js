// ==========================================================================
// Grainy background
// Shared by the portfolio (Index.html) and the playground (background-lab.html).
//
// Draws the background as a dithered, print-like gradient: every dot is
// either solid ink or bare paper, and the chance of a dot being ink follows
// the gradient's strength at that spot. Strong areas come out dense,
// fading areas come out as scattered grain.
//
// To change how the portfolio looks, edit the BG settings below. The
// playground's "Copy settings" button gives you a ready-made BG block to
// paste over this one.
//
// Uses (from the page): a .page-bg element, and optionally #about-contact.
// Call setUpGrainyBackground() once the page has loaded; it returns a
// function that redraws everything (for live tweaking).
// ==========================================================================

// --------------------------------------------------------------------------
// Two gradients are combined, matching the Figma layers:
//   - a radial glow
//   - an 8 × 4 grid of "pyramid" tiles: four triangles per tile, each fading
//     from 20% at its outer edge to 100% at the centre, then blurred
//
// Page background: orange on white, fixed to the window.
// About section:   lime on black, also fixed to the window, so its glow and
//                  tiles line up with the page's and look like the same
//                  background changing colour behind the black.
// --------------------------------------------------------------------------

const BG = {
  grain: 1,             // size of one dot in CSS pixels (2 = chunkier grain)
  grainAmount: 1,       // how grainy it looks: 1 = all grain, 0 = smooth gradient
  unevenInk: 0.25,      // patchiness of the ink, like a real print (0 = even)
  dotAlignment: 1,      // 0 = fully random grain, 1 = regular print dot pattern;
                        // higher makes the pyramid shapes read more clearly

  cols: 8,              // tile grid, as it looks on a desktop window the
  rows: 4,              // size of designSize; this also sets the tiles' shape
  designSize: [1440, 900], // the window the look above was designed at
  // On smaller screens the tiles keep their desktop shape (they don't
  // stretch): there are fewer columns, and as many rows as fit the height
  colsTablet: 6,        // windows 1024px wide or less
  colsMobile: 4,        // windows 700px wide or less
  tileGap: 0.04,        // gap around each tile, as a share of the tile
  tileEdge: 0.2,        // tile strength at its edge (centre is 1)
  tileBlur: 7,          // softness of the tiles, in CSS pixels (lower = sharper pyramid points)

  page: {
    ink: [251, 145, 52],  // #FB9134
    inkGain: 1.8,         // how many dots are printed (higher = more dots)
    inkOpacity: 0.9,      // opacity of each dot (1 = solid)
    glow: 0.15,           // glow strength at its centre
    tiles: 0.18,          // tile strength
  },

  about: {
    ink: [198, 255, 107], // #C6FF6B
    inkGain: 0.3,
    inkOpacity: 0.4,      // lower than the orange: lime on black is much
                          // higher contrast than orange on white
    glow: 0.05,           // glow strength at its centre
    tiles: 0.3,
    tileCols: 3,          // only the first (leftmost) 3 columns of tiles show here
  },

  cursor: {               // the glow that follows the mouse
    size: 25,             // diameter in CSS pixels
    strength: 0.8,        // how dense the dots are at its centre (1 = solid)
    inkOpacity: 1,        // opacity of its dots, separate from the background's
                          // (it uses the background colours: orange / lime)
    ease: 0.15,           // how quickly it catches up with the mouse (1 = instantly)
    hoverGrow: 25,        // how much bigger it gets over hoverTargets (25 + 25 = 50px across)
    // CSS selector for what makes it grow: anything you can click or use
    hoverTargets: "a, button, input, select, textarea, label, summary, [role='button']",
  },
};

// Hover effects only happen on screens wider than an iPad that have a mouse
// or trackpad; iPads, phones and small windows get none. Same test as the
// @media (hover: hover) and (min-width: 1025px) rules in styles.css.
// Also used by script.js (this file loads first).
const HOVER_QUERY = "(hover: hover) and (min-width: 1025px)";
function canHover() {
  return window.matchMedia(HOVER_QUERY).matches;
}

function setUpGrainyBackground() {
  const pageBg = document.querySelector(".page-bg");
  const about = document.querySelector("#about-contact");
  if (!pageBg) return;

  const pageCanvas = makeCanvas("riso-canvas");
  pageBg.appendChild(pageCanvas);

  let aboutCanvas = null;
  if (about) {
    aboutCanvas = makeCanvas("riso-canvas about-bg");
    about.prepend(aboutCanvas);
  }

  // Cursor glow: an orange one over the page, and a lime one in the About section
  const cursorGlows = [makeCanvas("cursor-glow")];
  pageBg.appendChild(cursorGlows[0]);
  if (about) {
    cursorGlows.push(makeCanvas("cursor-glow cursor-glow--about"));
    aboutCanvas.after(cursorGlows[1]);
  }

  function drawAll() {
    // Size of one dot in CSS pixels, rounded so it covers a whole number of
    // real screen pixels. Without this, screens scaled to 125% / 150% stretch
    // the dots unevenly and a striped "moiré" grid appears.
    const g = dotSize();
    const w = Math.ceil(window.innerWidth / g);
    const h = Math.ceil(viewHeight() / g);
    const viewW = window.innerWidth;
    const viewH = viewHeight();
    drawn = { width: viewW, height: viewH };
    const margin = parseFloat(getComputedStyle(document.body).paddingLeft) || 0;

    // Shared tile pattern, the size of the window (columns and rows to suit it)
    const grid = gridFor(viewW, viewH, margin);
    const tiles = tileField(w, h, g, margin, grid);

    // Page: glow centred in the window, fading linearly to nothing. On the
    // design-size window it's 45% of the width × 40% of the height; it keeps
    // that shape on other windows (see glowRadii)
    const [rx, ry] = glowRadii(viewW, viewH, 0.45, 0.4);
    const glow = glowField(w, h, 0.5, 0.5, rx, ry, [[0, 1], [1, 0]]);
    paint(pageCanvas, w, h, (i) => {
      const a = glow[i] * BG.page.glow;
      return a + tiles[i] * BG.page.tiles * (1 - a);
    }, BG.page);
    setDisplaySize(pageCanvas, w, h, g);

    if (about) {
      // About: lime glow centred in the window (45% × 70% on the design-size
      // window) plus the tiles, limited to the first BG.about.tileCols columns
      // (same positions as the page's tiles, the rest of the grid just isn't
      // drawn). With fewer columns on smaller screens, the same share shows
      // (3 of 8 → 2 of 6 or 4).
      const [arx, ary] = glowRadii(viewW, viewH, 0.45, 0.7);
      const aGlow = glowField(w, h, 0.5, 0.5, arx, ary, [[0, 1], [0.35, 0.2 / 0.55], [0.7, 0]]);
      const aboutCols = BG.about.tileCols > 0
        ? Math.max(1, Math.round((BG.about.tileCols * grid.cols) / BG.cols))
        : 0;                       // 0 in the playground = no tiles here
      const aTiles = aboutCols >= grid.cols
        ? tiles
        : tileField(w, h, g, margin, grid, aboutCols);
      paint(aboutCanvas, w, h, (i) => {
        const a = aGlow[i] * BG.about.glow;
        return a + aTiles[i] * BG.about.tiles * (1 - a);
      }, BG.about);
      setDisplaySize(aboutCanvas, w, h, g);
    }

    cursor.size = BG.cursor.size;   // picks up size changes (e.g. from the playground)
    drawCursor(cursor.size);
    drawLinkGlows();
  }

  // Cursor glow: a round dotted disc, moved with the mouse. It's redrawn
  // (not stretched) when its size changes, so its dots stay crisp.
  // cursor.size is its current diameter; followMouse() changes it on hover.
  const cursor = { size: BG.cursor.size };

  function drawCursor(sizePx) {
    const g = dotSize();
    const s = Math.max(1, Math.round(sizePx / g));
    const disc = glowField(s, s, 0.5, 0.5, 0.5, 0.5, [[0, 1], [1, 0]]);
    // Same colours as the backgrounds, but its own density and opacity, so it
    // stays bold even where the background is set to be faint
    const inks = [BG.page.ink, BG.about.ink];
    cursorGlows.forEach((canvas, n) => {
      const style = { ink: inks[n], inkGain: 1, inkOpacity: BG.cursor.inkOpacity };
      paint(canvas, s, s, (i) => disc[i] * BG.cursor.strength, style);
      setDisplaySize(canvas, s, s, g);
    });
  }

  // The window size the background was last drawn for
  let drawn = null;

  // Draw once the page itself has been shown, so the text and images don't
  // wait for the dots (drawing them takes a moment on big screens)
  requestAnimationFrame(() => setTimeout(drawAll, 0));
  followMouse(cursorGlows, cursor, drawCursor);

  // The links' size depends on the web font, so redraw their glows once it's in
  if (document.fonts) document.fonts.ready.then(drawLinkGlows);

  // Redraw when the window size changes (after resizing stops). Only when it
  // really changed: on phones, the address bar sliding in and out while you
  // scroll fires "resize" constantly, but the background is already drawn
  // tall enough for that (see viewHeight), so those are ignored.
  let timer;
  window.addEventListener("resize", () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!drawn || drawn.width !== window.innerWidth || drawn.height !== viewHeight()) {
        drawAll();
      }
    }, 200);
  });

  return drawAll; // lets other code (e.g. the playground's sliders) trigger a redraw
}

// Dithered glows behind each .page-link (CONTACT, LINKEDIN, Resume), the
// case studies' .go-back link and their "What else I got" links: one small
// oval per link, printed with the same dots as the background. Colour,
// density, opacity and sizes come from the --link-glow-* settings on
// .page-link in styles.css (each link can have its own).
// On hover (or keyboard focus) a link's oval grows smoothly to the hover
// size; it's redrawn as it grows, so the dots stay the same size.
function linkGlowSettings(link) {
  const css = getComputedStyle(link);
  const setting = (name, fallback) => css.getPropertyValue(name).trim() || fallback;
  return {
    ink: setting("--link-glow-color", "251, 145, 52").split(",").map(Number),
    strength: parseFloat(setting("--link-glow-strength", "0.7")),
    inkGain: 1,
    inkOpacity: parseFloat(setting("--link-glow-opacity", "1")),
    size: parseFloat(setting("--link-glow-size", "90%")) / 100,
    hoverSize: parseFloat(setting("--link-glow-hover-size", "150%")) / 100,
  };
}

function drawLinkGlow(link, share, s) {
  const g = dotSize();
  let canvas = link.querySelector(".link-glow");
  if (!canvas) {
    canvas = makeCanvas("link-glow");
    link.prepend(canvas);
  }

  // What the glow centres on and sizes to: a child marked data-glow-target
  // (e.g. just the text, leaving out an icon), or else the whole link
  const target = link.querySelector("[data-glow-target]");
  const box = target
    ? { x: target.offsetLeft, y: target.offsetTop, w: target.offsetWidth, h: target.offsetHeight }
    : { x: 0, y: 0, w: link.offsetWidth, h: link.offsetHeight };

  // Links inside a [data-glow-same-size] element all get the glow of the
  // narrowest one there, so a long name doesn't get a bigger glow
  const group = link.closest("[data-glow-same-size]");
  const sizeFrom = group
    ? Math.min(...Array.from(group.querySelectorAll("a"), (a) => a.offsetWidth))
    : box.w;

  // An oval twice as wide as it is tall, centred on that
  const w = Math.max(1, Math.round((sizeFrom * share) / g));
  const h = Math.max(1, Math.round(w / 2));
  const oval = glowField(w, h, 0.5, 0.5, 0.5, 0.5, [[0, 1], [1, 0]]);
  paint(canvas, w, h, (i) => oval[i] * s.strength, s);
  setDisplaySize(canvas, w, h, g);

  // Placed on whole dots so they stay crisp
  canvas.style.left = Math.round((box.x + (box.w - w * g) / 2) / g) * g + "px";
  canvas.style.top = Math.round((box.y + (box.h - h * g) / 2) / g) * g + "px";
}

function drawLinkGlows() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll(".page-link, .go-back, .more-projects-band a").forEach((link) => {
    const s = linkGlowSettings(link);
    const state = link._glow || (link._glow = { share: s.size, target: s.size, running: false });
    state.settings = s;
    drawLinkGlow(link, state.share, s);

    if (link._glowListening) return;   // hover listeners are only added once
    link._glowListening = true;

    function step() {
      const target = state.target;
      state.share += (target - state.share) * (reduceMotion ? 1 : 0.2);
      if (Math.abs(target - state.share) < 0.005) state.share = target;
      drawLinkGlow(link, state.share, state.settings);
      if (state.share !== target) requestAnimationFrame(step);
      else state.running = false;
    }

    function growTo(size) {
      state.target = size;
      if (!state.running) {
        state.running = true;
        requestAnimationFrame(step);
      }
    }

    const grow = () => growTo(state.settings.hoverSize);
    const shrink = () => growTo(state.settings.size);
    // Grows on hover (where there is hover) and on keyboard focus, not on tap
    link.addEventListener("pointerenter", () => { if (canHover()) grow(); });
    link.addEventListener("pointerleave", shrink);
    link.addEventListener("focus", () => { if (link.matches(":focus-visible")) grow(); });
    link.addEventListener("blur", shrink);
  });
}

// Moves the cursor-glow canvases to follow the mouse, trailing slightly, and
// grows them by BG.cursor.hoverGrow over BG.cursor.hoverTargets.
// Positions snap to whole dots (see place() below). Only for real mice:
// hidden on touch screens.
// cursor: { size } shared with the drawing code; drawCursor(size) redraws it.
function followMouse(glows, cursor, drawCursor) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let target = null;
  let pos = null;
  let hovering = false;
  let running = false;

  function targetSize() {
    return BG.cursor.size + (hovering ? BG.cursor.hoverGrow : 0);
  }

  function place() {
    // Big glows move in steps of one full repeat of the dot pattern (8 dots)
    // so their dots line up with the background's. Small ones move one dot at
    // a time instead, so they don't visibly jump.
    const snap = cursor.size >= 100 ? 8 * dotSize() : dotSize();
    const half = cursor.size / 2;
    const x = Math.round((pos.x - half) / snap) * snap;
    const y = Math.round((pos.y - half) / snap) * snap;
    glows.forEach((glow) => {
      glow.style.transform = `translate(${x}px, ${y}px)`;
    });
  }

  function step() {
    const ease = reduceMotion ? 1 : BG.cursor.ease;
    pos.x += (target.x - pos.x) * ease;
    pos.y += (target.y - pos.y) * ease;

    // Grow / shrink smoothly towards the target size, redrawing as it goes
    const wanted = targetSize();
    if (Math.abs(wanted - cursor.size) > 0.25) {
      cursor.size += (wanted - cursor.size) * (reduceMotion ? 1 : 0.2);
      drawCursor(cursor.size);
    } else if (cursor.size !== wanted) {
      cursor.size = wanted;
      drawCursor(cursor.size);
    }

    place();
    const moving = Math.abs(target.x - pos.x) > 0.5 || Math.abs(target.y - pos.y) > 0.5;
    if (moving || cursor.size !== wanted) {
      requestAnimationFrame(step);
    } else {
      running = false;
    }
  }

  function start() {
    if (running) return;
    running = true;
    requestAnimationFrame(step);
  }

  window.addEventListener("pointermove", (event) => {
    if (event.pointerType !== "mouse") return;
    if (!canHover()) {
      // e.g. a desktop window made narrower than an iPad: no cursor glow
      glows.forEach((glow) => glow.classList.remove("is-visible"));
      return;
    }
    target = { x: event.clientX, y: event.clientY };
    if (!pos) pos = { ...target };
    hovering = Boolean(BG.cursor.hoverTargets && event.target.closest?.(BG.cursor.hoverTargets));
    glows.forEach((glow) => glow.classList.add("is-visible"));
    start();
  });

  // Fade out when the mouse leaves the window
  document.documentElement.addEventListener("mouseleave", () => {
    glows.forEach((glow) => glow.classList.remove("is-visible"));
  });
}

// Size of one dot in CSS pixels: BG.grain, rounded to a whole number of real
// screen pixels (on a 150% screen, 1 CSS px = 1.5 screen px, so a dot
// becomes 2 screen px = 1.333 CSS px).
// On the very largest sharp screens (5K and up) that would be 15 million dots
// or more per canvas, which takes long enough to draw that the page
// stutters, so there the dots get just big enough to stay under MAX_DOTS.
// Laptops (Retina included), 4K monitors and phones are under it and keep
// 1-pixel dots.
const MAX_DOTS = 9_000_000;

function dotSize() {
  const ratio = window.devicePixelRatio || 1;
  const screenDots = window.innerWidth * viewHeight() * ratio * ratio;
  const minPx = Math.ceil(Math.sqrt(screenDots / MAX_DOTS));
  const screenPx = Math.max(1, Math.round(BG.grain * ratio), minPx);
  return screenPx / ratio;
}

// Height to draw the background for: the tallest the window gets. On phones
// that's with the address bar hidden (100lvh), so the background already
// covers the screen when the bar slides away and needs no redraw.
let lvhProbe = null;
function viewHeight() {
  if (!lvhProbe) {
    lvhProbe = document.createElement("div");
    lvhProbe.style.cssText =
      "position:fixed;top:0;left:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none";
    document.body.appendChild(lvhProbe);
  }
  return Math.max(window.innerHeight, lvhProbe.offsetHeight);
}

// Shows a canvas at exactly (dots × dot size), so each dot lands on whole
// screen pixels instead of being stretched to fit the window
function setDisplaySize(canvas, w, h, dot) {
  canvas.style.width = w * dot + "px";
  canvas.style.height = h * dot + "px";
}

function makeCanvas(className) {
  const canvas = document.createElement("canvas");
  canvas.className = className;
  canvas.setAttribute("aria-hidden", "true");
  return canvas;
}

// Strength of the tile grid (0–1) at every dot, blurred.
// maxCols: draw only the first this-many columns (default: all of them)
// How many tile columns and rows to draw in a window this size. Columns step
// down on tablets and phones; the rows are however many tiles of the desktop
// shape fit the height, so the tiles never get stretched tall and thin.
// (Rounded to whole tiles, so they can be up to ~12% taller or shorter than
// the desktop shape, to fill the window exactly.)
function gridFor(viewW, viewH, margin) {
  let cols = BG.cols;
  if (viewW <= 700) cols = Math.min(cols, BG.colsMobile);
  else if (viewW <= 1024) cols = Math.min(cols, BG.colsTablet);

  // The tile shape (height ÷ width) on the design-size window
  const [designW, designH] = BG.designSize;
  const shape = ((designH - margin * 2) / BG.rows) / ((designW - margin * 2) / BG.cols);

  const tileW = (viewW - margin * 2) / cols;
  const rows = Math.max(1, Math.round((viewH - margin * 2) / (tileW * shape)));
  return { cols, rows };
}

// A glow's radii (as shares of the window's width and height) that keep the
// shape it has on the design-size window: rx is always that share of the
// width, and ry follows from the shape, but is never more than its share of
// the height (so on desktops it's just as before).
function glowRadii(viewW, viewH, rxShare, ryShare) {
  const [designW, designH] = BG.designSize;
  const shape = (rxShare * designW) / (ryShare * designH);   // width ÷ height
  const ryPx = Math.min((rxShare * viewW) / shape, ryShare * viewH);
  return [rxShare, ryPx / viewH];
}

function tileField(w, h, grain, margin, grid = { cols: BG.cols, rows: BG.rows }, maxCols = grid.cols) {
  const field = new Float32Array(w * h);
  const viewW = w * grain;
  const viewH = h * grain;
  const gridW = viewW - margin * 2;
  const gridH = viewH - margin * 2;
  const half = 0.5 - BG.tileGap;

  for (let y = 0; y < h; y++) {
    const v = (((y + 0.5) * grain - margin) / gridH) * grid.rows;
    if (v < 0 || v >= grid.rows) continue;
    const fv = Math.abs((v % 1) - 0.5);

    for (let x = 0; x < w; x++) {
      const u = (((x + 0.5) * grain - margin) / gridW) * grid.cols;
      if (u < 0 || u >= Math.min(maxCols, grid.cols)) continue;
      const fu = Math.abs((u % 1) - 0.5);

      // Distance from the tile centre: 0 at the centre, 1 at the tile's edge.
      // Using the larger of the two axes gives the four-triangle pyramid.
      const d = Math.max(fu, fv) / half;
      if (d <= 1) field[y * w + x] = BG.tileEdge + (1 - BG.tileEdge) * (1 - d);
    }
  }

  const radius = Math.round((BG.tileBlur * 1.2) / grain);
  return blur(field, w, h, radius);
}

// Strength of an elliptical glow (0–1) at every dot.
// cx, cy: centre; rx, ry: radii (all as shares of the canvas size).
// stops: [position along the radius, strength] pairs, like a CSS gradient.
function glowField(w, h, cx, cy, rx, ry, stops) {
  const field = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const dy = ((y + 0.5) / h - cy) / ry;
    for (let x = 0; x < w; x++) {
      const dx = ((x + 0.5) / w - cx) / rx;
      field[y * w + x] = stopValue(Math.sqrt(dx * dx + dy * dy), stops);
    }
  }
  return field;
}

function stopValue(t, stops) {
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) {
    const [t1, v1] = stops[i];
    if (t <= t1) {
      const [t0, v0] = stops[i - 1];
      return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
    }
  }
  return stops[stops.length - 1][1];
}

// Two passes of a box blur in each direction (close to a soft Gaussian blur)
function blur(src, w, h, r) {
  if (r < 1) return src;
  let a = src;
  let b = new Float32Array(w * h);
  for (let pass = 0; pass < 2; pass++) {
    boxBlur(a, b, w, h, r, 1, w);  // horizontal
    boxBlur(b, a, h, w, r, w, 1);  // vertical
  }
  return a;
}

// Running-sum box blur along one axis.
// lines × len: how the data is walked; step: distance between neighbours
// along the line; lineStep: distance between the starts of lines.
function boxBlur(src, dst, lineLen, lines, r, step, lineStep) {
  const size = r * 2 + 1;
  for (let line = 0; line < lines; line++) {
    const start = line * lineStep;
    let sum = 0;
    for (let k = -r; k <= r; k++) {
      sum += src[start + Math.min(Math.max(k, 0), lineLen - 1) * step];
    }
    for (let i = 0; i < lineLen; i++) {
      dst[start + i * step] = sum / size;
      const add = Math.min(i + r + 1, lineLen - 1);
      const remove = Math.max(i - r, 0);
      sum += src[start + add * step] - src[start + remove * step];
    }
  }
}

// Gentle, blotchy variation (about 0.75–1.25) so the ink looks uneven
function unevenness(w, h) {
  const cell = 48; // size of each blotch, in dots
  const gw = Math.ceil(w / cell) + 2;
  const gh = Math.ceil(h / cell) + 2;
  const grid = new Float32Array(gw * gh).map(() => Math.random());
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const gy = y / cell;
    const y0 = Math.floor(gy);
    const ty = gy - y0;
    for (let x = 0; x < w; x++) {
      const gx = x / cell;
      const x0 = Math.floor(gx);
      const tx = gx - x0;
      const top = grid[y0 * gw + x0] * (1 - tx) + grid[y0 * gw + x0 + 1] * tx;
      const bottom = grid[(y0 + 1) * gw + x0] * (1 - tx) + grid[(y0 + 1) * gw + x0 + 1] * tx;
      const n = top * (1 - ty) + bottom * ty; // 0–1
      out[y * w + x] = 1 + (n - 0.5) * 2 * BG.unevenInk;
    }
  }
  return out;
}

// 8 × 8 Bayer matrix: an ordered "dot screen" pattern. Mixing it into the
// random threshold lines the dots up so gradients (and the pyramid ridges)
// come through more clearly. Values are 0–63; divided by 64 below.
const BAYER_8 = [
   0, 32,  8, 40,  2, 34, 10, 42,
  48, 16, 56, 24, 50, 18, 58, 26,
  12, 44,  4, 36, 14, 46,  6, 38,
  60, 28, 52, 20, 62, 30, 54, 22,
   3, 35, 11, 43,  1, 33,  9, 41,
  51, 19, 59, 27, 49, 17, 57, 25,
  15, 47,  7, 39, 13, 45,  5, 37,
  63, 31, 55, 23, 61, 29, 53, 21,
];

// Prints the gradient as dots: each dot is ink if its threshold falls under
// the gradient's strength there, otherwise it's left empty. The threshold is
// a mix of random (grain) and the Bayer pattern (alignment), set by
// BG.dotAlignment. BG.grainAmount blends the result with a smooth version of
// the same gradient, so the grain can be dialled down.
// style: { ink: [r, g, b], inkGain: how many dots, inkOpacity: 0–1 }
function paint(canvas, w, h, strengthAt, style) {
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const image = ctx.createImageData(w, h);
  const px = image.data;
  const patchy = unevenness(w, h);
  const [r, g, b] = style.ink;
  const maxAlpha = 255 * style.inkOpacity;
  const grainy = BG.grainAmount;
  const align = BG.dotAlignment;

  for (let i = 0; i < w * h; i++) {
    const chance = Math.min(strengthAt(i) * style.inkGain * patchy[i], 1);
    if (chance <= 0) continue;

    const x = i % w;
    const y = (i / w) | 0;
    const ordered = (BAYER_8[(y & 7) * 8 + (x & 7)] + 0.5) / 64;
    const threshold = align * ordered + (1 - align) * Math.random();

    const dot = threshold < chance ? 1 : 0;                   // grainy: all or nothing
    const amount = grainy * dot + (1 - grainy) * chance;      // blended with smooth
    const p = i * 4;
    px[p] = r;
    px[p + 1] = g;
    px[p + 2] = b;
    px[p + 3] = Math.round(maxAlpha * amount);
  }
  ctx.putImageData(image, 0, 0);
}