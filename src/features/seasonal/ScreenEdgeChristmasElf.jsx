import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import { useUser } from '../../context/UserContext';
import LoginModal from '../../LoginModal';
import { buildPublicAssetUrl } from '../../utils/assets.jsx';
import { CAMPAIGN_STATUS, getCampaignStatus } from './campaigns';
import { fetchChristmasCampaignProgress } from './christmasApi';
import {
  getElfRepeatIntervalMs,
  getLatestChristmasMapViewport,
  getMapElfDirectionHint,
  isElfDismissed,
  markElfDismissed,
  pickRandomElfEdgePlacement,
} from './christmasElfHelpers';
import ChristmasRiddleModal from './ChristmasRiddleModal';

const elfIconUrl = buildPublicAssetUrl('/assets/christmas_elf.png');

const dispatchProgressEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:christmas-progress-updated', { detail }));
};

export default function ScreenEdgeChristmasElf() {
  const { isLoggedIn, userPosition } = useUser();
  const navigate = useNavigate();
  const location = useLocation();
  const isOnMap = location.pathname === '/';
  const isActive = getCampaignStatus('christmas_2026') === CAMPAIGN_STATUS.ACTIVE;

  const [progressData, setProgressData] = useState(null);
  const [mapViewport, setMapViewport] = useState(() => getLatestChristmasMapViewport());
  const [peeking, setPeeking] = useState(false);
  const [hintCardOpen, setHintCardOpen] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [placement, setPlacement] = useState({ side: 'left', topPct: 48, leftPct: null });
  const [modalState, setModalState] = useState({
    open: false,
    source: 'map_elf',
    initialTab: null,
    mapContext: null,
    initialMessage: '',
  });
  const [showLoginModal, setShowLoginModal] = useState(false);
  const lastSideRef = useRef(null);

  const loadProgress = useCallback(async () => {
    if (!isActive || !isLoggedIn) {
      setProgressData(null);
      return null;
    }

    try {
      const data = await fetchChristmasCampaignProgress(null);
      setProgressData(data);
      return data;
    } catch {
      return null;
    }
  }, [isActive, isLoggedIn]);

  useEffect(() => {
    const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    setDismissed(isElfDismissed(storage));
    loadProgress();
  }, [loadProgress]);

  useEffect(() => {
    if (!isActive) {
      return undefined;
    }

    const handleProgressUpdate = (event) => {
      if (event.detail?.data) {
        setProgressData(event.detail.data);
      } else {
        loadProgress();
      }
    };

    const handleViewportUpdate = (event) => {
      setMapViewport(event.detail || getLatestChristmasMapViewport());
    };

    const handleOpenRiddle = async (event) => {
      const detail = event.detail || {};
      setPeeking(false);
      setHintCardOpen(false);
      if (detail.data) {
        setProgressData(detail.data);
      } else if (isLoggedIn && !progressData) {
        await loadProgress();
      }
      setModalState({
        open: true,
        source: detail.source || 'map_elf',
        initialTab: detail.initialTab || null,
        mapContext: detail.mapContext || null,
        initialMessage: detail.initialMessage || '',
      });
    };

    window.addEventListener('seasonal:christmas-progress-updated', handleProgressUpdate);
    window.addEventListener('seasonal:christmas-map-viewport', handleViewportUpdate);
    window.addEventListener('seasonal:open-christmas-riddle', handleOpenRiddle);
    return () => {
      window.removeEventListener('seasonal:christmas-progress-updated', handleProgressUpdate);
      window.removeEventListener('seasonal:christmas-map-viewport', handleViewportUpdate);
      window.removeEventListener('seasonal:open-christmas-riddle', handleOpenRiddle);
    };
  }, [isActive, isLoggedIn, loadProgress, progressData]);

  const progress = progressData?.progress || null;
  const story = progress?.story || null;
  const finaleCompleted = Boolean(progress?.finale_completed);

  useEffect(() => {
    if (!isActive || finaleCompleted || modalState.open || hintCardOpen || dismissed) {
      setPeeking(false);
      return undefined;
    }

    const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    if (isElfDismissed(storage)) {
      setDismissed(true);
      return undefined;
    }

    let hideTimeout = null;
    let repeatTimer = null;

    const triggerPeek = () => {
      if (isElfDismissed(storage)) {
        setDismissed(true);
        return;
      }

      const nextPlacement = pickRandomElfEdgePlacement(Math.random, lastSideRef.current);
      lastSideRef.current = nextPlacement.side;
      setPlacement(nextPlacement);
      setPeeking(true);

      if (hideTimeout) {
        window.clearTimeout(hideTimeout);
      }
      hideTimeout = window.setTimeout(() => {
        setPeeking(false);
      }, 14000);
    };

    const initialDelayMs = isLoggedIn ? 10000 : 16000;
    const initialTimer = window.setTimeout(() => {
      triggerPeek();
      repeatTimer = window.setInterval(triggerPeek, getElfRepeatIntervalMs(story));
    }, initialDelayMs);

    return () => {
      window.clearTimeout(initialTimer);
      if (hideTimeout) {
        window.clearTimeout(hideTimeout);
      }
      if (repeatTimer) {
        window.clearInterval(repeatTimer);
      }
    };
  }, [isActive, finaleCompleted, isLoggedIn, modalState.open, hintCardOpen, dismissed, story]);

  if (!isActive) {
    return null;
  }

  const effectiveTarget = (isOnMap && mapViewport?.active && mapViewport.currentTarget)
    ? mapViewport.currentTarget
    : (progress?.current_target || null);

  const referencePoint = (isOnMap && mapViewport?.active && mapViewport.center)
    ? mapViewport.center
    : (Array.isArray(userPosition) && userPosition.length === 2
      ? { lat: Number(userPosition[0]), lng: Number(userPosition[1]) }
      : null);

  const directionHint = getMapElfDirectionHint(effectiveTarget, referencePoint, {
    isOnMap,
    elfVisible: Boolean(isOnMap && mapViewport?.active && mapViewport.elfVisible),
    targetInBounds: Boolean(isOnMap && mapViewport?.active && mapViewport.targetInBounds),
    currentZoom: mapViewport?.zoom ?? 12,
    elfMinZoom: mapViewport?.elfMinZoom ?? 9,
    isLoggedIn,
    finaleCompleted,
  });

  const handleDismissPeek = (event) => {
    event.stopPropagation();
    const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    markElfDismissed(storage);
    setPeeking(false);
    setHintCardOpen(false);
    setDismissed(true);
  };

  const handleElfClick = () => {
    setPeeking(false);
    setHintCardOpen(true);
    if (isLoggedIn && !progressData) {
      loadProgress();
    }
  };

  const handleGoToMap = () => {
    setHintCardOpen(false);
    navigate('/');
  };

  const handleRelocateOnMap = () => {
    setHintCardOpen(false);
    window.dispatchEvent(new CustomEvent('seasonal:relocate-christmas-elf'));
  };

  return (
    <>
      {peeking && !hintCardOpen && !modalState.open && directionHint && typeof document !== 'undefined' && createPortal(
        <PeekWrapper $side={placement.side} $topPct={placement.topPct} $leftPct={placement.leftPct}>
          <BubbleButton type="button" onClick={handleElfClick}>
            <span>{directionHint.bubbleText}</span>
          </BubbleButton>
          <ElfDockRow $side={placement.side}>
            <DismissBtn
              type="button"
              onClick={handleDismissPeek}
              aria-label="Rand-Wichtel ausblenden"
              title="Für 15 Minuten ausblenden"
            >
              ×
            </DismissBtn>
            <ElfClickArea type="button" onClick={handleElfClick} aria-label="Richtungshinweis zum Karten-Wichtel anzeigen">
              <PeekElfImg src={elfIconUrl} alt="Weihnachtswichtel" $side={placement.side} />
            </ElfClickArea>
          </ElfDockRow>
        </PeekWrapper>,
        document.body
      )}

      {hintCardOpen && !modalState.open && directionHint && typeof document !== 'undefined' && createPortal(
        <DirectionHintBackdrop onClick={() => setHintCardOpen(false)}>
          <DirectionHintCard
            role="dialog"
            aria-modal="true"
            aria-labelledby="xmas-edge-hint-title"
            onClick={(event) => event.stopPropagation()}
          >
            <DirectionHintHeader>
              <DirectionElfAvatar src={elfIconUrl} alt="" />
              <div>
                <DirectionEyebrow>Wichtel-Wegweiser · Weihnachtsaktion 2026</DirectionEyebrow>
                <DirectionTitle id="xmas-edge-hint-title">{directionHint.title}</DirectionTitle>
              </div>
              <DirectionCloseBtn
                type="button"
                onClick={() => setHintCardOpen(false)}
                aria-label="Hinweis schließen"
              >
                ×
              </DirectionCloseBtn>
            </DirectionHintHeader>

            <DirectionBody>{directionHint.detailText}</DirectionBody>

            <DirectionActions>
              {directionHint.needsLogin ? (
                <>
                  <DirectionSecondaryBtn type="button" onClick={() => setHintCardOpen(false)}>
                    Schließen
                  </DirectionSecondaryBtn>
                  <DirectionPrimaryBtn
                    type="button"
                    onClick={() => {
                      setHintCardOpen(false);
                      setShowLoginModal(true);
                    }}
                  >
                    Jetzt anmelden
                  </DirectionPrimaryBtn>
                </>
              ) : !isOnMap ? (
                <>
                  <DirectionSecondaryBtn type="button" onClick={() => setHintCardOpen(false)}>
                    Verstanden
                  </DirectionSecondaryBtn>
                  <DirectionPrimaryBtn type="button" onClick={handleGoToMap}>
                    🗺️ Zur Karte
                  </DirectionPrimaryBtn>
                </>
              ) : (
                <>
                  {(directionHint.isFar || directionHint.directionKey === 'unknown') && (
                    <DirectionSecondaryBtn type="button" onClick={handleRelocateOnMap}>
                      📍 Wichtel in meine Nähe rufen
                    </DirectionSecondaryBtn>
                  )}
                  <DirectionPrimaryBtn type="button" onClick={() => setHintCardOpen(false)}>
                    Alles klar!
                  </DirectionPrimaryBtn>
                </>
              )}
            </DirectionActions>
          </DirectionHintCard>
        </DirectionHintBackdrop>,
        document.body
      )}

      <ChristmasRiddleModal
        open={modalState.open}
        source={modalState.source}
        initialTab={modalState.initialTab}
        mapContext={modalState.mapContext}
        initialMessage={modalState.initialMessage}
        progress={progress}
        isLoggedIn={isLoggedIn}
        onOpenLogin={() => setShowLoginModal(true)}
        onClose={() => setModalState((prev) => ({ ...prev, open: false, initialTab: null, initialMessage: '' }))}
        onProgressUpdated={(data) => {
          setProgressData(data);
          dispatchProgressEvent({ data });
        }}
        onNavigate={(path, searchTarget = null) => {
          navigate(path);
          if (searchTarget) {
            window.setTimeout(() => {
              window.dispatchEvent(new CustomEvent('seasonal:start-christmas-map-search', {
                detail: { targetType: searchTarget },
              }));
            }, 120);
          }
        }}
      />

      {showLoginModal && <LoginModal setShowLoginModal={setShowLoginModal} />}
    </>
  );
}

