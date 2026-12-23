import Brand from './Brand.jsx';

// Shared frame for the signed-out password pages.
export default function AuthPage({ title, subtitle, children }) {
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <Brand />
        </div>
        <div className="card">
          <div className="text-center mb-6">
            <h1 className="font-display text-3xl text-clay font-bold">{title}</h1>
            {subtitle && <p className="text-clay/60 text-sm mt-1">{subtitle}</p>}
          </div>
          {children}
        </div>
      </div>
    </div>
  );
}
