import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { LogOut, Menu, Moon, Sun, User, X } from 'lucide-react';
import { useAuth } from '../AuthContext';
import { Button } from './ui';

export default function Layout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [theme, setTheme] = useState(() =>
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  );

  function toggleTheme() {
    const nextTheme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem('teachhub_theme', nextTheme);
    setTheme(nextTheme);
  }

  function handleLogout() {
    logout();
    setProfileOpen(false);
    setMobileOpen(false);
    navigate('/login');
  }

  const navLinkClass = ({ isActive }) =>
    `inline-flex items-center min-h-[44px] px-3 text-[15px] font-medium rounded-[8px] transition-colors ${
      isActive
        ? 'text-[var(--text)] bg-[var(--surface-hover)]'
        : 'text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)]'
    }`;

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--text)]">
      <header className="sticky top-0 z-30 bg-[var(--card)] border-b border-[var(--border)]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-6">
            <Link
              to="/"
              className="text-lg font-semibold tracking-tight text-[var(--text)] inline-flex items-center min-h-[44px]"
            >
              TeachHub
            </Link>

            <nav aria-label="Primary" className="hidden md:flex items-center gap-1">
              <NavLink to="/" end className={navLinkClass}>
                Browse
              </NavLink>
              <NavLink to="/my-playbooks" className={navLinkClass}>
                My playbooks
              </NavLink>
              <NavLink to="/improvements" className={navLinkClass}>
                Improvements
              </NavLink>
            </nav>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-pressed={theme === 'dark'}
              className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              {theme === 'dark'
                ? <Sun className="w-5 h-5" aria-hidden="true" />
                : <Moon className="w-5 h-5" aria-hidden="true" />}
            </button>
            <Link to="/import">
              <Button variant="primary">Import plan</Button>
            </Link>

            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((prev) => !prev)}
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                className="inline-flex items-center gap-2 min-h-[44px] px-3 rounded-[8px] border border-[var(--border)] bg-[var(--card)] text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                <User className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                <span className="max-w-[140px] truncate">{user?.name || 'Profile'}</span>
              </button>

              {profileOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-60 bg-[var(--card)] border border-[var(--border)] rounded-[12px] shadow-md p-2 z-40"
                >
                  <div className="px-3 py-2 border-b border-[var(--border)]">
                    <p className="text-sm font-medium text-[var(--text)] truncate">{user?.name}</p>
                    <p className="text-[13px] text-[var(--muted)] truncate">{user?.email}</p>
                    {(user?.subject || user?.gradeLevel) && (
                      <p className="text-[13px] text-[var(--muted)] mt-0.5 truncate">
                        {[user.subject, user.gradeLevel].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>
                  <Link
                    to="/profile"
                    role="menuitem"
                    onClick={() => setProfileOpen(false)}
                    className="mt-1 w-full flex items-center gap-2 min-h-[44px] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] rounded-[8px]"
                  >
                    <User className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                    Profile
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="mt-1 w-full flex items-center gap-2 min-h-[44px] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--surface-hover)] rounded-[8px] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileOpen}
            className="md:hidden inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {mobileOpen && (
          <div className="md:hidden border-t border-[var(--border)] bg-[var(--card)] px-4 py-3 space-y-2">
            <NavLink
              to="/"
              end
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block min-h-[44px] leading-[44px] px-3 rounded-[8px] text-[15px] font-medium ${
                  isActive ? 'bg-[var(--surface-hover)] text-[var(--text)]' : 'text-[var(--muted)]'
                }`
              }
            >
              Browse
            </NavLink>
            <NavLink
              to="/my-playbooks"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block min-h-[44px] leading-[44px] px-3 rounded-[8px] text-[15px] font-medium ${
                  isActive ? 'bg-[var(--surface-hover)] text-[var(--text)]' : 'text-[var(--muted)]'
                }`
              }
            >
              My playbooks
            </NavLink>
            <NavLink
              to="/improvements"
              onClick={() => setMobileOpen(false)}
              className={({ isActive }) =>
                `block min-h-[44px] leading-[44px] px-3 rounded-[8px] text-[15px] font-medium ${
                  isActive ? 'bg-[var(--surface-hover)] text-[var(--text)]' : 'text-[var(--muted)]'
                }`
              }
            >
              Improvements
            </NavLink>
            <Link
              to="/import"
              onClick={() => setMobileOpen(false)}
              className="block pt-1"
            >
              <Button variant="primary" className="w-full">
                Import plan
              </Button>
            </Link>

            <div className="pt-3 mt-2 border-t border-[var(--border)] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[var(--text)] truncate">{user?.name}</p>
                <p className="text-[13px] text-[var(--muted)] truncate">{user?.email}</p>
              </div>
              <Link
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className="inline-flex min-h-[44px] items-center px-2 text-sm font-medium text-[var(--accent)]"
              >
                Profile
              </Link>
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
                aria-pressed={theme === 'dark'}
                className="inline-flex items-center justify-center min-w-[44px] min-h-[44px] rounded-[8px] text-[var(--muted)] hover:text-[var(--text)] hover:bg-[var(--surface-hover)] cursor-pointer"
              >
                {theme === 'dark'
                  ? <Sun className="w-5 h-5" aria-hidden="true" />
                  : <Moon className="w-5 h-5" aria-hidden="true" />}
              </button>
              <Button variant="secondary" onClick={handleLogout}>
                Sign out
              </Button>
            </div>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>
    </div>
  );
}
