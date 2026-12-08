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

export function getScreenEdgeBubbleText(story, isLoggedIn) {
  if (!isLoggedIn) {
    return 'Psst! Winterrätsel ❄️';
  }
  if (!story) {
    return 'Wichtel-Quiz wartet!';
  }
  if (story.finale_completed) {
    return 'Eismaschine gerettet! ✨';
  }
  if (story.active_secret_station) {
    return `${story.active_secret_station.badge || 'Geheimspur'} wartet!`;
  }
  if (story.active_stage) {
    return `Etappe ${story.active_stage.stage_number} ist offen!`;
  }
  if (story.next_unlock_at) {
    return `Bonus-Quiz bis ${formatUnlockDateLabel(story.next_unlock_at)}!`;
  }
  return 'Wichtel-Quiz wartet!';
}

export function getElfRepeatIntervalMs(story) {
  if (story?.has_open_action) {
    return 125000;
  }
  return 240000;
}
