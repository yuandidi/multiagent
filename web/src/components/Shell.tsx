import { NavLink, Outlet } from 'react-router-dom';

const NAV_ITEMS = [
  { to: '/', label: 'Team', icon: '⬡' },
  { to: '/workflow', label: 'Workflow', icon: '◇' },
  { to: '/apps', label: 'Apps', icon: '▦' },
  { to: '/logs', label: 'Logs', icon: '▤' },
];

export function Shell() {
  return (
    <div className="h-screen flex flex-col">
      <header className="h-12 flex items-center justify-between px-5 bg-surface border-b border-border shrink-0">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold tracking-tight">Agent Platform</span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-accent text-white font-medium">BETA</span>
        </div>
        <nav className="flex gap-1">
          {NAV_ITEMS.map(item => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-2 text-text'
                    : 'text-text-secondary hover:text-text hover:bg-surface-2'
                }`
              }
            >
              <span className="mr-1.5 opacity-60">{item.icon}</span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="flex-1 overflow-hidden">
        <Outlet />
      </main>
    </div>
  );
}
