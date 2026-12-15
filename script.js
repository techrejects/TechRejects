const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector("nav");

toggle?.addEventListener("click", () => {
  const isOpen = nav.classList.toggle("open");
  toggle.setAttribute("aria-expanded", String(isOpen));
});

nav?.querySelectorAll("a").forEach((link) =>
  link.addEventListener("click", () => {
    nav.classList.remove("open");
    toggle?.setAttribute("aria-expanded", "false");
  }),
);

document.querySelector("#year").textContent = new Date().getFullYear();

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const pendingReveals = new Set(document.querySelectorAll(".reveal"));
let revealObserver;

function updateReveals() {
  if (reducedMotion.matches) {
    revealObserver?.disconnect();
    for (const animation of document.getAnimations()) {
      if (animation.id === "section-reveal") animation.cancel();
    }
    return;
  }

  revealObserver ??= new IntersectionObserver(
    (entries, observer) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || reducedMotion.matches) continue;
        observer.unobserve(entry.target);
        pendingReveals.delete(entry.target);
        entry.target.animate(
          [
            { opacity: 0, transform: "translateY(18px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { id: "section-reveal", duration: 650, easing: "cubic-bezier(.2,.8,.2,1)" },
        );
      }
    },
    { threshold: 0.12 },
  );

  pendingReveals.forEach((element) => revealObserver.observe(element));
}

if (
  "IntersectionObserver" in window &&
  "animate" in Element.prototype &&
  "getAnimations" in document
) {
  updateReveals();
  reducedMotion.addEventListener("change", updateReveals);
}
