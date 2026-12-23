import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { ConfigProvider, theme as antdTheme } from 'antd';

const ThemeContext = createContext({
  isDark: true,
  toggleTheme: () => {},
});

export function ThemeProvider({ children }) {
  const [isDark, setIsDark] = useState(() => {
    try {
      return localStorage.getItem('agrofind-theme') !== 'light';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('agrofind-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  const toggleTheme = () => setIsDark((prev) => !prev);

  const antdConfig = useMemo(
    () => ({
      algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
      token: {
        colorPrimary: isDark ? '#10B981' : '#059669',
        colorSuccess: '#10B981',
        colorWarning: '#F59E0B',
        colorError: '#EF4444',
        colorInfo: '#A855F7',
        colorBgBase: isDark ? '#0B110E' : '#F8FAFC',
        colorBgContainer: isDark ? '#16201B' : '#FFFFFF',
        colorBgElevated: isDark ? '#1D2A23' : '#FFFFFF',
        colorBorder: isDark ? '#2B322D' : '#E2E8F0',
        colorText: isDark ? '#F4FFF6' : '#0F172A',
        colorTextSecondary: isDark ? '#A5ADA7' : '#475569',
        borderRadius: 12,
        fontFamily: '"Commissioner", sans-serif',
      },
    }),
    [isDark]
  );

  return (
    <ThemeContext.Provider value={{ isDark, toggleTheme }}>
      <ConfigProvider theme={antdConfig}>{children}</ConfigProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
