import React from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { App as AntdApp } from 'antd';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { ScanProvider } from './context/ScanContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import Navbar from './components/Navbar.jsx';
import HomeScan from './pages/HomeScan.jsx';
import ResultExplainability from './pages/ResultExplainability.jsx';
import UnknownClustersMap from './pages/UnknownClustersMap.jsx';
import HistoryReports from './pages/HistoryReports.jsx';
import Login from './pages/Login.jsx';

export default function App() {
  return (
    <ThemeProvider>
      <AntdApp>
        <AuthProvider>
          <ScanProvider>
            <BrowserRouter>
              <div className="min-h-screen flex flex-col bg-surface text-on-surface">
                <Navbar />
                <Routes>
                  <Route path="/" element={<HomeScan />} />
                  <Route path="/result" element={<ResultExplainability />} />
                  <Route path="/clusters" element={<UnknownClustersMap />} />
                  <Route path="/history" element={<HistoryReports />} />
                  <Route path="/login" element={<Login />} />
                </Routes>
                <footer className="mt-auto border-t border-outline-variant bg-surface-container-low/70 backdrop-blur-md">
                  <div className="max-w-7xl mx-auto px-gutter-md sm:px-page-margin py-4 text-center">
                    <p className="font-body text-label-sm text-on-surface-variant">
                      This website was built by{' '}
                      <span className="font-medium text-primary">Team AgroTech</span> for{' '}
                      <span className="font-medium text-on-surface">OotyHack 2026</span>
                    </p>
                  </div>
                </footer>
              </div>
            </BrowserRouter>
          </ScanProvider>
        </AuthProvider>
      </AntdApp>
    </ThemeProvider>
  );
}
