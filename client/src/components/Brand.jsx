import logoEmblem from '../assets/logo-emblem.png';

export default function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="shrink-0 rounded-xl bg-[#fffdf5] p-1 shadow-warm">
        <img
          src={logoEmblem}
          alt=""
          width="432"
          height="280"
          className={`block h-auto ${compact ? 'w-14' : 'w-[72px]'}`}
        />
      </div>
      {!compact && (
        <div>
          <div className="font-display font-bold text-cream leading-tight text-lg">Dos Mezclas</div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-cream/60">Staff Portal</div>
        </div>
      )}
      {compact && (
        <div className="font-display font-bold text-cream text-lg leading-tight">Dos Mezclas</div>
      )}
    </div>
  );
}
