import React from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { App as AntdApp } from 'antd';
import { useTheme } from '../context/ThemeContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const { isDark, toggleTheme } = useTheme();
  const { user, logout } = useAuth();

  const isScanActive = pathname === '/' || pathname === '/result';
  const isClustersActive = pathname === '/clusters';
  const isHistoryActive = pathname === '/history';

  const handleLogout = () => {
    logout();
    message.info('Signed out.');
    if (pathname === '/login') return;
    navigate('/');
  };

  const userInitials = user?.full_name
    ? user.full_name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((part) => part[0].toUpperCase())
        .join('')
    : 'U';

  const tabClass = (active) =>
    active
      ? 'px-2 sm:px-4 py-1 sm:py-1.5 rounded-full bg-primary text-on-primary font-label text-label-sm sm:text-label-lg transition-colors duration-state-change'
      : 'px-2 sm:px-4 py-1 sm:py-1.5 rounded-full text-on-surface-variant hover:text-on-surface font-label text-label-sm sm:text-label-lg transition-colors duration-state-change';

  return (
    <header className="sticky top-0 z-30 bg-surface-container-low/85 backdrop-blur-md border-b border-outline-variant">
      <div className="max-w-7xl mx-auto px-gutter-md sm:px-page-margin h-16 flex items-center justify-between gap-gutter-sm sm:gap-gutter-md">
        <Link
          to="/"
          className="flex items-center gap-gutter-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded-md shrink-0"
        >
          <svg
            viewBox="0 0 64 64"
            className="w-9 h-9 rounded-lg shrink-0"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <defs>
              <linearGradient
                id="af-leaf-grad"
                x1="8"
                y1="8"
                x2="56"
                y2="56"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#34D399" />
                <stop offset="50%" stopColor="#10B981" />
                <stop offset="100%" stopColor="#059669" />
              </linearGradient>
            </defs>
            <path
              d="M13 17C19.5 10.5 29.5 8 38.5 10.5C45 12.3 50 16.5 53 21.5"
              stroke="url(#af-leaf-grad)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M11 43C15.5 50.5 24 55.5 33.5 55.5C39.5 55.5 45 53.5 49 50"
              stroke="url(#af-leaf-grad)"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path
              d="M10 44L21.5 19L33 44H27.5L21.5 30.5L15.5 44H10Z"
              fill="url(#af-leaf-grad)"
            />
            <path
              d="M35 20H53L50.5 24.5H40.5V30.5H49L47 35H40.5V44H35V20Z"
              fill="url(#af-leaf-grad)"
            />
            <path
              d="M26 44C26 34.5 32.5 26.5 43.5 25.5C42.5 35.5 35.5 42.5 26 44Z"
              fill="#34D399"
              stroke="#0B110E"
              strokeWidth="1.2"
            />
            <path
              d="M27.5 42.5C31.5 36.5 36 31.5 41.5 27.5"
              stroke="#052016"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <div className="flex flex-col leading-tight">
            <span
              className="text-title-lg font-bold text-on-surface"
              style={{ fontFamily: "'Plus Jakarta Sans', sans-serif" }}
            >
              AgroFind
            </span>
            <span className="hidden sm:block font-label text-label-sm text-primary">
              Beyond the Canopy
            </span>
          </div>
        </Link>

        <div className="flex items-center gap-gutter-xs sm:gap-gutter-sm shrink-0">
          <nav aria-label="Primary navigation" className="shrink-0">
            <div
              role="tablist"
              aria-label="Primary navigation"
              className="inline-flex items-center gap-0.5 sm:gap-1 p-1 rounded-full bg-surface-container border border-outline-variant"
            >
              <Link role="tab" aria-selected={isScanActive} to="/" className={tabClass(isScanActive)}>
                <span>Scan</span>
              </Link>
              <Link
                role="tab"
                aria-selected={isClustersActive}
                to="/clusters"
                className={tabClass(isClustersActive)}
              >
                <span>Clusters</span>
              </Link>
              <Link
                role="tab"
                aria-selected={isHistoryActive}
                to="/history"
                className={tabClass(isHistoryActive)}
              >
                <span>History</span>
              </Link>
            </div>
          </nav>

          <button
            id="theme-toggle"
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle light and dark theme"
            className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary shrink-0"
          >
            {isDark ? (
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                light_mode
              </span>
            ) : (
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                dark_mode
              </span>
            )}
          </button>

          {user ? (
            <div className="inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full bg-surface-container border border-outline-variant shrink-0">
              <span
                className="w-6 h-6 sm:w-7 sm:h-7 rounded-full bg-primary-container text-on-primary-container font-mono text-[11px] font-bold flex items-center justify-center shrink-0"
                title={user.email}
              >
                {userInitials}
              </span>
              <span className="hidden md:inline font-label text-label-sm text-on-surface max-w-[110px] truncate">
                {user.full_name}
              </span>
              <button
                type="button"
                onClick={handleLogout}
                title="Sign out"
                aria-label="Sign out"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-on-surface-variant hover:text-danger hover:bg-surface-container-high font-label text-label-sm transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  logout
                </span>
                <span className="hidden lg:inline">Logout</span>
              </button>
            </div>
          ) : (
            <Link
              to="/login"
              className="inline-flex items-center gap-1 px-2.5 sm:px-3.5 py-1.5 rounded-full bg-surface-container border border-outline-variant hover:border-primary text-on-surface hover:text-primary font-label text-label-sm transition-colors duration-state-change shrink-0"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                person
              </span>
              <span className="hidden sm:inline">Sign In</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
