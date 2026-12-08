import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import SystemModal from '../../components/SystemModal';
import { buildPublicAssetUrl } from '../../utils/assets.jsx';
import {
  discoverChristmasWorkshop,
  fetchChristmasCampaignProgress,
  submitChristmasStoryAction,
} from './christmasApi';

const EMPTY_WORKSHOP_STATE = {
  unlocked: false,
  found: false,
};

const workshopIconUrl = buildPublicAssetUrl('/assets/santa-workshop.png');
const elfIconUrl = buildPublicAssetUrl('/assets/christmas_elf.png');

const workshopIcon = L.divIcon({
  className: 'christmas-workshop-marker',
  html: `
    <div style="position:relative; width:108px; height:106px;">
      <img
        src="${workshopIconUrl}"
        alt=""
        style="position:absolute; left:50%; top:0; transform:translateX(-50%); width:84px; height:84px; object-fit:contain; filter:drop-shadow(0 10px 16px rgba(0,0,0,0.32));"
      />
      <div style="position:absolute; left:50%; bottom:0; transform:translateX(-50%); padding:4px 10px; border-radius:999px; background:#991b1b; border:2px solid #fef3c7; box-shadow:0 4px 12px rgba(0,0,0,0.24); color:#fffbeb; font-size:11px; font-weight:800; white-space:nowrap;">Eis-Werkstatt</div>
    </div>
  `,
  iconSize: [108, 106],
  iconAnchor: [54, 96],
  popupAnchor: [0, -88],
});

const createSecretStationIcon = (badgeLabel = 'Eis-Spur') => L.divIcon({
  className: 'christmas-secret-station-marker',
  html: `
    <div style="position:relative; width:96px; height:64px; display:flex; flex-direction:column; align-items:center; justify-content:center;">
      <div style="width:42px; height:42px; border-radius:50%; background:radial-gradient(circle at 32% 28%, #e0f2fe 0%, #0284c7 60%, #1e3a8a 100%); border:2.5px solid #fef3c7; box-shadow:0 0 18px rgba(56, 189, 248, 0.72), 0 6px 14px rgba(15, 23, 42, 0.35); display:flex; align-items:center; justify-content:center; font-size:20px;">❄️</div>
      <div style="margin-top:3px; padding:2px 8px; border-radius:999px; background:#0f172a; border:1.5px solid #fde68a; color:#fef3c7; font-size:10px; font-weight:800; white-space:nowrap; box-shadow:0 3px 10px rgba(0,0,0,0.28);">${String(badgeLabel)}</div>
    </div>
  `,
  iconSize: [96, 64],
  iconAnchor: [48, 32],
  popupAnchor: [0, -28],
});

const elfIcon = L.divIcon({
  className: 'christmas-elf-standalone',
  html: `<div style="position:relative;width:62px;height:62px;display:flex;align-items:center;justify-content:center;"><div style="position:absolute;inset:4px;border-radius:50%;background:radial-gradient(circle, rgba(254,240,138,0.65) 0%, rgba(254,240,138,0) 72%);pointer-events:none;"></div><img src="${elfIconUrl}" alt="" style="position:relative;width:58px;height:58px;object-fit:contain;filter:drop-shadow(0 0 8px rgba(250,204,21,0.55)) drop-shadow(0 4px 6px rgba(20,30,22,.35))" /></div>`,
  iconSize: [62, 62],
  iconAnchor: [31, 48],
});

const EMPTY_STATE = {
  loading: false,
  error: null,
  data: null,
};

const normalizeShopCandidate = (shop) => {
  if (!shop) {
    return null;
  }

  const shopId = shop.eisdielen_id ?? shop.shop_id ?? shop.id ?? null;
  const lat = Number(shop.latitude ?? shop.lat);
  const lng = Number(shop.longitude ?? shop.lng);
  if (shopId === null || Number.isNaN(lat) || Number.isNaN(lng)) {
    return null;
  }

  return {
    shop_id: Number(shopId),
    name: String(shop.name || shop.eisdielen_name || 'Eisdiele'),
    lat,
    lng,
  };
};

const distanceInKm = (latA, lngA, latB, lngB) => {
  const earthRadiusKm = 6371;
  const latDelta = ((latB - latA) * Math.PI) / 180;
  const lngDelta = ((lngB - lngA) * Math.PI) / 180;
  const latARad = (latA * Math.PI) / 180;
  const latBRad = (latB * Math.PI) / 180;
  const a = Math.sin(latDelta / 2) ** 2
    + Math.cos(latARad) * Math.cos(latBRad) * Math.sin(lngDelta / 2) ** 2;

  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(a)));
};

