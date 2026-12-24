import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { App as AntdApp, Modal, Spin } from 'antd';
import { predictAudio, predictImage } from '../api.js';
import { useScan } from '../context/ScanContext.jsx';

const MODALITY_META = {
  camera: {
    icon: 'photo_camera',
    label: 'Camera',
    title: 'Capture live specimen or drop image',
    sub: 'Uses device camera with real-time framing & EXIF GPS',
    accept: 'image/*',
  },
  image: {
    icon: 'image',
    label: 'Image',
    title: 'Drop specimen photograph (.JPG, .PNG)',
    sub: 'High-resolution dorsal, leaf, or plumage shots recommended',
    accept: 'image/*',
  },
  video: {
    icon: 'videocam',
    label: 'Video',
    title: 'Drop field video clip (.MP4, .MOV)',
    sub: 'Extracts keyframes for behavioral & gait classification',
    accept: 'video/*',
  },
  audio: {
    icon: 'graphic_eq',
    label: 'Audio',
    title: 'Drop acoustic recording (.WAV, .MP3)',
    sub: 'Generates spectrogram harmonics for bird & amphibian calls',
    accept: 'audio/*,.wav,.mp3,.ogg,.flac,.m4a',
  },
};

const DISCOVERIES = [
  {
    name: 'Nilgiri Tahr',
    subtitle: 'Montane Grasslands • 2,100m',
    desc: 'Endemic mountain ungulate adapted to steep rocky cliffs across Mukurthi National Park.',
    image: '/images/nilgiri_tahr.png',
    alt: 'Nilgiri Tahr on highland grass',
  },
  {
    name: 'Malabar Whistling Thrush',
    subtitle: 'Shola Stream Canopy • 1,850m',
    desc: 'Known for complex flute-like dawn vocalizations echoing along shaded mountain streams.',
    image: '/images/malabar_whistling_thrush.png',
    alt: 'Malabar Whistling Thrush perched on mossy branch',
  },
  {
    name: 'Nilgiri Langur',
    subtitle: 'Evergreen Shola Forest • 1,600m',
    desc: 'Folivorous primate distinguished by glossy black fur and a golden-ochre crown.',
    image: '/images/nilgiri_langur.png',
    alt: 'Nilgiri Langur in forest canopy',
  },
  {
    name: 'Shola Terrestrial Orchid',
    subtitle: 'Mossy Forest Floor • 1,920m',
    desc: 'Seasonal understory bloomer reliant on undisturbed mycorrhizal soil networks.',
    image: '/images/shola_orchid.png',
    alt: 'Wild terrestrial orchid on mossy forest floor',
  },
];

const SCAN_STATUS_STEPS = [
  'Uploading media & coordinates...',
  'Waking up AI inference engine...',
  'Analyzing visual & acoustic signals...',
  'Checking Western Ghats ecological plausibility...',
  'Almost there — preparing your field report...',
];

function formatCoord(lat, lon) {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lonDir = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
}

function extractVideoFrame(videoFile) {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const url = URL.createObjectURL(videoFile);
    video.src = url;

    video.onloadeddata = () => {
      video.currentTime = Math.min(1, video.duration / 2 || 0);
    };
    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth || 640;
        canvas.height = video.videoHeight || 480;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob) {
              reject(new Error('Could not capture keyframe from video.'));
              return;
            }
            const frameName = videoFile.name.replace(/\.[^/.]+$/, '') + '_frame.jpg';
            resolve(new File([blob], frameName, { type: 'image/jpeg' }));
          },
          'image/jpeg',
          0.92
        );
      } catch (err) {
        URL.revokeObjectURL(url);
        reject(err);
      }
    };
    video.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load video file for frame extraction.'));
    };
  });
}

