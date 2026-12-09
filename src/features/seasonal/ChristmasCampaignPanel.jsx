import { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useUser } from '../../context/UserContext';
import { CAMPAIGN_STATUS } from './campaigns';
import {
  formatUnlockDateLabel,
  getLatestChristmasMapViewport,
  getMapElfDirectionHint,
  getNextChristmasStepRecommendation,
  queueChristmasMapIntent,
} from './christmasElfHelpers';
import {
  claimChristmasDailyHint,
  claimChristmasPhotoVoteHint,
  fetchChristmasCampaignProgress,
} from './christmasApi';

const dispatchProgressEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:christmas-progress-updated', { detail }));
};

const HINT_STRENGTH_LABELS = {
  soft: { label: 'Erste Spur', bg: '#eff6ff', color: '#1e40af' },
  medium: { label: 'Deutlicher Tipp', bg: '#fef3c7', color: '#92400e' },
  strong: { label: 'Heißer Tipp', bg: '#ffedd5', color: '#9a3412' },
  very_strong: { label: 'Volltreffer-Tipp', bg: '#dcfce7', color: '#166534' },
};

const ChristmasCampaignPanel = ({ campaign, isLoggedIn, onLogin, onClose, archived = false }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { userPosition } = useUser();
  const [state, setState] = useState({
    loading: false,
    error: null,
    data: null,
  });
  const [hintState, setHintState] = useState({
    loading: false,
    message: '',
  });
  const [photoBonusState, setPhotoBonusState] = useState({
    loading: false,
    message: '',
    error: '',
  });
  const [showAllHints, setShowAllHints] = useState(false);
  const [showExtraStationClue, setShowExtraStationClue] = useState(false);

  const shouldLoadProgress = Boolean(
    campaign
    && (campaign.status === CAMPAIGN_STATUS.ACTIVE || campaign.status === CAMPAIGN_STATUS.RESULTS || archived)
    && isLoggedIn
  );

  useEffect(() => {
    if (!shouldLoadProgress) {
      setState({ loading: false, error: null, data: null });
      return undefined;
    }

    let isCancelled = false;
    const load = async () => {
      setState((previous) => ({ ...previous, loading: true, error: null }));
      try {
        const data = await fetchChristmasCampaignProgress();
        if (!isCancelled) {
          setState({ loading: false, error: null, data });
        }
      } catch (error) {
        if (!isCancelled) {
          setState({ loading: false, error: error.message, data: null });
        }
      }
    };

    load();

    const handleUpdate = (event) => {
      if (isCancelled) {
        return;
      }
      if (event.detail?.data) {
        setState({ loading: false, error: null, data: event.detail.data });
      } else {
        load();
      }
    };

    window.addEventListener('seasonal:christmas-progress-updated', handleUpdate);
    return () => {
      isCancelled = true;
      window.removeEventListener('seasonal:christmas-progress-updated', handleUpdate);
    };
  }, [shouldLoadProgress]);

  const progress = state.data?.progress || null;
  const totalHintsFound = progress ? Number(progress.total_hints_found || 0) : 0;
  const trackedHops = Number(progress?.hop_count || 0);
  const photoChallenge = progress?.photo_challenge || null;
  const adventLights = Array.isArray(progress?.advent_lights) ? progress.advent_lights : [];
  const winterActivity = progress?.winter_activity || null;
  const story = progress?.story || null;
  const workshop = progress?.workshop || null;
  const collectedHints = Array.isArray(progress?.collected_hints) ? progress.collected_hints : [];
  const collectedIngredients = Array.isArray(story?.collected_ingredients) ? story.collected_ingredients : [];
  const nextStep = useMemo(() => getNextChristmasStepRecommendation(progress), [progress]);

  const mapViewport = getLatestChristmasMapViewport();
  const referencePoint = mapViewport?.active && mapViewport.center
    ? mapViewport.center
    : (Array.isArray(userPosition) && userPosition.length === 2
      ? { lat: Number(userPosition[0]), lng: Number(userPosition[1]) }
      : null);

  const elfDirection = useMemo(() => {
    if (!progress) {
      return null;
    }
    return getMapElfDirectionHint(progress.current_target, referencePoint, {
      isOnMap: false,
      isLoggedIn,
      finaleCompleted: Boolean(progress.finale_completed),
    });
  }, [progress, referencePoint, isLoggedIn]);

  const handleGoToMap = () => {
    onClose?.();
    navigate('/');
  };

  const handleStartMapSearch = (targetType) => {
    onClose?.();
    if (location.pathname === '/') {
      window.dispatchEvent(new CustomEvent('seasonal:start-christmas-map-search', {
        detail: { targetType },
      }));
      return;
    }
    queueChristmasMapIntent({ type: 'start_search', targetType });
    navigate('/');
  };

  const handleRelocateElfOnMap = () => {
    onClose?.();
    if (location.pathname === '/') {
      window.dispatchEvent(new CustomEvent('seasonal:relocate-christmas-elf'));
      return;
    }
    queueChristmasMapIntent({ type: 'relocate_elf' });
    navigate('/');
  };

  const handleDailyHintClaim = async () => {
    try {
      setHintState({ loading: true, message: '' });
      const data = await claimChristmasDailyHint();
      setHintState({
        loading: false,
        message: data?.message || data?.hint?.text || 'Tageshinweis gespeichert.',
      });
      if (data?.progress) {
        dispatchProgressEvent({ data });
      }
    } catch (error) {
      setHintState({
        loading: false,
        message: error.message || 'Tageshinweis konnte nicht geladen werden.',
      });
    }
  };

  const handlePhotoVoteHintClaim = async () => {
    try {
      setPhotoBonusState({ loading: true, message: '', error: '' });
      const data = await claimChristmasPhotoVoteHint();
      setPhotoBonusState({
        loading: false,
        message: data?.message || data?.hint?.text || 'Bonus-Hinweis freigeschaltet.',
        error: '',
      });
      if (data?.progress) {
        dispatchProgressEvent({ data });
      }
    } catch (error) {
      setPhotoBonusState({
        loading: false,
        message: '',
        error: error.message || 'Bonus-Hinweis konnte nicht eingelöst werden.',
      });
    }
  };

  const photoChallengeTarget = photoChallenge?.active_challenge_id
    ? `/photo-challenge/${photoChallenge.active_challenge_id}`
    : '/photo-challenge';

  const visibleHints = useMemo(() => {
    const reversed = [...collectedHints].reverse();
    return showAllHints ? reversed : reversed.slice(0, 3);
  }, [collectedHints, showAllHints]);

  const renderNextStepAction = () => {
    if (!nextStep || nextStep.actionType === 'none') {
      return null;
    }
    if (nextStep.actionType === 'claim_daily_hint') {
      return (
        <NextStepCtaBtn type="button" disabled={hintState.loading} onClick={handleDailyHintClaim}>
          {hintState.loading ? 'Lade...' : (nextStep.ctaLabel || 'Gratis-Tipp holen')}
        </NextStepCtaBtn>
      );
    }
    if (nextStep.actionType === 'claim_photo_hint') {
      return (
        <NextStepCtaBtn type="button" disabled={photoBonusState.loading} onClick={handlePhotoVoteHintClaim}>
          {photoBonusState.loading ? 'Löse ein...' : (nextStep.ctaLabel || 'Bonus-Tipp einlösen')}
        </NextStepCtaBtn>
      );
    }
    if (nextStep.actionType === 'search_station_map') {
      return (
        <NextStepCtaBtn type="button" onClick={() => handleStartMapSearch('station')}>
          {nextStep.ctaLabel || 'Mit Kompass suchen'}
        </NextStepCtaBtn>
      );
    }
    if (nextStep.actionType === 'search_workshop_map') {
      return (
        <NextStepCtaBtn type="button" onClick={() => handleStartMapSearch('workshop')}>
          {nextStep.ctaLabel || 'Werkstatt suchen'}
        </NextStepCtaBtn>
      );
    }
    if (nextStep.actionType === 'focus_stage') {
      if (story?.active_stage?.stage_number === 6 && !story?.active_stage?.requires_workshop) {
        return (
          <NextStepCtaBtn type="button" onClick={() => handleStartMapSearch('workshop')}>
            🧭 Zur Werkstatt auf der Karte
          </NextStepCtaBtn>
        );
      }
      if (story?.active_stage?.stage_number === 3) {
        return (
          <NextStepCtaLink to={photoChallengeTarget} onClick={onClose}>
            📸 Zur Foto-Challenge
          </NextStepCtaLink>
        );
      }
      return (
        <NextStepCtaBtn type="button" onClick={handleGoToMap}>
          🧝 Wichtel auf der Karte finden
        </NextStepCtaBtn>
      );
    }
    return (
      <NextStepCtaBtn type="button" onClick={handleGoToMap}>
        🧝 Wichtel auf der Karte finden
      </NextStepCtaBtn>
    );
  };

  return (
    <PanelSection>
      <HeaderBadge>Weihnachtsaktion 2026 · Lappland-Edition</HeaderBadge>
      <SectionTitle>{campaign?.title || 'Weihnachtsaktion 2026'}</SectionTitle>

      {campaign?.status === CAMPAIGN_STATUS.UPCOMING && (
        <>
          <Lead>
            Ab dem 1. Dezember versteckt sich der Weihnachtswichtel auf der Karte und führt dich Schritt für Schritt zur umgezogenen Eis-Werkstatt 2026.
          </Lead>
          <SmallCard>
            <strong>Ziel der Wichteljagd</strong>
            <p>Finde den Wichtel auf der Karte für Rätsel & Tipps, sammle Hinweise über die Foto-Challenge und entdecke den neuen Standort hoch im Norden.</p>
          </SmallCard>
        </>
      )}

      {(campaign?.status === CAMPAIGN_STATUS.ACTIVE || campaign?.status === CAMPAIGN_STATUS.RESULTS || archived) && !isLoggedIn && (
        <>
          <Lead>
            Der Weihnachtswichtel ist unterwegs! Melde dich an, um seine Spur auf der Karte zu verfolgen, Foto-Challenge-Tipps einzutauschen und die Adventslichter zu entzünden.
          </Lead>
          <ActionButton type="button" onClick={onLogin}>Login / Registrieren</ActionButton>
        </>
      )}

      {(campaign?.status === CAMPAIGN_STATUS.ACTIVE || campaign?.status === CAMPAIGN_STATUS.RESULTS || archived) && isLoggedIn && (
        <>
          {state.loading && <Hint>Lade Weihnachtsfortschritt...</Hint>}
          {state.error && <Hint>{state.error}</Hint>}

          {progress && (
            <>
              {nextStep && nextStep.actionType !== 'none' && campaign?.status === CAMPAIGN_STATUS.ACTIVE && (
                <NextStepBanner>
                  <NextStepCopy>
                    <strong>🎯 Nächster Schritt ({nextStep.badge}): {nextStep.title}</strong>
                    <p>
                      {nextStep.actionType === 'focus_stage' || nextStep.actionType === 'open_quiz'
                        ? 'Finde den echten Wichtel hinter einer Eisdiele auf der Karte – dort warten Rätsel & Quizfragen auf dich.'
                        : nextStep.description}
                    </p>
                  </NextStepCopy>
                  {renderNextStepAction()}
                </NextStepBanner>
              )}

              <ProgressCard $done={Boolean(progress.finale_completed)}>
                <ProgressEyebrow>
                  {progress.finale_completed ? 'Abgeschlossen · Weihnachten 2026' : '🧝 Karten-Wichtel · Rätsel & Werkstatt-Spur'}
                </ProgressEyebrow>
                <ProgressHeadline>
                  {progress.finale_completed
                    ? 'Weihnachts-Eismaschine & Werkstatt gerettet!'
                    : progress.completed
                      ? 'Werkstatt gefunden – Zutaten-Finale wartet!'
                      : `Du hast den Wichtel ${trackedHops} Mal auf der Karte aufgespürt`}
                </ProgressHeadline>
                <Lead>
                  {progress.finale_completed
                    ? 'Alle 6 Etappen sind gelöst und die Weihnachts-Eiswerkstatt in Lappland ist entdeckt.'
                    : elfDirection?.detailText
                      || 'Finde den echten Weihnachtswichtel hinter einer Eisdiele auf der Karte – nur dort startet er sein Quiz & die Rätsel-Etappen.'}
                </Lead>
                <ProgressMeta>
                  <span>Wichtel-Sprünge: {trackedHops}</span>
                  <span>Quiz gelöst: {Number(progress.quiz_correct_count || 0)}</span>
                  <span>Werkstatt-Tipps: {totalHintsFound}</span>
                  <span>{progress.daily_hint_available ? '🎁 Tages-Tipp bereit' : '✓ Tages-Tipp abgeholt'}</span>
                </ProgressMeta>
                {campaign?.status === CAMPAIGN_STATUS.ACTIVE && !progress.finale_completed && (
                  <HeroActionsRow>
                    <HeroActionBtn type="button" onClick={handleGoToMap}>
                      🗺️ Wichtel auf der Karte suchen
                    </HeroActionBtn>
                    <HeroSecondaryBtn type="button" onClick={handleRelocateElfOnMap}>
                      📍 Wichtel in meine Nähe rufen
                    </HeroSecondaryBtn>
                  </HeroActionsRow>
                )}
              </ProgressCard>

              {story && (
                <StorySection>
                  <SubHeading>🧪 Mission 1 · Weltweite Zutaten-Jagd ({story.completed_stage}/{story.total_stages} Etappen · Finale-Award +250 EP)</SubHeading>
                  <Lead style={{ marginTop: 0, fontSize: '0.89rem', color: '#4b5563' }}>
                    {story.finale_completed
                      ? 'Geschafft! Du hast alle 5 Geheimzutaten weltweit eingesammelt und die Weihnachts-Eismaschine am Polarkreis wieder gestartet.'
                      : story.active_secret_station
                        ? `Zutaten-Spur freigeschaltet! Suche jetzt den blauen Eiskristall-Marker für Etappe ${story.active_stage?.stage_number || story.completed_stage + 1} auf der Weltkarte.`
                        : story.active_stage
                          ? `Aktive Etappe ${story.active_stage.stage_number}: ${story.active_stage.title} – lösbar direkt beim echten Wichtel auf der Karte.`
                          : `Etappe ${story.completed_stage + 1} öffnet am ${formatUnlockDateLabel(story.next_unlock_at)}.`}
                  </Lead>

                  {collectedIngredients.length > 0 && (
                    <IngredientsStrip aria-label="Gesammelte Geheimzutaten">
                      {collectedIngredients.map((item) => (
                        <IngredientChip key={item.id}>
                          <span>{item.emoji}</span>
                          <span>{item.name}</span>
                        </IngredientChip>
                      ))}
                    </IngredientsStrip>
                  )}

                  {campaign?.status === CAMPAIGN_STATUS.ACTIVE && story.active_secret_station && (
                    <ActiveStationCard>
                      <ActiveStationBadge>🌍 {story.active_secret_station.badge || 'Weltweite Zutaten-Spur'}</ActiveStationBadge>
                      <p style={{ margin: '0.35rem 0 0', fontSize: '0.86rem', color: '#1e3a8a', fontWeight: 600 }}>
                        {story.active_stage?.station_clue || 'Die nächste Geheimzutat wartet als blauer Eiskristall auf der Weltkarte.'}
                      </p>
                      {story.active_stage?.station_extra_clue && (
                        showExtraStationClue ? (
                          <ExtraStationClue>{story.active_stage.station_extra_clue}</ExtraStationClue>
                        ) : (
                          <InlineRevealBtn type="button" onClick={() => setShowExtraStationClue(true)}>
                            💡 Region & Stadt aufdecken
                          </InlineRevealBtn>
                        )
                      )}
                      <ButtonRow>
                        <StationSearchBtn type="button" onClick={() => handleStartMapSearch('station')}>
                          🧭 Zutaten-Spur mit Kompass suchen
                        </StationSearchBtn>
                      </ButtonRow>
                    </ActiveStationCard>
                  )}

                  <StoryStagesGrid>
                    {(story.stages_summary || []).map((stage) => {
                      const hasUnlockedStation = stage.status === 'active'
                        && Number(story.active_stage?.stage_number) === Number(stage.stage_number)
                        && Boolean(story.active_secret_station);
                      return (
                        <StoryStageCard key={stage.id} $status={stage.status}>
                          <StoryStageTop>
                            <span>{stage.status === 'completed' ? (stage.ingredient?.emoji || '✅') : stage.status === 'active' ? '✨' : '🔒'}</span>
                            <span>Etappe {stage.stage_number}</span>
                          </StoryStageTop>
                          <strong>{stage.title}</strong>
                          <small>
                            {stage.status === 'completed'
                              ? stage.ingredient?.name || 'Abgeschlossen'
                              : hasUnlockedStation
                                ? 'Zutaten-Spur offen (Karte)'
                                : stage.status === 'active'
                                  ? 'Beim Karten-Wichtel lösbar'
                                  : `Ab ${formatUnlockDateLabel(stage.unlock_at)}`}
                          </small>
                        </StoryStageCard>
                      );
                    })}
                  </StoryStagesGrid>
                </StorySection>
              )}

              <WorkshopSection $done={Boolean(progress.completed)}>
                <WorkshopHeaderRow>
                  <SubHeading style={{ margin: 0 }}>🏠 Mission 2 · Geheime Weihnachtswerkstatt</SubHeading>
                  <WorkshopBadge>Secret Award Level 4</WorkshopBadge>
                </WorkshopHeaderRow>

                {progress.completed ? (
                  <Lead style={{ fontSize: '0.88rem', color: '#065f46' }}>
                    <strong>Entdeckt!</strong> Du hast die geheime Weihnachts-Eiswerkstatt am Polarkreis gefunden.
                  </Lead>
                ) : workshop?.unlocked ? (
                  <>
                    <Lead style={{ fontSize: '0.88rem', color: '#143326' }}>
                      Die Werkstatt ist auf deiner Weltkarte sichtbar! Kombiniere deine gesammelten Tipps und starte den Suchkompass.
                    </Lead>
                    {campaign?.status === CAMPAIGN_STATUS.ACTIVE && (
                      <ButtonRow>
                        <WorkshopSearchBtn type="button" onClick={() => handleStartMapSearch('workshop')}>
                          🧭 Werkstatt mit Kompass suchen
                        </WorkshopSearchBtn>
                      </ButtonRow>
                    )}
                  </>
                ) : (
                  <WorkshopChecklist>
                    <span>
                      {(story?.completed_stage ?? 0) >= 1 ? '✅' : '⬜'} Etappe 1 der Zutaten-Jagd abgeschlossen ({Math.min(1, story?.completed_stage ?? 0)}/1)
                    </span>
                    <span>
                      {totalHintsFound >= 3 ? '✅' : '⬜'} Mindestens 3 Werkstatt-Tipps gesammelt ({Math.min(3, totalHintsFound)}/3)
                    </span>
                  </WorkshopChecklist>
                )}

                {collectedHints.length > 0 ? (
                  <LogbookCard>
                    <LogbookHeader>
                      <strong>📒 Dein Hinweise-Notizbuch ({collectedHints.length})</strong>
                      {collectedHints.length > 3 && (
                        <LogbookToggleBtn type="button" onClick={() => setShowAllHints((prev) => !prev)}>
                          {showAllHints ? 'Weniger anzeigen' : `Alle ${collectedHints.length} Tipps anzeigen`}
                        </LogbookToggleBtn>
                      )}
                    </LogbookHeader>
                    <LogbookList>
                      {visibleHints.map((entry, idx) => {
                        const badge = HINT_STRENGTH_LABELS[entry.strength] || HINT_STRENGTH_LABELS.soft;
                        return (
                          <LogbookEntry key={`${entry.text}-${idx}`}>
                            <StrengthBadge $bg={badge.bg} $color={badge.color}>{badge.label}</StrengthBadge>
                            <span>{entry.text}</span>
                          </LogbookEntry>
                        );
                      })}
                    </LogbookList>
                  </LogbookCard>
                ) : progress.hint?.text ? (
                  <LogbookCard>
                    <strong>📒 Erster Hinweis:</strong>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.85rem', color: '#374151' }}>{progress.hint.text}</p>
                  </LogbookCard>
                ) : null}
              </WorkshopSection>

              {campaign?.status === CAMPAIGN_STATUS.ACTIVE && (
                <CardGrid>
                  <SmallCard>
                    <strong>Tageshinweis vom Wichtel</strong>
                    <p>
                      Jeden Tag bekommst du hier einen neuen Hinweis auf das Versteck der Weihnachts-Eiswerkstatt 2026.
                    </p>
                    <ActionButton
                      type="button"
                      disabled={!progress.daily_hint_available || hintState.loading}
                      onClick={handleDailyHintClaim}
                    >
                      {hintState.loading
                        ? 'Wird geladen...'
                        : progress.daily_hint_available
                          ? 'Heutigen Hinweis holen'
                          : 'Hinweis heute schon geholt'}
                    </ActionButton>
                    {hintState.message && <Hint>{hintState.message}</Hint>}
                  </SmallCard>

                  <PhotoTurboCard>
                    <strong>Stimmen gegen Wichtel-Tipps</strong>
                    <p>
                      {photoChallenge?.active_challenges_count > 0
                        ? `Aktive Challenge${photoChallenge.active_challenge_title ? ` „${photoChallenge.active_challenge_title}“` : ''}: ${photoChallenge.campaign_votes_cast} Stimmen gezählt${photoChallenge.open_matches_remaining > 0 ? ` · ${photoChallenge.open_matches_remaining} Duelle offen` : ' · alle aktuellen Duelle gevotet'}.`
                        : `Stimme in der Foto-Challenge ab: Alle ${photoChallenge?.votes_per_bonus_hint || 5} Stimmen schalten einen starken Werkstatthinweis frei.`}
                    </p>
                    <ButtonRow>
                      <ActionButton
                        type="button"
                        disabled={!photoChallenge?.available_bonus_hints || photoBonusState.loading}
                        onClick={handlePhotoVoteHintClaim}
                      >
                        {photoBonusState.loading
                          ? 'Wird eingelöst...'
                          : photoChallenge?.available_bonus_hints > 0
                            ? `Bonus-Tipp einlösen (${photoChallenge.available_bonus_hints})`
                            : photoChallenge?.votes_until_next_hint > 0
                              ? `Noch ${photoChallenge.votes_until_next_hint} Votes bis Tipp`
                              : 'Alle Bonus-Tipps eingelöst'}
                      </ActionButton>
                      <ChallengeCta to={photoChallengeTarget} onClick={onClose}>
                        Zur Foto-Challenge
                      </ChallengeCta>
                    </ButtonRow>
                    {photoBonusState.message && <Hint>{photoBonusState.message}</Hint>}
                    {photoBonusState.error && <ErrorText>{photoBonusState.error}</ErrorText>}
                  </PhotoTurboCard>
                </CardGrid>
              )}

              {adventLights.length > 0 && (
                <AdventSection>
                  <SubHeading>Deine 4 Adventslichter</SubHeading>
                  <AdventGrid>
                    {adventLights.map((light) => (
                      <AdventCard key={light.id} $lit={light.lit}>
                        <AdventTop>
                          <CandleIcon aria-hidden="true">{light.lit ? '🕯️' : '❄️'}</CandleIcon>
                          <AdventCount $lit={light.lit}>
                            {light.current}/{light.target}
                          </AdventCount>
                        </AdventTop>
                        <strong>{light.title}</strong>
                        <p>{light.description}</p>
                        {light.bonus_winter_checkin && (
                          <BonusTag>Winter-Check-in Bonus aktiv</BonusTag>
                        )}
                      </AdventCard>
                    ))}
                  </AdventGrid>
                </AdventSection>
              )}

              <HolidayCard>
                <strong>Feiertags-Geschenk (23.12. – 01.01.)</strong>
                <p>
                  {winterActivity?.has_holiday_checkin_upgrade
                    ? 'Stark! Du hast das Feiertags-Geschenk inklusive Winter-Check-in-Upgrade freigeschaltet.'
                    : winterActivity?.has_holiday_present
                      ? 'Dein Weihnachtsgeschenk-Award ist gesichert. Mit einem Eis-Check-in zwischen 23.12. und 01.01. holst du dir das Upgrade!'
                      : 'Wer zwischen dem 23.12.2026 und 01.01.2027 in der App vorbeischaut, erhält den Feiertags-Award – mit einem echten Eis-Check-in gibt es das Upgrade.'}
                </p>
              </HolidayCard>
            </>
          )}

          {campaign?.status === CAMPAIGN_STATUS.RESULTS && (
            <Hint>
              Die Weihnachtsaktion 2026 ist beendet. Dein Fortschritt und deine Adventslichter bleiben hier als Erinnerung sichtbar.
            </Hint>
          )}
        </>
      )}
    </PanelSection>
  );
};

