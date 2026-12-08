import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { buildNotificationDeeplink } from '../../src/utils/notificationRouting.js';
import {
  formatUnlockDateLabel,
  getElfRepeatIntervalMs,
  getNextChristmasStepRecommendation,
  getScreenEdgeBubbleText,
  getSearchCompassProximity,
  hasChristmasAttentionDot,
  isElfDismissed,
  markElfDismissed,
} from '../../src/features/seasonal/christmasElfHelpers.js';

const require = createRequire(import.meta.url);
const { build } = require('esbuild');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function loadCampaignsModule() {
  const result = await build({
    entryPoints: [path.resolve(__dirname, '../../src/features/seasonal/campaigns.js')],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    plugins: [
      {
        name: 'stub-images',
        setup(builder) {
          builder.onResolve({ filter: /\.(png|jpe?g|svg|webp)$/i }, (args) => ({
            path: args.path,
            namespace: 'img-stub',
          }));
          builder.onLoad({ filter: /.*/, namespace: 'img-stub' }, (args) => ({
            contents: `module.exports = ${JSON.stringify(args.path)};`,
            loader: 'js',
          }));
        },
      },
    ],
  });

  const context = { module: { exports: {} }, exports: {} };
  vm.runInNewContext(result.outputFiles[0].text, context);
  return context.module.exports;
}

test('christmas_2026 is active in December 2026 and supersedes christmas_legacy', async () => {
  const {
    CAMPAIGN_STATUS,
    getCampaignDefinition,
    getCampaignStatus,
    getResolvedSeasonalCampaigns,
    getActionsOverviewCampaigns,
  } = await loadCampaignsModule();

  const xmasDef = getCampaignDefinition('christmas_2026');
  assert.equal(xmasDef?.mapRules?.elfMinZoom, 9);
  assert.equal(xmasDef?.api?.storyAction, '/api/christmas_story_action.php');

  const dec2026 = new Date('2026-12-05T14:30:00+01:00');
  assert.equal(getCampaignStatus('christmas_2026', dec2026), CAMPAIGN_STATUS.ACTIVE);
  assert.equal(getCampaignStatus('christmas_legacy', dec2026), CAMPAIGN_STATUS.ARCHIVED);

  const resolved = getResolvedSeasonalCampaigns(dec2026);
  assert.equal(resolved.visualTheme, 'christmas');
  assert.equal(resolved.featuredCampaign?.id, 'christmas_2026');

  const overviewIds = getActionsOverviewCampaigns(dec2026).map((c) => c.id);
  assert.ok(overviewIds.includes('christmas_2026'));

  const postSeason = new Date('2027-01-08T12:00:00+01:00');
  assert.equal(getCampaignStatus('christmas_2026', postSeason), CAMPAIGN_STATUS.RESULTS);
  assert.equal(getCampaignStatus('christmas_legacy', postSeason), CAMPAIGN_STATUS.ARCHIVED);

  const dec2027 = new Date('2027-12-05T12:00:00+01:00');
  assert.equal(getCampaignStatus('christmas_legacy', dec2027), CAMPAIGN_STATUS.ACTIVE);
});

test('notificationRouting resolves photo_challenge and engagement deeplinks', () => {
  assert.equal(
    buildNotificationDeeplink({ typ: 'photo_challenge', referenz_id: 17, zusatzdaten: '{}' }, 42),
    '/photo-challenge/17'
  );
  assert.equal(
    buildNotificationDeeplink(
      { typ: 'engagement', referenz_id: 202612, zusatzdaten: JSON.stringify({ deeplink: '/aktionen?campaign=christmas_2026' }) },
      42
    ),
    '/aktionen?campaign=christmas_2026'
  );
  assert.equal(
    buildNotificationDeeplink({ typ: 'engagement', referenz_id: 0, zusatzdaten: '{}' }, 42),
    '/challenge'
  );
});

test('christmasElfHelpers format dates, bubbles, compass proximity, next step, and dismiss cooldown cleanly', () => {
  assert.equal(formatUnlockDateLabel('2026-12-11 00:00:00'), '11.12.');
  assert.equal(getScreenEdgeBubbleText(null, false), 'Psst! Winterrätsel ❄️');
  assert.equal(getScreenEdgeBubbleText({ active_stage: { stage_number: 2 } }, true), 'Etappe 2 ist offen!');
  assert.equal(
    getScreenEdgeBubbleText({ active_secret_station: { badge: 'Eis-Spur 1' } }, true),
    'Eis-Spur 1 offen!'
  );
  assert.equal(
    getScreenEdgeBubbleText({ active_stage: { stage_number: 1 } }, true, { daily_hint_available: true, completed: false }),
    '🎁 Gratis-Tipp bereit!'
  );
  assert.equal(getElfRepeatIntervalMs({ has_open_action: true }), 140000);
  assert.equal(getElfRepeatIntervalMs({ has_open_action: false }), 260000);

  assert.equal(getSearchCompassProximity(6000, 3, 3).level, 'freezing');
  assert.equal(getSearchCompassProximity(2500, 3, 3).level, 'cool');
  assert.equal(getSearchCompassProximity(700, 3, 3).level, 'warm');
  assert.equal(getSearchCompassProximity(120, 2, 3).level, 'hot_zoom');
  assert.equal(getSearchCompassProximity(120, 4, 3).level, 'hot');

  assert.equal(hasChristmasAttentionDot({ finale_completed: true }, true), false);
  assert.equal(hasChristmasAttentionDot({ daily_hint_available: true }, true), true);

  const recDaily = getNextChristmasStepRecommendation({
    daily_hint_available: true,
    completed: false,
    story: { completed_stage: 0 },
  });
  assert.equal(recDaily?.actionType, 'claim_daily_hint');

  const recStation = getNextChristmasStepRecommendation({
    daily_hint_available: false,
    completed: false,
    story: { active_secret_station: { badge: 'Zutat 1' } },
  });
  assert.equal(recStation?.actionType, 'search_station_map');

  const mem = new Map();
  const storage = {
    getItem: (key) => mem.get(key) ?? null,
    setItem: (key, val) => mem.set(key, val),
  };
  assert.equal(isElfDismissed(storage, 1000), false);
  markElfDismissed(storage, 1000, 60000);
  assert.equal(isElfDismissed(storage, 30000), true);
  assert.equal(isElfDismissed(storage, 62000), false);
});
