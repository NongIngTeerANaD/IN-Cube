// Lightbox popup: one click on a photo enlarges it, the x button (or Esc, or the dark area) closes it
const lightbox = document.getElementById("lightbox");
const lightboxImg = document.getElementById("lightbox-img");

document.getElementById("lightbox-close").addEventListener("click", () => lightbox.close());

// Clicking the dark background also closes the popup
lightbox.addEventListener("click", (event) => {
  if (event.target === lightbox) lightbox.close();
});

// Highlight the menu item of the section being read
const menuLinks = document.querySelectorAll(".menu-links a");
const sections = [...menuLinks].map((link) => document.querySelector(link.getAttribute("href")));

function updateMenu() {
  const atBottom = window.innerHeight + window.scrollY >= document.body.scrollHeight - 2;
  let current = -1;
  sections.forEach((section, i) => {
    if (section.getBoundingClientRect().top <= 120) current = i;
  });
  if (atBottom) current = sections.length - 1;
  menuLinks.forEach((link, i) => {
    link.classList.toggle("active", i === current);
    // keep the active item visible on narrow screens
    if (i === current) {
      const bar = link.parentElement;
      bar.scrollLeft = link.offsetLeft - bar.offsetLeft - bar.clientWidth / 2 + link.clientWidth / 2;
    }
  });
}
window.addEventListener("scroll", updateMenu, { passive: true });
updateMenu();

// Fade sections in when they appear on screen
if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("show");
        observer.unobserve(entry.target);
      }
    });
  });
  sections.filter((s) => s.tagName === "SECTION").forEach((section) => {
    section.classList.add("reveal");
    observer.observe(section);
  });
}

// Photo decks (awards, workflow, poster): photos shuffle by themselves, one click enlarges the front photo
const AUTO_MS = 3500;
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function initDeck(wrap) {
  const photos = [...wrap.querySelectorAll(".photo")];
  const dots = [...wrap.querySelectorAll(".dots button")];
  const caption = wrap.querySelector(".deck-caption");
  let front = 0, busy = false, last = Date.now(), inView = false, hovering = false;
  if (photos.length < 2) wrap.classList.add("single");

  // Positions: 0 = front, 1-2 = fanned behind, 3 = hidden
  function layout() {
    photos.forEach((photo, i) => {
      const pos = (i - front + photos.length) % photos.length;
      photo.dataset.pos = Math.min(pos, 3);
      photo.tabIndex = pos === 0 ? 0 : -1;
      photo.setAttribute("aria-hidden", pos === 0 ? "false" : "true");
    });
    dots.forEach((dot, i) => dot.classList.toggle("on", i === front));
    caption.textContent = photos[front].dataset.caption || "";
  }

  function goTo(index, fly) {
    if (busy || photos.length < 2) return;
    last = Date.now();
    const target = (index + photos.length) % photos.length;
    if (target === front) return;
    if (!fly || reducedMotion) { front = target; layout(); return; }
    busy = true;
    const leaving = photos[front];
    leaving.classList.add("out");           // the front photo flies out, then joins the back
    setTimeout(() => {
      leaving.classList.remove("out");
      front = target;
      layout();
      busy = false;
    }, 320);
  }

  wrap.querySelectorAll("[data-deck]").forEach((button) =>
    button.addEventListener("click", () => {
      const step = Number(button.dataset.deck);
      goTo(front + step, step === 1);
    }));
  dots.forEach((dot, i) => dot.addEventListener("click", () => goTo(i, false)));
  photos.forEach((photo) => photo.addEventListener("click", () => {
    const img = photo.querySelector("img");
    lightboxImg.src = img.src;
    lightboxImg.alt = img.alt;
    lightbox.showModal();
  }));

  wrap.addEventListener("mouseenter", () => (hovering = true));
  wrap.addEventListener("mouseleave", () => { hovering = false; last = Date.now(); });
  new IntersectionObserver(([entry]) => (inView = entry.isIntersecting)).observe(wrap);

  // Every 0.4 s: shuffle if the deck is on screen (and its award is the visible one)
  setInterval(() => {
    if (reducedMotion || !inView || hovering || lightbox.open || document.hidden) return;
    if (wrap.offsetParent === null || photos.length < 2) return;
    if (Date.now() - last >= AUTO_MS) goTo(front + 1, true);
  }, 400);

  layout();
  return { reset() { front = 0; busy = false; last = Date.now(); photos.forEach((p) => p.classList.remove("out")); layout(); } };
}

