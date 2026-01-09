
import React, { useState } from 'react';
import { Star, ChevronLeft, ChevronRight, Gift, Plus, Minus, CheckCircle, ShieldCheck, Zap, HardDrive, Wifi, Smartphone, ArrowRight, ArrowLeft, Monitor, Tag, TrendingDown, Loader2, Mail, Sparkles } from 'lucide-react';
import { ComparisonTable } from './ComparisonTable';

interface ProductProPageProps {
  onAuthClick: () => void;
  onBack: () => void;
  onViewLite: () => void;
}

export const ProductProPage: React.FC<ProductProPageProps> = ({ onAuthClick, onBack, onViewLite }) => {
  const [activeImg, setActiveImg] = useState(0);
  const [openAccordion, setOpenAccordion] = useState<string | null>('special');
  const [quantity, setQuantity] = useState(1);
  const [email, setEmail] = useState('');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [showEmailInput, setShowEmailInput] = useState(false);
  const [error, setError] = useState('');

  const productImages = [
    "https://images.unsplash.com/photo-1542751371-adc38448a05e?q=80&w=2070&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1461151304267-38535e770d76?q=80&w=2070&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1550009158-9ebf69173e03?q=80&w=2001&auto=format&fit=crop",
    "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?q=80&w=2070&auto=format&fit=crop",
  ];

  const benefits = [
    { title: "Ultra-Low Heat Output", desc: "Designed for 24/7 continuous operation without thermal throttling.", icon: <Zap className="text-amber-500" /> },
    { title: "Native 4K Playback", desc: "Zero lag rendering for high-resolution motion graphics and video.", icon: <Monitor className="text-blue-500" /> },
    { title: "Encrypted Cloud Sync", desc: "Securely transmit sensitive data to your screens globally.", icon: <ShieldCheck className="text-emerald-500" /> },
    { title: "Local Media Caching", desc: "Keep playing even if your network drops. No black screens.", icon: <HardDrive className="text-purple-500" /> },
    { title: "High Performance Chip", desc: "4GB RAM and optimised processor for smooth animated playback.", icon: <Wifi className="text-blue-400" /> },
    { title: "Zero Latency Control", desc: "Instant updates from the dashboard to any screen in the world.", icon: <Smartphone className="text-pink-500" /> }
  ];

  const priceTiers = [
    { q: 1, label: '1', value: 1, p: 89.00, popular: false },
    { q: 2, label: '2', value: 2, p: 85.00, popular: false },
    { q: 3, label: '3', value: 3, p: 83.00, popular: true },
    { q: 4, label: '4', value: 4, p: 81.00, popular: false },
    { q: 5, label: '5+', value: 5, p: 79.00, popular: false }
  ];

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

  return (
    <div className="bg-white min-h-screen">
      {/* Back button */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8">
        <button 
          onClick={onBack}
          className="flex items-center gap-2 text-gray-500 hover:text-gray-900 font-medium transition-colors"
        >
          <ArrowLeft size={20} />
          Back to Home
        </button>
      </div>

      {/* SECTION 1: Product Selection */}
      <section className="pt-8 pb-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-start">
          
          {/* Left: Image Gallery */}
          <div className="space-y-6">
            <div className="relative group aspect-[4/3] rounded-[40px] overflow-hidden bg-gray-100 shadow-2xl">
              <img src={productImages[activeImg]} className="w-full h-full object-cover animate-in fade-in duration-500" alt="ExiBit Pro Stick" />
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
                Built for animated content, rich media, and professional digital signage. Engineered for 24/7 uptime and 4K UHD performance.
              </p>
            </div>

            <div className="flex flex-wrap gap-4 py-4 border-y border-gray-100">
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> Animated Content
               </div>
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> Motion Graphics
               </div>
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> 4K UHD Playback
               </div>
               <div className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-widest">
                  <CheckCircle size={14} className="text-blue-600" /> 24/7 Reliability
               </div>
            </div>

            {/* Pro Features Highlight */}
            <div className="p-6 rounded-[24px] bg-blue-50 border border-blue-100 space-y-4">
              <div className="flex items-center gap-2 text-blue-700 font-black text-[10px] uppercase tracking-widest">
                <Sparkles size={12} /> Pro Features Included
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="flex items-center gap-2 text-blue-700">
                  <CheckCircle size={14} />
                  <span className="text-sm font-medium">Animated videos</span>
                </div>
                <div className="flex items-center gap-2 text-blue-700">
                  <CheckCircle size={14} />
                  <span className="text-sm font-medium">Motion graphics</span>
                </div>
                <div className="flex items-center gap-2 text-blue-700">
                  <CheckCircle size={14} />
                  <span className="text-sm font-medium">Complex layouts</span>
                </div>
                <div className="flex items-center gap-2 text-blue-700">
                  <CheckCircle size={14} />
                  <span className="text-sm font-medium">4GB RAM</span>
                </div>
              </div>
            </div>

            {/* Volume Discount Info Display */}
            <div className="p-6 rounded-[24px] bg-gray-50 border border-gray-200 space-y-4">
              <div className="flex items-center gap-2 text-gray-700 font-black text-[10px] uppercase tracking-widest">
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
              <p className="text-[10px] text-gray-400 font-bold uppercase tracking-tight text-center">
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
                     BUY EXIBIT PRO <ArrowRight size={28} />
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
                 { id: 'special', title: "What makes it special?", content: "Unlike consumer dongles, ExiBit Pro uses a specialized SoC designed for industrial playback. It features active heart-beat monitoring, auto-recovery firmware, and 4GB RAM for smooth animated content." },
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
            
            {/* CMS Subscription Pricing */}
            <div className="p-6 rounded-[24px] bg-gray-50 border border-gray-200 space-y-4">
              <div className="flex items-center gap-2 text-gray-700 font-black text-[10px] uppercase tracking-widest">
                CMS Subscription (Sold Separately)
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="bg-white p-4 rounded-xl border border-gray-100">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Monthly</p>
                  <p className="text-xl font-black text-gray-900">$9.99<span className="text-sm text-gray-400 font-medium">/screen/mo</span></p>
                </div>
                <div className="bg-white p-4 rounded-xl border border-blue-200 relative">
                  <span className="absolute -top-2 right-2 bg-blue-100 text-blue-700 text-[8px] font-black px-2 py-0.5 rounded-full">SAVE 25%</span>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Annual</p>
                  <p className="text-xl font-black text-gray-900">$7.50<span className="text-sm text-gray-400 font-medium">/screen/mo</span></p>
                  <p className="text-[10px] text-gray-400 font-medium">Billed $90/year</p>
                </div>
              </div>
            </div>

            <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold leading-relaxed">
              * EACH STICK INCLUDES A 30-DAY FREE CMS TRIAL. SUBSCRIPTION REQUIRED AFTER TRIAL. 24/7 TECHNICAL SUPPORT INCLUDED.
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

      {/* Comparison Table */}
      <ComparisonTable onViewLite={onViewLite} />

      {/* Looking for simpler? */}
      <section className="py-24 bg-white">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
          <h2 className="text-4xl font-black text-gray-900 tracking-tighter mb-4">Looking for Something Simpler?</h2>
          <p className="text-lg text-gray-600 font-medium mb-8">
            If you only need static content like image slides, menus, or simple video loops, ExiBit Lite offers a more affordable option.
          </p>
          <button 
            onClick={onViewLite}
            className="inline-flex items-center gap-2 px-8 py-4 rounded-2xl bg-white border-2 border-gray-200 text-gray-700 font-bold text-lg hover:border-green-500 hover:text-green-600 transition-all"
          >
            View ExiBit Lite
            <ArrowRight size={20} />
          </button>
        </div>
      </section>
    </div>
  );
};
