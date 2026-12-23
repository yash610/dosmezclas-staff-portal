export default function Modal({ open, title, onClose, children, footer }) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur">
      <div className="card w-full max-w-lg max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-display text-2xl text-clay">{title}</h3>
          <button onClick={onClose} className="text-clay/50 hover:text-clay text-2xl leading-none">×</button>
        </div>
        <div className="space-y-3">{children}</div>
        {footer && <div className="mt-6 flex justify-end gap-2 [&_.btn-ghost]:text-clay [&_.btn-ghost]:border-clay/30 [&_.btn-ghost]:shadow-none">{footer}</div>}
      </div>
    </div>
  );
}
