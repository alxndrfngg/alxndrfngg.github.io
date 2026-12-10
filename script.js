// ==========================================================================
// Portfolio script
//   1. Nav: dims the link for the section in view
//   2. Background fade: dims the orange background from Previously onwards
//   4. Wave text: makes each letter of .wave-text bob in a sine wave
//   5. Project preview: shows a card's image behind the cards on hover
//   6. Flower: plays once when scrolled into view, then again on hover
//   7. Image zoom: case study images open full screen when clicked
//   8. Video play/pause: case study videos pause and play when clicked
//
// The grainy background lives in background.js (loaded before this file).
// To experiment with it, open background-lab.html.
// ==========================================================================

document.addEventListener("DOMContentLoaded", () => {
  setUpNavHighlight();
  setUpGrainyBackground();   // from background.js
  setUpBackgroundFade();
  setUpWaveText();
  setUpProjectPreview();
  setUpFlower();
  setUpImageZoom();
  setUpVideoToggle();
});


// --------------------------------------------------------------------------
// 1. Nav: dims the link for the section in view
// Whichever section crosses a thin line 40% down the screen counts as "in
// view". Its nav link gets aria-current="true", which the CSS fades to 50%
// and marks with a ★.
// --------------------------------------------------------------------------

function setUpNavHighlight() {
  // The homepage nav, and the section links on case study pages
  const navLinks = document.querySelectorAll(".site-nav a[href^='#'], .project-nav a[href^='#']");
  const sections = [...navLinks]
    .map((link) => document.querySelector(link.getAttribute("href")))
    .filter(Boolean);

  function setCurrent(id) {
    navLinks.forEach((link) => {
      if (link.getAttribute("href") === "#" + id) {
        link.setAttribute("aria-current", "true");
      } else {
        link.removeAttribute("aria-current");
      }
    });
  }

  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) setCurrent(entry.target.id);
      });
    },
    { rootMargin: "-40% 0px -59% 0px" } // the thin band 40% down the screen
  );

  sections.forEach((section) => observer.observe(section));
}


// --------------------------------------------------------------------------
// 2. Background fade
// Once the Previously section reaches the same line the nav uses (40% down
// the screen), <body> gets the class "bg-dimmed", which the CSS uses to fade
// the orange background to 40%. Scrolling back up above that point brings
// it back to full strength.
// --------------------------------------------------------------------------

function setUpBackgroundFade() {
  const section = document.querySelector("#cv");
  if (!section) return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      // Dimmed while the section crosses the line, or once it's scrolled past
      // it (its top is above the line); not dimmed while it's still below.
      const lineY = window.innerHeight * 0.4;
      const reached = entry.isIntersecting || entry.boundingClientRect.top < lineY;
      document.body.classList.toggle("bg-dimmed", reached);
    },
    { rootMargin: "-40% 0px -59% 0px" } // the thin band 40% down the screen
  );

  observer.observe(section);
}


// --------------------------------------------------------------------------
// 4. Wave text
// Splits every .wave-text element into one <span> per character (stars and
// spaces included) and gives each a slightly later start, so the shared
// up-and-down animation in styles.css travels along the text as a wave.
// Screen readers still get the whole phrase: it's set as the element's
// label, and the single letters are hidden from them.
// --------------------------------------------------------------------------

function setUpWaveText() {
  document.querySelectorAll(".wave-text").forEach((element) => {
    const text = element.textContent.trim();
    element.setAttribute("aria-label", text);
    element.textContent = "";

    [...text].forEach((char, i) => {
      const letter = document.createElement("span");
      letter.className = "wave-letter";
      letter.setAttribute("aria-hidden", "true");
      letter.textContent = char;
      letter.style.setProperty("--i", i);   // its position, for the delay
      element.appendChild(letter);
    });
  });
}


// --------------------------------------------------------------------------
// 5. Project preview
// While a project card is hovered (or focused with the keyboard), the
// .project-preview image in the middle of the screen shows that card's
// data-preview image and fades in behind the cards. It fades out when you
// leave. Cards without a data-preview don't show anything.
// --------------------------------------------------------------------------

function setUpProjectPreview() {
  const preview = document.querySelector(".project-preview");
  if (!preview) return;

  const cards = document.querySelectorAll(".project-square[data-preview]");

  // Load the preview images once the page has finished loading and the
  // browser is idle, so they're ready by the time you hover without
  // competing with what's on screen first. Skipped on data saver.
  function preload() {
    cards.forEach((card) => { new Image().src = card.dataset.preview; });
  }
  // Not on iPads and phones, which never show them.
  if (!saveData() && canHover()) {
    const whenIdle = window.requestIdleCallback || ((fn) => setTimeout(fn, 1500));
    if (document.readyState === "complete") whenIdle(preload);
    else window.addEventListener("load", () => whenIdle(preload), { once: true });
  }

  cards.forEach((card) => {
    function show() {
      preview.src = card.dataset.preview;
      preview.style.setProperty("--preview-size", card.dataset.previewSize || 1);
      preview.classList.add("is-visible");
    }
    function hide() {
      preview.classList.remove("is-visible");
    }

    // On hover (desktop only, see canHover in background.js) and keyboard
    // focus; never on tap
    card.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "mouse" && canHover()) show();
    });
    card.addEventListener("pointerleave", hide);
    card.addEventListener("focus", () => { if (card.matches(":focus-visible")) show(); });
    card.addEventListener("blur", hide);
  });
}

