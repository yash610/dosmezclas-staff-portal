import logoEmblem from '../assets/logo-emblem.png';

export default function Brand({ compact = false }) {
  return (
    <div className="flex items-center gap-3">
      <div className="shrink-0 rounded-lg bg-[#fffdf5] p-1">
        <img
          src={logoEmblem}
          alt="Dos Mezclas"
          width="432"
          height="280"
          className={`block h-auto ${compact ? 'w-16' : 'w-32 p-1'}`}
        />
      </div>
      {compact && <span className="hidden sm:inline lg:hidden xl:inline text-[15px] text-[#d6d6d6] whitespace-nowrap">Staff portal</span>}
    </div>
  );
}
