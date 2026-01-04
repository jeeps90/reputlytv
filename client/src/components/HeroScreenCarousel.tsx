import { useEffect, useState } from "react";

const slides = [
  { src: "/screens/menu.png", label: "Menus" },
  { src: "/screens/promo.png", label: "Promotions" },
  { src: "/screens/announcement.png", label: "Announcements" },
  { src: "/screens/staff-announcement.png", label: "Staff Updates" },
];

export default function HeroScreenCarousel() {
  const [index, setIndex] = useState(0);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);

  useEffect(() => {
    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    setPrefersReducedMotion(mediaQuery.matches);

    const handleChange = (e: MediaQueryListEvent) => {
      setPrefersReducedMotion(e.matches);
    };

    mediaQuery.addEventListener("change", handleChange);
    return () => mediaQuery.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) return;

    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % slides.length);
    }, 3600);

    return () => clearInterval(interval);
  }, [prefersReducedMotion]);

  return (
    <div className="relative w-full h-full bg-black">
      {slides.map((slide, i) => (
        <img
          key={slide.src}
          src={slide.src}
          alt={slide.label}
          className={`
            absolute inset-0
            w-full h-full
            object-cover
            transition-all duration-700 ease-in-out
            ${i === index ? "opacity-100 scale-100" : "opacity-0 scale-[1.04]"}
          `}
        />
      ))}
    </div>
  );
}