export default ChristmasCampaignPanel;

const PanelSection = styled.section`
  background: #ffffff;
  border-radius: 16px;
  border: 1px solid #eadcc9;
  box-shadow: 0 6px 20px rgba(45, 24, 16, 0.08);
  padding: 1.1rem;
  margin-top: 0.9rem;
`;

const HeaderBadge = styled.div`
  display: inline-block;
  padding: 0.24rem 0.65rem;
  border-radius: 999px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const SectionTitle = styled.h3`
  margin: 0.45rem 0 0.65rem;
  color: #1f2937;
`;

const SubHeading = styled.h4`
  margin: 0 0 0.55rem;
  color: #143326;
  font-size: 0.96rem;
`;

const Lead = styled.p`
  margin: 0.4rem 0 0;
  line-height: 1.5;
`;

const NextStepBanner = styled.div`
  margin-bottom: 0.85rem;
  padding: 0.85rem;
  border-radius: 14px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
  font-size: 0.86rem;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
`;

const NextStepCopy = styled.div`
  flex: 1 1 240px;

  p {
    margin: 0.28rem 0 0;
    color: #4b5563;
    line-height: 1.42;
  }
`;

const NextStepCtaBtn = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.52rem 0.92rem;
  background: #1b4332;
  color: #fffdf8;
  font-size: 0.83rem;
  font-weight: 800;
  cursor: pointer;
  white-space: nowrap;

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const NextStepCtaLink = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  border-radius: 999px;
  padding: 0.52rem 0.92rem;
  background: #1b4332;
  color: #fffdf8;
  font-size: 0.83rem;
  font-weight: 800;
  white-space: nowrap;
`;

