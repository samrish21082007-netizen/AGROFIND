import React, { createContext, useContext, useState } from 'react';

const STORAGE_KEY = 'agrofind-active-scan';

const ScanContext = createContext({
  activeScan: null,
  setActiveScan: () => {},
});

export function ScanProvider({ children }) {
  const [activeScan, setActiveScanState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const setActiveScan = (scan) => {
    setActiveScanState(scan);
    try {
      if (scan) {
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(scan));
      } else {
        sessionStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  };

  return (
    <ScanContext.Provider value={{ activeScan, setActiveScan }}>
      {children}
    </ScanContext.Provider>
  );
}

export function useScan() {
  return useContext(ScanContext);
}
