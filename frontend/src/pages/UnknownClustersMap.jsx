import React, { useEffect, useMemo, useRef, useState } from 'react';
import { App as AntdApp, Spin } from 'antd';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, Tooltip, useMap } from 'react-leaflet';
import { fetchClusters } from '../api.js';

const NILGIRI_CENTER = [11.4102, 76.695];
const DEFAULT_ZOOM = 11;
const OSM_TILES = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';

const COLOR_STYLES = {
  primary: {
    dot: 'bg-primary',
    pinBg: '#10B981',
    pinText: '#052016',
    ring: 'rgba(16, 185, 129, 0.42)',
    coordText: 'text-primary',
  },
  mystery: {
    dot: 'bg-mystery',
    pinBg: '#A855F7',
    pinText: '#1A052B',
    ring: 'rgba(168, 85, 247, 0.42)',
    coordText: 'text-on-mystery-container',
  },
  warning: {
    dot: 'bg-warning',
    pinBg: '#F59E0B',
    pinText: '#1F1400',
    ring: 'rgba(245, 158, 11, 0.42)',
    coordText: 'text-on-warning-container',
  },
  danger: {
    dot: 'bg-danger',
    pinBg: '#EF4444',
    pinText: '#1F0505',
    ring: 'rgba(239, 68, 68, 0.42)',
    coordText: 'text-on-danger-container',
  },
};

const BADGE_STYLES = {
  danger: 'bg-danger-container text-on-danger-container',
  warning: 'bg-warning-container text-on-warning-container',
  mystery: 'bg-mystery-container text-on-mystery-container',
};

const POPUP_BADGE_COLORS = {
  danger: { bg: '#4C1010', text: '#FECACA' },
  warning: { bg: '#452B00', text: '#FDE68A' },
  mystery: { bg: '#3B155E', text: '#E9D5FF' },
};

function getClusterColor(cluster) {
  if (cluster?.color_token && COLOR_STYLES[cluster.color_token]) {
    return COLOR_STYLES[cluster.color_token];
  }
  if (cluster?.priority_tone && COLOR_STYLES[cluster.priority_tone]) {
    return COLOR_STYLES[cluster.priority_tone];
  }
  return COLOR_STYLES.primary;
}

function createClusterIcon(cluster, isSelected) {
  const style = getClusterColor(cluster);
  const bg = cluster.hex_color || style.pinBg;
  const size = isSelected ? 42 : 34;
  const border = isSelected ? '3px solid #F4FFF6' : '2px solid #0B110E';
  const shadow = isSelected
    ? `0 0 0 7px ${style.ring}, 0 8px 20px rgba(0, 0, 0, 0.55)`
    : '0 4px 12px rgba(0, 0, 0, 0.5)';

  return L.divIcon({
    className: 'agrofind-cluster-divicon',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${bg};
      color:${style.pinText};
      border:${border};
      box-shadow:${shadow};
      display:flex;
      align-items:center;
      justify-content:center;
      font-family:'Red Hat Mono', monospace;
      font-size:${isSelected ? 14 : 12}px;
      font-weight:700;
      transition:transform 150ms ease, box-shadow 150ms ease;
    ">${cluster.count}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -(size / 2 + 4)],
  });
}

function formatCoords(lat, lon) {
  if (lat == null || lon == null) return '11.4102° N, 76.6950° E';
  return `${Math.abs(lat).toFixed(4)}° ${lat >= 0 ? 'N' : 'S'}, ${Math.abs(lon).toFixed(4)}° ${
    lon >= 0 ? 'E' : 'W'
  }`;
}

function MapController({ mapRef, clusters, selectedCluster, selectionTrigger }) {
  const map = useMap();
  const hasFittedRef = useRef(false);

  useEffect(() => {
    mapRef.current = map;
    return () => {
      mapRef.current = null;
    };
  }, [map, mapRef]);

  // Fit bounds dynamically whenever clusters load the first time or change length
  useEffect(() => {
    if (!clusters || clusters.length === 0) return;
    if (hasFittedRef.current) return;

    const coords = clusters
      .map((c) => [Number(c.centroid?.latitude), Number(c.centroid?.longitude)])
      .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));

    if (coords.length >= 2) {
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [70, 70], maxZoom: 13 });
      hasFittedRef.current = true;
    } else if (coords.length === 1) {
      map.setView(coords[0], 13);
      hasFittedRef.current = true;
    }
  }, [clusters, map]);

  // Smoothly fly to selected cluster when clicked in sidebar or on map
  useEffect(() => {
    if (!selectionTrigger || !selectedCluster?.centroid) return;
    const lat = Number(selectedCluster.centroid.latitude);
    const lon = Number(selectedCluster.centroid.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    map.flyTo([lat, lon], Math.max(map.getZoom(), 12), { duration: 0.6 });
  }, [selectedCluster, selectionTrigger, map]);

  return null;
}