const slideInRight = keyframes`
  from {
    transform: translateX(70px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
`;

const slideInLeft = keyframes`
  from {
    transform: translateX(-70px);
    opacity: 0;
  }
  to {
    transform: translateX(0);
    opacity: 1;
  }
`;

const slideInBottom = keyframes`
  from {
    transform: translate(-50%, 70px);
    opacity: 0;
  }
  to {
    transform: translate(-50%, 0);
    opacity: 1;
  }
`;

const gentleBob = keyframes`
  0%, 100% {
    transform: translateY(0px);
  }
  50% {
    transform: translateY(-4px);
  }
`;

const PeekWrapper = styled.div`
  position: fixed;
  z-index: 950;
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  pointer-events: none;

  ${({ $side, $topPct, $leftPct }) => {
    if ($side === 'left') {
      return `
        left: 0;
        top: ${$topPct ?? 48}%;
        align-items: flex-start;
      `;
    }
    if ($side === 'bottom') {
      return `
        bottom: 0;
        left: ${$leftPct ?? 50}%;
        transform: translateX(-50%);
        align-items: center;
      `;
    }
    return `
      right: 0;
      top: ${$topPct ?? 62}%;
      align-items: flex-end;
    `;
  }}

  animation: ${({ $side }) => (
    $side === 'left' ? slideInLeft : $side === 'bottom' ? slideInBottom : slideInRight
  )} 0.38s ease-out;
`;

