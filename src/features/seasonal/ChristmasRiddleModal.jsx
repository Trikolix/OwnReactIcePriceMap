import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import { buildPublicAssetUrl } from '../../utils/assets.jsx';
import {
  advanceChristmasElfHop,
  claimChristmasDailyHint,
  claimChristmasPhotoVoteHint,
  submitChristmasStoryAction,
} from './christmasApi';
import {
  formatUnlockDateLabel,
  getNextChristmasStepRecommendation,
} from './christmasElfHelpers';

const elfIconUrl = buildPublicAssetUrl('/assets/christmas_elf.png');
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const HINT_STRENGTH_LABELS = {
  soft: { label: 'Erste Spur', bg: '#eff6ff', color: '#1e40af' },
  medium: { label: 'Deutlicher Tipp', bg: '#fef3c7', color: '#92400e' },
  strong: { label: 'Heißer Tipp', bg: '#ffedd5', color: '#9a3412' },
  very_strong: { label: 'Volltreffer-Tipp', bg: '#dcfce7', color: '#166534' },
};

const buildScrambledTiles = (scrambledString) =>
  String(scrambledString || '')
    .split(/\s+/)
    .filter(Boolean)
    .map((letter, idx) => ({ id: `tile-${idx}`, letter }));

const ChristmasRiddleModal = ({
  open,
  source = 'screen_edge',
  initialTab = null,
  mapContext = null,
  initialMessage = '',
  progress = null,
  isLoggedIn = false,
  onOpenLogin,
  onHideDock,
  onClose,
  onProgressUpdated,
  onNavigate,
}) => {
  const wasOpenRef = useRef(false);
  const [activeTab, setActiveTab] = useState('ingredients');
  const [quizState, setQuizState] = useState({
    submitting: false,
    selectedIndex: null,
    answeredQuiz: null,
    result: null,
    error: '',
  });
  const [riddleState, setRiddleState] = useState({
    submitting: false,
    error: '',
    feedback: '',
  });
  const [claimBanner, setClaimBanner] = useState({
    loading: false,
    text: '',
    error: '',
  });
  const [showExtraStationClue, setShowExtraStationClue] = useState(false);

  // Interactive Stage 2 Anagram Tiles
  const [availableTiles, setAvailableTiles] = useState([]);
  const [pickedTileIds, setPickedTileIds] = useState([]);
  const [manualCodeword, setManualCodeword] = useState('');

  // Interactive Stage 4 Logic Scratchpad
  const [crossedOptions, setCrossedOptions] = useState({});

  // Interactive Stage 6 Finale Recipe Sequence
  const [recipeSelection, setRecipeSelection] = useState([]);

  const story = progress?.story || null;
  const activeStage = story?.active_stage || null;
  const currentQuiz = progress?.current_quiz || null;
  const collectedHints = Array.isArray(progress?.collected_hints) ? progress.collected_hints : [];
  const totalHintsFound = Number(progress?.total_hints_found || 0);
  const availablePhotoHints = Number(progress?.photo_challenge?.available_bonus_hints || 0);

  useEffect(() => {
    if (activeStage?.stage_number === 2 && activeStage?.scrambled) {
      setAvailableTiles(buildScrambledTiles(activeStage.scrambled));
      setPickedTileIds([]);
      setManualCodeword('');
    }
  }, [activeStage?.stage_number, activeStage?.scrambled]);

  useEffect(() => {
    setShowExtraStationClue(false);
  }, [activeStage?.stage_number]);

  useEffect(() => {
    if (!open) {
      wasOpenRef.current = false;
      return;
    }

    if (wasOpenRef.current) {
      return;
    }
    wasOpenRef.current = true;

    setQuizState({ submitting: false, selectedIndex: null, answeredQuiz: null, result: null, error: '' });
    setRiddleState({ submitting: false, error: '', feedback: initialMessage || '' });
    setClaimBanner({ loading: false, text: '', error: '' });
    setShowExtraStationClue(false);
    setCrossedOptions({});
    setRecipeSelection([]);

    if (initialTab === 'workshop' || initialTab === 'ingredients') {
      setActiveTab(initialTab);
      return;
    }

    if (source === 'map_elf') {
      setActiveTab('workshop');
      return;
    }

    setActiveTab('ingredients');
  }, [open, source, initialTab, initialMessage]);

  const collectedIngredients = useMemo(
    () => (Array.isArray(story?.collected_ingredients) ? story.collected_ingredients : []),
    [story?.collected_ingredients]
  );

  const selectedRecipeObjects = useMemo(
    () => recipeSelection
      .map((id) => collectedIngredients.find((item) => item.id === id))
      .filter(Boolean),
    [recipeSelection, collectedIngredients]
  );

  const nextStep = useMemo(() => getNextChristmasStepRecommendation(progress), [progress]);

  const tileWord = useMemo(
    () => pickedTileIds
      .map((id) => availableTiles.find((tile) => tile.id === id)?.letter || '')
      .join(''),
    [pickedTileIds, availableTiles]
  );

  const effectiveCodeword = manualCodeword.trim() || tileWord;

  if (!open || typeof document === 'undefined') {
    return null;
  }

  const handleNavigateToMap = (searchTarget = null) => {
    onClose?.();
    onNavigate?.('/', searchTarget);
  };

  const handleNavigateToRoute = (path) => {
    onClose?.();
    onNavigate?.(path, null);
  };

  const handleClaimDailyHint = async () => {
    if (claimBanner.loading) {
      return;
    }
    setClaimBanner({ loading: true, text: '', error: '' });
    try {
      const data = await claimChristmasDailyHint();
      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }
      setClaimBanner({
        loading: false,
        text: data?.hint?.text || data?.message || 'Tageshinweis ins Notizbuch eingetragen!',
        error: '',
      });
      setActiveTab('workshop');
    } catch (error) {
      setClaimBanner({
        loading: false,
        text: '',
        error: error.message || 'Tageshinweis konnte nicht geladen werden.',
      });
    }
  };

  const handleClaimPhotoHint = async () => {
    if (claimBanner.loading) {
      return;
    }
    setClaimBanner({ loading: true, text: '', error: '' });
    try {
      const data = await claimChristmasPhotoVoteHint();
      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }
      setClaimBanner({
        loading: false,
        text: data?.hint?.text || data?.message || 'Bonus-Tipp ins Notizbuch eingetragen!',
        error: '',
      });
      setActiveTab('workshop');
    } catch (error) {
      setClaimBanner({
        loading: false,
        text: '',
        error: error.message || 'Bonus-Tipp konnte nicht eingelöst werden.',
      });
    }
  };

  const handleNextStepAction = () => {
    if (!nextStep) {
      return;
    }
    if (nextStep.actionType === 'claim_daily_hint') {
      handleClaimDailyHint();
    } else if (nextStep.actionType === 'claim_photo_hint') {
      handleClaimPhotoHint();
    } else if (nextStep.actionType === 'search_station_map') {
      handleNavigateToMap('station');
    } else if (nextStep.actionType === 'search_workshop_map') {
      handleNavigateToMap('workshop');
    } else if (nextStep.actionType === 'open_quiz') {
      setActiveTab('workshop');
    } else if (nextStep.actionType === 'focus_stage') {
      setActiveTab('ingredients');
    }
  };

  const handleQuizOptionClick = async (optionIndex) => {
    if (!currentQuiz || quizState.submitting || quizState.result) {
      return;
    }

    const submittedQuiz = currentQuiz;

    setQuizState({
      submitting: true,
      selectedIndex: optionIndex,
      answeredQuiz: submittedQuiz,
      result: null,
      error: '',
    });

    try {
      // Only use map hop on the very first map-elf answer; subsequent questions in-modal use story action smoothly
      const useMapHop = Boolean(mapContext && source === 'map_elf' && !quizState.answeredQuiz);
      const data = useMapHop
        ? await advanceChristmasElfHop({
            ...mapContext,
            quiz_id: submittedQuiz.id,
            answer_index: optionIndex,
          })
        : await submitChristmasStoryAction({
            action: 'answer_quiz',
            quiz_id: submittedQuiz.id,
            answer_index: optionIndex,
          });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }

      setQuizState({
        submitting: false,
        selectedIndex: optionIndex,
        answeredQuiz: submittedQuiz,
        result: data?.quiz_result || null,
        error: '',
      });
    } catch (error) {
      setQuizState({
        submitting: false,
        selectedIndex: optionIndex,
        answeredQuiz: submittedQuiz,
        result: null,
        error: error.message || 'Antwort konnte gerade nicht geprüft werden.',
      });
    }
  };

  const handleTileTap = (tileId) => {
    if (riddleState.submitting) {
      return;
    }
    setManualCodeword('');
    setRiddleState((prev) => ({ ...prev, error: '' }));
    setPickedTileIds((prev) => (
      prev.includes(tileId) ? prev.filter((id) => id !== tileId) : [...prev, tileId]
    ));
  };

  const handleShuffleTiles = () => {
    setAvailableTiles((prev) => {
      const copy = [...prev];
      for (let idx = copy.length - 1; idx > 0; idx -= 1) {
        const swapIdx = Math.floor(Math.random() * (idx + 1));
        [copy[idx], copy[swapIdx]] = [copy[swapIdx], copy[idx]];
      }
      return copy;
    });
  };

  const handleCodewordSubmit = async (event) => {
    event.preventDefault();
    if (!effectiveCodeword || riddleState.submitting) {
      return;
    }

    setRiddleState({ submitting: true, error: '', feedback: '' });
    try {
      const data = await submitChristmasStoryAction({
        action: 'submit_riddle',
        stage_number: 2,
        answer: effectiveCodeword,
      });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }

      if (data?.success === false) {
        setRiddleState({
          submitting: false,
          error: data.message || 'Das Codewort stimmt noch nicht ganz.',
          feedback: '',
        });
        return;
      }

      setRiddleState({
        submitting: false,
        error: '',
        feedback: data?.message || 'Zutat freigeschaltet!',
      });
      setPickedTileIds([]);
      setManualCodeword('');
    } catch (error) {
      setRiddleState({
        submitting: false,
        error: error.message || 'Das Codewort stimmt noch nicht.',
        feedback: '',
      });
    }
  };

  const handleChoiceRiddleSubmit = async (stageNumber, choiceIndex) => {
    if (riddleState.submitting) {
      return;
    }

    setRiddleState({ submitting: true, error: '', feedback: '' });
    try {
      const data = await submitChristmasStoryAction({
        action: 'submit_riddle',
        stage_number: stageNumber,
        choice_index: choiceIndex,
      });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }

      if (data?.success === false) {
        setRiddleState({
          submitting: false,
          error: data.message || 'Das war noch nicht die gesuchte Antwort.',
          feedback: '',
        });
        return;
      }

      setRiddleState({
        submitting: false,
        error: '',
        feedback: data?.message || 'Richtig gelöst!',
      });
    } catch (error) {
      setRiddleState({
        submitting: false,
        error: error.message || 'Das hat noch nicht gepasst.',
        feedback: '',
      });
    }
  };

  const handleIngredientToggle = (ingredientId) => {
    if (riddleState.submitting) {
      return;
    }
    setRiddleState((prev) => ({ ...prev, error: '' }));
    setRecipeSelection((prev) => (
      prev.includes(ingredientId)
        ? prev.filter((id) => id !== ingredientId)
        : [...prev, ingredientId]
    ));
  };

  const handleFinaleSubmit = async () => {
    if (recipeSelection.length !== 5 || riddleState.submitting) {
      return;
    }

    setRiddleState({ submitting: true, error: '', feedback: '' });
    try {
      const data = await submitChristmasStoryAction({
        action: 'unlock_finale',
        recipe_order: recipeSelection,
      });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }

      if (data?.success === false) {
        setRiddleState({
          submitting: false,
          error: data.message || 'Die Reihenfolge stimmt noch nicht ganz.',
          feedback: '',
        });
        return;
      }

      if (Array.isArray(data?.achievements) && data.achievements.length > 0) {
        window.dispatchEvent(new CustomEvent('new-awards', { detail: data.achievements }));
      }

      setRiddleState({
        submitting: false,
        error: '',
        feedback: data?.message || 'Die Weihnachts-Eismaschine läuft wieder!',
      });
    } catch (error) {
      setRiddleState({
        submitting: false,
        error: error.message || 'Die Reihenfolge stimmt noch nicht.',
        feedback: '',
      });
    }
  };

  const renderQuizBlock = ({ embeddedInStage = false } = {}) => {
    const displayQuiz = (quizState.submitting || quizState.result || quizState.error) && quizState.answeredQuiz
      ? quizState.answeredQuiz
      : currentQuiz;

    if (!displayQuiz) {
      return (
        <InfoBox>
          Aktuell bereitet der Wichtel neue Fragen vor. Schau in die Zutaten-Jagd!
        </InfoBox>
      );
    }

    const stationJustUnlocked = Boolean(
      quizState.result?.is_correct
      && activeStage?.station_unlocked
      && (activeStage?.stage_number === 1 || activeStage?.stage_number === 3)
    );

    return (
      <QuizBox>
        <BadgeRow>
          <CategoryPill>{displayQuiz.category}</CategoryPill>
          <SmallPill>Wichtel-Quiz</SmallPill>
        </BadgeRow>

        {!quizState.result && (
          <SubIntro>
            {activeStage?.stage_number === 1 && !activeStage?.station_unlocked
              ? `Beantworte noch ${(activeStage.quiz_progress?.required ?? 2) - (activeStage.quiz_progress?.current ?? 0)} Quizfrage(n) richtig, um Zutat 1 auf der Weltkarte freizuschalten (${activeStage.quiz_progress?.current ?? 0}/${activeStage.quiz_progress?.required ?? 2}) – jede richtige Antwort gibt außerdem einen Werkstatt-Tipp!`
              : 'Richtig antworten schaltet einen neuen Werkstatt-Tipp frei (und zählt bei Etappe 1 & 3 mit)!'}
          </SubIntro>
        )}

        <QuestionText>{displayQuiz.question}</QuestionText>

        <OptionsList>
          {(displayQuiz.options || []).map((optionText, index) => {
            const result = quizState.result;
            const isSelected = quizState.selectedIndex === index;
            const isCorrectOption = result ? Number(result.correct_index) === index : false;
            const isWrongSelected = Boolean(result && isSelected && !result.is_correct);

            return (
              <OptionButton
                key={`${displayQuiz.id}-${index}`}
                type="button"
                disabled={quizState.submitting || Boolean(result)}
                $correct={isCorrectOption}
                $wrong={isWrongSelected}
                $selected={isSelected}
                onClick={() => handleQuizOptionClick(index)}
              >
                <OptionLetter $correct={isCorrectOption} $wrong={isWrongSelected}>
                  {OPTION_LETTERS[index] || index + 1}
                </OptionLetter>
                <span>{optionText}</span>
              </OptionButton>
            );
          })}
        </OptionsList>

        {quizState.submitting && <MutedNote>Der Wichtel prüft deine Antwort...</MutedNote>}
        {quizState.error && <ErrorBanner>{quizState.error}</ErrorBanner>}

        {quizState.result && (
          <ResultSection>
            <ResultBanner $correct={quizState.result.is_correct}>
              <strong>
                {quizState.result.is_correct
                  ? 'Richtig beantwortet!'
                  : `Knapp daneben! Richtige Antwort: „${quizState.result.correct_option}“`}
              </strong>
              {quizState.result.reward_hint?.text && (
                <RewardHintText>
                  <strong>Neuer Werkstatt-Tipp gespeichert:</strong> {quizState.result.reward_hint.text}
                </RewardHintText>
              )}
              {quizState.result.story_note && (
                <StoryNote>{quizState.result.story_note}</StoryNote>
              )}
              {quizState.result.direction_text && (
                <DirectionNote>{quizState.result.direction_text}</DirectionNote>
              )}
            </ResultBanner>

            {quizState.result.fun_fact && (
              <FunFactBox>
                <strong>Wusstest du schon?</strong> {quizState.result.fun_fact}
              </FunFactBox>
            )}

            <ActionRow>
              {stationJustUnlocked ? (
                <>
                  <SecondaryButton
                    type="button"
                    onClick={() => setQuizState({ submitting: false, selectedIndex: null, answeredQuiz: null, result: null, error: '' })}
                  >
                    Noch eine Quizfrage
                  </SecondaryButton>
                  <PrimaryButton
                    type="button"
                    onClick={() => {
                      setQuizState({ submitting: false, selectedIndex: null, answeredQuiz: null, result: null, error: '' });
                      setActiveTab('ingredients');
                    }}
                  >
                    Zur freigeschalteten Zutaten-Spur →
                  </PrimaryButton>
                </>
              ) : (
                <>
                  {!embeddedInStage && activeStage && (
                    <SecondaryButton type="button" onClick={() => setActiveTab('ingredients')}>
                      Zur Zutaten-Jagd
                    </SecondaryButton>
                  )}
                  <PrimaryButton
                    type="button"
                    onClick={() => setQuizState({ submitting: false, selectedIndex: null, answeredQuiz: null, result: null, error: '' })}
                  >
                    Nächste Quizfrage →
                  </PrimaryButton>
                </>
              )}
            </ActionRow>
          </ResultSection>
        )}
      </QuizBox>
    );
  };

  const renderIngredientsTab = () => {
    if (!story) {
      return <InfoBox>Lade Weihnachts-Fortschritt...</InfoBox>;
    }

    if (story.finale_completed) {
      return (
        <VictoryCard>
          <h3>🏆 Die Weihnachts-Eismaschine läuft wieder!</h3>
          <p>
            Du hast alle 6 Etappen gemeistert, alle 5 Geheimzutaten weltweit eingesammelt und dir den Finale-Award (Level 5, +250 EP) gesichert.
          </p>
          <IngredientCloud>
            {collectedIngredients.map((item) => (
              <IngredientBadge key={item.id}>
                <span>{item.emoji}</span>
                <span>{item.name}</span>
              </IngredientBadge>
            ))}
          </IngredientCloud>
        </VictoryCard>
      );
    }

    if (!activeStage) {
      return (
        <SectionBlock>
          <InfoBox>
            <strong>Etappe {story.completed_stage + 1} öffnet am {formatUnlockDateLabel(story.next_unlock_at)}!</strong>
            <p style={{ margin: '0.4rem 0 0', color: '#4b5563' }}>
              Du hast alle bisher freigeschalteten Etappen gelöst. Sammle in der Zwischenzeit gerne weitere Werkstatt-Tipps im Tab nebenan!
            </p>
          </InfoBox>
          <ActionRow>
            <PrimaryButton type="button" onClick={() => setActiveTab('workshop')}>
              Zu Werkstatt & Quiz wechseln
            </PrimaryButton>
          </ActionRow>
        </SectionBlock>
      );
    }

    const stageNumber = Number(activeStage.stage_number);

    // If Stage 1 is currently in quiz state AND user just unlocked the station on Question #2,
    // wait until they finish reading quizState.result before replacing the quiz with the station box!
    if ((stageNumber === 1 || stageNumber === 3 || stageNumber === 5) && activeStage.station_unlocked && !quizState.result) {
      return (
        <SectionBlock>
          <StageTitle>Etappe {stageNumber}: {activeStage.title}</StageTitle>
          <StationClueBox>
            <StationBadge>🌍 Weltweite Zutaten-Station (nicht die Werkstatt!)</StationBadge>
            <p style={{ margin: '0.45rem 0 0', fontWeight: 600 }}>{activeStage.station_clue}</p>
            {activeStage.station_extra_clue && (
              showExtraStationClue ? (
                <ExtraClueReveal>{activeStage.station_extra_clue}</ExtraClueReveal>
              ) : (
                <HintRevealBtn type="button" onClick={() => setShowExtraStationClue(true)}>
                  💡 Wichtel-Tipp aufdecken (Region & Stadt anzeigen)
                </HintRevealBtn>
              )
            )}
          </StationClueBox>
          <ActionRow>
            <PrimaryButton type="button" onClick={() => handleNavigateToMap('station')}>
              🧭 Mit Suchkompass auf Weltkarte suchen
            </PrimaryButton>
          </ActionRow>
        </SectionBlock>
      );
    }

    if (stageNumber === 1) {
      return (
        <SectionBlock>
          <StageTitle>Etappe 1: {activeStage.title}</StageTitle>
          {renderQuizBlock({ embeddedInStage: true })}
        </SectionBlock>
      );
    }

    if (stageNumber === 2) {
      return (
        <SectionBlock>
          <StageTitle>Etappe 2: {activeStage.title}</StageTitle>
          <SubIntro>{activeStage.prompt}</SubIntro>

          <TileInstruction>Tippe die Buchstaben der Reihe nach an (oder tippe ins Feld):</TileInstruction>
          <ScrambledRow aria-label="Buchstabenkacheln">
            {availableTiles.map((tile) => {
              const used = pickedTileIds.includes(tile.id);
              return (
                <LetterTileButton
                  key={tile.id}
                  type="button"
                  $used={used}
                  onClick={() => handleTileTap(tile.id)}
                >
                  {tile.letter}
                </LetterTileButton>
              );
            })}
          </ScrambledRow>

          {pickedTileIds.length > 0 && (
            <AnswerSlotsRow>
              {pickedTileIds.map((tileId) => {
                const tile = availableTiles.find((item) => item.id === tileId);
                return (
                  <PickedSlotBtn
                    key={tileId}
                    type="button"
                    onClick={() => handleTileTap(tileId)}
                    title="Antippen zum Entfernen"
                  >
                    {tile?.letter}
                  </PickedSlotBtn>
                );
              })}
            </AnswerSlotsRow>
          )}

          <TileToolsRow>
            <SmallGhostBtn type="button" onClick={handleShuffleTiles}>🔀 Mischen</SmallGhostBtn>
            <SmallGhostBtn
              type="button"
              disabled={!pickedTileIds.length && !manualCodeword}
              onClick={() => {
                setPickedTileIds([]);
                setManualCodeword('');
              }}
            >
              ⌫ Leeren
            </SmallGhostBtn>
          </TileToolsRow>

          <CodewordForm onSubmit={handleCodewordSubmit}>
            <CodewordInput
              type="text"
              value={manualCodeword || tileWord}
              onChange={(event) => {
                setPickedTileIds([]);
                setManualCodeword(event.target.value);
              }}
              placeholder="Lösungswort..."
              autoComplete="off"
            />
            <PrimaryButton type="submit" disabled={riddleState.submitting || !effectiveCodeword}>
              {riddleState.submitting ? 'Prüfe...' : 'Lösung prüfen'}
            </PrimaryButton>
          </CodewordForm>

          {activeStage.help_hint && (
            <HintBox><strong>💡 Wichtel-Tipp:</strong> {activeStage.help_hint}</HintBox>
          )}
        </SectionBlock>
      );
    }

    if (stageNumber === 3) {
      const cp = activeStage.community_progress || {};
      return (
        <SectionBlock>
          <StageTitle>Etappe 3: {activeStage.title}</StageTitle>
          <SubIntro>{activeStage.intro}</SubIntro>
          <ChecklistGrid>
            <CheckCard>
              <strong>📸 Weg A: Foto-Challenge</strong>
              <span>{cp.votes_cast ?? 0} / {cp.required_votes ?? 3} Stimmen abgegeben</span>
              <SecondaryButton type="button" onClick={() => handleNavigateToRoute('/photo-challenge')}>
                Zur Foto-Challenge
              </SecondaryButton>
            </CheckCard>
            <CheckCard>
              <strong>🧠 Weg B: Wichtel-Quiz</strong>
              <span>{cp.quiz_current ?? 0} / {cp.quiz_required ?? 2} Fragen richtig</span>
              <PrimaryButton type="button" onClick={() => setActiveTab('workshop')}>
                Quiz direkt spielen
              </PrimaryButton>
            </CheckCard>
          </ChecklistGrid>
        </SectionBlock>
      );
    }

    if (stageNumber === 4) {
      return (
        <SectionBlock>
          <StageTitle>Etappe 4: {activeStage.title}</StageTitle>
          <SubIntro>{activeStage.prompt}</SubIntro>
          <ClueList>
            {(activeStage.clues || []).map((clue, idx) => (
              <li key={idx}><strong>Hinweis {idx + 1}:</strong> {clue}</li>
            ))}
          </ClueList>
          <TileInstruction>Tipp: Mit „✕“ kannst du ausgeschlossene Wichtel als Notiz durchstreichen.</TileInstruction>
          <LogicList>
            {(activeStage.options || []).map((optionText, idx) => {
              const crossed = Boolean(crossedOptions[idx]);
              return (
                <LogicOptionRow key={optionText}>
                  <OptionButton
                    type="button"
                    disabled={riddleState.submitting || crossed}
                    style={{ opacity: crossed ? 0.45 : 1, textDecoration: crossed ? 'line-through' : 'none' }}
                    onClick={() => handleChoiceRiddleSubmit(4, idx)}
                  >
                    <OptionLetter>{OPTION_LETTERS[idx] || idx + 1}</OptionLetter>
                    <span>{optionText}</span>
                  </OptionButton>
                  <CrossToggleBtn
                    type="button"
                    $active={crossed}
                    onClick={() => setCrossedOptions((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                    title={crossed ? 'Durchstreichen aufheben' : 'Als Notiz ausschließen'}
                  >
                    ✕
                  </CrossToggleBtn>
                </LogicOptionRow>
              );
            })}
          </LogicList>
        </SectionBlock>
      );
    }

    if (stageNumber === 5) {
      return (
        <SectionBlock>
          <StageTitle>Etappe 5: {activeStage.title}</StageTitle>
          <SubIntro>{activeStage.prompt}</SubIntro>
          <ChoiceGrid>
            {(activeStage.options || []).map((optionText, idx) => (
              <OptionButton
                key={optionText}
                type="button"
                disabled={riddleState.submitting}
                onClick={() => handleChoiceRiddleSubmit(5, idx)}
              >
                <OptionLetter>{OPTION_LETTERS[idx] || idx + 1}</OptionLetter>
                <span>{optionText}</span>
              </OptionButton>
            ))}
          </ChoiceGrid>
        </SectionBlock>
      );
    }

    if (stageNumber === 6) {
      if (activeStage.requires_workshop) {
        return (
          <SectionBlock>
            <StageTitle>Finale: {activeStage.title}</StageTitle>
            <StationClueBox>
              <strong>Alle 5 Zutaten sind gesammelt!</strong>
              <p style={{ margin: '0.4rem 0 0' }}>
                Entdecke jetzt die geheime Weihnachts-Eiswerkstatt am Polarkreis auf der Karte, um den Eismaschinen-Tresor zu öffnen!
              </p>
            </StationClueBox>
            <ActionRow>
              <SecondaryButton type="button" onClick={() => setActiveTab('workshop')}>
                Werkstatt-Tipps lesen
              </SecondaryButton>
              <PrimaryButton type="button" onClick={() => handleNavigateToMap('workshop')}>
                🧭 Werkstatt mit Kompass suchen
              </PrimaryButton>
            </ActionRow>
          </SectionBlock>
        );
      }

      const activeLineIdx = Math.min(4, recipeSelection.length);

      return (
        <SectionBlock>
          <StageTitle>Finale: Eismaschinen-Tresor in Lappland</StageTitle>
          <SubIntro>Tippe die 5 Zutaten Zeile für Zeile passend zum hervorgehobenen Wichtel-Reim an:</SubIntro>
          <RhymeBox>
            {(activeStage.rhyme || []).map((line, idx) => (
              <RhymeLine key={idx} $active={recipeSelection.length < 5 && idx === activeLineIdx} $done={idx < recipeSelection.length}>
                <span>{idx < recipeSelection.length ? '✅' : `${idx + 1}.`}</span>
                <span>{line}</span>
              </RhymeLine>
            ))}
          </RhymeBox>

          <PickerLabel>Zutaten antippen (nochmal antippen zum Korrigieren):</PickerLabel>
          <IngredientPicker>
            {collectedIngredients.map((item) => {
              const stepIdx = recipeSelection.indexOf(item.id);
              const picked = stepIdx !== -1;
              return (
                <IngredientPickBtn
                  key={item.id}
                  type="button"
                  disabled={riddleState.submitting}
                  $picked={picked}
                  onClick={() => handleIngredientToggle(item.id)}
                >
                  <span>{item.emoji}</span>
                  <span>{item.name}</span>
                  {picked && <StepNum>{stepIdx + 1}.</StepNum>}
                </IngredientPickBtn>
              );
            })}
          </IngredientPicker>

          <SelectedSequence>
            Reihenfolge im Kessel:{' '}
            {selectedRecipeObjects.length > 0
              ? selectedRecipeObjects.map((item, idx) => `${idx + 1}. ${item.emoji} ${item.name}`).join(' → ')
              : 'noch leer'}
          </SelectedSequence>

          <ActionRow>
            <SecondaryButton
              type="button"
              disabled={!recipeSelection.length || riddleState.submitting}
              onClick={() => setRecipeSelection([])}
            >
              Alle leeren
            </SecondaryButton>
            <PrimaryButton
              type="button"
              disabled={recipeSelection.length !== 5 || riddleState.submitting}
              onClick={handleFinaleSubmit}
            >
              {riddleState.submitting ? 'Starte...' : '🍦 Eismaschine starten!'}
            </PrimaryButton>
          </ActionRow>
        </SectionBlock>
      );
    }

    return null;
  };

  const renderWorkshopTab = () => {
    const stage1Done = (story?.completed_stage ?? 0) >= 1;
    const threeHintsDone = totalHintsFound >= 3;
    const workshopUnlocked = Boolean(progress?.workshop?.unlocked);
    const workshopFound = Boolean(progress?.completed);

    return (
      <SectionBlock>
        <WorkshopStatusCard $found={workshopFound}>
          <WorkshopCardHeader>
            <strong>🏠 Geheime Weihnachtswerkstatt</strong>
            <RewardTag>Secret Award (Level 4)</RewardTag>
          </WorkshopCardHeader>

          {workshopFound ? (
            <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem' }}>
              <strong>Entdeckt!</strong> Du hast die Eis-Werkstatt am Polarkreis gefunden. Ab dem 22.12. startest du dort das große Finale der Zutaten-Jagd.
            </p>
          ) : workshopUnlocked ? (
            <>
              <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem' }}>
                <strong>Freigeschaltet!</strong> Die Werkstatt ist jetzt auf deiner Weltkarte sichtbar. Nutze deine Tipps unten im Notizbuch und den Suchkompass!
              </p>
              <ActionRow style={{ marginTop: '0.6rem', justifyContent: 'flex-start' }}>
                <PrimaryButton type="button" onClick={() => handleNavigateToMap('workshop')}>
                  🧭 Werkstatt mit Suchkompass finden
                </PrimaryButton>
              </ActionRow>
            </>
          ) : (
            <>
              <p style={{ margin: '0.35rem 0 0.5rem', fontSize: '0.85rem', color: '#4b5563' }}>
                Erfülle beide Schritte, damit die geheime Weihnachtswerkstatt auf der Karte auftaucht:
              </p>
              <UnlockChecks>
                <UnlockCheckItem $done={stage1Done}>
                  <span>{stage1Done ? '✅' : '⬜'}</span>
                  <span>Etappe 1 der Zutaten-Jagd abgeschlossen</span>
                </UnlockCheckItem>
                <UnlockCheckItem $done={threeHintsDone}>
                  <span>{threeHintsDone ? '✅' : '⬜'}</span>
                  <span>Mindestens 3 Werkstatt-Tipps gesammelt ({Math.min(3, totalHintsFound)}/3)</span>
                </UnlockCheckItem>
              </UnlockChecks>
            </>
          )}
        </WorkshopStatusCard>

        <QuickClaimRow>
          <QuickClaimBtn
            type="button"
            disabled={!progress?.daily_hint_available || claimBanner.loading}
            onClick={handleClaimDailyHint}
          >
            {progress?.daily_hint_available ? '🎁 Täglicher Gratis-Tipp abholen' : '✓ Tages-Tipp heute abgeholt'}
          </QuickClaimBtn>
          {availablePhotoHints > 0 && (
            <QuickClaimBtn type="button" disabled={claimBanner.loading} onClick={handleClaimPhotoHint}>
              📸 Foto-Bonus-Tipp einlösen ({availablePhotoHints})
            </QuickClaimBtn>
          )}
        </QuickClaimRow>

        {claimBanner.text && <FeedbackBanner>{claimBanner.text}</FeedbackBanner>}
        {claimBanner.error && <ErrorBanner>{claimBanner.error}</ErrorBanner>}

        {collectedHints.length > 0 && (
          <HintLogbook>
            <LogbookTitle>📒 Dein Hinweise-Notizbuch ({collectedHints.length})</LogbookTitle>
            <LogbookList>
              {[...collectedHints].reverse().map((entry, idx) => {
                const badge = HINT_STRENGTH_LABELS[entry.strength] || HINT_STRENGTH_LABELS.soft;
                return (
                  <LogbookEntry key={`${entry.text}-${idx}`}>
                    <StrengthBadge $bg={badge.bg} $color={badge.color}>{badge.label}</StrengthBadge>
                    <span>{entry.text}</span>
                  </LogbookEntry>
                );
              })}
            </LogbookList>
          </HintLogbook>
        )}

        {renderQuizBlock({ embeddedInStage: false })}
      </SectionBlock>
    );
  };

  return createPortal(
    <Backdrop onClick={onClose}>
      <ModalCard role="dialog" aria-modal="true" aria-labelledby="xmas-riddle-title" onClick={(e) => e.stopPropagation()}>
        <Header>
          <TitleWrap>
            <ElfImg src={elfIconUrl} alt="" />
            <div>
              <TopBadgeRow>
                <TopTag>Weihnachts-Abenteuer 2026</TopTag>
                <RewardTag>🏆 2 Awards + 250 EP</RewardTag>
              </TopBadgeRow>
              <ModalTitle id="xmas-riddle-title">
                {story?.story_title || 'Die eingefrorene Weihnachts-Eismaschine'}
              </ModalTitle>
            </div>
          </TitleWrap>
          <CloseBtn type="button" onClick={onClose} aria-label="Rätsel schließen">&times;</CloseBtn>
        </Header>

        {!isLoggedIn ? (
          <SectionBlock>
            <SubIntro>
              Am Polarkreis steht die Weihnachts-Eismaschine still! Melde dich kurz an, um weltweit 5 geheime Zutaten aufzuspüren, die versteckte Weihnachtswerkstatt zu finden und dir bis zu 2 Sonder-Awards zu sichern.
            </SubIntro>
            <ActionRow>
              <PrimaryButton
                type="button"
                onClick={() => {
                  onClose?.();
                  onOpenLogin?.();
                }}
              >
                Jetzt anmelden & miträtseln
              </PrimaryButton>
            </ActionRow>
          </SectionBlock>
        ) : (
          <>
            {nextStep && nextStep.actionType !== 'none' && (
              <NextStepCard>
                <NextStepText>
                  <NextStepEyebrow>Dein nächster Schritt · {nextStep.badge}</NextStepEyebrow>
                  <strong>{nextStep.title}</strong>
                  <span>{nextStep.description}</span>
                </NextStepText>
                {nextStep.ctaLabel && (
                  <NextStepBtn type="button" onClick={handleNextStepAction} disabled={claimBanner.loading}>
                    {nextStep.ctaLabel}
                  </NextStepBtn>
                )}
              </NextStepCard>
            )}

            {story?.stages_summary && (
              <StagesStrip aria-label="Rezept-Fortschritt">
                {story.stages_summary.map((stage) => {
                  const emoji = stage.status === 'completed'
                    ? (stage.ingredient?.emoji || '✅')
                    : stage.stage_number === 6
                      ? '🏭'
                      : stage.status === 'active'
                        ? '✨'
                        : '🔒';
                  return (
                    <StageChip
                      key={stage.id}
                      type="button"
                      $status={stage.status}
                      onClick={() => setActiveTab('ingredients')}
                      title={`Etappe ${stage.stage_number}: ${stage.title}`}
                    >
                      <span>{emoji}</span>
                      <strong>{stage.stage_number === 6 ? 'Finale' : `Zutat ${stage.stage_number}`}</strong>
                      {stage.status === 'locked_date' && <DateHint>{formatUnlockDateLabel(stage.unlock_at)}</DateHint>}
                    </StageChip>
                  );
                })}
              </StagesStrip>
            )}

            <ModeTabs>
              <ModeTab
                type="button"
                $active={activeTab === 'ingredients'}
                onClick={() => setActiveTab('ingredients')}
              >
                🧪 Zutaten-Jagd ({story?.completed_stage ?? 0}/{story?.total_stages ?? 6})
              </ModeTab>
              <ModeTab
                type="button"
                $active={activeTab === 'workshop'}
                onClick={() => setActiveTab('workshop')}
              >
                🏠 Werkstatt & Quiz ({totalHintsFound} Tipps)
              </ModeTab>
            </ModeTabs>

            {riddleState.feedback && activeTab === 'ingredients' && (
              <FeedbackBanner>{riddleState.feedback}</FeedbackBanner>
            )}
            {riddleState.error && activeTab === 'ingredients' && (
              <ErrorBanner>{riddleState.error}</ErrorBanner>
            )}

            {activeTab === 'ingredients' ? renderIngredientsTab() : renderWorkshopTab()}

            {onHideDock && (
              <FooterDockRow>
                <HideDockBtn
                  type="button"
                  onClick={() => {
                    onHideDock();
                    onClose?.();
                  }}
                >
                  Rand-Wichtel für 15 Min. pausieren
                </HideDockBtn>
              </FooterDockRow>
            )}
          </>
        )}
      </ModalCard>
    </Backdrop>,
    document.body
  );
};

export default ChristmasRiddleModal;

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.64);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 14px;
  z-index: 10020;
`;

const ModalCard = styled.div`
  width: min(570px, 100%);
  max-height: calc(100vh - 28px);
  overflow-y: auto;
  background: linear-gradient(180deg, #fffdf9 0%, #fff7eb 100%);
  border: 2px solid #e6cfa9;
  border-radius: 18px;
  padding: 1.05rem;
  box-shadow: 0 22px 54px rgba(15, 23, 42, 0.38);
  color: #1f2937;
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.7rem;
`;

const TitleWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 0.7rem;
`;

const ElfImg = styled.img`
  width: 52px;
  height: 52px;
  object-fit: contain;
  border-radius: 12px;
  background: #1b4332;
  padding: 4px;
  flex-shrink: 0;
`;

const TopBadgeRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  align-items: center;
`;

const TopTag = styled.span`
  display: inline-block;
  padding: 0.14rem 0.52rem;
  border-radius: 999px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.7rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
`;

const RewardTag = styled.span`
  display: inline-block;
  padding: 0.14rem 0.52rem;
  border-radius: 999px;
  background: #fef3c7;
  color: #92400e;
  font-size: 0.7rem;
  font-weight: 800;
`;

const ModalTitle = styled.h3`
  margin: 0.22rem 0 0;
  font-size: 1.06rem;
  color: #143326;
`;

const CloseBtn = styled.button`
  border: none;
  background: transparent;
  color: #6b7280;
  font-size: 1.55rem;
  line-height: 1;
  cursor: pointer;
  padding: 0.1rem 0.3rem;
`;

const NextStepCard = styled.div`
  margin-top: 0.8rem;
  padding: 0.7rem 0.8rem;
  border-radius: 13px;
  background: linear-gradient(135deg, #1b4332 0%, #2d6a4f 100%);
  color: #fffdf8;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.7rem;
  flex-wrap: wrap;
`;

const NextStepText = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  flex: 1 1 240px;

  strong {
    font-size: 0.92rem;
  }

  span {
    font-size: 0.8rem;
    opacity: 0.92;
    line-height: 1.35;
  }
`;

const NextStepEyebrow = styled.small`
  font-size: 0.69rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #fde68a;
  font-weight: 800;
`;

const NextStepBtn = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.46rem 0.88rem;
  background: #fde68a;
  color: #78350f;
  font-weight: 800;
  font-size: 0.8rem;
  cursor: pointer;
  white-space: nowrap;
`;

const StagesStrip = styled.div`
  margin-top: 0.7rem;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.32rem;
`;

const StageChip = styled.button`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.1rem;
  padding: 0.36rem 0.15rem;
  border-radius: 10px;
  font-size: 0.7rem;
  cursor: pointer;
  border: 1px solid ${({ $status }) => (
    $status === 'completed' ? '#86efac' : $status === 'active' ? '#f59e0b' : '#e5d5bc'
  )};
  background: ${({ $status }) => (
    $status === 'completed' ? '#ecfdf5' : $status === 'active' ? '#fffbeb' : '#f8f5ef'
  )};
  color: ${({ $status }) => ($status === 'completed' ? '#065f46' : '#374151')};
`;

const DateHint = styled.span`
  font-size: 0.62rem;
  color: #6b7280;
`;

const ModeTabs = styled.div`
  margin-top: 0.68rem;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
`;

const ModeTab = styled.button`
  border: 1.5px solid ${({ $active }) => ($active ? '#1b4332' : '#e5d5bc')};
  background: ${({ $active }) => ($active ? '#1b4332' : '#ffffff')};
  color: ${({ $active }) => ($active ? '#ffffff' : '#374151')};
  border-radius: 10px;
  padding: 0.46rem 0.6rem;
  font-size: 0.81rem;
  font-weight: 800;
  cursor: pointer;
`;

const SectionBlock = styled.div`
  margin-top: 0.8rem;
`;

const QuizBox = styled.div`
  margin-top: 0.7rem;
  padding: 0.8rem;
  border-radius: 14px;
  background: #ffffff;
  border: 1px solid #eadcc9;
`;

const StageTitle = styled.h4`
  margin: 0;
  font-size: 1rem;
  color: #143326;
`;

const SubIntro = styled.p`
  margin: 0.42rem 0 0;
  font-size: 0.88rem;
  color: #4b5563;
  line-height: 1.45;
`;

const BadgeRow = styled.div`
  display: flex;
  gap: 0.4rem;
  align-items: center;
`;

const CategoryPill = styled.span`
  display: inline-block;
  padding: 0.15rem 0.52rem;
  border-radius: 999px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.71rem;
  font-weight: 800;
  text-transform: uppercase;
`;

const SmallPill = styled.span`
  display: inline-block;
  padding: 0.15rem 0.52rem;
  border-radius: 999px;
  background: #ecfdf5;
  color: #065f46;
  font-size: 0.71rem;
  font-weight: 700;
`;

const QuestionText = styled.p`
  margin: 0.65rem 0 0;
  font-size: 0.98rem;
  font-weight: 700;
  line-height: 1.44;
  color: #111827;
`;

const OptionsList = styled.div`
  margin-top: 0.7rem;
  display: flex;
  flex-direction: column;
  gap: 0.44rem;
`;

const ChoiceGrid = styled.div`
  margin-top: 0.7rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.48rem;
`;

const LogicList = styled.div`
  margin-top: 0.55rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
`;

const LogicOptionRow = styled.div`
  display: flex;
  gap: 0.4rem;
  align-items: stretch;
`;

const CrossToggleBtn = styled.button`
  width: 38px;
  flex-shrink: 0;
  border-radius: 11px;
  border: 1.5px solid ${({ $active }) => ($active ? '#dc2626' : '#e5d5bc')};
  background: ${({ $active }) => ($active ? '#fee2e2' : '#ffffff')};
  color: ${({ $active }) => ($active ? '#991b1b' : '#6b7280')};
  font-weight: 800;
  cursor: pointer;
`;

const OptionButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.62rem;
  width: 100%;
  text-align: left;
  padding: 0.58rem 0.74rem;
  border-radius: 12px;
  border: 2px solid ${({ $correct, $wrong, $selected }) => (
    $correct ? '#16a34a' : $wrong ? '#dc2626' : $selected ? '#991b1b' : '#e5d5bc'
  )};
  background: ${({ $correct, $wrong }) => ($correct ? '#dcfce7' : $wrong ? '#fee2e2' : '#ffffff')};
  color: #1f2937;
  font-size: 0.89rem;
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    border-color: #991b1b;
    background: #fffbeb;
  }

  &:disabled {
    cursor: default;
  }
`;

const OptionLetter = styled.span`
  width: 25px;
  height: 25px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 0.78rem;
  font-weight: 800;
  background: ${({ $correct, $wrong }) => ($correct ? '#16a34a' : $wrong ? '#dc2626' : '#f3e8d2')};
  color: ${({ $correct, $wrong }) => ($correct || $wrong ? '#ffffff' : '#6b4212')};
`;

const TileInstruction = styled.p`
  margin: 0.65rem 0 0.25rem;
  font-size: 0.79rem;
  color: #6b7280;
  font-weight: 600;
`;

const ScrambledRow = styled.div`
  margin-top: 0.45rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  justify-content: center;
`;

const LetterTileButton = styled.button`
  width: 38px;
  height: 42px;
  border-radius: 10px;
  background: ${({ $used }) => ($used ? '#f3f4f6' : '#ffffff')};
  border: 2px solid ${({ $used }) => ($used ? '#d1d5db' : '#d97706')};
  color: ${({ $used }) => ($used ? '#9ca3af' : '#78350f')};
  font-weight: 900;
  font-size: 1.05rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: ${({ $used }) => ($used ? 'none' : '0 3px 8px rgba(180, 83, 9, 0.15)')};
  transform: ${({ $used }) => ($used ? 'scale(0.95)' : 'scale(1)')};
`;

const AnswerSlotsRow = styled.div`
  margin-top: 0.55rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
  justify-content: center;
`;

const PickedSlotBtn = styled.button`
  width: 34px;
  height: 38px;
  border-radius: 9px;
  background: #dcfce7;
  border: 2px solid #16a34a;
  color: #065f46;
  font-weight: 900;
  font-size: 1rem;
  cursor: pointer;
`;

const TileToolsRow = styled.div`
  margin-top: 0.5rem;
  display: flex;
  justify-content: center;
  gap: 0.45rem;
`;

const SmallGhostBtn = styled.button`
  border: 1px solid #d1d5db;
  background: #ffffff;
  color: #374151;
  border-radius: 999px;
  padding: 0.25rem 0.65rem;
  font-size: 0.77rem;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
`;

const CodewordForm = styled.form`
  margin-top: 0.65rem;
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
`;

const CodewordInput = styled.input`
  flex: 1 1 190px;
  padding: 0.58rem 0.82rem;
  border-radius: 10px;
  border: 2px solid #e5d5bc;
  font-size: 0.95rem;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-transform: uppercase;
`;

const ChecklistGrid = styled.div`
  margin-top: 0.75rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(205px, 1fr));
  gap: 0.6rem;
`;

const CheckCard = styled.div`
  padding: 0.75rem;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-size: 0.86rem;
`;

const ClueList = styled.ul`
  margin: 0.65rem 0 0;
  padding: 0.65rem 0.8rem 0.65rem 1.8rem;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #eadcc9;
  font-size: 0.86rem;
  color: #374151;
  line-height: 1.46;

  li + li {
    margin-top: 0.3rem;
  }
`;

const StationClueBox = styled.div`
  margin-top: 0.6rem;
  padding: 0.8rem;
  border-radius: 12px;
  background: #eff6ff;
  border: 1.5px solid #93c5fd;
  color: #1e3a8a;
  font-size: 0.89rem;
  line-height: 1.45;
`;

const StationBadge = styled.span`
  display: inline-block;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #dbeafe;
  color: #1e40af;
  font-size: 0.73rem;
  font-weight: 800;
`;

const HintRevealBtn = styled.button`
  margin-top: 0.55rem;
  border: 1px dashed #3b82f6;
  background: rgba(255, 255, 255, 0.85);
  color: #1d4ed8;
  border-radius: 9px;
  padding: 0.38rem 0.65rem;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
`;

const ExtraClueReveal = styled.div`
  margin-top: 0.55rem;
  padding: 0.5rem 0.65rem;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid #bfdbfe;
  color: #1e40af;
  font-size: 0.84rem;
  font-weight: 700;
`;

const RhymeBox = styled.div`
  margin-top: 0.6rem;
  padding: 0.65rem 0.75rem;
  border-radius: 12px;
  background: #fffbeb;
  border: 1.5px solid #fcd34d;
  color: #78350f;
  font-size: 0.86rem;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`;

const RhymeLine = styled.div`
  display: flex;
  gap: 0.45rem;
  padding: 0.22rem 0.4rem;
  border-radius: 7px;
  background: ${({ $active }) => ($active ? '#fde68a' : 'transparent')};
  font-weight: ${({ $active }) => ($active ? '800' : '500')};
  opacity: ${({ $done }) => ($done ? 0.7 : 1)};
  font-style: italic;
`;

const PickerLabel = styled.div`
  margin-top: 0.7rem;
  font-size: 0.83rem;
  font-weight: 800;
  color: #143326;
`;

const IngredientPicker = styled.div`
  margin-top: 0.42rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.42rem;
`;

const IngredientPickBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.36rem;
  padding: 0.46rem 0.7rem;
  border-radius: 999px;
  border: 1.5px solid ${({ $picked }) => ($picked ? '#16a34a' : '#d6b98c')};
  background: ${({ $picked }) => ($picked ? '#dcfce7' : '#ffffff')};
  color: #1f2937;
  font-size: 0.83rem;
  font-weight: 700;
  cursor: pointer;
`;

const StepNum = styled.span`
  padding: 0.06rem 0.35rem;
  border-radius: 999px;
  background: #15803d;
  color: #ffffff;
  font-size: 0.72rem;
`;

const SelectedSequence = styled.div`
  margin-top: 0.55rem;
  padding: 0.5rem 0.68rem;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  font-size: 0.8rem;
  color: #374151;
`;

const WorkshopStatusCard = styled.div`
  padding: 0.8rem;
  border-radius: 13px;
  background: ${({ $found }) => ($found ? '#ecfdf5' : '#ffffff')};
  border: 1.5px solid ${({ $found }) => ($found ? '#86efac' : '#e5d5bc')};
`;

const WorkshopCardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  flex-wrap: wrap;
  color: #143326;
`;

const UnlockChecks = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.32rem;
`;

const UnlockCheckItem = styled.div`
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.83rem;
  font-weight: ${({ $done }) => ($done ? '700' : '500')};
  color: ${({ $done }) => ($done ? '#065f46' : '#374151')};
`;

const QuickClaimRow = styled.div`
  margin-top: 0.65rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
`;

const QuickClaimBtn = styled.button`
  border: 1.5px solid #f59e0b;
  background: #fffbeb;
  color: #78350f;
  border-radius: 999px;
  padding: 0.42rem 0.78rem;
  font-size: 0.8rem;
  font-weight: 800;
  cursor: pointer;

  &:disabled {
    border-color: #e5e7eb;
    background: #f9fafb;
    color: #9ca3af;
    cursor: default;
  }
`;

const HintLogbook = styled.div`
  margin-top: 0.7rem;
  padding: 0.72rem;
  border-radius: 12px;
  background: #fffdf7;
  border: 1px solid #eadcc9;
`;

const LogbookTitle = styled.div`
  font-size: 0.82rem;
  font-weight: 800;
  color: #143326;
  margin-bottom: 0.45rem;
`;

const LogbookList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.38rem;
  max-height: 155px;
  overflow-y: auto;
`;

const LogbookEntry = styled.div`
  padding: 0.45rem 0.58rem;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid #f3e8d2;
  font-size: 0.81rem;
  line-height: 1.38;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
`;

const StrengthBadge = styled.span`
  align-self: flex-start;
  padding: 0.08rem 0.45rem;
  border-radius: 999px;
  font-size: 0.68rem;
  font-weight: 800;
  background: ${({ $bg }) => $bg};
  color: ${({ $color }) => $color};
`;

const ActionRow = styled.div`
  margin-top: 0.8rem;
  display: flex;
  gap: 0.5rem;
  justify-content: flex-end;
  flex-wrap: wrap;
`;

const PrimaryButton = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.55rem 1.02rem;
  background: #1b4332;
  color: #ffffff;
  font-weight: 800;
  font-size: 0.85rem;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const SecondaryButton = styled.button`
  border: 1.5px solid #d1d5db;
  border-radius: 999px;
  padding: 0.52rem 0.95rem;
  background: #ffffff;
  color: #374151;
  font-weight: 700;
  font-size: 0.84rem;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const MutedNote = styled.p`
  margin: 0.55rem 0 0;
  font-size: 0.84rem;
  color: #4b5563;
`;

const FeedbackBanner = styled.div`
  margin-top: 0.68rem;
  padding: 0.6rem 0.75rem;
  border-radius: 11px;
  background: #ecfdf5;
  border: 1px solid #86efac;
  color: #065f46;
  font-size: 0.85rem;
  font-weight: 700;
`;

const ErrorBanner = styled.div`
  margin-top: 0.68rem;
  padding: 0.58rem 0.75rem;
  border-radius: 10px;
  background: #fffbeb;
  border: 1.5px solid #f59e0b;
  color: #92400e;
  font-size: 0.85rem;
  font-weight: 700;
`;

const HintBox = styled.div`
  margin-top: 0.6rem;
  padding: 0.58rem 0.72rem;
  border-radius: 10px;
  background: #fffbeb;
  border: 1px solid #fcd34d;
  color: #78350f;
  font-size: 0.84rem;
`;

const InfoBox = styled.div`
  padding: 0.72rem 0.82rem;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  font-size: 0.87rem;
  line-height: 1.44;
`;

const ResultSection = styled.div`
  margin-top: 0.8rem;
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
`;

const ResultBanner = styled.div`
  border-radius: 12px;
  padding: 0.75rem;
  background: ${({ $correct }) => ($correct ? '#ecfdf5' : '#fff1f2')};
  border: 1px solid ${({ $correct }) => ($correct ? '#86efac' : '#fecdd3')};
  color: ${({ $correct }) => ($correct ? '#064e3b' : '#881337')};
  font-size: 0.87rem;
  line-height: 1.44;
`;

const RewardHintText = styled.p`
  margin: 0.42rem 0 0;
  padding: 0.48rem 0.65rem;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid #bbf7d0;
  color: #14532d;
  font-weight: 700;
`;

const StoryNote = styled.p`
  margin: 0.4rem 0 0;
  font-weight: 800;
  color: #143326;
`;

const DirectionNote = styled.p`
  margin: 0.32rem 0 0;
  font-size: 0.81rem;
`;

const FunFactBox = styled.div`
  border-radius: 11px;
  padding: 0.66rem;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e3a8a;
  font-size: 0.83rem;
  line-height: 1.42;
`;

const VictoryCard = styled.div`
  margin-top: 0.8rem;
  padding: 0.9rem;
  border-radius: 14px;
  background: linear-gradient(135deg, #ecfdf5 0%, #fffbeb 100%);
  border: 1.5px solid #86efac;

  h3 {
    margin: 0;
    color: #143326;
  }

  p {
    margin: 0.45rem 0 0;
    font-size: 0.88rem;
    color: #374151;
    line-height: 1.45;
  }
`;

const IngredientCloud = styled.div`
  margin-top: 0.68rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`;

const IngredientBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.34rem 0.58rem;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #86efac;
  font-size: 0.81rem;
  font-weight: 700;
  color: #065f46;
`;

const FooterDockRow = styled.div`
  margin-top: 0.8rem;
  display: flex;
  justify-content: center;
`;

const HideDockBtn = styled.button`
  border: none;
  background: transparent;
  color: #9ca3af;
  font-size: 0.74rem;
  text-decoration: underline;
  cursor: pointer;

  &:hover {
    color: #4b5563;
  }
`;
