
import React from 'react';
import { ArrowLeft, Shield, FileText, Cookie } from 'lucide-react';

interface LegalPageProps {
  type: 'privacy' | 'terms' | 'cookies';
  onBack: () => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({ type, onBack }) => {
  const contentMap = {
    privacy: {
      title: 'Privacy Policy',
      icon: <Shield className="h-10 w-10 text-blue-600" />,
      sections: [
        { h: '1. Information We Collect', p: 'We collect information you provide directly to us when you create an account, such as your name, email, and organization details. We also collect network logs from ExiBit sticks to ensure device health.' },
        { h: '2. How We Use Information', p: 'We use your data to provide, maintain, and improve the ExiBit dashboard, process payments, and send technical notices. We do not sell your personal information to third parties.' },
        { h: '3. Data Security', p: 'We implement robust technical and organizational measures to protect your data, including end-to-end encryption for content transmission.' },
        { h: '4. Your Rights', p: 'Depending on your location, you may have the right to access, update, or delete your personal data. Contact us at privacy@exibit.io to exercise these rights.' }
      ]
    },
    terms: {
      title: 'Terms of Service',
      icon: <FileText className="h-10 w-10 text-blue-600" />,
      sections: [
        { h: '1. Acceptance of Terms', p: 'By using ExiBit, you agree to these terms. Exhibit TV provides the service on an "as is" and "as available" basis.' },
        { h: '2. Service License', p: 'We grant you a limited, non-transferable license to use the ExiBit dashboard and hardware solely for your internal business signage needs.' },
        { h: '3. Prohibited Content', p: 'Users are responsible for all media uploaded. You may not broadcast illegal, harmful, or copyright-infringing content via our platform.' },
        { h: '4. Limitation of Liability', p: 'Exhibit TV is not liable for indirect or consequential damages arising from the use of the ExiBit stick or CMS.' }
      ]
    },
    cookies: {
      title: 'Cookies Policy',
      icon: <Cookie className="h-10 w-10 text-blue-600" />,
      sections: [
        { h: '1. What Are Cookies?', p: 'Cookies are small text files stored on your device that help our dashboard remember your session and preferences.' },
        { h: '2. Strictly Necessary Cookies', p: 'These are required for the basic operation of our site, such as keeping you logged into the screen management console.' },
        { h: '3. Analytics Cookies', p: 'We use anonymized analytics to understand how users interact with our features, allowing us to build a better product.' },
        { h: '4. Managing Cookies', p: 'You can disable cookies in your browser settings, though some parts of the ExiBit dashboard may cease to function correctly.' }
      ]
    }
  };

  const data = contentMap[type];

  return (
    <div className="py-24 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto animate-in fade-in duration-500 relative z-10">
      <button 
        onClick={onBack}
        className="flex items-center gap-2 text-gray-400 hover:text-blue-600 font-bold text-sm uppercase tracking-widest mb-12 transition-colors"
      >
        <ArrowLeft size={16} /> Back to home
      </button>

      <div className="flex items-center gap-6 mb-12">
        <div className="p-4 rounded-3xl bg-blue-50">
          {data.icon}
        </div>
        <div>
          <h1 className="text-4xl font-black text-gray-900 tracking-tighter">{data.title}</h1>
          <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest mt-1">Last updated: January 2026</p>
        </div>
      </div>

      <div className="prose prose-blue max-w-none space-y-12">
        <div className="bg-white/80 backdrop-blur-md p-8 rounded-[40px] border border-gray-100 shadow-xl">
           <p className="text-lg text-gray-700 leading-relaxed font-medium">
             ExiBit is a product of <strong>Exhibit TV</strong>. We take your legal rights and security seriously.
           </p>
        </div>

        {data.sections.map((section, idx) => (
          <div key={idx} className="space-y-4">
            <h2 className="text-xl font-black text-gray-900 tracking-tight">{section.h}</h2>
            <p className="text-gray-600 leading-relaxed text-lg font-medium">{section.p}</p>
          </div>
        ))}
      </div>

      <div className="mt-24 pt-12 border-t border-gray-100 text-center">
        <p className="text-gray-400 text-[10px] font-black uppercase tracking-widest">
          Have questions regarding our {data.title}? <br />
          Email us at <a href="mailto:legal@exibit.io" className="text-blue-600 font-black hover:underline underline-offset-4 mt-2 inline-block">legal@exibit.io</a>
        </p>
      </div>
    </div>
  );
};
