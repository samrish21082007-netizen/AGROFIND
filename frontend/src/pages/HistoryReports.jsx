import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { App as AntdApp, Spin } from 'antd';
import { fetchHistory, resolveAssetUrl } from '../api.js';
import { useScan } from '../context/ScanContext.jsx';

const REPORT_BADGE_MAP = {
  mystery: 'bg-mystery-container text-on-mystery-container',
  success: 'bg-success-container text-on-success-container',
  warning: 'bg-warning-container text-on-warning-container',
};

function getStatusChip(status) {
  const s = (status || '').toLowerCase();
  if (s.includes('unknown')) {
    return {
      cls: 'bg-mystery-container text-on-mystery-container border-mystery/40',
      label: 'Unknown Species Candidate',
    };
  }
  if (s.includes('known')) {
    return {
      cls: 'bg-success-container text-on-success-container border-success/30',
      label: 'Known Species',
    };
  }
  return {
    cls: 'bg-warning-container text-on-warning-container border-warning/30',
    label: status === 'Environmental Noise' ? 'Environmental Noise' : 'Ambiguous / Low Confidence',
  };
}

export default function HistoryReports() {
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const { setActiveScan } = useScan();

  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [scans, setScans] = useState([]);
  const [reports, setReports] = useState([]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const res = await fetchHistory();
        if (!mounted) return;
        setScans(res.scans || []);
        setReports(res.reports || []);
      } catch (err) {
        message.error(err.message || 'Could not load scan history from backend.');
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const filteredScans = scans.filter((row) => {
    if (filter === 'all') return true;
    if (filter === 'Unknown') return row.is_unknown === 1 || (row.status || '').toLowerCase().includes('unknown');
    return (row.modality || '').toLowerCase() === filter.toLowerCase();
  });

  const handleRowClick = (scan) => {
    setActiveScan(scan);
    navigate('/result');
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md sm:px-page-margin py-gutter-lg flex flex-col gap-section">
      {/* Past Scanned Species Section */}
      <section aria-labelledby="history-heading" className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h1 id="history-heading" className="font-headline text-headline-lg text-on-surface">
              Scan History
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Complete log of field captures, acoustic spectrograms, and AI confidence classifications.
            </p>
          </div>

          {/* Filter Controls */}
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container border border-outline-variant">
              {['all', 'Image', 'Audio', 'Unknown'].map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setFilter(f)}
                  className={`px-3 py-1 rounded-md font-label text-label-sm transition-colors duration-state-change ${
                    filter === f
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  {f === 'all' ? 'All' : f}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* History Table */}
        <div className="w-full overflow-x-auto">
          <div className="w-full rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant overflow-hidden">
            {loading ? (
              <div className="py-16 flex justify-center">
                <Spin />
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-high border-b border-outline-variant">
                  <tr>
                    <th scope="col" className="px-gutter-md py-3.5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Specimen
                    </th>
                    <th scope="col" className="px-gutter-md py-3.5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Date
                    </th>
                    <th scope="col" className="px-gutter-md py-3.5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Location
                    </th>
                    <th scope="col" className="px-gutter-md py-3.5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Modality
                    </th>
                    <th scope="col" className="px-gutter-md py-3.5 font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {filteredScans.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-gutter-md py-10 text-center text-on-surface-variant font-body text-body-md">
                        No scans match the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredScans.map((row) => {
                      const chip = getStatusChip(row.status);
                      const confPct = Math.round((row.confidence ?? 0) * 100);
                      const dateStr = (row.created_at || '').slice(0, 10) || '2026-12-23';
                      const thumbSrc =
                        row.modality === 'Audio' && !row.media_url?.match(/\.(png|jpg|jpeg|webp)$/i)
                          ? '/images/malabar_whistling_thrush.png'
                          : resolveAssetUrl(row.media_url) || '/images/raorchestes_frog.png';

                      return (
                        <tr
                          key={row.id}
                          onClick={() => handleRowClick(row)}
                          className="cursor-pointer hover:bg-surface-container-high/50 transition-colors duration-state-change"
                        >
                          <td className="px-gutter-md py-3.5">
                            <div className="flex items-center gap-gutter-md group">
                              <img
                                src={thumbSrc}
                                alt={row.predicted_species}
                                className="w-11 h-11 rounded-md object-cover border border-outline-variant shrink-0"
                              />
                              <div className="flex flex-col">
                                <span className="font-body text-title-md text-on-surface group-hover:text-primary transition-colors">
                                  {row.predicted_species}
                                </span>
                                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                  {row.cluster_id ? `Cluster #${row.cluster_id} • ` : ''}
                                  {confPct}% conf
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="px-gutter-md py-3.5 font-mono text-mono-sm text-on-surface-variant tabular-nums">
                            {dateStr}
                          </td>
                          <td className="px-gutter-md py-3.5 font-body text-body-md text-on-surface-variant">
                            {row.location_name || 'Nilgiri Biosphere'}
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface">
                              <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                                {row.modality === 'Audio' ? 'graphic_eq' : 'image'}
                              </span>
                              <span>{row.modality}</span>
                            </span>
                          </td>
                          <td className="px-gutter-md py-3.5">
                            <span
                              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border font-label text-label-sm ${chip.cls}`}
                            >
                              {chip.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </section>

      {/* Dedicated New Species Found Reports Section */}
      <section aria-labelledby="reports-heading" className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs border-b border-outline-variant pb-gutter-md">
          <h2 id="reports-heading" className="font-headline text-headline-md text-on-surface">
            Submitted “New Species Found” Reports
          </h2>
          <p className="font-body text-body-md text-on-surface-variant">
            Live verification updates from the Nilgiri Biodiversity &amp; Taxonomic Review Board.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg items-stretch">
          {reports.map((rep) => (
            <article
              key={rep.id}
              className="h-full rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-lg flex flex-col justify-between gap-gutter-md"
            >
              <div className="flex flex-col gap-gutter-sm">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {rep.report_code}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                      REPORT_BADGE_MAP[rep.status_tone] || REPORT_BADGE_MAP.mystery
                    }`}
                  >
                    {rep.status}
                  </span>
                </div>
                <h3 className="font-headline text-title-lg text-on-surface">{rep.title}</h3>
                <p className="font-body text-body-md text-on-surface-variant">{rep.summary}</p>
              </div>
              <div className="pt-gutter-sm border-t border-outline-variant flex items-center justify-between font-mono text-mono-sm text-primary">
                <span>{rep.assigned_to}</span>
                <span>{rep.updated_at}</span>
              </div>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
