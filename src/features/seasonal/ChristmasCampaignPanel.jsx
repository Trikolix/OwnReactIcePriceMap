import { useEffect, useMemo, useState } from 'react';
import styled from 'styled-components';
import { Link, useNavigate } from 'react-router-dom';
import { CAMPAIGN_STATUS } from './campaigns';
import {
  formatUnlockDateLabel,
  getNextChristmasStepRecommendation,
} from './christmasElfHelpers';
import {
  claimChristmasDailyHint,
  claimChristmasPhotoVoteHint,
  fetchChristmasCampaignProgress,
} from './christmasApi';

const dispatchProgressEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:christmas-progress-updated', { detail }));
};

const ChristmasCampaignPanel = ({ campaign, isLoggedIn, onLogin, onClose, archived = false }) => {
  const navigate = useNavigate();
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
  const nextStep = useMemo(() => getNextChristmasStepRecommendation(progress), [progress]);

  const infoText = useMemo(() => {
    if (!progress) {
      return null;
    }
    if (progress.completed) {
      return 'Die Weihnachts-Eiswerkstatt in Lappland ist gefunden. Der Secret Award für 2026 ist gesichert!';
    }
    return `Du hast den Weihnachtswichtel bereits ${trackedHops} Mal aufgespürt. Tipp ihn auf der Karte an, beantworte seine Quizfrage zu Weihnachten, Eis & Winter richtig und sammle so neue Hinweise nach Lappland.`;
  }, [progress, trackedHops]);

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
            <p>Sammle Hinweise über die Karte und die laufende Foto-Challenge und entdecke den neuen Standort hoch im Norden.</p>
          </SmallCard>
        </>
      )}

      {(campaign?.status === CAMPAIGN_STATUS.ACTIVE || campaign?.status === CAMPAIGN_STATUS.RESULTS || archived) && !isLoggedIn && (
        <>
          <Lead>
            Der Weihnachtswichtel ist unterwegs! Melde dich an, um seine Spur nach Lappland zu verfolgen, Foto-Challenge-Tipps einzutauschen und die Adventslichter zu entzünden.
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
                <TwoMissionsBanner>
                  <strong>🎯 Dein nächster Schritt ({nextStep.badge}): {nextStep.title}</strong>
                  <p style={{ margin: '0.3rem 0 0', color: '#4b5563' }}>{nextStep.description}</p>
                </TwoMissionsBanner>
              )}

              <ProgressCard $done={progress.completed}>
                <ProgressEyebrow>
                  {progress.completed ? 'Mission 2 erfüllt · Secret Award Level 4' : '🏠 Mission 2 · Geheime Weihnachtswerkstatt (Award Level 4)'}
                </ProgressEyebrow>
                <ProgressHeadline>
                  {progress.completed
                    ? 'Weihnachts-Eiswerkstatt am Polarkreis entdeckt!'
                    : workshop?.unlocked
                      ? 'Werkstatt ist jetzt auf deiner Weltkarte sichtbar!'
                      : `Werkstatt-Freischaltung: Etappe ${Math.min(1, story?.completed_stage ?? 0)}/1 · Tipps ${Math.min(3, totalHintsFound)}/3`}
                </ProgressHeadline>
                {infoText && <Lead>{infoText}</Lead>}
                {collectedHints.length > 0 ? (
                  <ActiveHintBox>
                    <strong>📒 Deine gesammelten Werkstatt-Tipps ({collectedHints.length}):</strong>
                    <ul style={{ margin: '0.35rem 0 0', paddingLeft: '1.1rem' }}>
                      {[...collectedHints].slice(-3).reverse().map((entry, idx) => (
                        <li key={idx}>{entry.text}</li>
                      ))}
                    </ul>
                  </ActiveHintBox>
                ) : progress.hint?.text ? (
                  <ActiveHintBox>
                    <strong>Werkstatt-Tipp:</strong> {progress.hint.text}
                  </ActiveHintBox>
                ) : null}
                <ProgressMeta>
                  <span>Wichtel-Sprünge: {trackedHops}</span>
                  <span>Quiz gelöst: {Number(progress.quiz_correct_count || 0)}</span>
                  <span>Werkstatt-Tipps: {totalHintsFound}</span>
                  <span>{progress.daily_hint_available ? '🎁 Tages-Tipp bereit' : '✓ Tages-Tipp abgeholt'}</span>
                </ProgressMeta>
                {campaign?.status === CAMPAIGN_STATUS.ACTIVE && (
                  <HeroActionsRow>
                    <HeroActionBtn
                      type="button"
                      onClick={() => {
                        onClose?.();
                        window.dispatchEvent(new CustomEvent('seasonal:open-christmas-riddle', {
                          detail: { source: 'panel', initialTab: 'ingredients', data: state.data },
                        }));
                      }}
                    >
                      🧪 Zutaten-Jagd & Quiz öffnen
                    </HeroActionBtn>
                    {workshop?.unlocked && !progress.completed && (
                      <HeroSecondaryBtn
                        type="button"
                        onClick={() => {
                          onClose?.();
                          navigate('/');
                          window.setTimeout(() => {
                            window.dispatchEvent(new CustomEvent('seasonal:start-christmas-map-search', {
                              detail: { targetType: 'workshop' },
                            }));
                          }, 180);
                        }}
                      >
                        🧭 Werkstatt mit Kompass suchen
                      </HeroSecondaryBtn>
                    )}
                    {!progress.finale_completed && (
                      <HeroSecondaryBtn
                        type="button"
                        onClick={() => {
                          onClose?.();
                          navigate('/');
                          window.setTimeout(() => {
                            window.dispatchEvent(new CustomEvent('seasonal:relocate-christmas-elf'));
                          }, 250);
                        }}
                      >
                        Wichtel in meiner Nähe rufen
                      </HeroSecondaryBtn>
                    )}
                  </HeroActionsRow>
                )}
              </ProgressCard>

              {story && (
                <StorySection>
                  <SubHeading>🧪 Mission 1 · Weltweite Zutaten-Jagd ({story.completed_stage}/{story.total_stages} Etappen · Finale-Award +250 EP)</SubHeading>
                  <Lead style={{ marginTop: 0, fontSize: '0.89rem', color: '#4b5563' }}>
                    {story.finale_completed
                      ? 'Geschafft! Du hast alle 5 Geheimzutaten weltweit eingesammelt und die Weihnachts-Eismaschine am Polarkreis wieder gestartet.'
                      : story.active_stage
                        ? `Aktive Etappe ${story.active_stage.stage_number}: ${story.active_stage.title}. Spätstarter holen vergangene Etappen ohne Wartezeit auf!`
                        : `Etappe ${story.completed_stage + 1} öffnet am ${formatUnlockDateLabel(story.next_unlock_at)}.`}
                  </Lead>
                  <StoryStagesGrid>
                    {(story.stages_summary || []).map((stage) => (
                      <StoryStageCard key={stage.id} $status={stage.status}>
                        <StoryStageTop>
                          <span>{stage.status === 'completed' ? (stage.ingredient?.emoji || '✅') : stage.status === 'active' ? '✨' : '🔒'}</span>
                          <span>Etappe {stage.stage_number}</span>
                        </StoryStageTop>
                        <strong>{stage.title}</strong>
                        <small>
                          {stage.status === 'completed'
                            ? stage.ingredient?.name || 'Abgeschlossen'
                            : stage.status === 'active'
                              ? 'Jetzt lösbar'
                              : `Ab ${formatUnlockDateLabel(stage.unlock_at)}`}
                        </small>
                      </StoryStageCard>
                    ))}
                  </StoryStagesGrid>
                  {workshop && !workshop.unlocked && (
                    <Hint>
                      Hinweis zur Trennung: Die Lappland-Werkstatt (Mission 2) erscheint erst auf der Karte, wenn Etappe 1 gelöst wurde und mindestens 3 Werkstatt-Tipps gesammelt wurden (Etappe {story.completed_stage}/1 · Tipps {totalHintsFound}/3).
                    </Hint>
                  )}
                </StorySection>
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
  font-size: 1.18rem;
`;

const ActiveHintBox = styled.div`
  margin-top: 0.7rem;
  padding: 0.65rem 0.8rem;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.14);
  border: 1px solid rgba(255, 255, 255, 0.24);
  font-size: 0.9rem;
  line-height: 1.45;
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

const MapCta = styled(Link)`
  display: inline-flex;
  margin-top: 0.85rem;
  align-items: center;
  justify-content: center;
  text-decoration: none;
  border-radius: 999px;
  padding: 0.62rem 1.05rem;
  background: #f59e0b;
  color: #291800;
  font-weight: 800;
  font-size: 0.9rem;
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

const TwoMissionsBanner = styled.div`
  margin-bottom: 0.85rem;
  padding: 0.85rem;
  border-radius: 14px;
  background: #fffbeb;
  border: 1px solid #fde68a;
  color: #78350f;
  font-size: 0.86rem;
`;

const MissionExplainGrid = styled.div`
  margin-top: 0.55rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 0.55rem;
`;

const MissionExplainItem = styled.div`
  padding: 0.6rem 0.7rem;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #f3e8d2;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  color: #374151;
  line-height: 1.4;

  strong {
    color: #143326;
  }
`;
