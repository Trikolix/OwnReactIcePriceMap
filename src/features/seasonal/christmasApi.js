const getApiBase = () => import.meta.env.VITE_API_BASE_URL;

const toJson = async (response) => {
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data?.error || data?.message || `HTTP ${response.status}`);
  }
  return data;
};

const createJsonRequest = (url, payload) => {
  if (!payload) {
    return fetch(url);
  }

  return fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });
};

export const fetchChristmasCampaignProgress = async (payload = null) => {
  const response = await createJsonRequest(`${getApiBase()}/api/christmas_elf_progress.php`, payload);
  return toJson(response);
};

export const advanceChristmasElfHop = async (payload = null) => {
  const response = await fetch(`${getApiBase()}/api/christmas_elf_hop.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload || {}),
  });
  return toJson(response);
};

export const claimChristmasDailyHint = async () => {
  const response = await fetch(`${getApiBase()}/api/christmas_elf_daily_hint.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  return toJson(response);
};

export const claimChristmasPhotoVoteHint = async () => {
  const response = await fetch(`${getApiBase()}/api/christmas_photo_vote_hint.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  return toJson(response);
};

export const discoverChristmasWorkshop = async () => {
  const response = await fetch(`${getApiBase()}/api/christmas_workshop_discover.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({}),
  });
  return toJson(response);
};

export const submitChristmasStoryAction = async (payload) => {
  const response = await fetch(`${getApiBase()}/api/christmas_story_action.php`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload || {}),
  });
  return toJson(response);
};