const ProgressCard = styled.div`
  border-radius: 14px;
  padding: 1rem;
  background: ${({ $done }) => (
    $done
      ? 'linear-gradient(135deg, #ecfdf5 0%, #d1fae5 100%)'
      : 'linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%)'
  )};
  color: ${({ $done }) => ($done ? '#064e3b' : '#fffdf8')};
`;

const ProgressEyebrow = styled.div`
  font-size: 0.74rem;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  font-weight: 800;
  opacity: 0.9;
`;

const ProgressHeadline = styled.h4`
  margin: 0.35rem 0 0;
  font-size: 1.15rem;
`;

const ProgressMeta = styled.div`
  margin-top: 0.75rem;
  display: flex;
  justify-content: space-between;
  gap: 0.65rem;
  flex-wrap: wrap;
  font-weight: 700;
  font-size: 0.84rem;
`;

const HeroActionsRow = styled.div`
  margin-top: 0.85rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
`;

const HeroActionBtn = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.52rem 0.95rem;
  background: #fde68a;
  color: #78350f;
  font-weight: 800;
  font-size: 0.86rem;
  cursor: pointer;
`;

const HeroSecondaryBtn = styled.button`
  border: 1.5px solid rgba(255, 255, 255, 0.55);
  border-radius: 999px;
  padding: 0.48rem 0.92rem;
  background: rgba(255, 255, 255, 0.14);
  color: inherit;
  font-weight: 700;
  font-size: 0.84rem;
  cursor: pointer;