export default function UnknownClustersMap() {
  const { message } = AntdApp.useApp();
  const [data, setData] = useState({ clusters: [], outliers: [], total_clusters: 0, total_sightings: 0 });
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState(null);
  const [selectionTrigger, setSelectionTrigger] = useState(0);

  const mapRef = useRef(null);
  const markerRefs = useRef({});

  const loadClusters = async () => {
    setLoading(true);
    try {
      const res = await fetchClusters();
      setData(res);
      if (res.clusters?.length > 0) {
        setSelectedId((prev) =>
          res.clusters.some((c) => c.cluster_id === prev) ? prev : res.clusters[0].cluster_id
        );
      }
    } catch (err) {
      message.error(err.message || 'Could not load DBSCAN clusters from backend.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClusters();
  }, []);

  const selectedCluster = useMemo(
    () => data.clusters.find((c) => c.cluster_id === selectedId) || data.clusters[0] || null,
    [data.clusters, selectedId]
  );

  const handleSelectCluster = (clusterId) => {
    setSelectedId(clusterId);
    setSelectionTrigger((n) => n + 1);
    const marker = markerRefs.current[clusterId];
    if (marker) {
      marker.openPopup();
    }
  };

  const handleZoomIn = () => {
    mapRef.current?.zoomIn();
  };

  const handleZoomOut = () => {
    mapRef.current?.zoomOut();
  };

  const handleRecenter = () => {
    const map = mapRef.current;
    if (!map) return;

    const coords = data.clusters
      .map((c) => [Number(c.centroid?.latitude), Number(c.centroid?.longitude)])
      .filter(([lat, lon]) => Number.isFinite(lat) && Number.isFinite(lon));

    if (coords.length >= 2) {
      map.fitBounds(L.latLngBounds(coords), { padding: [70, 70], maxZoom: 13 });
    } else if (coords.length === 1) {
      map.flyTo(coords[0], 13, { duration: 0.5 });
    } else {
      map.flyTo(NILGIRI_CENTER, DEFAULT_ZOOM, { duration: 0.5 });
    }
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-gutter-md sm:px-page-margin py-gutter-lg flex flex-col gap-gutter-lg">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-gutter-md">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg text-on-surface">
            Unknown Species Clusters
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            Recurring unclassified sightings grouped by acoustic, morphological, and GPS proximity across the Nilgiri Biosphere.
          </p>
        </div>
        <div className="flex items-center gap-gutter-sm">
          <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-surface-container border border-outline-variant font-mono text-mono-sm text-on-surface tabular-nums">
            <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
            <span>
              {data.total_clusters} Active Clusters • {data.total_sightings} Sightings
            </span>
          </span>
        </div>
      </div>

      {/* Map + Sidebar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-stretch">
        {/* Interactive Leaflet Map View */}
        <section
          aria-label="Interactive GPS cluster map"
          className="lg:col-span-8 relative rounded-xl bg-surface-container border border-outline-variant overflow-hidden min-h-[480px] lg:min-h-[620px]"
        >
          <MapContainer
            center={NILGIRI_CENTER}
            zoom={DEFAULT_ZOOM}
            zoomControl={false}
            scrollWheelZoom={true}
            className="agrofind-leaflet-map absolute inset-0 w-full h-full z-0"
          >
            <TileLayer
              url={OSM_TILES}
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              subdomains="abc"
              maxZoom={19}
            />

            <MapController
              mapRef={mapRef}
              clusters={data.clusters}
              selectedCluster={selectedCluster}
              selectionTrigger={selectionTrigger}
            />

            {/* Individual sighting points as subtle glowing CircleMarkers */}
            {data.clusters.map((cluster) => {
              const style = getClusterColor(cluster);
              const colorHex = cluster.hex_color || style.pinBg;
              return (cluster.points || []).map((pt) => {
                const lat = Number(pt.latitude);
                const lon = Number(pt.longitude);
                if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
                return (
                  <CircleMarker
                    key={`pt-${cluster.cluster_id}-${pt.id}`}
                    center={[lat, lon]}
                    radius={6}
                    pathOptions={{
                      color: '#0B110E',
                      weight: 1.5,
                      fillColor: colorHex,
                      fillOpacity: 0.72,
                    }}
                    eventHandlers={{
                      click: () => handleSelectCluster(cluster.cluster_id),
                    }}
                  >
                    <Tooltip direction="top" offset={[0, -6]}>
                      {cluster.name} • {pt.location_name || cluster.location_name}
                    </Tooltip>
                  </CircleMarker>
                );
              });
            })}

            {/* Cluster Centroid Markers */}
            {data.clusters.map((cluster) => {
              const lat = Number(cluster.centroid?.latitude);
              const lon = Number(cluster.centroid?.longitude);
              if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
              const isSelected = cluster.cluster_id === selectedCluster?.cluster_id;
              const badgePalette =
                POPUP_BADGE_COLORS[cluster.priority_tone] || POPUP_BADGE_COLORS.mystery;

              return (
                <Marker
                  key={`cluster-${cluster.cluster_id}`}
                  position={[lat, lon]}
                  icon={createClusterIcon(cluster, isSelected)}
                  zIndexOffset={isSelected ? 500 : 100}
                  ref={(el) => {
                    if (el) markerRefs.current[cluster.cluster_id] = el;
                  }}
                  eventHandlers={{
                    click: () => {
                      setSelectedId(cluster.cluster_id);
                      setSelectionTrigger((n) => n + 1);
                    },
                  }}
                >
                  <Popup maxWidth={280}>
                    <div className="flex flex-col gap-1.5 min-w-[210px]">
                      <div className="flex items-center justify-between gap-2">
                        <strong className="font-headline text-[14px]">
                          {cluster.name} • {cluster.location_name}
                        </strong>
                        <span
                          style={{
                            backgroundColor: badgePalette.bg,
                            color: badgePalette.text,
                          }}
                          className="px-2 py-0.5 rounded-full text-[11px] font-medium whitespace-nowrap"
                        >
                          {cluster.priority}
                        </span>
                      </div>
                      <span
                        className="font-mono text-[11px] tabular-nums"
                        style={{ color: cluster.hex_color || '#10B981' }}
                      >
                        {formatCoords(lat, lon)}
                      </span>
                      <span className="font-mono text-[11px] opacity-80">
                        {cluster.count} {cluster.modality_label} sightings • Avg conf{' '}
                        {Math.round((cluster.avg_confidence ?? 0) * 100)}%
                      </span>
                      <p className="text-[12px] opacity-85 m-0 line-clamp-3">
                        {cluster.summary}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              );
            })}
          </MapContainer>

          {/* Top Map Overlay Controls (click-through container above Leaflet panes) */}
          <div className="pointer-events-none absolute top-0 left-0 right-0 z-[1000] p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="pointer-events-auto inline-flex flex-wrap items-center gap-gutter-md px-3.5 py-2 rounded-lg bg-surface-container-high/85 backdrop-blur-md border border-outline-variant">
              {data.clusters.length > 0 ? (
                data.clusters.map((c) => {
                  const style = getClusterColor(c);
                  return (
                    <button
                      key={c.cluster_id}
                      type="button"
                      onClick={() => handleSelectCluster(c.cluster_id)}
                      className="inline-flex items-center gap-1.5 font-label text-label-sm text-on-surface hover:text-primary transition-colors"
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${style.dot}`} aria-hidden="true" />
                      <span>{c.name}</span>
                    </button>
                  );
                })
              ) : (
                <span className="font-label text-label-sm text-on-surface-variant">
                  {loading ? 'Running DBSCAN...' : 'No clusters yet'}
                </span>
              )}
            </div>

            <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-lg bg-surface-container-high/85 backdrop-blur-md border border-outline-variant">
              <button
                type="button"
                aria-label="Zoom in"
                onClick={handleZoomIn}
                className="w-8 h-8 rounded-md hover:bg-surface-container-highest text-on-surface flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  add
                </span>
              </button>
              <button
                type="button"
                aria-label="Zoom out"
                onClick={handleZoomOut}
                className="w-8 h-8 rounded-md hover:bg-surface-container-highest text-on-surface flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  remove
                </span>
              </button>
              <button
                type="button"
                aria-label="Center on Nilgiris"
                title="Fit bounds to clusters"
                onClick={handleRecenter}
                className="w-8 h-8 rounded-md hover:bg-surface-container-highest text-primary flex items-center justify-center transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  my_location
                </span>
              </button>
            </div>
          </div>

          {/* Bottom Floating Map Inspector */}
          {selectedCluster && (
            <div className="absolute bottom-6 left-4 right-4 sm:right-auto sm:w-96 z-[1000] rounded-lg bg-surface-container-high/90 backdrop-blur-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-sm shadow-lg">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-headline text-title-md text-on-surface">
                  {selectedCluster.name} • {selectedCluster.location_name}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full font-label text-label-sm whitespace-nowrap ${
                    BADGE_STYLES[selectedCluster.priority_tone] || BADGE_STYLES.mystery
                  }`}
                >
                  {selectedCluster.priority}
                </span>
              </div>
              <p className="font-mono text-mono-sm text-primary tabular-nums">
                {formatCoords(selectedCluster.centroid.latitude, selectedCluster.centroid.longitude)} •{' '}
                {selectedCluster.count} {selectedCluster.modality_label} sightings
              </p>
              <p className="font-body text-body-md text-on-surface-variant line-clamp-3">
                {selectedCluster.summary}
              </p>
            </div>
          )}
        </section>

        {/* Cluster Sidebar */}
        <aside aria-label="Discovered unknown clusters" className="lg:col-span-4 flex flex-col gap-gutter-md">
          <div className="rounded-xl bg-surface-container/80 backdrop-blur-md border border-outline-variant p-gutter-md flex flex-col gap-gutter-md h-full">
            <div className="flex items-center justify-between border-b border-outline-variant pb-3">
              <h2 className="font-headline text-title-lg text-on-surface">Discovered Clusters</h2>
              <button
                type="button"
                onClick={loadClusters}
                className="inline-flex items-center gap-1 font-mono text-mono-sm text-on-surface-variant hover:text-primary transition-colors"
                title="Re-run DBSCAN clustering"
              >
                <span>Sorted by Priority</span>
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  refresh
                </span>
              </button>
            </div>

            {loading ? (
              <div className="flex-1 flex items-center justify-center py-12">
                <Spin />
              </div>
            ) : data.clusters.length === 0 ? (
              <div className="text-center py-10 text-on-surface-variant font-body text-body-md">
                No grouped unknown clusters found yet. Scan unknown specimens to populate DBSCAN clusters.
              </div>
            ) : (
              <div className="flex flex-col gap-gutter-md">
                {data.clusters.map((c) => {
                  const isSelected = c.cluster_id === selectedCluster?.cluster_id;
                  const style = getClusterColor(c);
                  return (
                    <button
                      key={c.cluster_id}
                      type="button"
                      onClick={() => handleSelectCluster(c.cluster_id)}
                      className={`text-left w-full rounded-lg border p-gutter-md flex flex-col gap-gutter-sm transition-colors duration-state-change ${
                        isSelected
                          ? 'bg-surface-container-high border-primary'
                          : 'bg-surface-container-low border-outline-variant hover:border-primary'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-gutter-sm">
                        <div className="flex items-center gap-2">
                          <span className={`w-2.5 h-2.5 rounded-full ${style.dot}`} aria-hidden="true" />
                          <span className="font-headline text-title-md text-on-surface">{c.name}</span>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full font-label text-label-sm ${
                            BADGE_STYLES[c.priority_tone] || BADGE_STYLES.mystery
                          }`}
                        >
                          {c.priority}
                        </span>
                      </div>
                      <span className={`font-mono text-mono-sm tabular-nums ${style.coordText}`}>
                        {c.count} {c.modality_label} sightings • {c.location_name}
                      </span>
                      <p className="font-body text-body-md text-on-surface-variant line-clamp-2">
                        {c.short_description || c.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
