import HeroScreenCarousel from "./HeroScreenCarousel";

export default function HeroTV() {
  return (
    <div className="relative w-full max-w-xl mx-auto" data-testid="hero-tv">
      {/* Screen Content - Behind the TV frame */}
      <div
        className="absolute z-0 overflow-hidden rounded-md"
        style={{
          top: "9%",
          left: "7%",
          right: "7%",
          bottom: "11%",
          boxShadow: "inset 0 0 22px rgba(0,0,0,0.45)",
        }}
      >
        <HeroScreenCarousel />
      </div>

      {/* TV Frame - On top */}
      <img
        src="/images/tv-placeholder.png"
        alt="ExiBit digital signage TV"
        className="relative z-10 w-full pointer-events-none"
      />
    </div>
  );
}
