
import React, { useState } from 'react';
import { Star, ChevronLeft, ChevronRight, Gift, Plus, Minus, CheckCircle, ShieldCheck, Zap, HardDrive, Wifi, Smartphone, ArrowRight, Info, Monitor, Tag, TrendingDown, Loader2, Mail } from 'lucide-react';

interface OrderPageProps {
  onAuthClick: () => void;
}

export const OrderPage: React.FC<OrderPageProps> = ({ onAuthClick }) => {
  const [activeImg, setActiveImg] = useState(0);
  const [openAccordion, setOpenAccordion] = useState<string | null>('special');
  const [quantity, setQuantity] = useState(1);
  const [email, setEmail] = useState('');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [showEmailInput, setShowEmailInput] = useState(false);
  const [error, setError] = useState('');

  const productImages = [
    "https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=2070&auto=format&fit=crop", // Tech desk vibe
    "https://images.unsplash.com/photo-1461151304267-38535e770d76?q=80&w=2070&auto=format&fit=crop", // TV screen close up
    "https://images.unsplash.com/photo-1550009158-9ebf69173e03?q=80&w=2001&auto=format&fit=crop", // Circuit board/stick vibe
    "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop", // Restaurant interior
  ];

  const benefits = [
    { title: "Ultra-Low Heat Output", desc: "Designed for 24/7 continuous operation without thermal throttling.", icon: <Zap className="text-amber-500" /> },
    { title: "Native 4K Playback", desc: "Zero lag rendering for high-resolution motion graphics and video.", icon: <Monitor className="text-blue-500" /> },
    { title: "Encrypted Cloud Sync", desc: "Securely transmit sensitive data to your screens globally.", icon: <ShieldCheck className="text-emerald-500" /> },
    { title: "Local Media Caching", desc: "Keep playing even if your network drops. No black screens.", icon: <HardDrive className="text-purple-500" /> },
    { title: "Mesh Networking", desc: "Sticks communicate to maintain uptime and update status.", icon: <Wifi className="text-blue-400" /> },
    { title: "Zero Latency Control", desc: "Instant updates from the dashboard to any screen in the world.", icon: <Smartphone className="text-pink-500" /> }
  ];

  const faqs = [
    { q: "Is the ExiBit stick safe for 24/7 use?", a: "Yes, our sticks are industrial-grade and engineered with high-efficiency cooling to prevent overheating during continuous operation." },
    { q: "How long does shipping take?", a: "Standard shipping takes 3-5 business days. Express shipping is available for next-day delivery in most regions." },
    { q: "Do you offer international delivery?", a: "We ship to over 120 countries. Customs and duties are calculated at checkout for transparency." },
    { q: "Can I use ExiBit with existing hardware?", a: "Absolutely. ExiBit works with any screen that has an HDMI input, including smart TVs and old monitors." },
    { q: "Are firmware updates included?", a: "Yes, all hardware updates and security patches are pushed automatically via the cloud at no extra cost." }
  ];

  // Pricing Logic: Volume Discounts updated to:
  // 1: $89, 2: $85, 3: $83, 4: $81, 5+: $79
  const getUnitPrice = (qty: number) => {
    if (qty === 1) return 89.00;
    if (qty === 2) return 85.00;
    if (qty === 3) return 83.00;
    if (qty === 4) return 81.00;
    return 79.00;
  };

  const currentUnitPrice = getUnitPrice(quantity);
  const totalPrice = currentUnitPrice * quantity;
  const basePrice = 89.00;
  const totalSavings = (basePrice * quantity) - totalPrice;

  const toggleAccordion = (id: string) => setOpenAccordion(openAccordion === id ? null : id);

  const handleCheckout = async () => {
    if (!showEmailInput) {
      setShowEmailInput(true);
      return;
    }

    if (!email || !email.includes('@')) {
      setError('Please enter a valid email address');
      return;
    }

    setError('');
    setIsCheckingOut(true);
    
    try {
      const response = await fetch('/api/checkout/tv-stick', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, quantity }),
      });

      const data = await response.json();

      if (response.ok && data.url) {
        window.location.href = data.url;
      } else {
        setError(data.message || 'Failed to start checkout. Please try again.');
        setIsCheckingOut(false);
      }
    } catch (err) {
      setError('Network error. Please check your connection and try again.');
      setIsCheckingOut(false);
    }
  };

  const priceTiers = [
    { q: 1, label: '1', value: 1, p: 89.00, popular: false },
    { q: 2, label: '2', value: 2, p: 85.00, popular: false },
    { q: 3, label: '3', value: 3, p: 83.00, popular: true },
    { q: 4, label: '4', value: 4, p: 81.00, popular: false },
    { q: 5, label: '5+', value: 5, p: 79.00, popular: false }
  ];

  return (
    <div className="bg-white min-h-screen">
      {/* SECTION 1: Product Selection */}
      <section className="pt-12 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
          
          {/* Left: Image Gallery */}
          <div className="space-y-6">
            <div className="relative group aspect-[4/3] rounded-[40px] overflow-hidden bg-gray-100 shadow-2xl">
              <img src={productImages[activeImg]} className="w-full h-full object-cover animate-in fade-in duration-500" alt="ExiBit Stick" />
              <button 
                onClick={() => setActiveImg((prev) => (prev - 1 + productImages.length) % productImages.length)}
                className="absolute left-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/80 backdrop-blur-md flex items-center justify-center text-gray-900 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <ChevronLeft size={20} />
              </button>
              <button 
                onClick={() => setActiveImg((prev) => (prev + 1) % productImages.length)}
                className="absolute right-4 top-1/2 -translate-y-1/2 h-10 w-10 rounded-full bg-white/80 backdrop-blur-md flex items-center justify-center text-gray-900 shadow-lg opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <ChevronRight size={20} />
              </button>
            </div>
            
            <div className="flex gap-4 overflow-x-auto pb-2 scrollbar-hide">
              {productImages.map((img, i) => (
                <button 
                  key={i} 
                  onClick={() => setActiveImg(i)}
                  className={`flex-shrink-0 h-24 w-24 rounded-2xl overflow-hidden border-2 transition-all ${activeImg === i ? 'border-blue-600 scale-105' : 'border-transparent opacity-60 hover:opacity-100'}`}
                >
                  <img src={img} className="w-full h-full object-cover" alt="thumb" />
                </button>
              ))}
            </div>
          </div>

          {/* Right: Product Details */}
          <div className="space-y-8">
            <div className="flex items-center gap-4">
               <span className="bg-blue-100 text-blue-700 text-xs font-black px-3 py-1 rounded-full tracking-widest uppercase">High Performance</span>
               <span className="bg-amber-100 text-amber-700 text-xs font-black px-3 py-1 rounded-full tracking-widest uppercase">Best Seller</span>
               {quantity > 1 && (
                 <span className="bg-green-100 text-green-700 text-xs font-black px-3 py-1 rounded-full tracking-widest uppercase flex items-center gap-1 animate-bounce">
                    <TrendingDown size={12} /> Bulk Applied
                 </span>
               )}
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-2">
                {[...Array(5)].map((_, i) => <Star key={i} size={16} fill="#3b82f6" className="text-blue-600" />)}
                <span className="text-sm font-bold text-gray-400 ml-2">4.9 Stars (1,240 Reviews)</span>
              </div>
              <h1 className="text-5xl font-black text-gray-900 tracking-tighter">ExiBit Pro Signage Stick</h1>
              <p className="text-xl text-gray-600 font-medium leading-relaxed">
                The world's most reliable HDMI stick for professional digital signage. Engineered for 24/7 uptime and 4K UHD performance.
              </p>
            </div>

            <div className="flex flex-wrap gap-4 py-4 border-y border-gray-100">
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> No Hidden Fees
               </div>
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> Professional Grade
               </div>
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> 2-Year Warranty
               </div>
            </div>

            {/* Volume Discount Info Display - Clickable Tiers */}
            <div className="p-6 rounded-[24px] bg-blue-50 border border-blue-100 space-y-4">
              <div className="flex items-center gap-2 text-blue-700 font-black text-[10px] uppercase tracking-widest">
                <Tag size={12} /> Unit Price Tiers (Click to Select)
              </div>
              <div className="grid grid-cols-5 gap-2">
                {priceTiers.map((tier, idx) => {
                  const isActive = (tier.value === 5 && quantity >= 5) || (tier.value < 5 && quantity === tier.value);
                  return (
                    <button 
                      key={idx} 
                      onClick={() => setQuantity(tier.value)}
                      className={`p-2 py-3 rounded-xl flex flex-col items-center justify-center transition-all border outline-none relative ${
                        isActive
                        ? 'bg-blue-600 text-white shadow-lg scale-105 border-blue-600' 
                        : 'bg-white text-gray-400 border-blue-100/50 hover:border-blue-300 hover:text-blue-400'
                      }`}
                    >
                      {tier.popular && (
                        <span className="absolute -top-2 left-1/2 -translate-x-1/2 bg-amber-400 text-amber-900 text-[6px] font-black px-1.5 py-0.5 rounded-full whitespace-nowrap">POPULAR</span>
                      )}
                      <span className="text-[8px] font-black uppercase mb-1 leading-none">{tier.label} Unit{tier.label !== '1' ? 's' : ''}</span>
                      <span className={`text-xs font-black tracking-tighter ${isActive ? 'text-white' : 'text-gray-600'}`}>${tier.p.toFixed(0)}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[10px] text-blue-400 font-bold uppercase tracking-tight text-center">
                Save significantly per unit with bulk orders
              </p>
            </div>

            <div className="space-y-6">
               <div className="flex items-center gap-8">
                  <div className="flex items-center border border-gray-200 rounded-full px-4 py-2 bg-gray-50">
                    <button onClick={() => setQuantity(Math.max(1, quantity - 1))} className="p-2 hover:text-blue-600 transition-colors"><Minus size={20} /></button>
                    <span className="w-16 text-center font-black text-2xl">{quantity}</span>
                    <button onClick={() => setQuantity(quantity + 1)} className="p-2 hover:text-blue-600 transition-colors"><Plus size={20} /></button>
                  </div>
                  <div>
                    <div className="flex items-baseline gap-2">
                      <div className="text-5xl font-black text-gray-900 tracking-tighter">${totalPrice.toFixed(2)}</div>
                      {quantity > 1 && (
                        <div className="text-lg text-gray-400 line-through font-bold">${(89 * quantity).toFixed(2)}</div>
                      )}
                    </div>
                    {quantity > 1 ? (
                      <div className="text-sm font-black text-blue-600 uppercase tracking-widest flex items-center gap-2">
                        <Tag size={12} /> ${currentUnitPrice.toFixed(2)} per unit
                      </div>
                    ) : (
                      <div className="text-sm font-bold text-gray-400 uppercase tracking-widest">Single Unit Price</div>
                    )}
                  </div>
               </div>

               {totalSavings > 0 && (
                 <div className="bg-green-50 border border-green-100 p-4 rounded-2xl flex items-center justify-between">
                    <div className="flex items-center gap-3">
                       <div className="h-10 w-10 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                          <TrendingDown size={20} />
                       </div>
                       <div>
                          <p className="text-[10px] font-black text-green-700 uppercase tracking-widest">Bulk Savings Applied</p>
                          <p className="text-sm font-bold text-green-900">You are saving ${totalSavings.toFixed(2)} on this order</p>
                       </div>
                    </div>
                 </div>
               )}

               {showEmailInput && (
                 <div className="space-y-3">
                   <div className="relative">
                     <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                     <input
                       type="email"
                       placeholder="Enter your email to continue"
                       value={email}
                       onChange={(e) => setEmail(e.target.value)}
                       className="w-full py-5 pl-12 pr-4 rounded-2xl border-2 border-gray-200 focus:border-blue-600 focus:outline-none font-medium text-lg"
                       disabled={isCheckingOut}
                     />
                   </div>
                   {error && (
                     <p className="text-red-500 text-sm font-medium text-center">{error}</p>
                   )}
                 </div>
               )}

               <button 
                 onClick={handleCheckout}
                 disabled={isCheckingOut}
                 className="w-full py-6 rounded-[24px] bg-blue-600 text-white font-black text-2xl hover:bg-blue-700 transition-all shadow-2xl shadow-blue-500/20 flex items-center justify-center gap-3 active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
               >
                 {isCheckingOut ? (
                   <>
                     <Loader2 className="animate-spin" size={28} />
                     Processing...
                   </>
                 ) : showEmailInput ? (
                   <>
                     Proceed to Checkout <ArrowRight size={28} />
                   </>
                 ) : (
                   <>
                     BUY IT NOW <ArrowRight size={28} />
                   </>
                 )}
               </button>
               
               <div className="flex items-center justify-center gap-3 text-sm font-bold text-gray-400">
                  <Gift size={16} className="text-pink-500" />
                  Free 30 days subscription included with every stick order
               </div>
            </div>

            {/* Accordion Sections */}
            <div className="space-y-4 pt-8 border-t border-gray-100">
               {[
                 { id: 'special', title: "What makes it special?", content: "Unlike consumer dongles, ExiBit Pro uses a specialized SoC designed for industrial playback. It features active heart-beat monitoring and auto-recovery firmware." },
                 { id: 'use', title: "How to use it?", content: "1. Plug into any HDMI port. 2. Connect to Wi-Fi using your smartphone. 3. Enter your unique pairing code on the ExiBit dashboard. You're live." },
                 { id: 'tip', title: "Expert deployment tip", content: "Group your screens by 'Physical Location' first. This allows you to apply regional overrides for local store promotions with one click." }
               ].map((item) => (
                 <div key={item.id} className="border-b border-gray-100 pb-4">
                   <button 
                    onClick={() => toggleAccordion(item.id)}
                    className="w-full flex items-center justify-between py-2 text-left group"
                   >
                     <span className="font-black text-gray-900 group-hover:text-blue-600 transition-colors uppercase tracking-widest text-xs">{item.title}</span>
                     <Plus size={18} className={`text-gray-400 transition-transform ${openAccordion === item.id ? 'rotate-45' : ''}`} />
                   </button>
                   {openAccordion === item.id && (
                     <div className="mt-4 text-gray-600 font-medium leading-relaxed animate-in fade-in slide-in-from-top-2">
                       {item.content}
                     </div>
                   )}
                 </div>
               ))}
            </div>
            
            <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold leading-relaxed">
              * EACH STICK INCLUDES A 30-DAY CLOUD TRIAL. ONGOING CLOUD DASHBOARD ACCESS IS $6/MO PER SCREEN. 24/7 TECHNICAL SUPPORT INCLUDED.
            </p>
          </div>
        </div>
      </section>

      {/* SECTION 2: Feature Matrix */}
      <section className="py-32 bg-blue-50/30 overflow-hidden">
         <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-20">
               <h2 className="text-5xl font-black text-gray-900 tracking-tighter mb-4">Crystal 4K Clarity for <br/><span className="text-blue-600">Every Business</span></h2>
               <p className="text-xl text-gray-600 font-medium">Reveal the power of your brand with professional-grade visual delivery.</p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 items-center">
               <div className="space-y-12">
                  {benefits.slice(0, 3).map((b, i) => (
                    <div key={i} className="flex flex-col items-start lg:items-end lg:text-right gap-4 group">
                       <div className="p-4 rounded-3xl bg-white shadow-xl transition-transform group-hover:scale-110">
                          {b.icon}
                       </div>
                       <div>
                          <h4 className="font-black text-gray-900 uppercase tracking-tighter text-lg mb-2">{b.title}</h4>
                          <p className="text-sm text-gray-500 font-medium">{b.desc}</p>
                       </div>
                    </div>
                  ))}
               </div>

               <div className="relative">
                  <div className="absolute inset-0 bg-blue-500/10 rounded-full blur-[100px] -z-10" />
                  <img src="https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=2070&auto=format&fit=crop" className="rounded-[60px] shadow-2xl border-8 border-white" alt="ExiBit Hub" />
                  <div className="absolute -top-4 -left-4 bg-white p-6 rounded-3xl shadow-2xl">
                     <div className="flex items-center gap-3">
                        <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse" />
                        <span className="text-xs font-black tracking-widest uppercase text-gray-900">SYSTEM OPTIMIZED</span>
                     </div>
                  </div>
               </div>

               <div className="space-y-12">
                  {benefits.slice(3, 6).map((b, i) => (
                    <div key={i} className="flex flex-col items-start gap-4 group">
                       <div className="p-4 rounded-3xl bg-white shadow-xl transition-transform group-hover:scale-110">
                          {b.icon}
                       </div>
                       <div>
                          <h4 className="font-black text-gray-900 uppercase tracking-tighter text-lg mb-2">{b.title}</h4>
                          <p className="text-sm text-gray-500 font-medium">{b.desc}</p>
                       </div>
                    </div>
                  ))}
               </div>
            </div>
         </div>
      </section>

      {/* SECTION 3: Engineering Depth */}
      <section className="py-32 bg-white">
         <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
            <h2 className="text-5xl font-black text-gray-900 tracking-tighter mb-4">Reliability Engineered for <br/><span className="text-blue-600">Enterprise Scale</span></h2>
            <p className="text-lg text-gray-500 font-medium mb-20">Clinically tested hardware, administrator approved, and safe for 24/7 use.</p>
            
            <div className="relative max-w-4xl mx-auto">
               <img src="https://raw.githubusercontent.com/stackblitz/stackblitz-images/main/exibit-stick-and-remote.png" className="rounded-[100px] w-full h-[600px] object-contain bg-gray-50" alt="ExiBit Stick and Remote" />
               <div className="absolute inset-0 bg-gradient-to-t from-white via-transparent to-transparent" />
               
               {/* Floating Labels */}
               <div className="absolute top-[20%] -left-12 p-6 rounded-[32px] bg-blue-50 border border-blue-100 shadow-xl max-w-xs text-left animate-float">
                  <h4 className="font-black text-gray-900 text-sm mb-2">Zero Bloatware OS</h4>
                  <p className="text-xs text-gray-500 font-medium">Custom kernel optimized solely for media decoding and hardware acceleration.</p>
               </div>
               
               <div className="absolute top-[10%] -right-12 p-6 rounded-[32px] bg-green-50 border border-green-100 shadow-xl max-w-xs text-left animate-float" style={{animationDelay: '1s'}}>
                  <h4 className="font-black text-gray-900 text-sm mb-2">HEVC H.265 Support</h4>
                  <p className="text-xs text-gray-500 font-medium">Reduced bandwidth consumption by 50% while maintaining 4K quality.</p>
               </div>

               <div className="absolute bottom-[20%] -right-8 p-6 rounded-[32px] bg-purple-50 border border-purple-100 shadow-xl max-w-xs text-left animate-float" style={{animationDelay: '1.5s'}}>
                  <h4 className="font-black text-gray-900 text-sm mb-2">Self-Healing Logic</h4>
                  <p className="text-xs text-gray-500 font-medium">Integrated watchdog timer restarts the app automatically if any failure is detected.</p>
               </div>
            </div>
         </div>
      </section>

      {/* SECTION 4: How It Works */}
      <section className="py-32 bg-gray-50/50">
         <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center mb-20">
               <h2 className="text-5xl font-black text-gray-900 tracking-tighter">How It Works: Just 3 <br/><span className="text-gray-400">Simple Steps</span></h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
               {[
                 { step: "01", title: "Plug & Activate", desc: "Connect ExiBit to HDMI. The screen displays a unique pairing code immediately.", img: "https://raw.githubusercontent.com/stackblitz/stackblitz-images/main/exibit-hdmi-plug.png" },
                 { step: "02", title: "Upload & Create", desc: "Drag your media into the dashboard. Use our layouts or upload your own 4K videos.", img: "https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=2070&auto=format&fit=crop" },
                 { step: "03", title: "Broadcast Globally", desc: "Assign playlists to screens or groups. Watch your content go live in milliseconds.", img: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop" }
               ].map((item, i) => (
                 <div key={i} className="group flex flex-col items-center text-center">
                    <div className="relative mb-12">
                       <div className="h-48 w-48 rounded-full overflow-hidden border-4 border-white shadow-2xl relative z-10">
                          <img src={item.img} className="w-full h-full object-cover transition-transform group-hover:scale-110" alt="step" />
                       </div>
                       <div className="absolute -top-4 left-1/2 -translate-x-1/2 h-10 w-10 rounded-full bg-blue-600 text-white flex items-center justify-center font-black text-xs shadow-lg z-20">
                          {item.step}
                       </div>
                    </div>
                    <h3 className="text-2xl font-black text-gray-900 mb-4">{item.title}</h3>
                    <p className="text-gray-500 font-medium leading-relaxed">{item.desc}</p>
                 </div>
               ))}
            </div>
         </div>
      </section>

      {/* SECTION 5: FAQs */}
      <section className="py-32 bg-white">
         <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
            <h2 className="text-4xl font-black text-gray-900 text-center mb-16">Frequently Asked Questions</h2>
            <div className="space-y-6">
               {faqs.map((faq, i) => (
                 <div key={i} className="border-b border-gray-100 pb-6">
                    <button 
                      onClick={() => toggleAccordion(`faq-${i}`)}
                      className="w-full flex items-center justify-between py-4 text-left group"
                    >
                       <span className="flex items-center gap-4">
                          <span className="text-[10px] font-black text-gray-300">({i + 1})</span>
                          <span className="font-bold text-lg text-gray-900 group-hover:text-blue-600 transition-colors">{faq.q}</span>
                       </span>
                       <div className="h-10 w-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-all">
                          <Plus size={18} className={`transition-transform ${openAccordion === `faq-${i}` ? 'rotate-45' : ''}`} />
                       </div>
                    </button>
                    {openAccordion === `faq-${i}` && (
                      <div className="pl-14 pr-12 text-gray-600 font-medium leading-relaxed animate-in fade-in slide-in-from-top-2">
                        {faq.a}
                      </div>
                    )}
                 </div>
               ))}
            </div>
         </div>
      </section>

      {/* Final Call to Action */}
      <section className="py-24 bg-gray-950 text-white overflow-hidden relative">
         <div className="absolute top-0 right-0 p-12 opacity-10">
            <Monitor size={300} />
         </div>
         <div className="max-w-7xl mx-auto px-4 text-center relative z-10">
            <h2 className="text-5xl md:text-7xl font-black mb-8 tracking-tighter">Start your broadcast <br/> journey today.</h2>
            <div className="flex flex-wrap justify-center gap-6">
               <button 
                 onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                 className="bg-blue-600 hover:bg-blue-700 text-white px-12 py-5 rounded-2xl font-black text-xl transition-all shadow-2xl shadow-blue-500/20 active:scale-95"
               >
                  Order ExiBit Stick
               </button>
               <button onClick={onAuthClick} className="bg-white/10 hover:bg-white/20 text-white border border-white/20 px-12 py-5 rounded-2xl font-black text-xl transition-all active:scale-95">
                  View Demo Dashboard
               </button>
            </div>
         </div>
      </section>
    </div>
  );
};
