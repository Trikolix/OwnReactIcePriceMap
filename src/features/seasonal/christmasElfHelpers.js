export const ELF_DISMISS_STORAGE_KEY = 'christmas_2026_elf_dismissed_until';
export const ELF_DISMISS_COOLDOWN_MS = 15 * 60 * 1000;
const INTENT_MAX_AGE_MS = 15 * 1000;

let latestChristmasMapViewport = null;
let pendingChristmasMapIntent = null;

const COMPASS_DIRECTIONS = [
  { key: 'north', label: 'Norden', phrase: 'im Norden', toPhrase: 'nach Norden', arrow: '⬆️' },
  { key: 'northeast', label: 'Nordosten', phrase: 'im Nordosten', toPhrase: 'nach Nordosten', arrow: '↗️' },
  { key: 'east', label: 'Osten', phrase: 'im Osten', toPhrase: 'nach Osten', arrow: '➡️' },
  { key: 'southeast', label: 'Südosten', phrase: 'im Südosten', toPhrase: 'nach Südosten', arrow: '↘️' },
  { key: 'south', label: 'Süden', phrase: 'im Süden', toPhrase: 'nach Süden', arrow: '⬇️' },
  { key: 'southwest', label: 'Südwesten', phrase: 'im Südwesten', toPhrase: 'nach Südwesten', arrow: '↙️' },
  { key: 'west', label: 'Westen', phrase: 'im Westen', toPhrase: 'nach Westen', arrow: '⬅️' },
  { key: 'northwest', label: 'Nordwesten', phrase: 'im Nordwesten', toPhrase: 'nach Nordwesten', arrow: '↖️' },
];

