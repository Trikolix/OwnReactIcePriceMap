import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import L from 'leaflet';
import { Marker, Popup, useMap, useMapEvents } from 'react-leaflet';
import SystemModal from '../../components/SystemModal';
import { buildPublicAssetUrl } from '../../utils/assets.jsx';
import {
  advanceChristmasElfHop,
  discoverChristmasWorkshop,
  fetchChristmasCampaignProgress,
} from './christmasApi';

const DEFAULT_WORKSHOP_LOCATION = {
  name: 'Geheime Weihnachts-Eiswerkstatt am Polarkreis (Rovaniemi, Lappland)',
  lat: 66.5436,
  lng: 25.8473,
  found: false,
};

const workshopIconUrl = buildPublicAssetUrl('/assets/santa-workshop.png');
const elfIconUrl = buildPublicAssetUrl('/assets/christmas_elf.png');
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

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

const elfIcon = L.divIcon({
  className: 'christmas-elf-standalone',
  html: `<img src="${elfIconUrl}" alt="" style="width:58px;height:58px;object-fit:contain;filter:drop-shadow(0 4px 6px rgba(20,30,22,.35))" />`,
  iconSize: [58, 58],
  iconAnchor: [38, 48],
});

const EMPTY_STATE = {
  loading: false,
  error: null,
  data: null,
};

const EMPTY_QUIZ_MODAL = {
  open: false,
  quiz: null,
  submitting: false,
  selectedIndex: null,
  result: null,
  error: null,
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

const createMapContext = (map, shops) => {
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
  };
};

const dispatchProgressEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:christmas-progress-updated', { detail }));
};

