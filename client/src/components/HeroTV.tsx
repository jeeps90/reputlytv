import HeroScreenCarousel from "./HeroScreenCarousel";

export default function HeroTV() {
  return (
    <div className="relative w-full max-w-xl mx-auto" data-testid="hero-tv">
      {/* TV Frame - Base layer */}
      <img
        src="/images/tv-placeholder.png"
        alt="ExiBit digital signage TV"
        className="relative z-0 w-full"
      />

      {/* Screen Content - On top of the black screen area */}
      <div
        className="absolute z-10 overflow-hidden"
        style={{
          top: "4%",
          left: "5.5%",
          right: "8%",
          bottom: "9%",
          borderRadius: "4px",
        }}
      >
        <HeroScreenCarousel />
      </div>
    </div>
  );
}