export function calculateDistanceKm(latA, lngA, latB, lngB) {
  const numLatA = Number(latA);
  const numLngA = Number(lngA);
  const numLatB = Number(latB);
  const numLngB = Number(lngB);

  if (
    !Number.isFinite(numLatA)
    || !Number.isFinite(numLngA)
    || !Number.isFinite(numLatB)
    || !Number.isFinite(numLngB)
  ) {
    return null;
  }

  const earthRadiusKm = 6371;
  const latDelta = ((numLatB - numLatA) * Math.PI) / 180;
  const lngDelta = ((numLngB - numLngA) * Math.PI) / 180;
  const latARad = (numLatA * Math.PI) / 180;
  const latBRad = (numLatB * Math.PI) / 180;
  const a = Math.sin(latDelta / 2) ** 2
    + Math.cos(latARad) * Math.cos(latBRad) * Math.sin(lngDelta / 2) ** 2;

  return 2 * earthRadiusKm * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function calculateBearingDeg(latA, lngA, latB, lngB) {
  const numLatA = Number(latA);
  const numLngA = Number(lngA);
  const numLatB = Number(latB);
  const numLngB = Number(lngB);

  if (
    !Number.isFinite(numLatA)
    || !Number.isFinite(numLngA)
    || !Number.isFinite(numLatB)
    || !Number.isFinite(numLngB)
  ) {
    return null;
  }

  const latARad = (numLatA * Math.PI) / 180;
  const latBRad = (numLatB * Math.PI) / 180;
  const lngDeltaRad = ((numLngB - numLngA) * Math.PI) / 180;

  const y = Math.sin(lngDeltaRad) * Math.cos(latBRad);
  const x = Math.cos(latARad) * Math.sin(latBRad)
    - Math.sin(latARad) * Math.cos(latBRad) * Math.cos(lngDeltaRad);
  const deg = (Math.atan2(y, x) * 180) / Math.PI;

  return (deg + 360) % 360;
}

export function describeCompassDirection(bearingDeg) {
  const numeric = Number(bearingDeg);
  if (!Number.isFinite(numeric)) {
    return COMPASS_DIRECTIONS[0];
  }
  const normalized = ((numeric % 360) + 360) % 360;
  const index = Math.round(normalized / 45) % 8;
  return COMPASS_DIRECTIONS[index];
}

export function pickRandomElfEdgePlacement(randomFn = Math.random, previousSide = null) {
  const allSides = ['left', 'right', 'bottom'];
  const candidateSides = allSides.includes(previousSide)
    ? allSides.filter((side) => side !== previousSide)
    : allSides;
  const sideIndex = Math.min(candidateSides.length - 1, Math.floor(randomFn() * candidateSides.length));
  const side = candidateSides[Math.max(0, sideIndex)];

  if (side === 'left') {
    return {
      side: 'left',
      topPct: Math.round(24 + randomFn() * 48),
      leftPct: null,
    };
  }

  if (side === 'right') {
    return {
      side: 'right',
      topPct: Math.round(54 + randomFn() * 21),
      leftPct: null,
    };
  }

  return {
    side: 'bottom',
    topPct: null,
    leftPct: Math.round(18 + randomFn() * 50),
  };
}

export function getMapElfDirectionHint(currentTarget, referencePoint, options = {}) {
  const {
    isOnMap = false,
    elfVisible = false,
    targetInBounds = false,
    currentZoom = 12,
    elfMinZoom = 9,
    isLoggedIn = false,
    finaleCompleted = false,
  } = options;

  if (finaleCompleted) {
    return null;
  }

  if (!isLoggedIn) {
    return {
      directionKey: 'login',
      arrow: '❄️',
      bubbleText: 'Psst! Auf der Karte wartet der Wichtel ❄️',
      title: 'Der Weihnachtswichtel wartet auf der Karte!',
      detailText: 'Melde dich an und finde den echten Wichtel hinter einer Eisdiele auf der Karte – er hat Rätsel, Quizfragen und Tipps zur geheimen Werkstatt für dich.',
      distanceKm: null,
      isFar: false,
      needsLogin: true,
    };
  }

  const targetLat = Number(currentTarget?.lat);
  const targetLng = Number(currentTarget?.lng);
  if (!currentTarget || !Number.isFinite(targetLat) || !Number.isFinite(targetLng)) {
    return {
      directionKey: 'unknown',
      arrow: '🧭',
      bubbleText: isOnMap ? 'Psst! Schau hinter die Eisdielen ❄️' : 'Psst! Such mich auf der Karte ❄️',
      title: 'Der echte Wichtel versteckt sich auf der Karte',
      detailText: isOnMap
        ? 'Zoome an die Eisdielen in deiner Gegend heran – gleich lugt der echte Weihnachtswichtel hervor und hält Rätsel & Tipps für dich bereit!'
        : 'Öffne die Karte und schau hinter den Eisdielen nach dem echten Wichtel – er hat Rätsel, Quizfragen & Werkstatt-Tipps für dich!',
      distanceKm: null,
      isFar: false,
      needsLogin: false,
    };
  }

  if (isOnMap && elfVisible) {
    return {
      directionKey: 'visible',
      arrow: '👀',
      bubbleText: 'Psst! Ich winke hier auf der Karte! 👀',
      title: 'Volltreffer – schau auf deine Karte!',
      detailText: 'Der echte Weihnachtswichtel lugt gerade hier in deinem aktuellen Kartenausschnitt hinter einer Eisdiele hervor. Tipp ihn an für Rätsel & Tipps!',
      distanceKm: 0,
      isFar: false,
      needsLogin: false,
    };
  }

  if (isOnMap && targetInBounds && Number(currentZoom) < Number(elfMinZoom)) {
    return {
      directionKey: 'zoom_in',
      arrow: '🔍',
      bubbleText: 'Heiß! Zoome hier näher heran 🔍',
      title: 'Du bist genau an der richtigen Stelle!',
      detailText: 'Der echte Wichtel sitzt schon in deinem Kartenausschnitt – zoome einfach etwas näher an die Eisdielen heran (oder tipp auf den Wichtel über einem Cluster)!',
      distanceKm: 0,
      isFar: false,
      needsLogin: false,
    };
  }

  const refLat = Number(referencePoint?.lat ?? (Array.isArray(referencePoint) ? referencePoint[0] : NaN));
  const refLng = Number(referencePoint?.lng ?? (Array.isArray(referencePoint) ? referencePoint[1] : NaN));

  if (Number.isFinite(refLat) && Number.isFinite(refLng)) {
    const distanceKm = calculateDistanceKm(refLat, refLng, targetLat, targetLng);
    const bearingDeg = calculateBearingDeg(refLat, refLng, targetLat, targetLng);
    const dir = describeCompassDirection(bearingDeg);

    if (!isOnMap && distanceKm > 60) {
      return {
        directionKey: 'relocate_on_map',
        arrow: '🗺️',
        bubbleText: 'Psst! Auf der Karte wartet der Wichtel ❄️',
        title: 'Der echte Wichtel wartet auf der Karte',
        detailText: 'Öffne die Karte – der echte Weihnachtswichtel versteckt sich hinter einer Eisdiele in deiner Nähe und hat Rätsel & Tipps für dich!',
        distanceKm,
        isFar: true,
        needsLogin: false,
      };
    }

    if (isOnMap && distanceKm < 0.8) {
      return {
        directionKey: 'very_close',
        arrow: '🔥',
        bubbleText: '🔥 Ganz nah! Schau hinter die Eisdielen!',
        title: 'Ganz heiß – direkt in deiner Nähe!',
        detailText: 'Der echte Wichtel ist weniger als 1 km von der Kartenmitte entfernt. Schau genau hinter die Eisdielen oder zoome etwas näher heran!',
        distanceKm,
        isFar: false,
        needsLogin: false,
      };
    }

    let shortDist;
    let longDist;
    if (distanceKm < 1) {
      shortDist = '< 1 km';
      longDist = 'weniger als 1 km';
    } else {
      const roundedKm = Math.max(1, Math.round(distanceKm));
      shortDist = `~${roundedKm} km`;
      longDist = `ca. ${roundedKm} km`;
    }

    return {
      directionKey: dir.key,
      arrow: dir.arrow,
      bubbleText: isOnMap
        ? `${dir.arrow} Wichtel ${dir.phrase} (${shortDist})`
        : `${dir.arrow} Auf der Karte ${dir.phrase}!`,
      title: `${dir.arrow} Kurs ${dir.label}!`,
      detailText: isOnMap
        ? `Der echte Weihnachtswichtel versteckt sich gerade ${longDist} ${dir.phrase} hinter einer Eisdiele. Schwenke die Karte ${dir.toPhrase} und tipp ihn an – er hat Rätsel & Tipps für dich!`
        : `Der echte Weihnachtswichtel wartet auf der Karte ${longDist} ${dir.phrase} hinter einer Eisdiele. Öffne die Karte und tipp ihn an – er hat Rätsel & Tipps für dich!`,
      distanceKm,
      isFar: distanceKm > 25,
      needsLogin: false,
    };
  }

  return {
    directionKey: 'unknown',
    arrow: '🗺️',
    bubbleText: 'Psst! Such mich auf der Karte ❄️',
    title: 'Der echte Wichtel wartet auf der Karte',
    detailText: 'Öffne die Karte und schau hinter den Eisdielen nach dem echten Wichtel – er hält Rätsel, Quizfragen & Tipps zur geheimen Werkstatt bereit!',
    distanceKm: null,
    isFar: false,
    needsLogin: false,
  };
}

export function setLatestChristmasMapViewport(snapshot) {
  latestChristmasMapViewport = snapshot || null;
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new CustomEvent('seasonal:christmas-map-viewport', {
      detail: latestChristmasMapViewport,
    }));
  }
}

