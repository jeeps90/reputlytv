
import React from 'react';
import { Download, Upload, Tv, Sparkles } from 'lucide-react';

export const HowItWorks: React.FC = () => {
  const steps = [
    { title: "Install ExiBit", desc: "Connect the stick to your TV's HDMI port.", icon: <Download /> },
    { title: "Upload Content", desc: "Drag & drop files to your cloud dashboard.", icon: <Upload /> },
    { title: "Assign Playlists", desc: "Choose which screens show what content.", icon: <Tv /> },
    { title: "Play Automatically", desc: "Your content goes live across the world.", icon: <Sparkles /> },
  ];

  return (
    <section className="py-24 bg-white overflow-hidden">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-20">
          <h2 className="text-3xl font-extrabold text-gray-900 sm:text-4xl">Up and running in minutes</h2>
          <p className="mt-4 text-gray-600">Zero technical expertise required. Truly plug and play.</p>
        </div>

        <div className="relative">
          {/* Connector Line */}
          <div className="absolute top-1/2 left-0 w-full h-0.5 bg-gray-100 -translate-y-1/2 hidden lg:block" />
          
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-12">
            {steps.map((step, i) => (
              <div key={i} className="relative z-10 flex flex-col items-center text-center">
                <div className="h-20 w-20 rounded-2xl bg-white border border-gray-100 shadow-xl flex items-center justify-center text-blue-600 mb-8 transition-transform hover:scale-110 hover:rotate-6">
                  {React.cloneElement(step.icon as React.ReactElement, { size: 32 })}
                  <div className="absolute -top-3 -right-3 h-8 w-8 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-sm shadow-lg">
                    {i + 1}
                  </div>
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">{step.title}</h3>
                <p className="text-gray-600">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
