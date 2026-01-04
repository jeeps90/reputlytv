export default function HeroTV() {
  return (
    <div className="relative w-full max-w-xl mx-auto" data-testid="hero-tv">
      {/* Static screen image */}
      <div
        className="absolute z-10 overflow-hidden"
        style={{
          top: "9.5%",
          left: "7.5%",
          right: "7%",
          bottom: "11.5%",
          borderRadius: "6px",
        }}
      >
        <img
          src="/screens/menu.png"
          alt="Digital signage menu preview"
          className="w-full h-full object-cover"
        />
      </div>

      {/* TV Frame */}
      <img
        src="/images/tv-placeholder.png"
        alt="ExiBit digital signage TV"
        className="relative z-20 w-full pointer-events-none select-none"
      />
    </div>
  );
}