const createMapContext = (map, shops, options = {}) => {
  if (!map || !Array.isArray(shops)) {
    return null;
  }

  const bounds = map.getBounds();
  const center = map.getCenter();
  const zoom = map.getZoom();
  const nearbyRadiusKm = zoom >= 14 ? 18 : zoom >= 12 ? 28 : zoom >= 10 ? 44 : 64;
  const normalizedShops = shops
    .map(normalizeShopCandidate)
    .filter(Boolean)
    .map((shop) => ({
      ...shop,
      distanceKm: distanceInKm(center.lat, center.lng, shop.lat, shop.lng),
      visible: bounds.contains([shop.lat, shop.lng]),
    }));

  const visibleShops = normalizedShops
    .filter((shop) => shop.visible)
    .sort((left, right) => left.distanceKm - right.distanceKm)
    .slice(0, 70)
    .map(({ distanceKm, visible, ...shop }) => shop);

  const nearbyShops = normalizedShops
    .filter((shop) => shop.distanceKm <= nearbyRadiusKm)
    .sort((left, right) => left.distanceKm - right.distanceKm)
    .slice(0, 110)
    .map(({ distanceKm, visible, ...shop }) => shop);

  return {
    center: {
      lat: Number(center.lat),
      lng: Number(center.lng),
    },
    visible_shops: visibleShops,
    nearby_shops: nearbyShops,
    relocate_if_far: options.relocateIfFar ?? true,
    force_relocate: Boolean(options.forceRelocate),
  };
};

const dispatchProgressEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:christmas-progress-updated', { detail }));
};

const dispatchOpenRiddleEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:open-christmas-riddle', { detail }));
};