// --------------------------------------------------------------------------
// 6. Flower
// The flower SVG is a 95-frame flipbook that loops forever on its own. This
// holds it on its first frame until the About artwork scrolls into view,
// plays it once, then rests on the last frame. Hovering the artwork plays it
// once more from the start.
// Note: browsers only let the page control the SVG when the site runs
// through a local server (e.g. Live Server) or online. Opened straight from
// a file (file://), it just loops as before.
// --------------------------------------------------------------------------

const FLOWER = {
  duration: 9.467,    // length of one play-through, in seconds (from the SVG)
  lastFrame: 9.44,    // a moment inside the final frame, to rest on
};

function setUpFlower() {
  const flower = document.querySelector("#flower-animation");
  const art = document.querySelector(".about-art");
  if (!flower || !art) return;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let svg = null;
  let timer = null;
  let seen = false;

  function rest(time) {
    svg.pauseAnimations();
    svg.setCurrentTime(time);
  }

  function play() {
    if (!svg) return;
    if (reduceMotion) return rest(FLOWER.lastFrame);   // no motion: show it finished
    clearTimeout(timer);
    svg.setCurrentTime(0);
    svg.unpauseAnimations();
    timer = setTimeout(() => rest(FLOWER.lastFrame), FLOWER.duration * 1000);
  }

  function ready() {
    if (svg) return;               // already set up
    let root = null;
    try {
      root = flower.contentDocument && flower.contentDocument.documentElement;
    } catch (e) {}
    if (!root || typeof root.pauseAnimations !== "function") return; // not loaded yet, or file://
    svg = root;
    rest(0);                       // hold on the first frame...

    // ...until at least half of the artwork is on screen, then play once
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !seen) {
          seen = true;
          observer.disconnect();
          play();
        }
      },
      { threshold: 0.5 }
    );
    observer.observe(art);

    // Replay on hover, once it has played the first time. A play that's
    // already running carries on rather than restarting.
    art.addEventListener("pointerenter", () => {
      if (seen && canHover() && svg.animationsPaused()) play();
    });
  }

  // The SVG is big, so it only starts downloading when the artwork is within
  // about a screen's height of being scrolled to (its address is in data-src)
  flower.addEventListener("load", ready);
  if (flower.dataset.src) {
    const loader = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        loader.disconnect();
        flower.data = flower.dataset.src;
      },
      { rootMargin: "100% 0px" }
    );
    loader.observe(art);
  } else {
    ready();   // already loaded the old way (a data attribute in the HTML)
  }
}


// True when the visitor has asked for less data (data saver / Lite mode)
function saveData() {
  return Boolean(navigator.connection && navigator.connection.saveData);
}


// --------------------------------------------------------------------------
// 7. Image zoom
// Clicking (or pressing Enter/Space on) a case study image opens it full
// size in a <dialog> over a dimmed page. Clicking anywhere, pressing Esc or
// the close button closes it, and focus goes back to the image.
// --------------------------------------------------------------------------

function setUpImageZoom() {
  document.querySelectorAll(".project-image img").forEach(makeZoomable);
}

// The one shared <dialog>, made the first time an image needs it
let zoomDialog = null;

function getZoomDialog() {
  if (zoomDialog) return zoomDialog;
  zoomDialog = document.createElement("dialog");
  zoomDialog.className = "image-zoom";
  zoomDialog.innerHTML =
    '<button class="image-zoom-close" type="button" aria-label="Close">&times;</button>' +
    '<img alt="">';
  document.body.appendChild(zoomDialog);
  zoomDialog.addEventListener("click", () => zoomDialog.close());   // anywhere closes it
  zoomDialog.addEventListener("close", () => document.body.classList.remove("zoom-open"));
  return zoomDialog;
}

function makeZoomable(img) {
  img.tabIndex = 0;
  img.setAttribute("role", "button");
  img.setAttribute("aria-label", "Enlarge image: " + img.alt);

  function open() {
    const dialog = getZoomDialog();
    const big = dialog.querySelector("img");
    big.src = img.currentSrc || img.src;
    big.alt = img.alt;
    dialog.showModal();
    document.body.classList.add("zoom-open");
  }

  img.addEventListener("click", open);
  img.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      open();
    }
  });
}


// --------------------------------------------------------------------------
// 8. Video play/pause
// Case study videos stand in for GIFs: muted, looping, no controls. Each one
// plays once a quarter of it is on screen and pauses when scrolled away
// (preload="metadata" in the HTML means the full clip only downloads once
// it first plays). Clicking (or pressing
// Enter/Space on) a video pauses it on the frame showing; clicking again
// plays on from there. A video you paused stays paused when you scroll back.
// With "reduce motion" turned on, videos don't start until clicked.
// --------------------------------------------------------------------------

function setUpVideoToggle() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  document.querySelectorAll(".project-image video").forEach((video) => {
    const frame = video.parentElement;
    let paused = reduceMotion;   // paused by the visitor (not just off screen)
    let onScreen = false;

    video.muted = true;          // browsers only autoplay muted video
    video.tabIndex = 0;
    video.setAttribute("role", "button");

    function update() {
      frame.classList.toggle("is-paused", paused);
      video.setAttribute("aria-pressed", String(paused));
      if (paused || !onScreen) video.pause();
      else video.play().catch(() => {});   // e.g. blocked by data saver
    }

    function toggle() {
      paused = !paused;
      update();
    }

    video.addEventListener("click", toggle);
    video.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });

    new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      update();
    }, { threshold: 0.25 }).observe(video);

    update();
  });
}