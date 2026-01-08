
import React, { useState, useEffect } from 'react';
import { ArrowRight, Monitor, Play, ShieldCheck, Wifi } from 'lucide-react';

interface HeroProps {
  onAuthClick: () => void;
  onViewLite?: () => void;
  onViewPro?: () => void;
}

export const Hero: React.FC<HeroProps> = ({ onAuthClick, onViewLite, onViewPro }) => {
  const [activeSlide, setActiveSlide] = useState(0);
  
  // Rotation for the signage content
  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % 3);
    }, 4000);
    return () => clearInterval(timer);
  }, []);

  const slideContent = [
    { 
      title: "MORNING SPECIALS", 
      subtitle: "Artisan Coffee & Organic Pastries", 
      image: "https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?q=80&w=2070&auto=format&fit=crop",
      tag: "AVAILABLE UNTIL 11AM",
      accent: "bg-amber-500"
    },
    { 
      title: "JAZZ NIGHTS", 
      subtitle: "Every Friday • Live Performances", 
      image: "https://images.unsplash.com/photo-1511192336575-5a79af67a629?q=80&w=2070&auto=format&fit=crop",
      tag: "STARTS AT 7PM",
      accent: "bg-purple-600"
    },
    { 
      title: "HAPPY HOUR", 
      subtitle: "50% Off All Signature Cocktails", 
      image: "https://images.unsplash.com/photo-1514362545857-3bc16c4c7d1b?q=80&w=2070&auto=format&fit=crop",
      tag: "MON-FRI | 4PM-7PM",
      accent: "bg-pink-600"
    }
  ];

  return (
    <section className="relative overflow-hidden pt-24 pb-8 md:pt-32 md:pb-12">
      {/* Background Effects */}
      <div className="absolute inset-0 -z-10 overflow-hidden">
        <div className="absolute top-[-5%] left-[-5%] h-[500px] w-[500px] rounded-full bg-blue-50/60 opacity-60 blur-[120px] animate-float" />
        <div className="absolute bottom-[10%] right-[-5%] h-[400px] w-[400px] rounded-full bg-purple-50/60 opacity-60 blur-[100px] animate-float" style={{ animationDelay: '2s' }} />
        <div className="grid-pattern absolute inset-0 opacity-[0.2]" />
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center relative mb-20">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50/50 px-3 py-1 text-xs font-semibold text-blue-700 backdrop-blur-sm">
            <span className="flex h-2 w-2 rounded-full bg-blue-600 animate-pulse" />
            ExiBit: From Simple Slides to Powerful Animations
          </div>
          
          <h1 className="mt-8 text-4xl font-extrabold tracking-tight text-gray-900 sm:text-6xl md:text-7xl leading-[1.1]">
            Turn any TV into <br />
            <span className="bg-gradient-to-r from-blue-600 via-teal-500 to-purple-600 bg-clip-text text-transparent">
              digital signage.
            </span>
          </h1>
          
          <p className="mx-auto mt-8 max-w-2xl text-lg text-gray-600 md:text-xl font-medium leading-relaxed">
            Choose the right ExiBit player for your content. <br className="hidden md:block" />
            From static image displays to advanced animated media.
          </p>

          <div className="mt-10 flex flex-wrap justify-center gap-4">
            <button 
              onClick={onViewLite || onAuthClick}
              className="group relative flex items-center gap-2 rounded-full bg-green-600 px-8 py-4 text-lg font-semibold text-white transition-all hover:bg-green-700 hover:shadow-2xl hover:shadow-green-200 active:scale-95"
            >
              View ExiBit Lite
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
            </button>
            <button 
              onClick={onViewPro || onAuthClick}
              className="group relative flex items-center gap-2 rounded-full bg-blue-600 px-8 py-4 text-lg font-semibold text-white transition-all hover:bg-blue-700 hover:shadow-2xl hover:shadow-blue-200 active:scale-95"
            >
              View ExiBit Pro
              <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" />
              <div className="border-beam" />
            </button>
          </div>
        </div>

        {/* Realistic TV Mockup with Stick */}
        <div className="relative mx-auto max-w-5xl px-4 md:px-0">
          <div className="relative">
            
            {/* The ExiBit Stick (Floating near the side) */}
            <div className="absolute -left-12 top-1/2 -translate-y-1/2 z-20 hidden lg:block animate-float">
               <div className="relative group">
                  {/* HDMI Connector part */}
                  <div className="absolute top-[-20px] left-1/2 -translate-x-1/2 w-6 h-6 bg-yellow-200/80 rounded-t-sm" />
                  {/* Stick Body */}
                  <div className="w-24 h-48 bg-gray-900 rounded-2xl border border-gray-800 shadow-2xl flex flex-col items-center justify-center p-4 relative overflow-hidden">
                     <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent pointer-events-none" />
                     {/* The Arrow Logo */}
                     <div className="flex flex-col items-center gap-1">
                        <div className="w-8 h-4 border-t-4 border-l-4 border-white rotate-45 mb-[-4px]" />
                        <div className="w-8 h-4 border-t-4 border-l-4 border-yellow-400 rotate-45 mb-[-2px]" />
                        <div className="relative h-12 w-1 bg-white mt-1">
                           <div className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-4 border-t-4 border-l-4 border-white rotate-45" />
                        </div>
                     </div>
                  </div>
                  {/* Status Indicator */}
                  <div className="absolute bottom-2 right-2 h-2 w-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,1)] animate-pulse" />
                  
                  {/* Label */}
                  <div className="absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-black text-gray-400 uppercase tracking-widest">
                    ExiBit Stick v2
                  </div>
               </div>
            </div>

            {/* The TV Screen */}
            <div className="relative z-10 mx-auto max-w-4xl">
              {/* TV Bezel */}
              <div className="relative bg-black rounded-[4px] p-2 shadow-[0_40px_100px_-20px_rgba(0,0,0,0.5)] border-[8px] border-gray-900">
                <div className="aspect-video w-full bg-gray-950 overflow-hidden relative rounded-[2px]">
                   {/* Signage Content */}
                   {slideContent.map((slide, i) => (
                     <div 
                       key={i} 
                       className={`absolute inset-0 transition-opacity duration-1000 ${activeSlide === i ? 'opacity-100' : 'opacity-0'}`}
                     >
                        <img 
                          src={slide.image} 
                          alt={slide.title} 
                          className="w-full h-full object-cover opacity-50 transition-transform duration-[4000ms] scale-110" 
                          style={{ transform: activeSlide === i ? 'scale(1)' : 'scale(1.1)' }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />
                        
                        <div className="absolute top-6 left-6 flex items-center gap-3">
                           <div className="bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/20 flex items-center gap-2">
                              <span className="flex h-2 w-2 rounded-full bg-green-400 animate-pulse" />
                              <span className="text-[10px] text-white font-bold tracking-widest">CONNECTED</span>
                           </div>
                           <div className="bg-white/10 backdrop-blur-md px-3 py-1.5 rounded-lg border border-white/20">
                              <span className="text-[10px] text-white font-bold tracking-widest uppercase">4K ULTRA HD</span>
                           </div>
                        </div>

                        <div className="absolute bottom-12 left-12 right-12 text-left">
                           <div className={`${slide.accent} inline-block px-3 py-1 rounded text-[10px] font-black text-white mb-4 tracking-widest`}>
                              {slide.tag}
                           </div>
                           <h2 className="text-4xl md:text-6xl font-black text-white mb-2 tracking-tighter uppercase">
                              {slide.title}
                           </h2>
                           <p className="text-lg md:text-2xl text-gray-300 font-medium">
                              {slide.subtitle}
                           </p>
                        </div>
                        
                        {/* Ticker Bar */}
                        <div className="absolute bottom-0 left-0 right-0 h-8 bg-black/60 backdrop-blur-sm border-t border-white/10 flex items-center overflow-hidden">
                           <div className="whitespace-nowrap animate-marquee flex items-center gap-8 text-[10px] font-bold text-white/60 tracking-widest">
                              <span>WELCOME TO CENTRAL CAFE • FRESH BREW COFFEE READY • WIFI PASS: EXIBIT_FREE • CHECK OUR WEEKEND SPECIALS • </span>
                              <span>WELCOME TO CENTRAL CAFE • FRESH BREW COFFEE READY • WIFI PASS: EXIBIT_FREE • CHECK OUR WEEKEND SPECIALS • </span>
                           </div>
                        </div>
                     </div>
                   ))}
                   
                   <div className="absolute inset-0 pointer-events-none bg-gradient-to-tr from-white/5 via-transparent to-white/10 opacity-30" />
                </div>
              </div>
              
              <div className="relative w-full flex justify-center">
                 <div className="flex justify-between w-[70%]">
                    <div className="w-4 h-12 bg-gradient-to-b from-gray-900 to-gray-800 skew-x-[-15deg] shadow-lg" />
                    <div className="w-4 h-12 bg-gradient-to-b from-gray-900 to-gray-800 skew-x-[15deg] shadow-lg" />
                 </div>
              </div>
            </div>
          </div>
        </div>

        {/* Partners Bar - Spacing reduced */}
        <div className="mt-8 text-center pb-8 border-b border-gray-100">
          <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.3em] mb-8">Trusted Industry Partners</p>
          <div className="flex flex-wrap justify-center items-center gap-x-12 gap-y-6 grayscale opacity-50 hover:grayscale-0 hover:opacity-100 transition-all duration-500">
             <span className="text-xl font-black tracking-tight text-gray-900">JUST EAT</span>
             <span className="text-xl font-black tracking-tight text-gray-900">UBER EATS</span>
             <span className="text-xl font-black tracking-tight text-gray-900">TRAVELODGE</span>
             <span className="text-xl font-black tracking-tight text-gray-900">MARRIOTT HOTELS</span>
             <span className="text-xl font-black tracking-tight italic text-gray-900">Domino's</span>
             <span className="text-xl font-black tracking-tight text-gray-900">TOPS PIZZA</span>
          </div>
        </div>
      </div>

      <style>{`
        @keyframes marquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .animate-marquee {
          animation: marquee 20s linear infinite;
        }
      `}</style>
    </section>
  );
};