export function getLatestChristmasMapViewport() {
  return latestChristmasMapViewport;
}

export function queueChristmasMapIntent(intent) {
  if (!intent) {
    pendingChristmasMapIntent = null;
    return null;
  }
  pendingChristmasMapIntent = {
    ...intent,
    queuedAt: Date.now(),
  };
  return pendingChristmasMapIntent;
}

export function consumeChristmasMapIntent(nowMs = Date.now()) {
  const current = pendingChristmasMapIntent;
  pendingChristmasMapIntent = null;
  if (!current) {
    return null;
  }
  if (nowMs - Number(current.queuedAt || 0) > INTENT_MAX_AGE_MS) {
    return null;
  }
  return current;
}

export function formatUnlockDateLabel(unlockAtString) {
  if (!unlockAtString) {
    return '';
  }

  const match = String(unlockAtString).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) {
    return String(unlockAtString);
  }

  return `${match[3]}.${match[2]}.`;
}

export function isElfDismissed(storage = null, nowMs = Date.now()) {
  try {
    if (!storage) {
      return false;
    }
    const raw = storage.getItem(ELF_DISMISS_STORAGE_KEY);
    if (!raw) {
      return false;
    }
    const until = Number(raw);
    return Number.isFinite(until) && until > nowMs;
  } catch {
    return false;
  }
}

