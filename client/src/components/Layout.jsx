import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import Brand from './Brand.jsx';
import Icon from './Icon.jsx';

const adminLinks = [
  { to: '/admin',        label: 'Dashboard',    icon: 'home' },
  { to: '/schedule',     label: 'Schedule',     icon: 'calendar' },
  { to: '/availability', label: 'Availability', icon: 'check' },
  { to: '/requests',     label: 'Requests',     icon: 'swap' },
  { to: '/employees',    label: 'Employees',    icon: 'people' },
  { to: '/reports',      label: 'Reports',      icon: 'chart' },
];

const employeeLinks = [
  { to: '/me',           label: 'Today',         icon: 'home' },
  { to: '/schedule',     label: 'My Week',       icon: 'calendar' },
  { to: '/availability', label: 'Availability',  icon: 'check' },
  { to: '/requests',     label: 'Requests',      icon: 'swap' },
  { to: '/reports',      label: 'My Hours',      icon: 'chart' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const { unread } = useNotifications();
  const navigate = useNavigate();
  const links = user?.role === 'admin' ? adminLinks : employeeLinks;

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 bg-charcoal flex items-center justify-between gap-4 px-4 lg:px-10 py-3">
        <Brand compact />
        <nav aria-label="Main" className="hidden lg:flex items-center gap-1 ml-auto">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({isActive}) =>
                `rounded-[10px] px-3 xl:px-4 py-2.5 font-medium transition ${isActive ? 'bg-charcoal-600 text-white' : 'text-[#d6d6d6] hover:text-white'}`
              }
            >{l.label}</NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <NavLink
            to="/notifications"
            aria-label={`Notifications, ${unread} unread`}
            className={({isActive}) => `relative w-11 h-11 rounded-[10px] border border-white/30 inline-flex items-center justify-center hover:bg-charcoal-600 ${isActive ? 'bg-charcoal-600' : ''}`}
          >
            <Icon name="bell" />
            {unread > 0 && (
              <span className="absolute -top-2 -right-2 min-w-[20px] h-5 px-1.5 rounded-full bg-accent-orange text-white text-[11px] font-bold inline-flex items-center justify-center">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </NavLink>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            title={`Signed in as ${user?.fullName || ''} (${user?.email || ''})`}
            className="h-11 px-4 rounded-[10px] border border-white/30 text-sm font-semibold whitespace-nowrap hover:bg-charcoal-600"
          >Sign out</button>
        </div>
      </header>

      {/* Padding here must match .page-hero in styles.css */}
      <main className="flex-1 min-w-0 px-5 lg:px-10 py-6 lg:py-10 pb-28 lg:pb-12">
        <Outlet />
      </main>

      {/* Bottom menu on phones and tablets */}
      <nav aria-label="Main" className="lg:hidden fixed bottom-0 inset-x-0 bg-charcoal-700 border-t border-white/10 px-1.5 py-2 z-30">
        <div className="grid gap-0.5" style={{ gridTemplateColumns: `repeat(${links.length}, minmax(0, 1fr))` }}>
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({isActive}) =>
                `flex flex-col items-center justify-center py-2 rounded-[10px] text-[11px] gap-1 min-w-0
                 ${isActive ? 'bg-accent-orange text-white' : 'text-[#d6d6d6]'}`
              }
            >
              <Icon name={l.icon} />
              <span className="leading-tight">{l.label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
