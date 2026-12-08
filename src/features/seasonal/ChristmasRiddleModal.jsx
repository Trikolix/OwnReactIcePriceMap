import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styled from 'styled-components';
import { buildPublicAssetUrl } from '../../utils/assets.jsx';
import { advanceChristmasElfHop, submitChristmasStoryAction } from './christmasApi';
import { formatUnlockDateLabel } from './christmasElfHelpers';

const elfIconUrl = buildPublicAssetUrl('/assets/christmas_elf.png');
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

const ChristmasRiddleModal = ({
  open,
  source = 'screen_edge',
  mapContext = null,
  initialMessage = '',
  progress = null,
  isLoggedIn = false,
  onOpenLogin,
  onClose,
  onProgressUpdated,
  onNavigate,
}) => {
  const wasOpenRef = useRef(false);
  const [quizState, setQuizState] = useState({
    submitting: false,
    selectedIndex: null,
    answeredQuiz: null,
    result: null,
    error: '',
  });
  const [showQuizView, setShowQuizView] = useState(false);
  const [codeword, setCodeword] = useState('');
  const [riddleState, setRiddleState] = useState({
    submitting: false,
    error: '',
    helpHint: '',
    feedback: '',
  });
  const [recipeSelection, setRecipeSelection] = useState([]);

  const story = progress?.story || null;
  const activeStage = story?.active_stage || null;
  const currentQuiz = progress?.current_quiz || null;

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
    setRiddleState({ submitting: false, error: '', helpHint: '', feedback: initialMessage || '' });
    setCodeword('');
    setRecipeSelection([]);

    const stageRequiresQuiz = Boolean(
      activeStage
      && !activeStage.station_unlocked
      && (activeStage.stage_number === 1 || activeStage.stage_number === 3)
    );
    const shouldDefaultQuiz = source === 'map_elf' || (stageRequiresQuiz && source === 'screen_edge' && activeStage?.stage_number === 1);
    setShowQuizView(Boolean(shouldDefaultQuiz));
  }, [open, source, initialMessage, activeStage?.stage_number, activeStage?.station_unlocked]);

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

  if (!open || typeof document === 'undefined') {
    return null;
  }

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
      const data = mapContext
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

  const handleCodewordSubmit = async (event) => {
    event.preventDefault();
    if (!codeword.trim() || riddleState.submitting) {
      return;
    }

    setRiddleState((prev) => ({ ...prev, submitting: true, error: '', feedback: '' }));
    try {
      const data = await submitChristmasStoryAction({
        action: 'submit_riddle',
        stage_number: 2,
        answer: codeword.trim(),
      });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }

      setRiddleState({
        submitting: false,
        error: '',
        helpHint: '',
        feedback: data?.message || 'Zutat freigeschaltet!',
      });
      setCodeword('');
    } catch (error) {
      setRiddleState((prev) => ({
        ...prev,
        submitting: false,
        error: error.message || 'Das Codewort stimmt noch nicht.',
      }));
    }
  };

  const handleChoiceRiddleSubmit = async (stageNumber, choiceIndex) => {
    if (riddleState.submitting) {
      return;
    }

    setRiddleState((prev) => ({ ...prev, submitting: true, error: '', feedback: '' }));
    try {
      const data = await submitChristmasStoryAction({
        action: 'submit_riddle',
        stage_number: stageNumber,
        choice_index: choiceIndex,
      });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }

      setRiddleState({
        submitting: false,
        error: '',
        helpHint: '',
        feedback: data?.message || 'Richtig gelöst!',
      });
    } catch (error) {
      setRiddleState((prev) => ({
        ...prev,
        submitting: false,
        error: error.message || 'Das hat noch nicht gepasst.',
      }));
    }
  };

  const handleIngredientPick = (ingredientId) => {
    if (recipeSelection.includes(ingredientId) || riddleState.submitting) {
      return;
    }
    setRecipeSelection((prev) => [...prev, ingredientId]);
    setRiddleState((prev) => ({ ...prev, error: '' }));
  };

  const handleFinaleSubmit = async () => {
    if (recipeSelection.length !== 5 || riddleState.submitting) {
      return;
    }

    setRiddleState((prev) => ({ ...prev, submitting: true, error: '', feedback: '' }));
    try {
      const data = await submitChristmasStoryAction({
        action: 'unlock_finale',
        recipe_order: recipeSelection,
      });

      if (data?.progress && onProgressUpdated) {
        onProgressUpdated(data);
      }
      if (Array.isArray(data?.achievements) && data.achievements.length > 0) {
        window.dispatchEvent(new CustomEvent('new-awards', { detail: data.achievements }));
      }

      setRiddleState({
        submitting: false,
        error: '',
        helpHint: '',
        feedback: data?.message || 'Die Weihnachts-Eismaschine läuft wieder!',
      });
    } catch (error) {
      setRiddleState((prev) => ({
        ...prev,
        submitting: false,
        error: error.message || 'Die Reihenfolge stimmt noch nicht.',
      }));
    }
  };

  const handleNavigateTo = (path) => {
    onClose?.();
    onNavigate?.(path);
  };

  const renderQuizBlock = () => {
    const displayQuiz = (quizState.submitting || quizState.result || quizState.error) && quizState.answeredQuiz
      ? quizState.answeredQuiz
      : currentQuiz;

    if (!displayQuiz) {
      return (
        <InfoBox>
          Aktuell bereitet der Wichtel neue Fragen vor. Schau einfach in die Zutaten-Jagd!
        </InfoBox>
      );
    }

    const stationJustUnlocked = Boolean(
      quizState.result?.is_correct
      && activeStage?.station_unlocked
      && (activeStage?.stage_number === 1 || activeStage?.stage_number === 3)
    );

    return (
      <SectionBlock>
        <BadgeRow>
          <CategoryPill>{displayQuiz.category}</CategoryPill>
          <SmallPill>Wichtel-Quiz</SmallPill>
        </BadgeRow>

        {!quizState.result && (
          <SubIntro>
            {activeStage?.stage_number === 1 && !activeStage?.station_unlocked
              ? `Mission 1 & 2 gleichzeitig: Richtig antworten liefert einen Werkstatt-Tipp UND schaltet bei 2 Treffern deine erste weltweite Zutaten-Station frei (${activeStage.quiz_progress?.current ?? 0}/${activeStage.quiz_progress?.required ?? 2} gelöst).`
              : activeStage?.stage_number === 3 && !activeStage?.station_unlocked
                ? `Jede richtige Antwort liefert einen Werkstatt-Tipp und bringt dich der Zutaten-Station auf der Südhalbkugel näher (${activeStage.community_progress?.quiz_current ?? 0}/${activeStage.community_progress?.quiz_required ?? 2} gelöst).`
                : 'Beantworte die Quizfrage richtig für einen neuen Hinweis auf die geheime Weihnachtswerkstatt am Polarkreis!'}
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
                  <strong>Werkstatt-Tipp:</strong> {quizState.result.reward_hint.text}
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
                  {currentQuiz && (
                    <SecondaryButton
                      type="button"
                      onClick={() => setQuizState({ submitting: false, selectedIndex: null, answeredQuiz: null, result: null, error: '' })}
                    >
                      Weitere Quizfrage
                    </SecondaryButton>
                  )}
                  <PrimaryButton type="button" onClick={() => setShowQuizView(false)}>
                    Zur freigeschalteten Zutaten-Spur
                  </PrimaryButton>
                </>
              ) : (
                <>
                  {activeStage && (
                    <SecondaryButton type="button" onClick={() => setShowQuizView(false)}>
                      Zur Zutaten-Jagd
                    </SecondaryButton>
                  )}
                  <PrimaryButton
                    type="button"
                    onClick={() => setQuizState({ submitting: false, selectedIndex: null, answeredQuiz: null, result: null, error: '' })}
                  >
                    Nächste Quizfrage
                  </PrimaryButton>
                </>
              )}
            </ActionRow>
          </ResultSection>
        )}
      </SectionBlock>
    );
  };

  const renderStoryStageContent = () => {
    if (!story) {
      return <InfoBox>Lade Weihnachts-Fortschritt...</InfoBox>;
    }

    if (story.finale_completed) {
      return (
        <VictoryCard>
          <h3>Die Weihnachts-Eismaschine läuft wieder!</h3>
          <p>
            Du hast alle 6 Etappen gelöst, alle 5 geheimen Zutaten am Polarkreis vereint und dir Award #54 (Level 5) gesichert.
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
            <p style={{ margin: '0.45rem 0 0' }}>
              Bis dahin kannst du beim Wichtel bereits Zusatz-Hinweise für die Lappland-Werkstatt sammeln.
            </p>
          </InfoBox>
          {currentQuiz && (
            <ActionRow>
              <PrimaryButton type="button" onClick={() => setShowQuizView(true)}>
                Bonus-Quiz spielen
              </PrimaryButton>
            </ActionRow>
          )}
        </SectionBlock>
      );
    }

    const stageNumber = Number(activeStage.stage_number);

    if ((stageNumber === 1 || stageNumber === 3 || stageNumber === 5) && activeStage.station_unlocked) {
      return (
        <SectionBlock>
          <StageTitle>Etappe {stageNumber}: {activeStage.title}</StageTitle>
          <StationClueBox>
            <strong>Weltweite Zutaten-Station freigeschaltet (nicht die Weihnachtswerkstatt!)</strong>
            <p style={{ margin: '0.4rem 0 0' }}>{activeStage.station_clue}</p>
            <p style={{ margin: '0.45rem 0 0', fontSize: '0.82rem', opacity: 0.9 }}>
              Zoome auf der Weltkarte an den beschriebenen Ort, tippe den blauen Eiskristall-Marker an und sichere dir die Zutat.
            </p>
          </StationClueBox>
          <ActionRow>
            <PrimaryButton type="button" onClick={() => handleNavigateTo('/')}>
              Auf der Weltkarte suchen
            </PrimaryButton>
          </ActionRow>
        </SectionBlock>
      );
    }

    if (stageNumber === 1) {
      return renderQuizBlock();
    }

    if (stageNumber === 2) {
      return (
        <SectionBlock>
          <StageTitle>Etappe 2: {activeStage.title}</StageTitle>
          <SubIntro>{activeStage.prompt}</SubIntro>
          <ScrambledRow aria-label="Buchstabensalat">
            {String(activeStage.scrambled || '').split(' ').filter(Boolean).map((char, idx) => (
              <LetterTile key={`${char}-${idx}`}>{char}</LetterTile>
            ))}
          </ScrambledRow>
          <CodewordForm onSubmit={handleCodewordSubmit}>
            <CodewordInput
              type="text"
              value={codeword}
              onChange={(event) => setCodeword(event.target.value)}
              placeholder="Lösungswort eingeben..."
              autoComplete="off"
            />
            <PrimaryButton type="submit" disabled={riddleState.submitting || !codeword.trim()}>
              {riddleState.submitting ? 'Prüfe...' : 'Prüfen'}
            </PrimaryButton>
          </CodewordForm>
          {activeStage.help_hint && (
            <HintBox><strong>Wichtel-Tipp:</strong> {activeStage.help_hint}</HintBox>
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
              <strong>Weg A: Foto-Challenge</strong>
              <span>{cp.votes_cast ?? 0} / {cp.required_votes ?? 3} Stimmen abgegeben</span>
              <SecondaryButton type="button" onClick={() => handleNavigateTo('/photo-challenge')}>
                Zur Foto-Challenge
              </SecondaryButton>
            </CheckCard>
            <CheckCard>
              <strong>Weg B: Wichtel-Quiz</strong>
              <span>{cp.quiz_current ?? 0} / {cp.quiz_required ?? 2} Fragen richtig</span>
              <PrimaryButton type="button" onClick={() => setShowQuizView(true)}>
                Quiz jetzt starten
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
              <li key={idx}>{clue}</li>
            ))}
          </ClueList>
          <ChoiceGrid>
            {(activeStage.options || []).map((optionText, idx) => (
              <OptionButton
                key={optionText}
                type="button"
                disabled={riddleState.submitting}
                onClick={() => handleChoiceRiddleSubmit(4, idx)}
              >
                <OptionLetter>{OPTION_LETTERS[idx] || idx + 1}</OptionLetter>
                <span>{optionText}</span>
              </OptionButton>
            ))}
          </ChoiceGrid>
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
              <strong>Fast geschafft!</strong>
              <p style={{ margin: '0.4rem 0 0' }}>
                Du hast alle 5 geheimen Zutaten gesammelt. Öffne jetzt zuerst die geheime Weihnachts-Eiswerkstatt in Lappland auf der Karte, um Zugang zum Eismaschinen-Tresor zu erhalten!
              </p>
            </StationClueBox>
            <ActionRow>
              <PrimaryButton type="button" onClick={() => handleNavigateTo('/')}>
                Werkstatt auf der Karte besuchen
              </PrimaryButton>
            </ActionRow>
          </SectionBlock>
        );
      }

      return (
        <SectionBlock>
          <StageTitle>Finale: Eismaschinen-Tresor in Lappland</StageTitle>
          <SubIntro>Gib deine 5 gesammelten Zutaten exakt in der Reihenfolge des Wichtel-Reims in den Kessel:</SubIntro>
          <RhymeBox>
            {(activeStage.rhyme || []).map((line, idx) => (
              <div key={idx}>{line}</div>
            ))}
          </RhymeBox>

          <PickerLabel>1. Tippe die Zutaten der Reihe nach an:</PickerLabel>
          <IngredientPicker>
            {collectedIngredients.map((item) => {
              const stepIdx = recipeSelection.indexOf(item.id);
              const picked = stepIdx !== -1;
              return (
                <IngredientPickBtn
                  key={item.id}
                  type="button"
                  disabled={picked || riddleState.submitting}
                  $picked={picked}
                  onClick={() => handleIngredientPick(item.id)}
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
              Zurücksetzen
            </SecondaryButton>
            <PrimaryButton
              type="button"
              disabled={recipeSelection.length !== 5 || riddleState.submitting}
              onClick={handleFinaleSubmit}
            >
              {riddleState.submitting ? 'Starte...' : 'Eismaschine starten!'}
            </PrimaryButton>
          </ActionRow>
        </SectionBlock>
      );
    }

    return null;
  };

  return createPortal(
    <Backdrop onClick={onClose}>
      <ModalCard role="dialog" aria-modal="true" aria-labelledby="xmas-riddle-title" onClick={(e) => e.stopPropagation()}>
        <Header>
          <TitleWrap>
            <ElfImg src={elfIconUrl} alt="" />
            <div>
              <TopTag>Weihnachtsaktion 2026</TopTag>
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
              Am Polarkreis steht die Weihnachts-Eismaschine still! Melde dich an, um mit dem Wichtel über 6 Etappen alle 5 geheimen Zutaten einzusammeln und exklusive Weihnachts-Awards freizuschalten.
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
            <MissionGuideStrip>
              <MissionGuidePill>
                <strong>🧪 1. Zutaten-Jagd (6 Etappen)</strong>
                <span>Weltweit verstreute Zutaten-Stationen & Rätsel → Award Level 5</span>
              </MissionGuidePill>
              <MissionGuidePill>
                <strong>🏠 2. Weihnachtswerkstatt</strong>
                <span>Wichtel-Tipps führen zum Versteck am Polarkreis → Award Level 4</span>
              </MissionGuidePill>
            </MissionGuideStrip>

            {story?.stages_summary && (
              <StagesStrip aria-label="Etappen-Fortschritt">
                {story.stages_summary.map((stage) => {
                  const emoji = stage.status === 'completed'
                    ? (stage.ingredient?.emoji || '✅')
                    : stage.status === 'active'
                      ? '✨'
                      : '🔒';
                  return (
                    <StageChip
                      key={stage.id}
                      $status={stage.status}
                      title={`Etappe ${stage.stage_number}: ${stage.title}`}
                    >
                      <span>{emoji}</span>
                      <strong>E{stage.stage_number}</strong>
                      {stage.status === 'locked_date' && <DateHint>{formatUnlockDateLabel(stage.unlock_at)}</DateHint>}
                    </StageChip>
                  );
                })}
              </StagesStrip>
            )}

            {story && !story.finale_completed && currentQuiz && (
              <ModeTabs>
                <ModeTab type="button" $active={!showQuizView} onClick={() => setShowQuizView(false)}>
                  🧪 Zutaten-Jagd ({story.completed_stage}/{story.total_stages})
                </ModeTab>
                <ModeTab type="button" $active={showQuizView} onClick={() => setShowQuizView(true)}>
                  🗺️ Wichtel-Quiz & Werkstatt-Tipps ({progress?.total_hints_found ?? 0})
                </ModeTab>
              </ModeTabs>
            )}

            {riddleState.feedback && !showQuizView && (
              <FeedbackBanner>{riddleState.feedback}</FeedbackBanner>
            )}
            {riddleState.error && !showQuizView && (
              <ErrorBanner>{riddleState.error}</ErrorBanner>
            )}

            {showQuizView ? renderQuizBlock() : renderStoryStageContent()}

            {progress?.workshop && (
              <WorkshopGateNote>
                {!progress.workshop.unlocked
                  ? `🏠 Mission 2 (Weihnachtswerkstatt): Erscheint auf der Karte, sobald Etappe 1 abgeschlossen und 3 Werkstatt-Hinweise gesammelt wurden (Etappe ${story?.completed_stage ?? 0}/1 · Hinweise ${progress.workshop.current_hints ?? 0}/3).`
                  : !progress.completed
                    ? '🏠 Mission 2 freigeschaltet! Die geheime Weihnachtswerkstatt ist jetzt auf der Karte sichtbar – deine gesammelten Wichtel-Tipps führen dich dorthin.'
                    : '🏠 Mission 2 erfüllt: Die geheime Weihnachtswerkstatt ist entdeckt! Dort startet ab 22.12. das Finale der Zutaten-Jagd.'}
              </WorkshopGateNote>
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
  padding: 16px;
  z-index: 10020;
`;

const ModalCard = styled.div`
  width: min(560px, 100%);
  max-height: calc(100vh - 32px);
  overflow-y: auto;
  background: linear-gradient(180deg, #fffdf9 0%, #fff7eb 100%);
  border: 2px solid #e6cfa9;
  border-radius: 18px;
  padding: 1.15rem;
  box-shadow: 0 22px 54px rgba(15, 23, 42, 0.38);
  color: #1f2937;
`;

const Header = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
`;

const TitleWrap = styled.div`
  display: flex;
  align-items: center;
  gap: 0.75rem;
`;

const ElfImg = styled.img`
  width: 54px;
  height: 54px;
  object-fit: contain;
  border-radius: 12px;
  background: #1b4332;
  padding: 4px;
  flex-shrink: 0;
`;

const TopTag = styled.span`
  display: inline-block;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.72rem;
  font-weight: 800;
  text-transform: uppercase;
  letter-spacing: 0.03em;
`;

const ModalTitle = styled.h3`
  margin: 0.25rem 0 0;
  font-size: 1.08rem;
  color: #143326;
`;

const CloseBtn = styled.button`
  border: none;
  background: transparent;
  color: #6b7280;
  font-size: 1.6rem;
  line-height: 1;
  cursor: pointer;
  padding: 0.1rem 0.3rem;
`;

const StagesStrip = styled.div`
  margin-top: 0.85rem;
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 0.35rem;
`;

const StageChip = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 0.12rem;
  padding: 0.4rem 0.2rem;
  border-radius: 10px;
  font-size: 0.76rem;
  border: 1px solid ${({ $status }) => (
    $status === 'completed' ? '#86efac' : $status === 'active' ? '#f59e0b' : '#e5d5bc'
  )};
  background: ${({ $status }) => (
    $status === 'completed' ? '#ecfdf5' : $status === 'active' ? '#fffbeb' : '#f8f5ef'
  )};
  color: ${({ $status }) => ($status === 'completed' ? '#065f46' : '#374151')};
`;

const DateHint = styled.span`
  font-size: 0.65rem;
  color: #6b7280;
`;

const ModeTabs = styled.div`
  margin-top: 0.75rem;
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.4rem;
`;

const ModeTab = styled.button`
  border: 1.5px solid ${({ $active }) => ($active ? '#1b4332' : '#e5d5bc')};
  background: ${({ $active }) => ($active ? '#1b4332' : '#ffffff')};
  color: ${({ $active }) => ($active ? '#ffffff' : '#374151')};
  border-radius: 10px;
  padding: 0.45rem 0.65rem;
  font-size: 0.82rem;
  font-weight: 800;
  cursor: pointer;
`;

const SectionBlock = styled.div`
  margin-top: 0.85rem;
`;

const StageTitle = styled.h4`
  margin: 0;
  font-size: 1rem;
  color: #143326;
`;

const SubIntro = styled.p`
  margin: 0.45rem 0 0;
  font-size: 0.9rem;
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
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.72rem;
  font-weight: 800;
  text-transform: uppercase;
`;

const SmallPill = styled.span`
  display: inline-block;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
  background: #ecfdf5;
  color: #065f46;
  font-size: 0.72rem;
  font-weight: 700;
`;

const QuestionText = styled.p`
  margin: 0.75rem 0 0;
  font-size: 1rem;
  font-weight: 700;
  line-height: 1.45;
  color: #111827;
`;

const OptionsList = styled.div`
  margin-top: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
`;

const ChoiceGrid = styled.div`
  margin-top: 0.75rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 0.5rem;
`;

const OptionButton = styled.button`
  display: flex;
  align-items: center;
  gap: 0.65rem;
  width: 100%;
  text-align: left;
  padding: 0.6rem 0.75rem;
  border-radius: 12px;
  border: 2px solid ${({ $correct, $wrong, $selected }) => (
    $correct ? '#16a34a' : $wrong ? '#dc2626' : $selected ? '#991b1b' : '#e5d5bc'
  )};
  background: ${({ $correct, $wrong }) => ($correct ? '#dcfce7' : $wrong ? '#fee2e2' : '#ffffff')};
  color: #1f2937;
  font-size: 0.9rem;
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
  width: 26px;
  height: 26px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  font-size: 0.8rem;
  font-weight: 800;
  background: ${({ $correct, $wrong }) => ($correct ? '#16a34a' : $wrong ? '#dc2626' : '#f3e8d2')};
  color: ${({ $correct, $wrong }) => ($correct || $wrong ? '#ffffff' : '#6b4212')};
`;

const ScrambledRow = styled.div`
  margin-top: 0.85rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  justify-content: center;
`;

const LetterTile = styled.span`
  width: 34px;
  height: 38px;
  border-radius: 9px;
  background: #ffffff;
  border: 2px solid #d97706;
  color: #78350f;
  font-weight: 900;
  font-size: 1.05rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 3px 8px rgba(180, 83, 9, 0.14);
`;

const CodewordForm = styled.form`
  margin-top: 0.85rem;
  display: flex;
  gap: 0.5rem;
  flex-wrap: wrap;
`;

const CodewordInput = styled.input`
  flex: 1 1 200px;
  padding: 0.62rem 0.85rem;
  border-radius: 10px;
  border: 2px solid #e5d5bc;
  font-size: 0.96rem;
  font-weight: 700;
`;

const ChecklistGrid = styled.div`
  margin-top: 0.8rem;
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 0.65rem;
`;

const CheckCard = styled.div`
  padding: 0.75rem;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  font-size: 0.88rem;
`;

const ClueList = styled.ul`
  margin: 0.7rem 0 0;
  padding-left: 1.15rem;
  font-size: 0.89rem;
  color: #374151;
  line-height: 1.48;

  li + li {
    margin-top: 0.3rem;
  }
`;

const StationClueBox = styled.div`
  margin-top: 0.65rem;
  padding: 0.8rem;
  border-radius: 12px;
  background: #eff6ff;
  border: 1.5px solid #93c5fd;
  color: #1e3a8a;
  font-size: 0.9rem;
  line-height: 1.48;
`;

const RhymeBox = styled.div`
  margin-top: 0.65rem;
  padding: 0.75rem 0.85rem;
  border-radius: 12px;
  background: #fffbeb;
  border: 1.5px solid #fcd34d;
  color: #78350f;
  font-size: 0.89rem;
  line-height: 1.5;
  font-style: italic;
`;

const PickerLabel = styled.div`
  margin-top: 0.75rem;
  font-size: 0.86rem;
  font-weight: 800;
  color: #143326;
`;

const IngredientPicker = styled.div`
  margin-top: 0.45rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
`;

const IngredientPickBtn = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  padding: 0.48rem 0.72rem;
  border-radius: 999px;
  border: 1.5px solid ${({ $picked }) => ($picked ? '#16a34a' : '#d6b98c')};
  background: ${({ $picked }) => ($picked ? '#dcfce7' : '#ffffff')};
  color: #1f2937;
  font-size: 0.84rem;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    cursor: default;
  }
`;

const StepNum = styled.span`
  padding: 0.08rem 0.35rem;
  border-radius: 999px;
  background: #15803d;
  color: #ffffff;
  font-size: 0.74rem;
`;

const SelectedSequence = styled.div`
  margin-top: 0.6rem;
  padding: 0.55rem 0.7rem;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  font-size: 0.82rem;
  color: #374151;
`;

const ActionRow = styled.div`
  margin-top: 0.85rem;
  display: flex;
  gap: 0.55rem;
  justify-content: flex-end;
  flex-wrap: wrap;
`;

const PrimaryButton = styled.button`
  border: none;
  border-radius: 999px;
  padding: 0.58rem 1.08rem;
  background: #1b4332;
  color: #ffffff;
  font-weight: 800;
  font-size: 0.88rem;
  cursor: pointer;

  &:disabled {
    opacity: 0.55;
    cursor: not-allowed;
  }
`;

const SecondaryButton = styled.button`
  border: 1.5px solid #d1d5db;
  border-radius: 999px;
  padding: 0.55rem 1rem;
  background: #ffffff;
  color: #374151;
  font-weight: 700;
  font-size: 0.86rem;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const MutedNote = styled.p`
  margin: 0.6rem 0 0;
  font-size: 0.86rem;
  color: #4b5563;
`;

const FeedbackBanner = styled.div`
  margin-top: 0.75rem;
  padding: 0.65rem 0.8rem;
  border-radius: 11px;
  background: #ecfdf5;
  border: 1px solid #86efac;
  color: #065f46;
  font-size: 0.88rem;
  font-weight: 700;
`;

const ErrorBanner = styled.div`
  margin-top: 0.75rem;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: #fee2e2;
  color: #991b1b;
  font-size: 0.87rem;
  font-weight: 700;
`;

const HintBox = styled.div`
  margin-top: 0.65rem;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  background: #fffbeb;
  border: 1px solid #fcd34d;
  color: #78350f;
  font-size: 0.86rem;
`;

const InfoBox = styled.div`
  padding: 0.75rem 0.85rem;
  border-radius: 12px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  font-size: 0.89rem;
  line-height: 1.45;
`;

const ResultSection = styled.div`
  margin-top: 0.85rem;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
`;

const ResultBanner = styled.div`
  border-radius: 12px;
  padding: 0.78rem;
  background: ${({ $correct }) => ($correct ? '#ecfdf5' : '#fff1f2')};
  border: 1px solid ${({ $correct }) => ($correct ? '#86efac' : '#fecdd3')};
  color: ${({ $correct }) => ($correct ? '#064e3b' : '#881337')};
  font-size: 0.89rem;
  line-height: 1.45;
`;

const RewardHintText = styled.p`
  margin: 0.45rem 0 0;
  padding: 0.5rem 0.68rem;
  border-radius: 9px;
  background: #ffffff;
  border: 1px solid #bbf7d0;
  color: #14532d;
  font-weight: 700;
`;

const StoryNote = styled.p`
  margin: 0.42rem 0 0;
  font-weight: 800;
  color: #143326;
`;

const DirectionNote = styled.p`
  margin: 0.35rem 0 0;
  font-size: 0.83rem;
`;

const FunFactBox = styled.div`
  border-radius: 11px;
  padding: 0.7rem;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  color: #1e3a8a;
  font-size: 0.85rem;
  line-height: 1.42;
`;

const VictoryCard = styled.div`
  margin-top: 0.85rem;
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
    font-size: 0.9rem;
    color: #374151;
    line-height: 1.45;
  }
`;

const IngredientCloud = styled.div`
  margin-top: 0.7rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
`;

const IngredientBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.35rem 0.6rem;
  border-radius: 999px;
  background: #ffffff;
  border: 1px solid #86efac;
  font-size: 0.82rem;
  font-weight: 700;
  color: #065f46;
`;

const WorkshopGateNote = styled.p`
  margin: 0.85rem 0 0;
  font-size: 0.78rem;
  color: #4b5563;
  text-align: center;
  line-height: 1.4;
`;

const MissionGuideStrip = styled.div`
  margin-top: 0.75rem;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.45rem;

  @media (max-width: 520px) {
    grid-template-columns: 1fr;
  }
`;

const MissionGuidePill = styled.div`
  padding: 0.48rem 0.62rem;
  border-radius: 10px;
  background: #ffffff;
  border: 1px solid #e5d5bc;
  display: flex;
  flex-direction: column;
  gap: 0.14rem;
  font-size: 0.74rem;
  line-height: 1.32;
  color: #4b5563;

  strong {
    color: #143326;
    font-size: 0.77rem;
  }
`;
