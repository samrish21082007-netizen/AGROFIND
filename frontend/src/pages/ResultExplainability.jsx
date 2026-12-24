import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { App as AntdApp } from 'antd';
import { resolveAssetUrl, sendChatMessage, submitSpeciesReport } from '../api.js';
import { useScan } from '../context/ScanContext.jsx';

const PREVIEW_OUTCOMES = {
  unknown: {
    scan_code: 'SCAN-2026-1223-09',
    status: 'Unknown Candidate',
    predicted_species: 'Raorchestes sp. nov.',
    scientific_name: 'Raorchestes sp. nov.',
    origin: 'Origin: Endemic Candidate • Western Ghats (Nilgiris)',
    taxonomy: 'Amphibia • Rhacophoridae',
    habitat: 'Upper Shola Edge (2,040m)',
    confidence: 0.38,
    plausibility_score: 0.91,
    explanation:
      'Acoustic call harmonics and dorsal tubercle patterns diverge significantly from all 64 cataloged Raorchestes species in the Nilgiri Biosphere. However, microhabitat humidity, elevation (2,040m), and nocturnal activity match expected amphibian ecology for this ridge.',
    closest_known_match: 'Raorchestes signatus',
    closest_known_score: 0.61,
    cluster_id: 3,
    latitude: 11.4102,
    longitude: 76.695,
    elevation_m: 2040,
    media_url: '/images/raorchestes_frog.png',
    spectrogram_url: null,
    created_at: '2026-12-23 06:42 IST',
    modality: 'Image',
    filename: 'nocturnal_call_ooty.wav',
    noise_check_label: 'Biological Signal',
    snr_db: 18,
    duration_sec: 14,
    sample_rate: 48000,
    peak_freq_hz: 4200,
  },
  ambiguous: {
    scan_code: 'SCAN-2026-1220-03',
    status: 'Ambiguous',
    predicted_species: 'Raorchestes tinniens (Uncertain)',
    scientific_name: 'Raorchestes tinniens',
    origin: 'Origin: Native Endemic • Nilgiri Hills',
    taxonomy: 'Amphibia • Rhacophoridae',
    habitat: 'Montane Wet Forest (1,900m)',
    confidence: 0.62,
    plausibility_score: 0.84,
    explanation:
      'Low-light motion blur obscures the tympanum and toe webbing required to separate R. tinniens from juvenile R. signatus. Capturing a secondary dorsal angle or 5-second call sample will resolve the ambiguity.',
    closest_known_match: 'Raorchestes tinniens',
    closest_known_score: 0.62,
    cluster_id: null,
    latitude: 11.4565,
    longitude: 76.612,
    elevation_m: 1900,
    media_url: '/images/raorchestes_frog.png',
    spectrogram_url: null,
    created_at: '2026-12-20 11:45 IST',
    modality: 'Image',
  },
  known: {
    scan_code: 'SCAN-2026-1221-08',
    status: 'Known',
    predicted_species: 'Nilgiritragus hylocrius',
    scientific_name: 'Nilgiritragus hylocrius',
    origin: 'Origin: Native Endemic • Western Ghats',
    taxonomy: 'Mammalia • Bovidae',
    habitat: 'Montane Grasslands (2,100m)',
    confidence: 0.96,
    plausibility_score: 0.98,
    explanation:
      'Horn curvature, saddle-patch pelage, and rocky cliff habitat align with verified Nilgiri Tahr reference specimens. Sighting elevation and GPS coordinates match known Mukurthi herd corridors.',
    closest_known_match: 'Nilgiritragus hylocrius',
    closest_known_score: 0.96,
    cluster_id: null,
    latitude: 11.275,
    longitude: 76.512,
    elevation_m: 2100,
    media_url: '/images/nilgiri_tahr.png',
    spectrogram_url: null,
    created_at: '2026-12-21 09:30 IST',
    modality: 'Image',
  },
};

