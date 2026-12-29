const toggle = document.querySelector(".menu-toggle");
const nav = document.querySelector("nav");

toggle?.addEventListener("click", () => {
  const isOpen = nav?.classList.toggle("open") ?? false;
  toggle.setAttribute("aria-expanded", String(isOpen));
});

nav?.querySelectorAll("a").forEach((link) =>
  link.addEventListener("click", () => {
    nav.classList.remove("open");
    toggle?.setAttribute("aria-expanded", "false");
  }),
);

const year = document.querySelector("#year");
if (year) year.textContent = String(new Date().getFullYear());

const reducedMotion: MediaQueryList = window.matchMedia("(prefers-reduced-motion: reduce)");
const pendingReveals: Set<Element> = new Set(document.querySelectorAll(".reveal"));
let revealObserver: IntersectionObserver | undefined;

function updateReveals(): void {
  if (reducedMotion.matches) {
    revealObserver?.disconnect();
    for (const animation of document.getAnimations()) {
      if (animation.id === "section-reveal") animation.cancel();
    }
    return;
  }

  revealObserver ??= new IntersectionObserver(
    (entries: IntersectionObserverEntry[], observer: IntersectionObserver): void => {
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

  for (const element of pendingReveals) revealObserver.observe(element);
}

if (
  "IntersectionObserver" in window &&
  "animate" in Element.prototype &&
  "getAnimations" in document
) {
  updateReveals();
  reducedMotion.addEventListener("change", updateReveals);
}