const BubbleButton = styled.button`
  pointer-events: auto;
  margin: 0 8px;
  max-width: min(72vw, 250px);
  border: 1.5px solid #f59e0b;
  background: linear-gradient(180deg, #fffdf9 0%, #fef3c7 100%);
  color: #78350f;
  border-radius: 16px;
  padding: 0.36rem 0.72rem;
  font-size: 0.78rem;
  font-weight: 800;
  line-height: 1.28;
  text-align: center;
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.22);
  cursor: pointer;
`;

const ElfDockRow = styled.div`
  pointer-events: auto;
  display: flex;
  flex-direction: ${({ $side }) => ($side === 'left' ? 'row-reverse' : 'row')};
  align-items: flex-start;
  gap: 2px;
`;

const ElfClickArea = styled.button`
  border: none;
  background: transparent;
  padding: 0;
  cursor: pointer;
  animation: ${gentleBob} 2.8s ease-in-out infinite;
`;

const PeekElfImg = styled.img`
  width: 66px;
  height: 66px;
  object-fit: contain;
  display: block;
  transform: ${({ $side }) => {
    if ($side === 'left') {
      return 'rotate(8deg) translateX(-6px)';
    }
    if ($side === 'bottom') {
      return 'translateY(6px)';
    }
    return 'scaleX(-1) rotate(8deg) translateX(-6px)';
  }};
  filter: drop-shadow(0 8px 14px rgba(15, 23, 42, 0.32));
`;