const deckByWrap = new Map([...document.querySelectorAll(".deck-wrap")].map((wrap) => [wrap, initDeck(wrap)]));


// Abstract: show a few lines first, "(more)" / "(less)" shows the rest
const abstractText = document.getElementById("abstract-text");
const moreButton = document.getElementById("more");
const hero = document.querySelector(".hero");
const wideScreen = window.matchMedia("(min-width: 861px)");
let expanded = false;

abstractText.classList.add("clamp");

// Hide the button when the whole text already fits
function checkMore() {
  if (expanded) return;
  moreButton.hidden = abstractText.scrollHeight <= abstractText.clientHeight + 1;
}

moreButton.addEventListener("click", () => {
  expanded = !expanded;
  abstractText.classList.toggle("clamp", !expanded);
  moreButton.textContent = expanded ? "(less)" : "(more)";
  moreButton.setAttribute("aria-expanded", String(expanded));
  alignHero();
});

// Desktop: laptop top = title top, laptop bottom = keywords bottom.
// Finds the smallest laptop width (and the fewest lines of text) that makes the laptop at least as tall as the text,
// then gives the spare height to the keywords' top margin so both bottoms line up.
function alignHero() {
  const monitor = hero.querySelector(".monitor");
  const title = document.querySelector("#abstract h1");
  const keywords = hero.querySelector(".keywords");
  keywords.style.marginTop = "";
  if (!wideScreen.matches || expanded) {
    hero.style.removeProperty("--laptop");
    hero.style.removeProperty("--lines");
    checkMore();
    return;
  }
  // laptop height minus text height for a given laptop share and number of lines
  const gap = (share, lines) => {
    hero.style.setProperty("--laptop", `${share * 100}%`);
    hero.style.setProperty("--lines", lines);
    keywords.style.marginTop = "";
    return monitor.getBoundingClientRect().height -
      (keywords.getBoundingClientRect().bottom - title.getBoundingClientRect().top);
  };
  const MIN = 0.38, MAX = 0.56;
  for (let lines = 4; lines >= 2; lines--) {
    if (gap(MAX, lines) < 0 && lines > 2) continue;   // text too tall: try fewer lines
    let low = MIN, high = MAX;
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      if (gap(mid, lines) >= 0) high = mid; else low = mid;
    }
    const spare = gap(high, lines);
    if (spare > 0) keywords.style.marginTop = `${8 + spare}px`;
    break;
  }
  checkMore();
}

let alignQueued = false;
function queueAlign() {
  if (alignQueued) return;
  alignQueued = true;
  requestAnimationFrame(() => { alignQueued = false; alignHero(); });
}
window.addEventListener("resize", queueAlign);
window.addEventListener("load", alignHero);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(alignHero);
alignHero();

// ===== Creative layer =====
// Scroll progress bar + back-to-top button
const progressBar = document.getElementById("progress-bar");
const toTop = document.getElementById("to-top");
let progTick = false;
function updateProgress() {
  const max = document.documentElement.scrollHeight - innerHeight;
  progressBar.style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  toTop.classList.toggle("show", scrollY > innerHeight * 0.8);
  progTick = false;
}
window.addEventListener("scroll", () => { if (!progTick) { progTick = true; requestAnimationFrame(updateProgress); } }, { passive: true });
updateProgress();
toTop.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reducedMotion ? "auto" : "smooth" }));