`;

const StorySection = styled.div`
  margin-top: 0.95rem;
`;

const IngredientsStrip = styled.div`
  margin-top: 0.55rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`;

const IngredientChip = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.28rem;
  padding: 0.26rem 0.58rem;
  border-radius: 999px;
  background: #ecfdf5;
  border: 1px solid #86efac;
  color: #065f46;
  font-size: 0.78rem;
  font-weight: 700;
`;

const ActiveStationCard = styled.div`
  margin-top: 0.65rem;
  padding: 0.82rem;
  border-radius: 13px;
  background: #eff6ff;
  border: 1px solid #93c5fd;
`;

const ActiveStationBadge = styled.span`
  display: inline-block;
  padding: 0.16rem 0.54rem;
  border-radius: 999px;
  background: #dbeafe;
  color: #1e40af;
  font-size: 0.73rem;
  font-weight: 800;
`;

const ExtraStationClue = styled.p`
  margin: 0.48rem 0 0;
  padding: 0.48rem 0.62rem;
  border-radius: 9px;
  background: #ffffff;
  border: 1px dashed #60a5fa;
  font-size: 0.82rem;
  color: #1e3a8a;
`;

const InlineRevealBtn = styled.button`
  margin-top: 0.45rem;
  border: none;
  background: transparent;
  color: #1d4ed8;
  font-size: 0.8rem;
  font-weight: 700;
  text-decoration: underline;
  padding: 0;
  cursor: pointer;
  display: block;
`;