const WAVEFORM_BARS = [
  { h: 'h-[22%]', c: 'bg-primary/40' },
  { h: 'h-[38%]', c: 'bg-primary/60' },
  { h: 'h-[65%]', c: 'bg-primary' },
  { h: 'h-[88%]', c: 'bg-primary' },
  { h: 'h-[54%]', c: 'bg-primary/80' },
  { h: 'h-[30%]', c: 'bg-primary/50' },
  { h: 'h-[46%]', c: 'bg-primary/70' },
  { h: 'h-[92%]', c: 'bg-mystery' },
  { h: 'h-[78%]', c: 'bg-mystery/80' },
  { h: 'h-[40%]', c: 'bg-primary/60' },
  { h: 'h-[68%]', c: 'bg-primary' },
  { h: 'h-[82%]', c: 'bg-primary' },
  { h: 'h-[52%]', c: 'bg-primary/70' },
  { h: 'h-[28%]', c: 'bg-primary/40' },
  { h: 'h-[60%]', c: 'bg-primary/80' },
  { h: 'h-[74%]', c: 'bg-primary' },
  { h: 'h-[35%]', c: 'bg-primary/50' },
  { h: 'h-[20%]', c: 'bg-primary/40' },
];

function getOutcomeKey(status) {
  if (!status) return 'unknown';
  const s = status.toLowerCase();
  if (s.includes('known') && !s.includes('unknown')) return 'known';
  if (s.includes('ambiguous') || s.includes('noise')) return 'ambiguous';
  return 'unknown';
}