// Mouse spotlight on cards
document.querySelectorAll(".card").forEach((el) => {
  el.addEventListener("pointermove", (e) => {
    const r = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - r.left}px`);
    el.style.setProperty("--my", `${e.clientY - r.top}px`);
  });
});

// Team: Contact button opens/closes the details under it
document.querySelectorAll(".contact-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const open = btn.getAttribute("aria-expanded") !== "true";
    btn.setAttribute("aria-expanded", open);
    document.getElementById(btn.getAttribute("aria-controls")).classList.toggle("open", open);
  });
});

// Background photos: first photo in the top half of the page, second photo in the bottom half
const bgLayers = document.querySelectorAll(".bg-layer");
function updateBg() {
  const max = document.documentElement.scrollHeight - innerHeight;
  const second = max > 0 && scrollY / max > 0.45;
  bgLayers[0].classList.toggle("on", !second);
  bgLayers[1].classList.toggle("on", second);
}
window.addEventListener("scroll", () => requestAnimationFrame(updateBg), { passive: true });
updateBg();

// ===== Layout layer =====
// Spine on the left fills as the page scrolls; the step list lights up step by step
const mainEl = document.querySelector("main");
const spineFill = document.getElementById("spine-fill");
const stepItems = [...document.querySelectorAll(".step")];
const stepList = document.getElementById("steps");

// Awards: vertical scroll moves the timeline sideways (wide screens only)
const hOuter = document.getElementById("awards");
const hTrack = document.getElementById("htrack");
const wideLayout = window.matchMedia("(min-width: 1000px)");

function sizeTrack() {
  if (!wideLayout.matches || reducedMotion) { hOuter.style.height = ""; hTrack.style.transform = ""; return; }
  const extra = Math.max(0, hTrack.scrollWidth - hTrack.parentElement.clientWidth);
  hOuter.style.height = `calc(100vh - var(--menu-height) + ${extra}px)`;
  hOuter.dataset.extra = extra;
}

function onLayoutScroll() {
  const r = mainEl.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, (innerHeight * 0.5 - r.top) / r.height));
  spineFill.style.transform = `scaleY(${p})`;

  const lr = stepList.getBoundingClientRect();
  const sp = Math.min(1, Math.max(0, (innerHeight * 0.6 - lr.top) / lr.height));
  stepList.style.setProperty("--fill", sp);
  stepItems.forEach((li) => li.classList.toggle("lit", li.getBoundingClientRect().top < innerHeight * 0.6));

  if (wideLayout.matches && !reducedMotion) {
    const menuH = 60, or = hOuter.getBoundingClientRect();
    const extra = +hOuter.dataset.extra || 0;
    const travel = or.height - (innerHeight - menuH);
    const hp = travel > 0 ? Math.min(1, Math.max(0, (menuH - or.top) / travel)) : 0;
    hTrack.style.transform = `translateX(${-hp * extra}px)`;
  }
}
let layoutTick = false;
window.addEventListener("scroll", () => { if (!layoutTick) { layoutTick = true; requestAnimationFrame(() => { onLayoutScroll(); layoutTick = false; }); } }, { passive: true });
window.addEventListener("resize", () => { sizeTrack(); onLayoutScroll(); });
window.addEventListener("load", () => { sizeTrack(); onLayoutScroll(); });
sizeTrack(); onLayoutScroll();

// Laptop hotspots: hover on desktop, tap on touch screens
document.querySelectorAll(".spot").forEach((spot) => {
  spot.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = !spot.classList.contains("open");
    document.querySelectorAll(".spot.open").forEach((s) => s.classList.remove("open"));
    spot.classList.toggle("open", open);
  });
});
document.addEventListener("click", () => document.querySelectorAll(".spot.open").forEach((s) => s.classList.remove("open")));