export function markElfDismissed(storage = null, nowMs = Date.now(), cooldownMs = ELF_DISMISS_COOLDOWN_MS) {
  try {
    if (!storage) {
      return 0;
    }
    const until = nowMs + cooldownMs;
    storage.setItem(ELF_DISMISS_STORAGE_KEY, String(until));
    return until;
  } catch {
    return 0;
  }
}

export function hasChristmasAttentionDot(progress, isLoggedIn) {
  if (!isLoggedIn) {
    return true;
  }
  if (!progress || progress.finale_completed) {
    return false;
  }
  return Boolean(
    progress.daily_hint_available
    || progress.story?.has_open_action
    || (progress.workshop?.unlocked && !progress.completed)
    || Number(progress.photo_challenge?.available_bonus_hints || 0) > 0
  );
}

export function getScreenEdgeBubbleText(story, isLoggedIn, progress = null) {
  if (!isLoggedIn) {
    return 'Psst! Winterrätsel ❄️';
  }
  if (progress?.daily_hint_available && !progress?.completed) {
    return '🎁 Gratis-Tipp bereit!';
  }
  if (!story) {
    return 'Wichtel-Quiz wartet!';
  }
  if (story.finale_completed) {
    return 'Eismaschine gerettet! ✨';
  }
  if (story.active_secret_station) {
    return `${story.active_secret_station.badge || 'Zutaten-Spur'} offen!`;
  }
  if (story.active_stage) {
    return `Etappe ${story.active_stage.stage_number} ist offen!`;
  }
  if (progress?.workshop?.unlocked && !progress?.completed) {
    return '🏠 Werkstatt sichtbar!';
  }
  if (story.next_unlock_at) {
    return `Bonus-Quiz bis ${formatUnlockDateLabel(story.next_unlock_at)}!`;
  }
  return 'Wichtel-Quiz wartet!';
}

export function getElfRepeatIntervalMs(story) {
  if (story?.has_open_action) {
    return 140000;
  }
  return 260000;
}

export function getSearchCompassProximity(distanceKm, currentZoom = 5, requiredZoom = 3) {
  if (!Number.isFinite(distanceKm)) {
    return { level: 'unknown', icon: '🧭', label: 'Bewege die Weltkarte auf der Suche nach der Spur' };
  }
  if (distanceKm > 4500) {
    return { level: 'freezing', icon: '❄️', label: 'Eiskalt – suche auf einem anderen Kontinent' };
  }
  if (distanceKm > 1500) {
    return { level: 'cool', icon: '🌬️', label: 'Lauwarm – du näherst dich der Weltregion' };
  }
  if (distanceKm > 350) {
    return { level: 'warm', icon: '🔥', label: 'Warm – du bist im richtigen Gebiet!' };
  }
  if (currentZoom < requiredZoom) {
    return {
      level: 'hot_zoom',
      icon: '✨',
      label: `Ganz heiß! Zoome näher heran (Stufe ${requiredZoom}+)`,
    };
  }
  return { level: 'hot', icon: '✨', label: 'Ganz heiß – der Marker liegt hier ganz nah!' };
}