const StationSearchBtn = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.54rem 0.95rem;
  background: #0369a1;
  color: #ffffff;
  font-size: 0.84rem;
  font-weight: 800;
  cursor: pointer;
`;

const StoryStagesGrid = styled.div`
  margin-top: 0.6rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.5rem;
`;

const StoryStageCard = styled.div`
  border-radius: 11px;
  padding: 0.65rem;
  border: 1px solid ${({ $status }) => (
    $status === 'completed' ? '#86efac' : $status === 'active' ? '#f59e0b' : '#e5d5bc'
  )};
  background: ${({ $status }) => (
    $status === 'completed' ? '#ecfdf5' : $status === 'active' ? '#fffbeb' : '#faf7f2'
  )};
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.8rem;

  small {
    color: #4b5563;
  }
`;

const StoryStageTop = styled.div`
  display: flex;
  justify-content: space-between;
  font-weight: 800;
  color: #143326;
`;

const WorkshopSection = styled.div`
  margin-top: 0.95rem;
  border-radius: 14px;
  padding: 0.9rem;
  background: ${({ $done }) => ($done ? '#f0fdf4' : '#faf7f2')};
  border: 1px solid ${({ $done }) => ($done ? '#bbf7d0' : '#e7dcc8')};
`;

const WorkshopHeaderRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.45rem;
`;

