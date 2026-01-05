
import React from 'react';
import { User, Mail, Phone, Briefcase, ArrowRight, MessageSquare } from 'lucide-react';

interface ContactUsProps {
  onBack: () => void;
}

export const ContactUs: React.FC<ContactUsProps> = ({ onBack }) => {
  const services = [
    "CMS Management", "Hardware Setup", "Brand Identity", "Marketing",
    "Android Stick Deployment", "API Integration", "Support Packages", "Other"
  ];

  return (
    <div className="py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-16">
        
        {/* Left Side Content */}
        <div className="lg:col-span-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-blue-50 px-4 py-1.5 text-xs font-bold text-blue-600 mb-8">
            Contact Us
          </div>
          <h1 className="text-5xl md:text-7xl font-black text-gray-900 tracking-tighter mb-8 leading-[0.9]">
            Let's Get In <br />
            <span className="text-blue-600">Touch.</span>
          </h1>
          <p className="text-xl text-gray-600 font-medium leading-relaxed mb-12">
            Have a large screen network to deploy? Or simply want to learn more about how ExiBit can transform your space? Our team of signage experts is ready to assist.
          </p>
          
          <div className="space-y-6">
            <p className="text-sm font-bold text-gray-400 uppercase tracking-widest">Or just reach out manually to</p>
            <a href="mailto:hello@exibit.io" className="text-2xl font-black text-gray-900 hover:text-blue-600 transition-colors flex items-center gap-2">
              hello@exibit.io
              <ArrowRight className="h-6 w-6 text-blue-600" />
            </a>
          </div>
        </div>

        {/* Right Side Form */}
        <div className="lg:col-span-3">
          <form className="space-y-8" onSubmit={(e) => e.preventDefault()}>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Full Name</label>
                <div className="relative group">
                  <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" />
                  <input 
                    type="text" 
                    placeholder="Enter your full name..." 
                    className="w-full pl-12 pr-6 py-4 rounded-2xl bg-white border border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all font-medium text-gray-900"
                  />
                </div>
              </div>
              
              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Email Address</label>
                <div className="relative group">
                  <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" />
                  <input 
                    type="email" 
                    placeholder="Enter your email address..." 
                    className="w-full pl-12 pr-6 py-4 rounded-2xl bg-white border border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all font-medium text-gray-900"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Phone Number</label>
                <div className="relative group">
                  <Phone size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" />
                  <input 
                    type="tel" 
                    placeholder="Enter your phone number..." 
                    className="w-full pl-12 pr-6 py-4 rounded-2xl bg-white border border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all font-medium text-gray-900"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Job Position</label>
                <div className="relative group">
                  <Briefcase size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 group-focus-within:text-blue-600 transition-colors" />
                  <select className="w-full pl-12 pr-6 py-4 rounded-2xl bg-white border border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all font-medium text-gray-900 appearance-none">
                    <option>Select your job position...</option>
                    <option>Business Owner</option>
                    <option>Marketing Manager</option>
                    <option>IT Director</option>
                    <option>Operations Manager</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Choose Our Services</label>
              <div className="flex flex-wrap gap-3">
                {services.map((service, idx) => (
                  <label key={idx} className="flex items-center gap-2 px-4 py-2 rounded-full border border-gray-200 bg-white cursor-pointer hover:bg-gray-50 transition-colors select-none">
                    <input type="checkbox" className="w-4 h-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500" />
                    <span className="text-sm font-bold text-gray-700">{service}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-black text-gray-400 uppercase tracking-widest">Message</label>
              <div className="relative">
                <textarea 
                  rows={5}
                  placeholder="Tell us about your project requirements..." 
                  className="w-full px-6 py-4 rounded-2xl bg-white border border-gray-200 outline-none focus:ring-4 focus:ring-blue-100 focus:border-blue-500 transition-all font-medium text-gray-900 resize-none"
                />
                <div className="absolute bottom-4 right-4 text-[10px] font-bold text-gray-400 uppercase tracking-widest">
                  Max 500 characters
                </div>
              </div>
            </div>

            <button className="w-full py-5 rounded-2xl bg-blue-600 text-white font-black hover:bg-blue-700 transition-all shadow-xl shadow-blue-100 flex items-center justify-center gap-3 active:scale-[0.98]">
              Submit Form <ArrowRight size={20} />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
