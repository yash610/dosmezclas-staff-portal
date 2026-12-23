export default function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 !m-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur">
      <div className="card border border-white/15 w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-2xl text-cream">{title}</h3>
          <button onClick={onClose} aria-label="Close" className="text-cream/60 hover:text-cream text-2xl leading-none">×</button>
        </div>
        <div className="space-y-3">{children}</div>
        {footer && <div className="mt-6 flex justify-end gap-2">{footer}</div>}
      </div>
    </div>
  );
}
