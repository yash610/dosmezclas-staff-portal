import Brand from './Brand.jsx';
import storefront from '../assets/storefront.jpg';

// Shared frame for the signed-out pages: the restaurant beside the form.
export default function AuthPage({ title, subtitle, children }) {
  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-charcoal">
      <img src={storefront} alt="Dos Mezclas restaurant in Aubrey, Texas" className="w-full h-44 sm:h-60 lg:w-1/2 lg:h-screen lg:sticky lg:top-0 object-cover object-[50%_12%] lg:object-[45%_30%]" />
      <main className="flex-1 flex flex-col justify-center px-6 sm:px-12 xl:px-24 py-10">
        <div className="w-full max-w-md mx-auto lg:mx-0">
          <Brand />
          <h1 className="text-4xl lg:text-5xl leading-tight mt-8">{title}</h1>
          {subtitle && <p className="text-cream/80 text-lg mt-2">{subtitle}</p>}
          <div className="mt-8">{children}</div>
          <p className="mt-10 text-cream/60 text-sm">Dos Mezclas Restaurant and Bar, Aubrey, TX</p>
        </div>
      </main>
    </div>
  );
}