const WorkshopBadge = styled.span`
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #fef3c7;
  color: #92400e;
  font-size: 0.72rem;
  font-weight: 800;
`;

const WorkshopChecklist = styled.div`
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  font-size: 0.84rem;
  color: #374151;
`;

const WorkshopSearchBtn = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.54rem 0.95rem;
  background: #1b4332;
  color: #ffffff;
  font-size: 0.84rem;
  font-weight: 800;
  cursor: pointer;
`;

const LogbookCard = styled.div`
  margin-top: 0.7rem;
  padding: 0.75rem;
  border-radius: 11px;
  background: #ffffff;
  border: 1px solid #eadcc9;
`;

const LogbookHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
  font-size: 0.88rem;
  color: #143326;
`;

const LogbookToggleBtn = styled.button`
  border: none;
  background: transparent;
  color: #991b1b;
  font-size: 0.78rem;
  font-weight: 700;
  text-decoration: underline;
  cursor: pointer;
  padding: 0;
`;

const LogbookList = styled.div`
  margin-top: 0.5rem;
  display: flex;
  flex-direction: column;
  gap: 0.42rem;
`;

const LogbookEntry = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.45rem;
  font-size: 0.83rem;
  line-height: 1.4;
  color: #374151;
`;

const StrengthBadge = styled.span`
  flex-shrink: 0;
  padding: 0.14rem 0.48rem;
  border-radius: 999px;
  font-size: 0.7rem;
  font-weight: 800;
  background: ${({ $bg }) => $bg};
  color: ${({ $color }) => $color};
