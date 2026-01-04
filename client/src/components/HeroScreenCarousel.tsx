import { useEffect, useState } from "react";

const slides = [
  "/screens/menu.png",
  "/screens/promo.png",
  "/screens/weather.png",
  "/screens/presentation.png",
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
    }, 3500);

    return () => clearInterval(interval);
  }, [prefersReducedMotion]);

  return (
    <div className="relative w-full h-full bg-black">
      {slides.map((src, i) => (
        <img
          key={i}
          src={src}
          alt=""
          className={`
            absolute inset-0
            w-full h-full
            object-cover
            transition-all duration-700 ease-in-out
            ${i === index ? "opacity-100 scale-100" : "opacity-0 scale-105"}
          `}
        />
      ))}
    </div>
  );
}
