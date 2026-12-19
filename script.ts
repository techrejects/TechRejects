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

const reveal = new IntersectionObserver(
  (entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.animate(
          [
            { opacity: 0, transform: "translateY(18px)" },
            { opacity: 1, transform: "translateY(0)" },
          ],
          { duration: 650, easing: "cubic-bezier(.2,.8,.2,1)", fill: "forwards" },
        );
        reveal.unobserve(entry.target);
      }
    });
  },
  { threshold: 0.12 },
);

document.querySelectorAll(".reveal").forEach((element) => reveal.observe(element));

document.querySelectorAll<HTMLInputElement>(".progress-bar").forEach((slider) => {
  function update() {
    const percent =
      ((Number(slider.value) - Number(slider.min)) / (Number(slider.max) - Number(slider.min))) *
      100;
    slider.style.setProperty("--fill", percent + "%");
  }
  slider.addEventListener("input", update);
  update();
});