const ChristmasMapEncounter = ({
  enabled,
  visible,
  shops = [],
  standaloneElf = false,
  currentZoom,
  elfMinZoom = 9,
  workshopMinZoom = 6,
  isLoggedIn,
  setShowLoginModal,
  onStateChange,
}) => {
  const map = useMap();
  const [viewTick, setViewTick] = useState(0);
  const [state, setState] = useState(EMPTY_STATE);
  const [dialog, setDialog] = useState({ open: false, title: '', message: '' });
  const lastAutoSyncAtRef = useRef(0);

  useMapEvents({
    moveend: () => setViewTick((tick) => tick + 1),
    zoomend: () => setViewTick((tick) => tick + 1),
  });

  const loadProgress = useCallback(async (withContext = true, options = {}) => {
    if (!enabled || !isLoggedIn || (!standaloneElf && !shops.length)) {
      return null;
    }

    setState((previous) => ({ ...previous, loading: true, error: null }));
    try {
      const payload = withContext ? createMapContext(map, shops, options) : null;
      const data = await fetchChristmasCampaignProgress(payload);
      setState({ loading: false, error: null, data });
      return data;
    } catch (error) {
      setState({ loading: false, error: error.message, data: null });
      return null;
    }
  }, [enabled, isLoggedIn, map, shops, standaloneElf]);

  useEffect(() => {
    if (!enabled || !isLoggedIn || (!standaloneElf && !shops.length)) {
      setState(EMPTY_STATE);
      return;
    }

    loadProgress(true, { relocateIfFar: true });
  }, [enabled, isLoggedIn, shops.length, standaloneElf, loadProgress]);

  const currentTarget = state.data?.progress?.current_target || null;
  const finaleCompleted = Boolean(state.data?.progress?.finale_completed);

  useEffect(() => {
    if (!enabled || !isLoggedIn || finaleCompleted || (!standaloneElf && !shops.length)) {
      return;
    }

    if (state.loading) {
      return;
    }

    const center = map.getCenter();
    const isMissingOrFar = !currentTarget || (
      center
      && distanceInKm(center.lat, center.lng, Number(currentTarget.lat), Number(currentTarget.lng)) > 60
    );

    if (!isMissingOrFar) {
      return;
    }

    const now = Date.now();
    if (now - lastAutoSyncAtRef.current < 2500) {
      return;
    }
    lastAutoSyncAtRef.current = now;
    loadProgress(true, { relocateIfFar: true });
  }, [enabled, isLoggedIn, finaleCompleted, shops.length, standaloneElf, currentTarget, viewTick, state.loading, map, loadProgress]);

  useEffect(() => {
    const handleUpdate = (event) => {
      if (event.detail?.data) {
        setState({ loading: false, error: null, data: event.detail.data });
        return;
      }
      loadProgress(true, { relocateIfFar: true });
    };

    const handleRelocateRequest = async () => {
      if (!enabled || !isLoggedIn) {
        return;
      }
      try {
        const context = createMapContext(map, shops, { relocateIfFar: true, forceRelocate: true });
        const data = await submitChristmasStoryAction({
          action: 'relocate_elf',
          ...(context || {}),
        });
        if (data?.progress) {
          setState({ loading: false, error: null, data });
          dispatchProgressEvent({ data });
        }
        setDialog({
          open: true,
          title: 'Wichtel gerufen',
          message: data?.message || 'Der Weihnachtswichtel winkt jetzt aus einer Eisdiele in deiner Nähe!',
        });
      } catch (error) {
        setDialog({
          open: true,
          title: 'Wichtel unterwegs',
          message: error.message || 'Der Wichtel konnte gerade nicht gerufen werden.',
        });
      }
    };

    window.addEventListener('seasonal:christmas-progress-updated', handleUpdate);
    window.addEventListener('seasonal:relocate-christmas-elf', handleRelocateRequest);
    return () => {
      window.removeEventListener('seasonal:christmas-progress-updated', handleUpdate);
      window.removeEventListener('seasonal:relocate-christmas-elf', handleRelocateRequest);
    };
  }, [enabled, isLoggedIn, loadProgress, map, shops]);

  const workshop = state.data?.workshop
    || state.data?.progress?.workshop
    || EMPTY_WORKSHOP_STATE;
  const activeSecretStation = state.data?.progress?.active_secret_station || null;

  const elfVisible = useMemo(() => {
    if (!enabled || !visible || !isLoggedIn || finaleCompleted || !currentTarget || currentZoom < elfMinZoom) {
      return false;
    }

    return map.getBounds().contains([Number(currentTarget.lat), Number(currentTarget.lng)]);
  }, [enabled, visible, isLoggedIn, finaleCompleted, currentTarget, currentZoom, elfMinZoom, map, viewTick]);

  useEffect(() => {
    if (!onStateChange) {
      return;
    }

    onStateChange({
      elfShopId: elfVisible ? Number(currentTarget?.shop_id) : null,
      elfVisible,
      currentTarget,
      workshop,
      completed: Boolean(state.data?.progress?.completed),
      loading: state.loading,
      error: state.error,
    });
  }, [elfVisible, currentTarget, onStateChange, state.data?.progress?.completed, state.error, state.loading, workshop]);

  useEffect(() => () => {
    if (!onStateChange) {
      return;
    }

    onStateChange({
      elfShopId: null,
      elfVisible: false,
      currentTarget: null,
      workshop: EMPTY_WORKSHOP_STATE,
      completed: false,
      loading: false,
      error: null,
    });
  }, [onStateChange]);

  const openDialog = useCallback((title, message) => {
    setDialog({
      open: true,
      title,
      message,
    });
  }, []);

  const handleElfTrigger = useCallback(() => {
    if (!isLoggedIn) {
      setShowLoginModal(true);
      return;
    }

    dispatchOpenRiddleEvent({
      source: 'map_elf',
      data: state.data,
      mapContext: createMapContext(map, shops, { relocateIfFar: true }),
    });
  }, [isLoggedIn, map, setShowLoginModal, shops, state.data]);

  useEffect(() => {
    const handleElfClick = (event) => {
      const clickedShopId = Number(event.detail?.shopId);
      if (!clickedShopId || !elfVisible || !currentTarget) {
        return;
      }
      if (clickedShopId !== Number(currentTarget.shop_id)) {
        return;
      }

      handleElfTrigger();
    };

    window.addEventListener('seasonal:christmas-elf-click', handleElfClick);
    return () => {
      window.removeEventListener('seasonal:christmas-elf-click', handleElfClick);
    };
  }, [elfVisible, currentTarget, handleElfTrigger]);

  const handleWorkshopClick = useCallback(async () => {
    if (!isLoggedIn) {
      setShowLoginModal(true);
      return;
    }

    if (state.data?.progress?.completed) {
      dispatchOpenRiddleEvent({
        source: 'workshop',
        data: state.data,
      });
      return;
    }

    try {
      const data = await discoverChristmasWorkshop();
      if (data?.progress) {
        setState({ loading: false, error: null, data });
        dispatchProgressEvent({ data });
      }
      if (Array.isArray(data?.achievements) && data.achievements.length > 0) {
        window.dispatchEvent(new CustomEvent('new-awards', { detail: data.achievements }));
      }

      if (data?.progress?.story?.active_stage?.stage_number === 6) {
        dispatchOpenRiddleEvent({
          source: 'workshop',
          data,
          initialMessage: data?.message || 'Willkommen in der Weihnachts-Eiswerkstatt!',
        });
        return;
      }

      openDialog(
        'Weihnachts-Eiswerkstatt entdeckt!',
        data?.message || 'Du hast die geheime Eiswerkstatt in Lappland gefunden.'
      );
    } catch (error) {
      openDialog('Werkstatt eingeschneit', error.message || 'Die Werkstatt konnte gerade nicht betreten werden.');
    }
  }, [isLoggedIn, openDialog, setShowLoginModal, state.data]);

  const handleStationClick = useCallback(async () => {
    if (!isLoggedIn || !activeSecretStation?.id) {
      setShowLoginModal(true);
      return;
    }

    try {
      const data = await submitChristmasStoryAction({
        action: 'discover_station',
        station_id: activeSecretStation.id,
      });

      if (data?.progress) {
        setState({ loading: false, error: null, data });
        dispatchProgressEvent({ data });
      }

      dispatchOpenRiddleEvent({
        source: 'station_found',
        data,
        initialMessage: data?.message || 'Geheime Station entdeckt!',
      });
    } catch (error) {
      openDialog('Eis-Spur nicht aktiv', error.message || 'Diese Karten-Station konnte gerade nicht eingesammelt werden.');
    }
  }, [activeSecretStation?.id, isLoggedIn, openDialog, setShowLoginModal]);

  if (!enabled || !visible) {
    return null;
  }

  const workshopHasCoordinates = Boolean(
    workshop?.unlocked
    && Number.isFinite(Number(workshop.lat))
    && Number.isFinite(Number(workshop.lng))
  );
  const workshopVisible = workshopHasCoordinates && currentZoom >= workshopMinZoom;
  const stationHasCoordinates = Boolean(
    activeSecretStation
    && Number.isFinite(Number(activeSecretStation.lat))
    && Number.isFinite(Number(activeSecretStation.lng))
  );
  const stationVisible = stationHasCoordinates && currentZoom >= Number(activeSecretStation.min_zoom ?? 5);
  const stationIcon = useMemo(
    () => (activeSecretStation ? createSecretStationIcon(activeSecretStation.badge) : null),
    [activeSecretStation]
  );

  return (
    <>
      {standaloneElf && elfVisible && (
        <Marker
          position={[Number(currentTarget.lat), Number(currentTarget.lng)]}
          icon={elfIcon}
          title="Der Weihnachtswichtel"
          zIndexOffset={2000}
          eventHandlers={{ click: handleElfTrigger }}
        />
      )}

      {stationVisible && stationIcon && (
        <Marker
          position={[Number(activeSecretStation.lat), Number(activeSecretStation.lng)]}
          icon={stationIcon}
          zIndexOffset={1900}
          eventHandlers={{ click: handleStationClick }}
        >
          <Popup>
            <div style={{ textAlign: 'center', minWidth: 210 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0369a1', textTransform: 'uppercase', marginBottom: 4 }}>
                Weltweite Zutaten-Jagd
              </div>
              <h4 style={{ margin: '0 0 6px' }}>{activeSecretStation.name}</h4>
              <p style={{ margin: 0, lineHeight: 1.4 }}>
                Das ist eine weltweite Zutaten-Station (nicht die Weihnachtswerkstatt). Klick sie direkt an, um die Zutat einzusammeln!
              </p>
            </div>
          </Popup>
        </Marker>
      )}

      {workshopVisible && (
        <Marker
          position={[Number(workshop.lat), Number(workshop.lng)]}
          icon={workshopIcon}
          eventHandlers={{ click: handleWorkshopClick }}
        >
          <Popup>
            <div style={{ textAlign: 'center', minWidth: 220 }}>
              <h3 style={{ margin: '0 0 6px' }}>Weihnachts-Eiswerkstatt 2026</h3>
              <p style={{ margin: 0, lineHeight: 1.45 }}>
                {state.data?.progress?.completed
                  ? 'Die Eis-Werkstatt am Polarkreis! Klick sie an, um den Status der Weihnachts-Eismaschine zu öffnen.'
                  : 'Zwischen Rentieren, Polarlichtern und verschneiten Tannen am Polarkreis klappert die geheime Eis-Werkstatt in Lappland.'}
              </p>
            </div>
          </Popup>
        </Marker>
      )}

      <SystemModal
        isOpen={dialog.open}
        onClose={() => setDialog({ open: false, title: '', message: '' })}
        title={dialog.title}
        message={dialog.message}
      />
    </>
  );
};

export default ChristmasMapEncounter;