const ChristmasMapEncounter = ({
  enabled,
  visible,
  shops = [],
  standaloneElf = false,
  currentZoom,
  elfMinZoom = 11,
  workshopMinZoom = 6,
  isLoggedIn,
  setShowLoginModal,
  onStateChange,
}) => {
  const map = useMap();
  const [viewTick, setViewTick] = useState(0);
  const [state, setState] = useState(EMPTY_STATE);
  const [dialog, setDialog] = useState({ open: false, title: '', message: '' });
  const [quizModal, setQuizModal] = useState(EMPTY_QUIZ_MODAL);

  useMapEvents({
    moveend: () => setViewTick((tick) => tick + 1),
    zoomend: () => setViewTick((tick) => tick + 1),
  });

  const loadProgress = useCallback(async (withContext = true) => {
    if (!enabled || !isLoggedIn || (!standaloneElf && !shops.length)) {
      return null;
    }

    setState((previous) => ({ ...previous, loading: true, error: null }));
    try {
      const payload = withContext ? createMapContext(map, shops) : null;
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

    loadProgress(true);
  }, [enabled, isLoggedIn, shops.length, standaloneElf, loadProgress]);

  useEffect(() => {
    if (!enabled || !isLoggedIn || (!standaloneElf && !shops.length)) {
      return;
    }

    if (!state.data?.progress?.current_target) {
      loadProgress(true);
    }
  }, [enabled, isLoggedIn, shops.length, standaloneElf, state.data?.progress?.current_target, viewTick, loadProgress]);

  useEffect(() => {
    const handleUpdate = (event) => {
      if (event.detail?.data) {
        setState({ loading: false, error: null, data: event.detail.data });
        return;
      }
      loadProgress(true);
    };

    window.addEventListener('seasonal:christmas-progress-updated', handleUpdate);
    return () => {
      window.removeEventListener('seasonal:christmas-progress-updated', handleUpdate);
    };
  }, [loadProgress]);

  const currentTarget = state.data?.progress?.current_target || null;
  const workshop = state.data?.workshop
    || state.data?.progress?.workshop
    || DEFAULT_WORKSHOP_LOCATION;
  const elfVisible = useMemo(() => {
    if (!enabled || !visible || !isLoggedIn || !currentTarget || currentZoom < elfMinZoom) {
      return false;
    }

    return map.getBounds().contains([Number(currentTarget.lat), Number(currentTarget.lng)]);
  }, [enabled, visible, isLoggedIn, currentTarget, currentZoom, elfMinZoom, map, viewTick]);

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
      workshop: DEFAULT_WORKSHOP_LOCATION,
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

  const handleElfTrigger = useCallback(async () => {
    if (!isLoggedIn) {
      setShowLoginModal(true);
      return;
    }

    if (quizModal.open) {
      return;
    }

    let quiz = state.data?.progress?.current_quiz || null;
    if (!quiz) {
      const freshData = await loadProgress(true);
      quiz = freshData?.progress?.current_quiz || null;
    }

    if (!quiz) {
      openDialog('Wichtel unterwegs', 'Der Weihnachtswichtel bereitet gerade ein neues Rätsel vor. Versuch es gleich noch einmal.');
      return;
    }

    setQuizModal({
      open: true,
      quiz,
      submitting: false,
      selectedIndex: null,
      result: null,
      error: null,
    });
  }, [isLoggedIn, loadProgress, openDialog, quizModal.open, setShowLoginModal, state.data?.progress?.current_quiz]);

  const handleAnswerSelect = useCallback(async (optionIndex) => {
    if (!quizModal.quiz || quizModal.submitting || quizModal.result) {
      return;
    }

    setQuizModal((previous) => ({
      ...previous,
      submitting: true,
      selectedIndex: optionIndex,
      error: null,
    }));

    try {
      const data = await advanceChristmasElfHop({
        ...(createMapContext(map, shops) || {}),
        quiz_id: quizModal.quiz.id,
        answer_index: optionIndex,
      });

      if (data?.progress) {
        setState({ loading: false, error: null, data });
        dispatchProgressEvent({ data });
      }
      if (Array.isArray(data?.achievements) && data.achievements.length > 0) {
        window.dispatchEvent(new CustomEvent('new-awards', { detail: data.achievements }));
      }

      const fallbackResult = {
        quiz_id: quizModal.quiz.id,
        is_correct: data?.encounter_type === 'workshop',
        selected_index: optionIndex,
        correct_index: optionIndex,
        correct_option: quizModal.quiz.options?.[optionIndex] || '',
        fun_fact: '',
        reward_hint: data?.encounter_type === 'workshop' ? data?.hint : null,
        direction_text: data?.message || '',
      };

      setQuizModal((previous) => ({
        ...previous,
        submitting: false,
        result: data?.quiz_result || fallbackResult,
      }));
    } catch (error) {
      setQuizModal((previous) => ({
        ...previous,
        submitting: false,
        error: error.message || 'Die Antwort konnte gerade nicht geprüft werden.',
      }));
    }
  }, [map, quizModal.quiz, quizModal.result, quizModal.submitting, shops]);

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

    try {
      const data = await discoverChristmasWorkshop();
      if (data?.progress) {
        setState({ loading: false, error: null, data });
        dispatchProgressEvent({ data });
      }
      openDialog('Weihnachts-Eiswerkstatt entdeckt!', data?.message || 'Du hast die geheime Eiswerkstatt in Lappland gefunden.');
      if (Array.isArray(data?.achievements) && data.achievements.length > 0) {
        window.dispatchEvent(new CustomEvent('new-awards', { detail: data.achievements }));
      }
    } catch (error) {
      openDialog('Werkstatt eingeschneit', error.message || 'Die Werkstatt konnte gerade nicht betreten werden.');
    }
  }, [isLoggedIn, openDialog, setShowLoginModal]);

  if (!enabled || !visible) {
    return null;
  }

  const workshopVisible = currentZoom >= workshopMinZoom;
  const workshopPosition = [Number(workshop.lat), Number(workshop.lng)];

  const closeQuizModal = () => setQuizModal(EMPTY_QUIZ_MODAL);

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
      {workshopVisible && (
        <Marker position={workshopPosition} icon={workshopIcon} eventHandlers={{ click: handleWorkshopClick }}>
          <Popup>
            <div style={{ textAlign: 'center', minWidth: 220 }}>
              <h3 style={{ margin: '0 0 6px' }}>Weihnachts-Eiswerkstatt 2026</h3>
              <p style={{ margin: 0, lineHeight: 1.45 }}>
                Zwischen Rentieren, Polarlichtern und verschneiten Tannen am Polarkreis klappert die geheime Eis-Werkstatt in Lappland. Klick sie an, um den Secret Award zu sichern!
              </p>
            </div>
          </Popup>
        </Marker>
      )}

      {quizModal.open && quizModal.quiz && typeof document !== 'undefined' && createPortal(
        <QuizBackdrop onClick={closeQuizModal}>
          <QuizCard role="dialog" aria-modal="true" aria-labelledby="christmas-elf-quiz-title" onClick={(e) => e.stopPropagation()}>
            <QuizHeader>
              <QuizTitleWrap>
                <ElfBadgeImg src={elfIconUrl} alt="" />
                <div>
                  <CategoryPill>{quizModal.quiz.category}</CategoryPill>
                  <QuizTitle id="christmas-elf-quiz-title">Wichtel-Quiz</QuizTitle>
                </div>
              </QuizTitleWrap>
              <CloseButton type="button" onClick={closeQuizModal} aria-label="Quiz schließen">&times;</CloseButton>
            </QuizHeader>

            {!quizModal.result && (
              <QuizIntro>
                Beantworte die Frage richtig, und der Wichtel verrät dir einen Hinweis zur geheimen Eis-Werkstatt!
              </QuizIntro>
            )}

            <QuizQuestion>{quizModal.quiz.question}</QuizQuestion>

            <OptionsList>
              {(quizModal.quiz.options || []).map((optionText, index) => {
                const result = quizModal.result;
                const isSelected = quizModal.selectedIndex === index;
                const isCorrectOption = result ? Number(result.correct_index) === index : false;
                const isWrongSelected = Boolean(result && isSelected && !result.is_correct);

                return (
                  <OptionButton
                    key={`${quizModal.quiz.id}-${index}`}
                    type="button"
                    disabled={quizModal.submitting || Boolean(result)}
                    $correct={isCorrectOption}
                    $wrong={isWrongSelected}
                    $selected={isSelected}
                    onClick={() => handleAnswerSelect(index)}
                  >
                    <OptionLetter $correct={isCorrectOption} $wrong={isWrongSelected}>
                      {OPTION_LETTERS[index] || index + 1}
                    </OptionLetter>
                    <span>{optionText}</span>
                  </OptionButton>
                );
              })}
            </OptionsList>

            {quizModal.submitting && (
              <StatusNote>Der Wichtel prüft deine Antwort...</StatusNote>
            )}

            {quizModal.error && (
              <ErrorBanner>{quizModal.error}</ErrorBanner>
            )}

            {quizModal.result && (
              <ResultSection>
                <ResultBanner $correct={quizModal.result.is_correct}>
                  <strong>
                    {quizModal.result.is_correct
                      ? 'Richtig beantwortet! Der Wichtel rückt einen Hinweis heraus:'
                      : `Knapp daneben! Richtige Antwort: „${quizModal.result.correct_option}“`}
                  </strong>
                  {quizModal.result.is_correct && quizModal.result.reward_hint?.text && (
                    <RewardHintText>{quizModal.result.reward_hint.text}</RewardHintText>
                  )}
                  {!quizModal.result.is_correct && (
                    <MissNote>Diesmal gab es keinen Werkstatthinweis – such den Wichtel für die nächste Frage!</MissNote>
                  )}
                  {quizModal.result.direction_text && (
                    <DirectionNote>{quizModal.result.direction_text}</DirectionNote>
                  )}
                </ResultBanner>

                {quizModal.result.fun_fact && (
                  <FunFactBox>
                    <strong>Wusstest du schon?</strong> {quizModal.result.fun_fact}
                  </FunFactBox>
                )}

                <ContinueButton type="button" onClick={closeQuizModal}>
                  Weiter suchen
                </ContinueButton>
              </ResultSection>
            )}
          </QuizCard>
        </QuizBackdrop>,
        document.body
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

const QuizBackdrop = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.62);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
  z-index: 10000;
`;

const QuizCard = styled.div`
  width: min(500px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  background: linear-gradient(180deg, #fffdf9 0%, #fff7eb 100%);
  border: 2px solid #e6cfa9;
  border-radius: 18px;
  padding: 1.15rem;
  box-shadow: 0 20px 50px rgba(15, 23, 42, 0.35);
  color: #1f2937;
`;

const QuizHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
`;

const QuizTitleWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 0.7rem;
`;

const ElfBadgeImg = styled.img`
  width: 52px;
  height: 52px;
  object-fit: contain;
  border-radius: 12px;
  background: #1b4332;
  padding: 4px;
  flex-shrink: 0;
`;

const CategoryPill = styled.span`
  display: inline-block;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.74rem;
  font-weight: 800;
  letter-spacing: 0.03em;
  text-transform: uppercase;
`;

const QuizTitle = styled.h3`
  margin: 0.25rem 0 0;
  font-size: 1.15rem;
  color: #143326;
`;

const CloseButton = styled.button`
  border: none;
  background: transparent;
  color: #6b7280;
  font-size: 1.55rem;
  line-height: 1;
  cursor: pointer;
  padding: 0.1rem 0.3rem;
`;

const QuizIntro = styled.p`
  margin: 0.75rem 0 0;
  font-size: 0.88rem;
  color: #57534e;
  line-height: 1.42;
`;

const QuizQuestion = styled.p`
  margin: 0.85rem 0 0;
  font-size: 1.02rem;
  font-weight: 700;
  line-height: 1.45;
  color: #111827;
`;

const OptionsList = styled.div`
  margin-top: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

const OptionButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  width: 100%;
  text-align: left;
  padding: 0.65rem 0.8rem;
  border-radius: 12px;
  border: 2px solid ${({ $correct, $wrong, $selected }) => (
    $correct ? '#16a34a' : $wrong ? '#dc2626' : $selected ? '#991b1b' : '#e5d5bc'
  )};
  background: ${({ $correct, $wrong }) => (
    $correct ? '#dcfce7' : $wrong ? '#fee2e2' : '#ffffff'
  )};
  color: #1f2937;
  font-size: 0.92rem;
  font-weight: 600;
  line-height: 1.35;
  cursor: pointer;
  transition: transform 0.1s ease, border-color 0.15s ease;

  &:hover:not(:disabled) {
    border-color: #991b1b;
    background: #fffbeb;
  }

  &:disabled {
    cursor: default;
  }
`;

const OptionLetter = styled.span`
  width: 26px;
  height: 26px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 0.8rem;
  font-weight: 800;
  background: ${({ $correct, $wrong }) => (
    $correct ? '#16a34a' : $wrong ? '#dc2626' : '#f3e8d2'
  )};
  color: ${({ $correct, $wrong }) => (
    $correct || $wrong ? '#ffffff' : '#6b4212'
  )};
`;

const StatusNote = styled.p`
  margin: 0.75rem 0 0;
  font-size: 0.88rem;
  color: #4b5563;
`;

const ErrorBanner = styled.div`
  margin-top: 0.75rem;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: #fee2e2;
  color: #991b1b;
  font-size: 0.88rem;
  font-weight: 700;
`;

const ResultSection = styled.div`
  margin-top: 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
`;

const ResultBanner = styled.div`
  border-radius: 12px;
  padding: 0.8rem;
  background: ${({ $correct }) => ($correct ? '#ecfdf5' : '#fff1f2')};
  border: 1px solid ${({ $correct }) => ($correct ? '#86efac' : '#fecdd3')};
  color: ${({ $correct }) => ($correct ? '#064e3b' : '#881337')};
  font-size: 0.9rem;
  line-height: 1.45;
`;

const RewardHintText = styled.p`
  margin: 0.45rem 0 0;
  padding: 0.55rem 0.7rem;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid #bbf7d0;
  color: #14532d;
  font-weight: 700;
`;

const MissNote = styled.p`
  margin: 0.35rem 0 0;
  font-size: 0.86rem;
`;

const DirectionNote = styled.p`
  margin: 0.4rem 0 0;
  font-size: 0.84rem;
  opacity: 0.92;
`;

const FunFactBox = styled.div`
  border-radius: 12px;
  padding: 0.75rem;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e3a8a;
  font-size: 0.86rem;
  line-height: 1.45;
`;

const ContinueButton = styled.button`
  align-self: flex-end;
  border: none;
  border-radius: 999px;
  padding: 0.62rem 1.2rem;
  background: #1b4332;
  color: #ffffff;
  font-weight: 800;
  font-size: 0.9rem;
  cursor: pointer;
`;
