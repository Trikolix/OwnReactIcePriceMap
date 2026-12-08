import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import styled, { keyframes } from 'styled-components';
import { useUser } from '../../context/UserContext';
import LoginModal from '../../LoginModal';
import { buildPublicAssetUrl } from '../../utils/assets.jsx';
import { CAMPAIGN_STATUS, getCampaignStatus } from './campaigns';
import { fetchChristmasCampaignProgress } from './christmasApi';
import {
  getElfRepeatIntervalMs,
  getScreenEdgeBubbleText,
  isElfDismissed,
  markElfDismissed,
} from './christmasElfHelpers';
import ChristmasRiddleModal from './ChristmasRiddleModal';

const elfIconUrl = buildPublicAssetUrl('/assets/christmas_elf.png');

const dispatchProgressEvent = (detail) => {
  window.dispatchEvent(new CustomEvent('seasonal:christmas-progress-updated', { detail }));
};

export default function ScreenEdgeChristmasElf() {
  const { isLoggedIn } = useUser();
  const navigate = useNavigate();
  const isActive = getCampaignStatus('christmas_2026') === CAMPAIGN_STATUS.ACTIVE;

  const [progressData, setProgressData] = useState(null);
  const [peeking, setPeeking] = useState(false);
  const [peekSide, setPeekSide] = useState('right');
  const [peekTopPct, setPeekTopPct] = useState(34);
  const [modalState, setModalState] = useState({
    open: false,
    source: 'screen_edge',
    mapContext: null,
    initialMessage: '',
  });
  const [showLoginModal, setShowLoginModal] = useState(false);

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

    const handleOpenRiddle = async (event) => {
      const detail = event.detail || {};
      setPeeking(false);
      if (detail.data) {
        setProgressData(detail.data);
      } else if (isLoggedIn && !progressData) {
        await loadProgress();
      }
      setModalState({
        open: true,
        source: detail.source || 'screen_edge',
        mapContext: detail.mapContext || null,
        initialMessage: detail.initialMessage || '',
      });
    };

    window.addEventListener('seasonal:christmas-progress-updated', handleProgressUpdate);
    window.addEventListener('seasonal:open-christmas-riddle', handleOpenRiddle);
    return () => {
      window.removeEventListener('seasonal:christmas-progress-updated', handleProgressUpdate);
      window.removeEventListener('seasonal:open-christmas-riddle', handleOpenRiddle);
    };
  }, [isActive, isLoggedIn, loadProgress, progressData]);

  const story = progressData?.progress?.story || null;
  const finaleCompleted = Boolean(progressData?.progress?.finale_completed);

  useEffect(() => {
    if (!isActive || finaleCompleted || modalState.open) {
      setPeeking(false);
      return undefined;
    }

    const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    if (isElfDismissed(storage)) {
      return undefined;
    }

    let hideTimeout = null;
    let repeatTimer = null;

    const triggerPeek = () => {
      if (isElfDismissed(storage)) {
        return;
      }
      setPeekSide((prev) => (prev === 'right' ? 'left' : 'right'));
      setPeekTopPct(Math.round(28 + Math.random() * 24));
      setPeeking(true);

      hideTimeout = window.setTimeout(() => {
        setPeeking(false);
      }, 22000);
    };

    const initialDelayMs = isLoggedIn ? 14000 : 18000;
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
  }, [isActive, finaleCompleted, isLoggedIn, modalState.open, story]);

  if (!isActive) {
    return null;
  }

  const handleDismiss = (event) => {
    event.stopPropagation();
    const storage = typeof window !== 'undefined' ? window.sessionStorage : null;
    markElfDismissed(storage);
    setPeeking(false);
  };

  const handleElfClick = async () => {
    setPeeking(false);
    if (isLoggedIn && !progressData) {
      await loadProgress();
    }
    setModalState({
      open: true,
      source: 'screen_edge',
      mapContext: null,
      initialMessage: '',
    });
  };

  const bubbleText = getScreenEdgeBubbleText(story, isLoggedIn);

  return (
    <>
      {peeking && typeof document !== 'undefined' && createPortal(
        <PeekWrapper $side={peekSide} $topPct={peekTopPct}>
          <BubbleButton type="button" onClick={handleElfClick}>
            <span>{bubbleText}</span>
          </BubbleButton>
          <ElfDockRow $side={peekSide}>
            <DismissBtn
              type="button"
              onClick={handleDismiss}
              aria-label="Wichtel vorübergehend ausblenden"
              title="Später wieder erinnern"
            >
              ×
            </DismissBtn>
            <ElfClickArea type="button" onClick={handleElfClick} aria-label="Weihnachtswichtel öffnen">
              <PeekElfImg src={elfIconUrl} alt="Weihnachtswichtel" $side={peekSide} />
            </ElfClickArea>
          </ElfDockRow>
        </PeekWrapper>,
        document.body
      )}

      <ChristmasRiddleModal
        open={modalState.open}
        source={modalState.source}
        mapContext={modalState.mapContext}
        initialMessage={modalState.initialMessage}
        progress={progressData?.progress || null}
        isLoggedIn={isLoggedIn}
        onOpenLogin={() => setShowLoginModal(true)}
        onClose={() => setModalState((prev) => ({ ...prev, open: false, initialMessage: '' }))}
        onProgressUpdated={(data) => {
          setProgressData(data);
          dispatchProgressEvent({ data });
        }}
        onNavigate={(path) => navigate(path)}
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
  top: ${({ $topPct }) => `${$topPct}%`};
  ${({ $side }) => ($side === 'left' ? 'left: 0;' : 'right: 0;')}
  z-index: 950;
  display: flex;
  flex-direction: column;
  align-items: ${({ $side }) => ($side === 'left' ? 'flex-start' : 'flex-end')};
  gap: 0.3rem;
  animation: ${({ $side }) => ($side === 'left' ? slideInLeft : slideInRight)} 0.4s ease-out;
  pointer-events: none;
`;

const BubbleButton = styled.button`
  pointer-events: auto;
  margin: 0 8px;
  border: 1.5px solid #f59e0b;
  background: linear-gradient(180deg, #fffdf9 0%, #fef3c7 100%);
  color: #78350f;
  border-radius: 999px;
  padding: 0.32rem 0.68rem;
  font-size: 0.77rem;
  font-weight: 800;
  box-shadow: 0 6px 16px rgba(15, 23, 42, 0.22);
  cursor: pointer;
  white-space: nowrap;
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
  width: 68px;
  height: 68px;
  object-fit: contain;
  display: block;
  transform: ${({ $side }) => ($side === 'left' ? 'rotate(8deg) translateX(-6px)' : 'scaleX(-1) rotate(8deg) translateX(-6px)')};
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
