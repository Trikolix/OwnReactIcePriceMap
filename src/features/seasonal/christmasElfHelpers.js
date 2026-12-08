export const ELF_DISMISS_STORAGE_KEY = 'christmas_2026_elf_dismissed_until';
export const ELF_DISMISS_COOLDOWN_MS = 15 * 60 * 1000;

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
