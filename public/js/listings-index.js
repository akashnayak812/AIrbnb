const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function typeHeading(element, text) {
  element.textContent = "";
  element.classList.add("hero-typing");

  if (reducedMotion) {
    element.textContent = text;
    element.classList.add("is-complete");
    return;
  }

  let index = 0;

  const tick = () => {
    element.textContent = text.slice(0, index);
    index += 1;

    if (index <= text.length) {
      window.setTimeout(tick, index < 8 ? 50 : 34);
    } else {
      element.classList.add("is-complete");
    }
  };

  window.setTimeout(tick, 220);
}

function revealPage(section, cards) {
  section.classList.add("is-ready");

  cards.forEach((card, index) => {
    card.style.transitionDelay = `${140 + index * 70}ms`;
  });

  const contentSection = document.querySelector(".content-section");
  if (contentSection) {
    contentSection.classList.add("is-ready");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  const searchBand = document.querySelector(".search-band");
  const heroTitle = document.querySelector("[data-typing-text]");
  const cards = Array.from(document.querySelectorAll(".listing-grid .stay-card"));

  if (!searchBand) {
    return;
  }

  if (heroTitle) {
    typeHeading(heroTitle, heroTitle.dataset.typingText || heroTitle.textContent.trim());
  }

  revealPage(searchBand, cards);

  if (reducedMotion) {
    return;
  }
});