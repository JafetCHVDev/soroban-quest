import React, { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";

import Editor from "../components/LazyMonacoEditor";
import { getMissionById, getNextMission, getPreviousMission } from "../systems/missionLoader";
import {
  HINT_GOLD_COST,
  getHintTokenCount,
  isHintGoldUnlocked,
  spendGoldForHint,
  spendHintTokenForHint,
} from "../systems/gameEngine";
import { useGameState } from "../systems/GameStateContext";
import { logActivity, ACTIVITY_TYPES } from "../systems/activityLogger";
import MissionDetailSkeleton from "../components/MissionDetailSkeleton";
import { useOkashi } from "../systems/useokashi";
import SecurityNotes from "../components/SecurityNotes";
import { useToast } from "../systems/ToastContext";
import { MissionErrorBoundary } from "../components/ErrorBoundary";
import CodeReplayPlayer from "../components/CodeReplayPlayer";
import { useTranslation } from "../i18n/useTranslation";
import useDocumentTitle from '../systems/useDocumentTitle';
import { measureRender } from "../systems/performanceMonitor";
import { useMonacoMarkers } from "../systems/useMonacoMarkers";
import { useEditorPreferences } from "../systems/useEditorPreferences";
import { useLiveValidation } from "../systems/useLiveValidation";
import { useMissionCompileRunner } from "../systems/useMissionCompileRunner";
import { useVictoryModal } from "../systems/useVictoryModal";
import { useShortcutActions } from "../systems/shortcutActions";
import { useMissionReplay } from "../systems/useMissionReplay";
import { useCodeDraft } from "../systems/codeDrafts";
import MissionShortcutLegend from "../components/MissionShortcutLegend";
import MissionTabs from "../components/MissionTabs";
import MissionStoryPanel from "../components/MissionStoryPanel";
import MissionReplayPanel from "../components/MissionReplayPanel";
import MissionEditorToolbar from "../components/MissionEditorToolbar";
import LiveStatusBar from "../components/LiveStatusBar";
import MissionTerminal from "../components/MissionTerminal";
import MissionVictoryModal from "../components/MissionVictoryModal";
import "./MissionDetail.css"

interface MissionDetailProps {
  /** False while the mission content of the current language is loading. */
  localeReady?: boolean;
}

export default function MissionDetail({ localeReady = true }: MissionDetailProps) {
  useDocumentTitle('Mission Detail');
  useEffect(() => {
    const stop = measureRender('MissionDetail');
    stop();
  });
  const { missionId } = useParams();
  const navigate = useNavigate();
  const { t, language } = useTranslation();
  // English until the translation has loaded.
  const contentLanguage = localeReady ? language : "en";
  const mission = useMemo(
    () => missionId ? getMissionById(missionId, contentLanguage) : null,
    [missionId, contentLanguage],
  );

  const toastContext = useToast();
  const showToast = toastContext?.showToast;
  const { progress, updateProgress, activeProfileId } = useGameState();

  // --------------------------- States ---------------------------
  // What the editor currently holds. Anything else is still loading.
  const sessionKey = `${activeProfileId}:${missionId}`;
  const [loadedSession, setLoadedSession] = useState<string | null>(null);
  const loading = Boolean(mission) && loadedSession !== sessionKey;
  const missionLoadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [code, setCode] = useState("");
  const [hintIndex, setHintIndex] = useState(-1);
  const [activeTab, setActiveTab] = useState("story");

  const { editorRef, monacoRef, setMarkers } = useMonacoMarkers();
  const {
    editorTheme,
    editorFontSize,
    handleEditorMount,
    handleThemeChange,
    handleFontSizeChange,
  } = useEditorPreferences({ editorRef, monacoRef });
  const { livePassCount, liveTotalCount, securityNotes, resetLiveValidation } =
    useLiveValidation({ code, mission, loading, setMarkers });
  const { showVictory, victoryData, victoryModalRef, openVictory, closeVictory } =
    useVictoryModal();
  const {
    testResults,
    isRunning,
    isCompiling,
    terminalBodyRef,
    handleRunTests,
    handleCompileAndRun,
    clearTestResults,
  } = useMissionCompileRunner({
    code,
    mission,
    missionId,
    language,
    t,
    showToast,
    setActiveTab,
    setMarkers,
    onVictory: openVictory,
  });

  const { openInOkashi, toast } = useOkashi();
  const { hasReplay, showReplay, replayData, handleWatchReplay, handleCloseReplay } =
    useMissionReplay(missionId);

  const isCompleted = missionId && progress.completedMissions.includes(missionId);
  const nextHintIndex = hintIndex + 1;
  const noMoreHints = !mission?.hints || nextHintIndex >= mission.hints.length;
  const nextHintAlreadyUnlocked = Boolean(
    missionId && !noMoreHints && isHintGoldUnlocked(progress, missionId, nextHintIndex),
  );

  const nextMissionItem = useMemo(
    () => missionId ? getNextMission(missionId, language) : null,
    [missionId, language],
  );
  const previousMissionItem = useMemo(
    () => missionId ? getPreviousMission(missionId, language) : null,
    [missionId, language],
  );

  // --------------------------- Load Mission ---------------------------
  const missionExists = Boolean(mission);
  const template: string = mission?.template || "";
  const { loadDraft, saveDraft, discardDraft } = useCodeDraft(
    activeProfileId,
    missionId,
    template,
  );

  // The parts that depend on the language, kept out of the effect below so
  // that changing the language does not load the mission again.
  const onLoaded = useRef<(_restored: boolean) => void>(() => {});
  useEffect(() => {
    onLoaded.current = (restored) => {
      logActivity(
        ACTIVITY_TYPES.MISSION_STARTED,
        { missionId, title: mission?.title },
        `Started mission: ${mission?.title}`,
      );
      if (restored) showToast?.(t("missionDetail.toasts.draftRestored"), "info");
    };
  });

  useEffect(() => {
    if (!missionExists) return undefined;
    const timer = setTimeout(() => {
      const draft = loadDraft();
      setCode(draft ?? template);
      clearTestResults();
      setHintIndex(-1);
      closeVictory();
      resetLiveValidation();
      setActiveTab("story");
      setLoadedSession(sessionKey);
      onLoaded.current(draft !== null);
    }, 1500);
    missionLoadTimer.current = timer;
    return () => {
      clearTimeout(timer);
      if (missionLoadTimer.current === timer) {
        missionLoadTimer.current = null;
      }
      setLoadedSession(null);
    };
  }, [
    sessionKey,
    missionExists,
    template,
    loadDraft,
    clearTestResults,
    closeVictory,
    resetLiveValidation,
  ]);

  const changeCode = (next: string): void => {
    setCode(next);
    saveDraft(next);
  };

  const handleNextMission = useCallback(() => {
    if (nextMissionItem) navigate(`/mission/${nextMissionItem.id}`);
    else navigate("/missions");
  }, [nextMissionItem, navigate]);

  const handlePreviousMission = useCallback(() => {
    if (previousMissionItem) {
      if (missionLoadTimer.current !== null) {
        clearTimeout(missionLoadTimer.current);
        missionLoadTimer.current = null;
      }
      navigate(`/mission/${previousMissionItem.id}`);
    }
  }, [previousMissionItem, navigate]);

  const handleHint = (): void => {
    if (mission?.hints && hintIndex < mission.hints.length - 1) {
      const nextIndex = hintIndex + 1;
      setHintIndex(nextIndex);
      if (showToast) {
        showToast(
          t("missionDetail.toasts.hintUnlocked", { index: nextIndex + 1 }),
          "info",
        );
      }
      logActivity(
        ACTIVITY_TYPES.HINT_USED,
        { missionId, hintIndex: nextIndex, title: mission.title },
        `Used hint ${nextIndex + 1} for ${mission.title}`,
      );
    }
  };

  // Reveal the next hint by spending gold (unless it was already paid for).
  const handleGoldHint = (): void => {
    if (!mission?.hints || missionId === undefined || noMoreHints) return;

    if (nextHintAlreadyUnlocked) {
      setHintIndex(nextHintIndex);
      if (showToast) {
        showToast(
          t("missionDetail.toasts.hintUnlocked", { index: nextHintIndex + 1 }),
          "info",
        );
      }
      return;
    }

    let hintResult: ReturnType<typeof spendGoldForHint> | null = null;
    updateProgress((prev) => {
      hintResult = spendGoldForHint(prev, missionId, nextHintIndex, HINT_GOLD_COST);
      if (hintResult.insufficientGold || hintResult.hintAlreadyUnlocked) {
        return prev;
      }
      return hintResult;
    });

    if (hintResult?.insufficientGold) {
      if (showToast) {
        showToast(
          t("missionDetail.toasts.hintInsufficientGold", { cost: HINT_GOLD_COST }),
          "error",
        );
      }
      return;
    }

    setHintIndex(nextHintIndex);
    if (hintResult?.hintAlreadyUnlocked) {
      if (showToast) {
        showToast(
          t("missionDetail.toasts.hintUnlocked", { index: nextHintIndex + 1 }),
          "info",
        );
      }
      return;
    }

    if (showToast) {
      showToast(
        t("missionDetail.toasts.hintGoldUnlocked", {
          index: nextHintIndex + 1,
          cost: HINT_GOLD_COST,
        }),
        "success",
      );
    }
    logActivity(
      ACTIVITY_TYPES.HINT_USED,
      { missionId, hintIndex: nextHintIndex, title: mission.title, gold: HINT_GOLD_COST },
      `Spent ${HINT_GOLD_COST} gold to unlock hint ${nextHintIndex + 1} for ${mission.title}`,
    );
  };

  // Reveal the next hint with a Hint Token instead of gold, consuming one.
  const handleUseHintToken = (): void => {
    if (!mission?.hints || missionId === undefined || noMoreHints) return;

    let tokenResult: ReturnType<typeof spendHintTokenForHint> | null = null;
    updateProgress((prev) => {
      tokenResult = spendHintTokenForHint(prev, missionId, nextHintIndex);
      if (tokenResult.insufficientTokens || tokenResult.hintAlreadyUnlocked) {
        return prev;
      }
      return tokenResult;
    });

    if (tokenResult?.insufficientTokens) {
      if (showToast) showToast(t("missionDetail.toasts.hintTokenMissing"), "error");
      return;
    }

    if (!tokenResult?.hintAlreadyUnlocked) {
      logActivity(
        ACTIVITY_TYPES.HINT_USED,
        { missionId, hintIndex: nextHintIndex, title: mission.title, hintToken: true },
        `Used a Hint Token for hint ${nextHintIndex + 1} of ${mission.title}`,
      );
    }
    setHintIndex(nextHintIndex);

    if (showToast) {
      showToast(
        tokenResult?.hintAlreadyUnlocked
          ? t("missionDetail.toasts.hintUnlocked", { index: nextHintIndex + 1 })
          : t("missionDetail.toasts.hintTokenUnlocked", { index: nextHintIndex + 1 }),
        "success",
      );
    }
  };

  const handleReset = (): void => {
    if (mission?.template) {
      discardDraft();
      setCode(mission.template);
      clearTestResults();
      setHintIndex(-1);
      if (showToast) showToast(t("missionDetail.toasts.codeReset"), "warning");
    }
  };

  const handleShowSolution = (): void => {
    if (mission?.solution) {
      changeCode(mission.solution);
      if (showToast) showToast(t("missionDetail.toasts.solutionLoaded"), "info");
    }
  };

  // Same conditions as the buttons: an action that cannot run is left out.
  const workspaceReady = !loading && Boolean(mission) && !showReplay;
  useShortcutActions({
    "run-tests": workspaceReady ? handleRunTests : undefined,
    "reset-template": workspaceReady
      ? isRunning
        ? (): void => {}
        : handleReset
      : undefined,
    "show-solution": workspaceReady ? handleShowSolution : undefined,
    "show-hint": workspaceReady && !noMoreHints ? handleHint : undefined,
    "next-mission": mission ? handleNextMission : undefined,
    "previous-mission": previousMissionItem ? handlePreviousMission : undefined,
  });

  if (loading) return <MissionDetailSkeleton />;

  if (!mission) {
    return (
      <div style={{ padding: "4rem", textAlign: "center" }}>
        <h2>{t("missionDetail.notFound.title")}</h2>
        <p style={{ color: "var(--text-secondary)", marginTop: "1rem" }}>
          {t("missionDetail.notFound.body", { id: missionId })}
        </p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={(): void => navigate("/missions")}
          style={{ marginTop: "1.5rem" }}
        >
          {t("missionDetail.notFound.back")}
        </button>
      </div>
    );
  }

  if (showReplay && replayData && missionId) {
    return (
      <div style={{ height: '100vh', display: 'flex', flexDirection: 'column' }}>
        <CodeReplayPlayer
          missionId={missionId}
          recording={replayData}
          onClose={handleCloseReplay}
        />
      </div>
    );
  }

  return (
    <MissionErrorBoundary>
      {/* Shortcut Indicator Legend Bar */}
      <MissionShortcutLegend
        hasPreviousMission={Boolean(previousMissionItem)}
        hasNextMission={Boolean(nextMissionItem)}
      />

      {/* Tabs */}
      <MissionTabs
        t={t}
        activeTab={activeTab}
        showReplayTab={Boolean((isCompleted || showVictory) && hasReplay)}
        onTabChange={setActiveTab}
      />

      <div id="main-content" className={`mission-detail active-tab-${activeTab}`}>
        {/* ---------------- Story Panel ---------------- */}
        <MissionStoryPanel t={t} mission={mission} hintIndex={hintIndex} />

        {/* ---------------- Editor Panel ---------------- */}
        <div
          className="mission-editor-panel"
          role="region"
          aria-label="Code submission workspace"
        >
          <MissionEditorToolbar
            t={t}
            editorTheme={editorTheme}
            editorFontSize={editorFontSize}
            onThemeChange={handleThemeChange}
            onFontSizeChange={handleFontSizeChange}
            isRunning={isRunning}
            isCompiling={isCompiling}
            hintDisabled={noMoreHints}
            goldHintCost={HINT_GOLD_COST}
            goldBalance={progress.gold || 0}
            hintTokens={getHintTokenCount(progress)}
            nextHintAlreadyUnlocked={nextHintAlreadyUnlocked}
            onReset={handleReset}
            onHint={handleHint}
            onGoldHint={handleGoldHint}
            onUseHintToken={handleUseHintToken}
            onShowSolution={handleShowSolution}
            onCompileAndRun={handleCompileAndRun}
            onRunTests={handleRunTests}
          />

          <div className="editor-wrapper" aria-label="Monaco code compilation editor interface">
            <Editor
              height="100%"
              defaultLanguage="rust"
              value={code}
              onChange={(v: string | undefined) => changeCode(v || "")}
              theme={editorTheme}
              onMount={handleEditorMount}
              options={{
                fontSize: editorFontSize,
                fontFamily: "'JetBrains Mono', 'Fira Code', monospace",
                minimap: { enabled: false },
                scrollBeyondLastLine: false,
                automaticLayout: true,
                padding: { top: 16 },
                lineNumbers: "on",
                renderLineHighlight: "all",
                cursorBlinking: "smooth",
                wordWrap: "on",
                tabSize: 4,
                suggestOnTriggerCharacters: true,
                glyphMargin: true,
              }}
            />
          </div>

          {/* Live Validation Status Bar */}
          <LiveStatusBar passCount={livePassCount} totalCount={liveTotalCount} t={t} />
          <SecurityNotes notes={securityNotes} t={t} />
        </div>

        {/* ---------------- Terminal Panel ---------------- */}
        <MissionTerminal testResults={testResults} terminalBodyRef={terminalBodyRef} t={t} />

        {/* ---------------- Replay Panel ---------------- */}
        {(isCompleted || showVictory) && hasReplay && (
          <MissionReplayPanel t={t} onWatchReplay={handleWatchReplay} />
        )}
      </div>

      {/* Victory Modal */}
      {showVictory && victoryData && (
        <MissionVictoryModal
          t={t}
          missionTitle={mission.title}
          victoryData={victoryData}
          hasReplay={hasReplay}
          modalRef={victoryModalRef}
          okashiToast={toast}
          onClose={closeVictory}
          onWatchReplay={() => {
            closeVictory();
            handleWatchReplay();
          }}
          onNextMission={handleNextMission}
          onMissionMap={() => navigate("/missions")}
          onOpenInOkashi={() => openInOkashi(code)}
        />
      )}
    </MissionErrorBoundary>
  );
}