export default function ResultExplainability() {
  const { activeScan } = useScan();
  const { message } = AntdApp.useApp();

  const [previewKey, setPreviewKey] = useState(null);
  const current = useMemo(() => {
    if (previewKey) return PREVIEW_OUTCOMES[previewKey];
    return activeScan || PREVIEW_OUTCOMES.unknown;
  }, [activeScan, previewKey]);

  const outcomeKey = getOutcomeKey(current.status);
  const [mediaView, setMediaView] = useState(
    current.modality === 'Audio' || current.spectrogram_url ? 'audio' : 'image'
  );

  useEffect(() => {
    if (!previewKey) {
      setMediaView(current.modality === 'Audio' || current.spectrogram_url ? 'audio' : 'image');
    }
  }, [current.scan_code, current.modality, current.spectrogram_url, previewKey]);

  // Audio playback
  const audioRef = useRef(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // Report submission
  const [reporting, setReporting] = useState(false);
  const [reportCode, setReportCode] = useState(null);

  useEffect(() => {
    setReportCode(null);
  }, [current.scan_code]);

  // AgroBot Drawer
  const [botOpen, setBotOpen] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [sendingChat, setSendingChat] = useState(false);
  const [chatMessages, setChatMessages] = useState([]);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const confPct = Math.round((current.confidence ?? 0) * 100);
    const plausPct = Math.round((current.plausibility_score ?? 0) * 100);
    const clusterPart = current.cluster_id ? ` Ask me about Cluster #${current.cluster_id}` : ' Ask me about this specimen';
    setChatMessages([
      {
        role: 'assistant',
        text: `This specimen has a ${confPct}% match to known species, with ${plausPct}% ecological plausibility.${clusterPart} or its diagnostic traits.`,
      },
    ]);
  }, [current.scan_code, current.confidence, current.plausibility_score, current.cluster_id]);

  useEffect(() => {
    if (botOpen && messagesEndRef.current) {
      messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chatMessages, botOpen]);

  const badgeStyle =
    outcomeKey === 'known'
      ? {
          wrap: 'bg-success-container text-on-success-container border-success/30',
          icon: 'verified',
          label: 'Known Species',
          bar: 'bg-primary',
          confText: 'text-primary',
        }
      : outcomeKey === 'ambiguous'
      ? {
          wrap: 'bg-warning-container text-on-warning-container border-warning/30',
          icon: 'help',
          label: current.noise_check_label === 'Environmental Noise' ? 'Environmental Noise' : 'Ambiguous / Low Confidence',
          bar: 'bg-warning',
          confText: 'text-on-warning-container',
        }
      : {
          wrap: 'bg-mystery-container text-on-mystery-container border-mystery/40',
          icon: 'spark',
          label: 'Unknown Species Candidate',
          bar: 'bg-mystery',
          confText: 'text-on-mystery-container',
        };

  const confPct = Math.round((current.confidence ?? 0) * 100);
  const plausPct = Math.round((current.plausibility_score ?? 0) * 100);
  const closestPct = Math.round((current.closest_known_score ?? current.confidence ?? 0) * 100);
  const mediaSrc =
    current.modality === 'Audio' && !current.spectrogram_url
      ? resolveAssetUrl(current.media_url) || '/images/raorchestes_frog.png'
      : current.modality === 'Audio'
      ? '/images/raorchestes_frog.png'
      : resolveAssetUrl(current.media_url) || '/images/raorchestes_frog.png';

  const audioSrc = current.modality === 'Audio' && current.media_url?.startsWith('/static/audio/')
    ? resolveAssetUrl(current.media_url)
    : null;
  const specSrc = current.spectrogram_url ? resolveAssetUrl(current.spectrogram_url) : null;

  const toggleAudioPlay = () => {
    if (audioRef.current) {
      if (isPlaying) {
        audioRef.current.pause();
        setIsPlaying(false);
      } else {
        audioRef.current.play().then(() => setIsPlaying(true)).catch(() => setIsPlaying(false));
      }
    } else {
      setIsPlaying((p) => !p);
    }
  };

  const handleReport = async () => {
    setReporting(true);
    try {
      const saved = await submitSpeciesReport({
        scanId: current.id ?? null,
        clusterId: current.cluster_id ?? null,
        title: current.cluster_id
          ? `Cluster #${current.cluster_id} ${current.predicted_species}`
          : `${current.predicted_species} Sighting`,
        summary: current.explanation || 'Submitted via Result & Explainability screen.',
      });
      setReportCode(saved.report_code);
      message.success(`Reported to Biodiversity Board (${saved.report_code})`);
    } catch (err) {
      message.error(err.message || 'Could not submit report.');
    } finally {
      setReporting(false);
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    const q = chatInput.trim();
    if (!q || sendingChat) return;

    const updatedHistory = [...chatMessages, { role: 'user', text: q }];
    setChatMessages(updatedHistory);
    setChatInput('');
    setSendingChat(true);

    try {
      const res = await sendChatMessage({
        question: q,
        sighting: current,
        history: chatMessages,
      });
      setChatMessages((prev) => [...prev, { role: 'assistant', text: res.reply }]);
    } catch (err) {
      setChatMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err.message || 'Gemini API is unavailable. Add GEMINI_API_KEY in backend/.env and restart the backend.',
        },
      ]);
    } finally {
      setSendingChat(false);
    }
  };

  const latLonText =
    current.latitude != null && current.longitude != null
      ? `${Math.abs(current.latitude).toFixed(4)}° ${current.latitude >= 0 ? 'N' : 'S'}, ${Math.abs(
          current.longitude
        ).toFixed(4)}° ${current.longitude >= 0 ? 'E' : 'W'}${
          current.elevation_m ? ` • ${current.elevation_m.toLocaleString()}m` : ''
        }`
      : 'Manual Region Only';

  return (
    <>
      <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md sm:px-page-margin py-gutter-lg flex flex-col gap-gutter-lg pb-24">
        {/* Contextual Header & Confidence State Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-container border border-outline-variant text-on-surface-variant hover:text-on-surface hover:border-primary font-label text-label-sm transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                arrow_back
              </span>
              <span>New Scan</span>
            </Link>
            <h1 className="font-headline text-headline-md text-on-surface">
              Analysis &amp; Explainability
            </h1>
          </div>

          {/* Classification State Preview Switcher */}
          <div
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-low border border-outline-variant self-start sm:self-auto"
            role="group"
            aria-label="Classification outcome preview"
          >
            {[
              { key: 'unknown', label: 'Unknown Candidate', activeCls: 'bg-mystery-container text-on-mystery-container' },
              { key: 'ambiguous', label: 'Ambiguous', activeCls: 'bg-warning-container text-on-warning-container' },
              { key: 'known', label: 'Known', activeCls: 'bg-success-container text-on-success-container' },
            ].map((item) => {
              const active = outcomeKey === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setPreviewKey(item.key)}
                  className={`px-3 py-1 rounded-md font-label text-label-sm transition-colors duration-state-change ${
                    active ? item.activeCls : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Split View: Media vs. Explainability Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
          {/* Left Column: Uploaded Media (Image or Audio Spectrogram) */}
          <section
            aria-label="Uploaded specimen media"
            className="lg:col-span-6 rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-md"
          >
            <div className="flex items-center justify-between gap-gutter-sm">
              <span className="font-mono text-mono-sm text-on-surface-variant">
                ID: {current.scan_code || 'SCAN-2026-1223-09'}
              </span>
              <div className="inline-flex items-center gap-1 p-1 rounded-md bg-surface-container-low border border-outline-variant">
                <button
                  type="button"
                  onClick={() => setMediaView('image')}
                  className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                    mediaView === 'image'
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Image
                </button>
                <button
                  type="button"
                  onClick={() => setMediaView('audio')}
                  className={`px-2.5 py-1 rounded-sm font-label text-label-sm ${
                    mediaView === 'audio'
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  Spectrogram
                </button>
              </div>
            </div>

            {/* Image Media Panel */}
            {mediaView === 'image' ? (
              <div className="relative rounded-lg overflow-hidden bg-surface-container-low border border-outline-variant">
                <img
                  src={mediaSrc}
                  alt={current.predicted_species || 'Captured specimen'}
                  className="w-full h-72 sm:h-96 object-cover"
                />
                <div className="p-gutter-md bg-surface-container-low/95 border-t border-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {latLonText}
                  </span>
                  <span className="font-mono text-mono-sm text-primary tabular-nums">
                    {current.raw_cosine_similarity != null
                      ? `Cosine Similarity: ${Number(current.raw_cosine_similarity).toFixed(2)}`
                      : 'Dorsal Feature Focus: 94%'}
                  </span>
                </div>
              </div>
            ) : (
              /* Audio Spectrogram Panel */
              <div className="rounded-lg bg-surface-container-low border border-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
                {audioSrc && (
                  <audio
                    ref={audioRef}
                    src={audioSrc}
                    onEnded={() => setIsPlaying(false)}
                    className="hidden"
                  />
                )}
                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={toggleAudioPlay}
                      className="w-10 h-10 rounded-full bg-primary text-on-primary flex items-center justify-center hover:bg-forest-deep hover:text-on-surface transition-colors duration-state-change shrink-0"
                      aria-label="Play acoustic call"
                    >
                      <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                        {isPlaying ? 'pause' : 'play_arrow'}
                      </span>
                    </button>
                    <div className="flex flex-col">
                      <span className="font-body text-title-md text-on-surface">
                        {current.filename || 'nocturnal_call_ooty.wav'}
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                        {current.duration_sec ? `${Number(current.duration_sec).toFixed(1)}s` : '00:14'} •{' '}
                        {current.sample_rate ? `${Math.round(current.sample_rate / 1000)} kHz` : '48 kHz'} •{' '}
                        {current.peak_freq_hz ? `${Math.round(current.peak_freq_hz)} Hz peak` : '2.4–5.8 kHz peak'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {current.noise_check_label && (
                      <span
                        className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                          current.noise_check_label === 'Biological Signal'
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-warning-container text-on-warning-container'
                        }`}
                      >
                        {current.noise_check_label}
                      </span>
                    )}
                    <span className="font-mono text-mono-sm text-primary tabular-nums">
                      SNR +{current.snr_db != null ? Number(current.snr_db).toFixed(1) : '18'} dB
                    </span>
                  </div>
                </div>

                {specSrc ? (
                  <div className="w-full rounded-md overflow-hidden bg-surface border border-outline-variant">
                    <img
                      src={specSrc}
                      alt="Generated Mel-spectrogram"
                      className="w-full h-auto object-contain"
                    />
                  </div>
                ) : (
                  <div
                    className="h-56 w-full rounded-md bg-surface border border-outline-variant p-gutter-md flex items-end justify-between gap-1.5"
                    aria-label="Audio frequency spectrogram waveform"
                  >
                    {WAVEFORM_BARS.map((bar, i) => (
                      <div key={i} className={`w-full ${bar.h} ${bar.c} rounded-sm`} />
                    ))}
                  </div>
                )}

                {current.signal_rms != null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    <span>RMS Energy: {Number(current.signal_rms).toFixed(4)}</span>
                    <span>
                      Bio-Band Ratio (500–8000 Hz):{' '}
                      {current.bandpass_ratio != null ? `${(current.bandpass_ratio * 100).toFixed(1)}%` : '—'}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Top CLIP Matches when available */}
            {Array.isArray(current.top_matches) && current.top_matches.length > 0 && (
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-2">
                <span className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                  Top CLIP Cosine Matches
                </span>
                <div className="flex flex-col gap-1.5">
                  {current.top_matches.map((m) => (
                    <div key={m.scientific_name} className="flex items-center justify-between text-body-md">
                      <span className="text-on-surface">
                        {m.common_name}{' '}
                        <span className="text-on-surface-variant italic text-label-sm">
                          ({m.scientific_name})
                        </span>
                      </span>
                      <span className="font-mono text-mono-sm text-primary tabular-nums">
                        {Number(m.cosine_similarity).toFixed(3)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>

          {/* Right Column: Details & Explainability Card */}
          <section
            aria-label="Species classification details"
            className="lg:col-span-6 rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg"
          >
            {/* Status Badge */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
              <span
                role="status"
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border font-label text-label-sm ${badgeStyle.wrap}`}
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  {badgeStyle.icon}
                </span>
                <span>{badgeStyle.label}</span>
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {current.created_at
                  ? current.created_at.replace('T', ' ').slice(0, 16)
                  : '2026-12-23 06:42 IST'}
              </span>
            </div>

            {/* Species Identity */}
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-lg text-on-surface">
                {current.predicted_species}
              </h2>
              <p className="font-body text-body-md text-primary">{current.origin}</p>
            </div>

            {/* Taxonomy & Habitat Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Taxonomy</span>
                <span className="font-body text-title-md text-on-surface">{current.taxonomy}</span>
              </div>
              <div className="rounded-md bg-surface-container-low border border-outline-variant p-gutter-md flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface-variant">Habitat</span>
                <span className="font-body text-title-md text-on-surface">{current.habitat}</span>
              </div>
            </div>

            {/* Confidence & Ecological Plausibility */}
            <div className="flex flex-col gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-lg text-on-surface">Model Confidence</span>
                  <span className={`font-mono text-mono-md tabular-nums ${badgeStyle.confText}`}>
                    {confPct}%
                  </span>
                </div>
                <div className="w-full h-2.5 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-surface-enter ${badgeStyle.bar}`}
                    style={{ width: `${Math.min(100, Math.max(0, confPct))}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-md bg-surface-container-low border border-outline-variant px-gutter-md py-3">
                <div className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-[20px] text-primary" aria-hidden="true">
                    forest
                  </span>
                  <span className="font-label text-label-lg text-on-surface">
                    Ecological Plausibility Score
                  </span>
                </div>
                <span className="font-mono text-title-md text-primary tabular-nums">{plausPct}%</span>
              </div>
            </div>

            {/* 2-Sentence Explanation */}
            <div className="flex flex-col gap-gutter-xs">
              <h3 className="font-label text-label-sm text-on-surface-variant uppercase tracking-wider">
                AI Explainability
              </h3>
              <p className="font-body text-body-md text-on-surface text-pretty">{current.explanation}</p>
            </div>

            {/* Audio Classification Disclaimer (only for audio/spectrogram scans) */}
            {current.spectrogram_url && (
              <div
                role="note"
                className="rounded-md bg-warning/10 border border-warning/35 px-gutter-md py-3 flex items-start gap-gutter-sm"
              >
                <span
                  className="material-symbols-outlined text-[18px] text-warning shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  info
                </span>
                <p className="font-body text-label-sm leading-relaxed text-on-warning-container text-pretty">
                  {current.disclaimer ||
                    'Note: Audio classification analyzes Mel-spectrogram patterns and acoustic metrics (peak frequency, SNR, bio-band ratio) to estimate the likely taxonomic group (bird, amphibian, insect, etc.) rather than confirming an exact species.'}
                </p>
              </div>
            )}

            {/* Clickable AgroBot Prompt Banner */}
            <button
              type="button"
              onClick={() => setBotOpen(true)}
              className="group w-full text-left rounded-lg bg-primary/10 hover:bg-primary/15 border border-primary/30 hover:border-primary/60 px-gutter-md py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-gutter-md transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span
                  className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5"
                  aria-hidden="true"
                >
                  auto_awesome
                </span>
                <p className="font-body text-label-sm leading-relaxed text-on-surface-variant group-hover:text-on-surface transition-colors text-pretty m-0">
                  Need more details? This card shows only the essentials to keep it uncluttered. Tap AgroBot in the corner to know about diet, behavior, conservation status, and more about this species.
                </p>
              </div>
              <span className="inline-flex items-center self-end sm:self-center font-label text-label-sm font-semibold text-primary whitespace-nowrap shrink-0 transition-transform duration-state-change group-hover:translate-x-0.5">
                Ask →
              </span>
            </button>

            {/* Unknown Candidate Extra Section */}
            {outcomeKey === 'unknown' && (
              <div className="rounded-lg bg-mystery-container/35 border border-mystery/40 p-gutter-md flex flex-col gap-gutter-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-mystery-container/80">
                      Closest Known Match
                    </span>
                    <span className="font-body text-title-md text-on-surface">
                      {current.closest_known_match || 'Raorchestes signatus'} ({closestPct}%)
                    </span>
                  </div>
                  <div className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-mystery-container/80">
                      Cluster ID
                    </span>
                    <Link
                      to="/clusters"
                      className="inline-flex items-center gap-1.5 font-mono text-title-md text-on-mystery-container hover:underline"
                    >
                      <span>{current.cluster_id ? `Cluster #${current.cluster_id}` : 'Pending Cluster'}</span>
                      <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                        open_in_new
                      </span>
                    </Link>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={reporting || Boolean(reportCode)}
                  onClick={handleReport}
                  className={`w-full inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-md font-label text-label-lg transition-colors duration-state-change ${
                    reportCode
                      ? 'bg-success-container text-on-success-container cursor-default'
                      : 'bg-primary text-on-primary hover:bg-forest-deep hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {reportCode ? 'check_circle' : 'flag'}
                  </span>
                  <span>
                    {reportCode
                      ? `Reported to Biodiversity Board (${reportCode})`
                      : reporting
                      ? 'Submitting Report...'
                      : 'Report New Species'}
                  </span>
                </button>
              </div>
            )}
          </section>
        </div>
      </main>

      {/* Floating AgroBot Mascot Launcher */}
      {!botOpen && (
        <button
          id="agrobot-fab"
          type="button"
          onClick={() => setBotOpen(true)}
          style={{ boxShadow: '0 0 24px rgba(34, 197, 94, 0.3)' }}
          className="fixed bottom-6 right-6 z-40 w-14 h-14 rounded-full bg-transparent flex items-center justify-center hover:-translate-y-1 transition-transform duration-surface-enter focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="Open AgroFind AI Assistant"
        >
          <img
            src="/images/agrobot_avatar.png"
            alt="AgroFind AI Assistant"
            className="w-14 h-14 rounded-full object-cover border-2 border-primary/50"
          />
          <span className="absolute top-0.5 right-0.5 flex h-3 w-3" aria-hidden="true">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
            <span className="relative inline-flex rounded-full h-3 w-3 bg-primary border border-surface" />
          </span>
        </button>
      )}

      {/* Expandable AgroBot Chat Drawer */}
      {botOpen && (
        <aside
          id="agrobot-drawer"
          aria-label="AgroFind AI Assistant Chat Drawer"
          className="fixed bottom-6 right-6 z-50 w-[calc(100vw-2rem)] sm:w-96 rounded-xl bg-surface-container-high/95 backdrop-blur-md border border-outline-variant shadow-2xl flex flex-col overflow-hidden"
        >
          <div className="px-gutter-md py-3.5 bg-surface-container border-b border-outline-variant flex items-center justify-between">
            <div className="flex items-center gap-gutter-sm">
              <img
                src="/images/agrobot_avatar.png"
                alt="AgroFind AI Assistant"
                className="w-8 h-8 object-contain shrink-0 rounded-full"
              />
              <span className="font-headline text-title-md text-on-surface">
                AgroFind AI Assistant
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBotOpen(false)}
              aria-label="Close AgroFind AI Assistant"
              className="w-8 h-8 rounded-full hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                close
              </span>
            </button>
          </div>

          <div
            id="agrobot-messages"
            className="p-gutter-md h-64 overflow-y-auto flex flex-col gap-gutter-md"
          >
            {chatMessages.map((msg, i) => (
              <div
                key={i}
                className={
                  msg.role === 'user'
                    ? 'self-end max-w-[85%] rounded-lg bg-primary-container text-on-primary-container p-3'
                    : 'self-start max-w-[85%] rounded-lg bg-surface-container border border-outline-variant p-3'
                }
              >
                <p className="font-body text-body-md text-on-surface">{msg.text}</p>
              </div>
            ))}
            {sendingChat && (
              <div className="self-start max-w-[85%] rounded-lg bg-surface-container border border-outline-variant p-3">
                <p className="font-mono text-mono-sm text-primary">Thinking with Gemini 2.5 Flash...</p>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          <form
            onSubmit={handleSendChat}
            className="p-gutter-sm border-t border-outline-variant bg-surface-container flex items-center gap-gutter-sm"
          >
            <input
              id="agrobot-input"
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about this result..."
              className="flex-1 rounded-md bg-surface-container-low border border-outline-variant px-3 py-2 font-body text-body-md text-on-surface placeholder:text-on-surface-variant focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={sendingChat}
              className="w-9 h-9 rounded-md bg-primary text-on-primary flex items-center justify-center hover:bg-forest-deep hover:text-on-surface transition-colors duration-state-change disabled:opacity-60"
              aria-label="Send message"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                send
              </span>
            </button>
          </form>
        </aside>
      )}
    </>
  );
}
