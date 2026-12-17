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

// Awards: the big arrows change the award
(() => {
  const root = document.getElementById("awards");
  if (!root) return;
  const awards = [...root.querySelectorAll(".award")];
  const counter = document.getElementById("award-count");
  let current = 0;

  function showAward(index) {
    awards[current].hidden = true;
    current = (index + awards.length) % awards.length;
    awards[current].hidden = false;
    deckByWrap.get(awards[current].querySelector(".deck-wrap")).reset();
    counter.textContent = `${current + 1} / ${awards.length}`;
  }
  document.getElementById("award-prev").addEventListener("click", () => showAward(current - 1));
  document.getElementById("award-next").addEventListener("click", () => showAward(current + 1));
})();