`;

const AdventSection = styled.div`
  margin-top: 0.95rem;
`;

const AdventGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 0.65rem;
`;

const AdventCard = styled.div`
  border-radius: 12px;
  padding: 0.75rem;
  background: ${({ $lit }) => ($lit ? '#fffbeb' : '#f8fafc')};
  border: 1px solid ${({ $lit }) => ($lit ? '#f59e0b' : '#e2e8f0')};
  display: flex;
  flex-direction: column;
  gap: 0.28rem;

  strong {
    color: #1f2937;
    font-size: 0.9rem;
  }

  p {
    margin: 0;
    color: #57534e;
    font-size: 0.8rem;
    line-height: 1.38;
  }
`;

const AdventTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
`;

const CandleIcon = styled.span`
  font-size: 1.2rem;
`;

const AdventCount = styled.span`
  padding: 0.14rem 0.48rem;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 800;
  background: ${({ $lit }) => ($lit ? '#fef3c7' : '#e2e8f0')};
  color: ${({ $lit }) => ($lit ? '#92400e' : '#475569')};
`;

const BonusTag = styled.span`
  margin-top: 0.25rem;
  display: inline-block;
  align-self: flex-start;
  padding: 0.16rem 0.48rem;
  border-radius: 999px;
  background: #dcfce7;
  color: #166534;
  font-size: 0.72rem;
  font-weight: 800;
