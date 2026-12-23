import { useNavigate } from 'react-router-dom';
import { useNotifications } from '../context/NotificationContext.jsx';

// SQLite returns UTC without a timezone marker; PostgreSQL returns full ISO.
function whenLabel(value) {
  if (!value) return '';
  const iso = String(value).includes('T') ? value : `${String(value).replace(' ', 'T')}Z`;
  return new Date(iso).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export default function Notifications() {
  const { items, unread, markRead, markAllRead } = useNotifications();
  const navigate = useNavigate();

  function open(n) {
    if (!n.read_at) markRead(n.id).catch(() => {});
    if (n.link) navigate(n.link);
  }

  return (
    <div className="space-y-6 [&>*:not(.page-hero)]:max-w-3xl">
      <div className="page-hero flex items-end justify-between flex-wrap gap-4">
        <div>
          <h1 className="section-title">Notifications</h1>
          <p className="section-sub">{unread ? `${unread} unread` : "You're all caught up."}</p>
        </div>
        {unread > 0 && <button className="btn-ghost" onClick={markAllRead}>Mark all as read</button>}
      </div>

      <div className="space-y-2">
        {items.length === 0 && <div className="card-dark text-cream/60">No notifications yet.</div>}
        {items.map((n) => (
          <button
            key={n.id}
            onClick={() => open(n)}
            className={`w-full text-left rounded-2xl px-4 py-3 flex items-start gap-3 transition
              ${n.read_at ? 'bg-charcoal-700 text-cream/60 hover:text-cream' : 'bg-charcoal-600 text-cream'}`}
          >
            <span className={`mt-1.5 w-2.5 h-2.5 rounded-full shrink-0 ${n.read_at ? 'bg-transparent' : 'bg-accent-light'}`}></span>
            <span className="flex-1 min-w-0">
              <span className={`block text-sm break-words ${n.read_at ? '' : 'font-semibold'}`}>{n.message}</span>
              <span className="block text-xs opacity-60 mt-0.5">{whenLabel(n.created_at)}</span>
            </span>
            {n.type === 'shift_approval' && !n.read_at && (
              <span className="text-xs font-bold px-3 py-1 rounded-full bg-accent-orange text-white whitespace-nowrap">Review</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
