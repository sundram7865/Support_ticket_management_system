import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext';
import { NotificationBell } from './NotificationBell';
import { Avatar, buttonClasses } from './ui';

function navClass({ isActive }: { isActive: boolean }) {
  return `rounded-lg px-3 py-2 text-sm font-medium transition ${
    isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
  }`;
}

export function Layout() {
  const { user, isAdmin, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  if (!user) return null;

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  const links = (
    <>
      <NavLink to="/" end className={navClass} onClick={() => setMenuOpen(false)}>
        Dashboard
      </NavLink>
      <NavLink to="/tickets" end className={navClass} onClick={() => setMenuOpen(false)}>
        {isAdmin ? 'All tickets' : 'My tickets'}
      </NavLink>
      {isAdmin && (
        <NavLink to="/activity" className={navClass} onClick={() => setMenuOpen(false)}>
          Activity log
        </NavLink>
      )}
    </>
  );

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2">
            <img src="/favicon.svg" alt="" className="size-8" />
            <span className="text-lg font-bold tracking-tight text-slate-900">HelpDesk</span>
          </Link>

          <nav className="ml-6 hidden items-center gap-1 md:flex">{links}</nav>

          <div className="ml-auto flex items-center gap-2">
            <Link to="/tickets/new" className={buttonClasses('primary', 'md', 'max-sm:hidden')}>
              <span aria-hidden="true">+</span> New ticket
            </Link>
            <NotificationBell />
            <div className="hidden items-center gap-2 border-l border-slate-200 pl-3 sm:flex">
              <Avatar name={user.name} admin={isAdmin} />
              <div className="leading-tight">
                <p className="text-sm font-medium text-slate-900">{user.name}</p>
                <p className="text-xs text-slate-500">{isAdmin ? 'Administrator' : 'Customer'}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="hidden rounded-lg px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 sm:block"
            >
              Log out
            </button>
            <button
              type="button"
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
              onClick={() => setMenuOpen((value) => !value)}
              aria-label="Toggle menu"
              aria-expanded={menuOpen}
            >
              <svg className="size-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5" />
              </svg>
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="flex flex-col gap-1 border-t border-slate-200 px-4 py-3 md:hidden">
            {links}
            <NavLink to="/tickets/new" className={navClass} onClick={() => setMenuOpen(false)}>
              New ticket
            </NavLink>
            <button type="button" onClick={handleLogout} className="rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-600 hover:bg-slate-100">
              Log out ({user.name})
            </button>
          </nav>
        )}
      </header>

      <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <Outlet />
      </main>
    </div>
  );
}