export default function HomeScan() {
  const navigate = useNavigate();
  const { message } = AntdApp.useApp();
  const { setActiveScan } = useScan();

  const [modality, setModality] = useState('camera');
  const [selectedFile, setSelectedFile] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [scanStepIndex, setScanStepIndex] = useState(0);
  const [statusVisible, setStatusVisible] = useState(true);

  const [locationEnabled, setLocationEnabled] = useState(true);
  const [coords, setCoords] = useState({ lat: 11.4102, lon: 76.695, label: 'Nilgiri Biosphere' });

  // Live Camera Modal
  const [cameraOpen, setCameraOpen] = useState(false);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  // Rotate live status line every 4s with a smooth fade while scanning
  useEffect(() => {
    if (!analyzing) {
      setScanStepIndex(0);
      setStatusVisible(true);
      return undefined;
    }

    setScanStepIndex(0);
    setStatusVisible(true);
    let swapTimeoutId;

    const intervalId = setInterval(() => {
      setStatusVisible(false);
      swapTimeoutId = setTimeout(() => {
        setScanStepIndex((prev) => (prev + 1) % SCAN_STATUS_STEPS.length);
        setStatusVisible(true);
      }, 260);
    }, 4000);

    return () => {
      clearInterval(intervalId);
      if (swapTimeoutId) clearTimeout(swapTimeoutId);
    };
  }, [analyzing]);

  const handleLocationToggle = () => {
    if (locationEnabled) {
      setLocationEnabled(false);
      return;
    }
    setLocationEnabled(true);
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setCoords({
            lat: pos.coords.latitude,
            lon: pos.coords.longitude,
            label: 'GPS Field Capture',
          });
          message.success('Device GPS coordinates locked.');
        },
        () => {
          setCoords({ lat: 11.4102, lon: 76.695, label: 'Nilgiri Biosphere' });
        },
        { timeout: 5000 }
      );
    }
  };

  const handleFileSelect = (file) => {
    if (!file) return;
    setSelectedFile(file);
    if (file.type.startsWith('audio/') || /\.(wav|mp3|ogg|flac|m4a)$/i.test(file.name)) {
      setModality('audio');
    } else if (file.type.startsWith('video/') || /\.(mp4|mov|webm)$/i.test(file.name)) {
      setModality('video');
    } else if (modality !== 'camera') {
      setModality('image');
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  };

  const openCamera = async () => {
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      message.warning('Camera unavailable. You can drop or select an image file instead.');
      setCameraOpen(false);
    }
  };

  const closeCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  const captureSnapshot = () => {
    const video = videoRef.current;
    if (!video) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `camera_capture_${Date.now()}.jpg`, { type: 'image/jpeg' });
        setSelectedFile(file);
        message.success('Specimen frame captured.');
        closeCamera();
      },
      'image/jpeg',
      0.92
    );
  };

  const handleAnalyze = async () => {
    if (!selectedFile) {
      setActiveScan(null);
      navigate('/result');
      return;
    }

    setScanStepIndex(0);
    setStatusVisible(true);
    setAnalyzing(true);
    try {
      const meta = locationEnabled
        ? {
            latitude: coords.lat,
            longitude: coords.lon,
            locationName: coords.label,
            elevationM: 2040,
          }
        : {
            latitude: null,
            longitude: null,
            locationName: 'Manual Region Only',
            elevationM: null,
          };

      let result;
      const isAudioFile =
        modality === 'audio' ||
        selectedFile.type.startsWith('audio/') ||
        /\.(wav|mp3|ogg|flac|m4a)$/i.test(selectedFile.name);
      const isVideoFile =
        modality === 'video' ||
        selectedFile.type.startsWith('video/') ||
        /\.(mp4|mov|webm)$/i.test(selectedFile.name);

      if (isAudioFile) {
        result = await predictAudio({ file: selectedFile, ...meta });
      } else if (isVideoFile) {
        const frameFile = await extractVideoFrame(selectedFile);
        result = await predictImage({ file: frameFile, ...meta });
      } else {
        result = await predictImage({ file: selectedFile, ...meta });
      }

      setActiveScan(result);
      message.success(`Analysis complete: ${result.status}`);
      navigate('/result');
    } catch (err) {
      message.error(err.message || 'Could not reach the AgroFind backend API.');
    } finally {
      setAnalyzing(false);
    }
  };

  const meta = MODALITY_META[modality];

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md sm:px-page-margin py-gutter-xl flex flex-col gap-section">
      {/* Hero Upload & Scan Section */}
      <section aria-labelledby="scan-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <div className="lg:col-span-5 flex flex-col gap-gutter-md">
          <div className="inline-flex items-center gap-gutter-sm self-start px-3 py-1 rounded-full bg-surface-container-high border border-outline-variant">
            <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
            <span className="font-mono text-mono-sm text-on-surface-variant">
              Mission 02 • Nilgiri Biosphere
            </span>
          </div>

          <h1 id="scan-heading" className="font-headline text-display-lg-mobile sm:text-display-lg text-on-surface text-balance">
            Discover &amp; verify wild biodiversity in seconds
          </h1>

          <p className="font-body text-body-lg text-on-surface-variant text-pretty max-w-prose">
            Upload field photos, video clips, or nocturnal acoustic recordings. AgroFind cross-references regional taxonomy and flags potential unknown species candidates.
          </p>

          {/* Location Toggle Card */}
          <div className="rounded-lg bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-md flex items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-md">
              <div className="w-10 h-10 rounded-full bg-primary-container text-on-primary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  my_location
                </span>
              </div>
              <div className="flex flex-col">
                <span className="font-body text-title-md text-on-surface">Allow Location</span>
                <span
                  id="gps-status-text"
                  className={`font-mono text-mono-sm tabular-nums ${
                    locationEnabled ? 'text-primary' : 'text-on-surface-variant'
                  }`}
                >
                  {locationEnabled
                    ? `GPS Locked: ${formatCoord(coords.lat, coords.lon)}`
                    : 'GPS Disabled • Manual region only'}
                </span>
              </div>
            </div>

            <button
              id="location-toggle"
              type="button"
              role="switch"
              aria-checked={locationEnabled}
              aria-label="Allow Location"
              onClick={handleLocationToggle}
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer rounded-full border border-outline-variant transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                locationEnabled ? 'bg-primary' : 'bg-surface-container-highest'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-6 w-6 rounded-full bg-on-primary shadow-sm transition-transform duration-state-change ${
                  locationEnabled ? 'translate-x-5' : 'translate-x-0.5'
                }`}
              />
            </button>
          </div>
        </div>

        {/* Interactive Upload Zone */}
        <div className="lg:col-span-7 rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
          {/* Modality Selector Tabs */}
          <div
            role="tablist"
            aria-label="Upload modality"
            className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-sm p-1.5 rounded-lg bg-surface-container-low border border-outline-variant"
          >
            {Object.entries(MODALITY_META).map(([key, item]) => {
              const active = modality === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setModality(key)}
                  className={`inline-flex items-center justify-center gap-2 px-3 py-2 rounded-md font-label text-label-lg transition-colors duration-state-change ${
                    active
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface-variant hover:text-on-surface hover:bg-surface-container-high'
                  }`}
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Dropzone Area */}
          <label
            htmlFor="media-file-input"
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`group relative rounded-lg border-2 border-dashed ${
              isDragging ? 'border-primary bg-primary-container/20' : 'border-outline-variant hover:border-primary bg-surface-container-low/70'
            } p-gutter-xl flex flex-col items-center justify-center text-center gap-gutter-md cursor-pointer transition-colors duration-state-change min-h-[240px]`}
          >
            <input
              id="media-file-input"
              type="file"
              className="sr-only"
              accept="image/*,video/*,.wav,.mp3,.ogg,.flac,.m4a,audio/*"
              onChange={(e) => handleFileSelect(e.target.files?.[0])}
            />
            <div className="w-14 h-14 rounded-full bg-surface-container-high border border-outline-variant group-hover:border-primary text-primary flex items-center justify-center transition-colors duration-state-change">
              <span className="material-symbols-outlined text-[28px]" aria-hidden="true">
                {meta.icon}
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <p className="font-headline text-title-lg text-on-surface">{meta.title}</p>
              <p className="font-body text-body-md text-on-surface-variant">{meta.sub}</p>
            </div>

            {selectedFile && (
              <div className="inline-flex items-center gap-gutter-sm px-3 py-1.5 rounded-full bg-success-container text-on-success-container font-mono text-mono-sm">
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  check_circle
                </span>
                <span className="max-w-[260px] truncate">{selectedFile.name}</span>
              </div>
            )}

            {modality === 'camera' && (
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  openCamera();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-surface-container-high border border-outline-variant hover:border-primary text-on-surface font-label text-label-sm transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                  videocam
                </span>
                <span>Open Live Camera</span>
              </button>
            )}
          </label>

          {/* Primary Action Row */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-gutter-md">
            <span className="font-mono text-mono-sm text-on-surface-variant">
              Model: BioNet-WesternGhats v2.4
            </span>
            <button
              type="button"
              disabled={analyzing}
              onClick={handleAnalyze}
              className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-3 rounded-md bg-primary text-on-primary font-label text-label-lg hover:bg-forest-deep hover:text-on-surface transition-colors duration-state-change focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-70"
            >
              {analyzing ? (
                <>
                  <Spin size="small" />
                  <span>Analyzing...</span>
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    biotech
                  </span>
                  <span>Analyze Species</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Interesting Species & Discoveries Feed */}
      <section aria-labelledby="discoveries-heading" className="flex flex-col gap-gutter-lg">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-md">
          <div className="flex flex-col gap-gutter-xs">
            <h2 id="discoveries-heading" className="font-headline text-headline-md text-on-surface">
              Interesting Species &amp; Discoveries
            </h2>
            <p className="font-body text-body-md text-on-surface-variant">
              Recent verified sightings and notable ecological observations across the Ooty highland corridor.
            </p>
          </div>
          <Link
            to="/history"
            className="inline-flex items-center gap-1.5 font-label text-label-lg text-primary hover:underline self-start sm:self-auto"
          >
            <span>Browse all logs</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-lg items-stretch">
          {DISCOVERIES.map((card) => (
            <article
              key={card.name}
              className="h-full rounded-lg bg-surface-container/80 backdrop-blur-md border border-outline-variant overflow-hidden flex flex-col"
            >
              <div className="h-44 w-full bg-surface-container-high overflow-hidden">
                <img src={card.image} alt={card.alt} className="w-full h-full object-cover" />
              </div>
              <div className="p-gutter-md flex flex-col gap-gutter-sm flex-1">
                <header className="flex flex-col gap-gutter-xs">
                  <h3 className="font-headline text-title-lg text-on-surface">{card.name}</h3>
                  <p className="font-body text-label-sm text-primary">{card.subtitle}</p>
                </header>
                <p className="font-body text-body-md text-on-surface-variant text-pretty">
                  {card.desc}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Scanning / Loading Overlay */}
      {analyzing && (
        <div
          role="status"
          aria-live="polite"
          className="fixed inset-0 z-50 flex items-center justify-center p-gutter-md bg-black/65 backdrop-blur-md"
        >
          <div className="w-full max-w-md rounded-xl bg-surface-container border border-primary/35 p-gutter-lg sm:p-gutter-xl shadow-2xl flex flex-col items-center text-center gap-gutter-md">
            {/* Pulsing emerald radar icon */}
            <div className="relative flex items-center justify-center w-20 h-20">
              <span
                className="absolute inset-0 rounded-full bg-primary/15 animate-ping"
                aria-hidden="true"
              />
              <span
                className="absolute inset-2 rounded-full border border-primary/35 bg-primary-container/60"
                aria-hidden="true"
              />
              <span
                className="relative material-symbols-outlined text-[32px] text-primary"
                aria-hidden="true"
              >
                biotech
              </span>
            </div>

            {/* Persistent reassuring header */}
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-headline text-headline-md text-on-surface text-balance">
                Scanning biodiversity signals...
              </h2>
              <p className="font-body text-body-md text-on-surface-variant text-pretty">
                Deep analysis may take a while. Please hang tight and don&apos;t refresh the page.
              </p>
            </div>

            {/* Subtle rotating live status line */}
            <div className="w-full rounded-lg bg-surface-container-low border border-outline-variant px-gutter-md py-3 min-h-[48px] flex items-center justify-center">
              <p
                className={`m-0 font-mono text-mono-sm text-primary transition-all duration-300 ease-out ${
                  statusVisible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1'
                }`}
              >
                {SCAN_STATUS_STEPS[scanStepIndex]}
              </p>
            </div>

            {/* Subtle step indicator dots */}
            <div className="flex items-center gap-1.5" aria-hidden="true">
              {SCAN_STATUS_STEPS.map((_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 rounded-full transition-all duration-300 ${
                    idx === scanStepIndex ? 'w-6 bg-primary' : 'w-1.5 bg-outline-variant'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Live Camera Capture Modal */}
      <Modal
        open={cameraOpen}
        onCancel={closeCamera}
        title="Capture Live Specimen"
        footer={null}
        destroyOnClose
      >
        <div className="flex flex-col gap-4">
          <div className="rounded-lg overflow-hidden bg-black aspect-video">
            <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeCamera}
              className="px-4 py-2 rounded-md bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-sm"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={captureSnapshot}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md bg-primary text-on-primary font-label text-label-sm hover:bg-forest-deep"
            >
              <span className="material-symbols-outlined text-[18px]">photo_camera</span>
              Capture Frame
            </button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