`;

const CardGrid = styled.div`
  margin-top: 0.9rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 0.75rem;
`;

const SmallCard = styled.div`
  border-radius: 12px;
  background: #fff8eb;
  border: 1px solid #f5dfc0;
  padding: 0.9rem;

  p {
    margin: 0.42rem 0 0;
    line-height: 1.45;
    font-size: 0.88rem;
    color: #4b3b24;
  }
`;

const PhotoTurboCard = styled(SmallCard)`
  background: #fef2f2;
  border-color: #fecaca;
`;

const HolidayCard = styled(SmallCard)`
  margin-top: 0.85rem;
  background: #f0fdf4;
  border-color: #bbf7d0;
`;

const ButtonRow = styled.div`
  margin-top: 0.75rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  align-items: center;
`;

const ActionButton = styled.button`
  margin-top: 0.75rem;
  border: none;
  border-radius: 999px;
  padding: 0.6rem 0.95rem;
  background: #991b1b;
  color: #fffdf8;
  font-weight: 800;
  font-size: 0.86rem;
  cursor: pointer;

  ${ButtonRow} & {
    margin-top: 0;
  }

  &:disabled {
    opacity: 0.55;
    cursor: default;
  }
`;

const ChallengeCta = styled(Link)`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  border-radius: 999px;
  padding: 0.58rem 0.9rem;
  background: #14532d;
  color: #ffffff;
  font-weight: 800;
  font-size: 0.84rem;
`;

const Hint = styled.p`
  margin: 0.65rem 0 0;
  color: #57534e;
  font-size: 0.86rem;
`;

const ErrorText = styled.p`
  margin: 0.65rem 0 0;
  color: #b91c1c;
  font-size: 0.86rem;
  font-weight: 700;
`;