export function getNextChristmasStepRecommendation(progress) {
  if (!progress) {
    return null;
  }

  const story = progress.story || null;
  const totalHints = Number(progress.total_hints_found || 0);
  const bonusPhotoHints = Number(progress.photo_challenge?.available_bonus_hints || 0);

  if (progress.finale_completed || story?.finale_completed) {
    return {
      id: 'all_done',
      badge: 'Abgeschlossen',
      title: 'Weihnachts-Eis 2026 gerettet!',
      description: 'Alle 5 Zutaten sind vereint und die Eismaschine am Polarkreis läuft.',
      ctaLabel: null,
      actionType: 'none',
    };
  }

  if (progress.daily_hint_available && !progress.completed) {
    return {
      id: 'claim_daily_hint',
      badge: '🎁 Gratis bereit',
      title: 'Heutigen Werkstatt-Tipp abholen',
      description: 'Sichere dir mit 1 Klick deinen täglichen Hinweis auf die geheime Weihnachtswerkstatt.',
      ctaLabel: 'Gratis-Tipp holen',
      actionType: 'claim_daily_hint',
    };
  }

  if (bonusPhotoHints > 0 && !progress.completed) {
    return {
      id: 'claim_photo_hint',
      badge: `📸 ${bonusPhotoHints} Bonus bereit`,
      title: 'Foto-Challenge-Tipp einlösen',
      description: 'Deine abgegebenen Foto-Stimmen haben einen starken Werkstatt-Hinweis freigeschaltet.',
      ctaLabel: 'Bonus-Tipp einlösen',
      actionType: 'claim_photo_hint',
    };
  }

  if (story?.active_secret_station) {
    return {
      id: 'search_station_map',
      badge: story.active_secret_station.badge || 'Weltkarte',
      title: 'Freigeschaltete Zutat auf der Weltkarte einsammeln',
      description: 'Öffne die Karte mit dem Suchkompass und tippe den blauen Eiskristall-Marker an.',
      ctaLabel: 'Mit Kompass suchen',
      actionType: 'search_station_map',
    };
  }

  if (story?.active_stage) {
    if (story.active_stage.stage_number === 6 && story.active_stage.requires_workshop) {
      return {
        id: 'find_workshop_for_finale',
        badge: '🏠 Finale-Zugang',
        title: 'Geheime Weihnachtswerkstatt auf der Karte entdecken',
        description: 'Alle 5 Zutaten sind gesammelt! Finde jetzt mithilfe deiner Werkstatt-Tipps das Hauptquartier am Polarkreis.',
        ctaLabel: 'Werkstatt mit Kompass suchen',
        actionType: 'search_workshop_map',
      };
    }

    return {
      id: 'solve_stage',
      badge: `✨ Etappe ${story.active_stage.stage_number}`,
      title: story.active_stage.title,
      description: story.active_stage.stage_number === 1
        ? `Beantworte ${story.active_stage.quiz_progress?.required ?? 2} Quizfragen (${story.active_stage.quiz_progress?.current ?? 0}/${story.active_stage.quiz_progress?.required ?? 2}), um Zutat 1 auf der Weltkarte freizuschalten.`
        : 'Löse die aktuelle Etappen-Aufgabe direkt unten im Fenster.',
      ctaLabel: null,
      actionType: 'focus_stage',
    };
  }

  if (progress.workshop?.unlocked && !progress.completed) {
    return {
      id: 'find_workshop',
      badge: '🏠 Werkstatt aktiv',
      title: 'Geheime Weihnachtswerkstatt auf der Karte finden',
      description: 'Die Werkstatt ist jetzt sichtbar! Lies deine gesammelten Tipps und starte den Suchkompass.',
      ctaLabel: 'Werkstatt suchen',
      actionType: 'search_workshop_map',
    };
  }

  if (!progress.completed && totalHints < 3) {
    return {
      id: 'collect_workshop_hints',
      badge: `🗺️ ${totalHints}/3 Tipps`,
      title: 'Noch Werkstatt-Tipps im Wichtel-Quiz sammeln',
      description: `Ab Etappe 1 und 3 Tipps erscheint die geheime Weihnachtswerkstatt auf der Karte (noch ${Math.max(1, 3 - totalHints)} Tipp${3 - totalHints === 1 ? '' : 's'}).`,
      ctaLabel: 'Zum Wichtel-Quiz',
      actionType: 'open_quiz',
    };
  }

  return {
    id: 'wait_next_stage',
    badge: story?.next_unlock_at ? `Ab ${formatUnlockDateLabel(story.next_unlock_at)}` : 'Bereit',
    title: `Etappe ${(story?.completed_stage || 0) + 1} öffnet am ${formatUnlockDateLabel(story?.next_unlock_at)}`,
    description: 'Du bist auf dem neuesten Stand! Wenn du magst, spiel eine Bonus-Runde Wichtel-Quiz.',
    ctaLabel: 'Bonus-Quiz spielen',
    actionType: 'open_quiz',
  };
}
