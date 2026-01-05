
import React from 'react';
import { Star, Quote } from 'lucide-react';

export const Testimonials: React.FC = () => {
  const reviews = [
    { 
      name: "Sarah Chen", 
      role: "VP of Retail", 
      brand: "", 
      content: "ExiBit solved our content distribution nightmare. We manage 120 stores across 4 regions from one desk.", 
      rating: 5 
    },
    { 
      name: "Michael Ross", 
      role: "Creative Lead", 
      brand: "", 
      content: "The visual composer is intuitive and the stick handles our 4K video loops without breaking a sweat.", 
      rating: 5 
    },
    { 
      name: "Elena Rodriguez", 
      role: "Operations Founder", 
      brand: "", 
      content: "I was up and running in 5 minutes. No more printing menus or fiddling with USB drives.", 
      rating: 5 
    },
  ];

  return (
    <section className="py-24 bg-transparent relative">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row items-end justify-between mb-16 gap-8">
          <div className="max-w-xl">
             <div className="inline-flex items-center gap-2 text-blue-600 font-black text-[10px] uppercase tracking-[0.3em] mb-4">
                <Quote size={16} />
                Client Success
             </div>
             <h2 className="text-4xl font-extrabold text-gray-900 tracking-tight">Verified by the best.</h2>
             <p className="mt-4 text-lg text-gray-600 font-medium leading-relaxed">See why companies trust ExiBit for their mission-critical signage.</p>
          </div>
          <div className="bg-white/80 backdrop-blur-md border border-gray-100 rounded-[32px] px-8 py-6 flex items-center gap-4 shadow-xl shadow-blue-500/5">
             <div className="flex -space-x-2">
                {[1,2,3,4].map(i => (
                  <img key={i} className="h-10 w-10 rounded-full border-2 border-white shadow-sm" src={`https://picsum.photos/seed/${i + 100}/80/80`} alt="user" />
                ))}
             </div>
             <div>
                <p className="text-sm font-black text-gray-900 uppercase tracking-widest">4.9/5 Average Rating</p>
                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">1,200+ Professional reviews</p>
             </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          {reviews.map((review, i) => (
            <div key={i} className="group bg-white/80 backdrop-blur-md p-10 rounded-[40px] border border-gray-100 transition-all hover:bg-white hover:shadow-2xl hover:shadow-blue-500/10 hover:-translate-y-2">
              <div className="flex items-center gap-1 mb-6">
                {[...Array(5)].map((_, star) => (
                  <Star key={star} size={14} className="fill-blue-500 text-blue-500" />
                ))}
              </div>
              <p className="text-gray-700 mb-10 text-lg leading-relaxed font-medium italic">"{review.content}"</p>
              <div className="flex items-center gap-4 border-t border-gray-50 pt-8">
                <div className="h-12 w-12 rounded-2xl bg-blue-100 overflow-hidden shadow-inner">
                   <img src={`https://picsum.photos/seed/${review.name}/100/100`} alt={review.name} className="w-full h-full object-cover" />
                </div>
                <div>
                  <p className="font-black text-gray-900 text-sm uppercase tracking-widest">{review.name}</p>
                  <p className="text-[10px] text-gray-400 font-black uppercase tracking-[0.2em]">{review.role}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
