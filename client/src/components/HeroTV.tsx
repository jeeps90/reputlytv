import HeroScreenCarousel from "./HeroScreenCarousel";

export default function HeroTV() {
  return (
    <div className="relative w-full max-w-xl mx-auto" data-testid="hero-tv">
      {/* Screen Content - Behind the TV frame */}
      <div
        className="absolute z-0 overflow-hidden rounded-md"
        style={{
          top: "4%",
          left: "5%",
          right: "8%",
          bottom: "12%",
          boxShadow: "inset 0 0 20px rgba(0,0,0,0.4)",
        }}
      >
        <HeroScreenCarousel />
      </div>

      {/* TV Frame - On top */}
      <img
        src="/images/tv-placeholder.png"
        alt="Digital signage TV"
        className="relative z-10 w-full pointer-events-none"
      />
    </div>
  );
}