const DismissBtn = styled.button`
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid rgba(15, 23, 42, 0.16);
  background: rgba(255, 255, 255, 0.92);
  color: #4b5563;
  font-size: 0.9rem;
  line-height: 1;
  font-weight: 800;
  cursor: pointer;
  margin-top: 2px;
`;

const DirectionHintBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 960;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
`;

const DirectionHintCard = styled.div`
  width: min(410px, 100%);
  background: linear-gradient(180deg, #fffdf9 0%, #fff7eb 100%);
  border: 2px solid #f59e0b;
  border-radius: 18px;
  padding: 1rem;
  box-shadow: 0 20px 44px rgba(15, 23, 42, 0.32);
  color: #1f2937;
`;

const DirectionHintHeader = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
`;

const DirectionElfAvatar = styled.img`
  width: 46px;
  height: 46px;
  object-fit: contain;
  border-radius: 12px;
  background: #1b4332;
  padding: 4px;
  flex-shrink: 0;
`;

const DirectionEyebrow = styled.div`
  font-size: 0.7rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: #991b1b;
`;

const DirectionTitle = styled.h4`
  margin: 0.18rem 0 0;
  font-size: 1rem;
  color: #143326;
`;

const DirectionCloseBtn = styled.button`
  margin-left: auto;
  border: none;
  background: transparent;
  color: #6b7280;
  font-size: 1.4rem;
  line-height: 1;
  cursor: pointer;
  padding: 0 0.25rem;
`;

const DirectionBody = styled.p`
  margin: 0.75rem 0 0;
  font-size: 0.9rem;
  line-height: 1.48;
  color: #374151;
`;

const DirectionActions = styled.div`
  margin-top: 0.95rem;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 0.5rem;
`;

const DirectionPrimaryBtn = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.52rem 0.95rem;
  background: #1b4332;
  color: #fffdf8;
  font-size: 0.85rem;
  font-weight: 800;
  cursor: pointer;
`;

const DirectionSecondaryBtn = styled.button`
  border: 1px solid #d1d5db;
  border-radius: 999px;
  padding: 0.5rem 0.88rem;
  background: #ffffff;
  color: #374151;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;
`;
