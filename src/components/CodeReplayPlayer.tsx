import React, { useState, useEffect, useRef, useCallback, ReactElement, ChangeEvent } from 'react';
import type { editor as MonacoEditor } from 'monaco-editor';
import type { RecordedEvent, RecordingData } from '../systems/codeRecorder';
import LazyMonacoEditor from './LazyMonacoEditor';

const PLAYBACK_SPEEDS = [1, 2, 4];

/**
 * CodeReplayPlayer component props
 */
interface CodeReplayPlayerProps {
  /** Current mission ID */
  missionId: string;
  /** Recording to replay */
  recording: RecordingData;
  /** Callback to close the player */
  onClose: () => void;
}

/**
 * Helper to get event display information
 */
function getEventDisplay(eventType: string): { text: string; color: string } {
  switch (eventType) {
    case 'edit': return { text: 'Code Edit', color: '#60a5fa' };
    case 'run': return { text: 'Run Tests', color: '#34d399' };
    case 'hint': return { text: 'Viewed Hint', color: '#fbbf24' };
    case 'reset': return { text: 'Reset Code', color: '#f87171' };
    default: return { text: 'Unknown', color: '#94a3b8' };
  }
}

/**
 * Format time in milliseconds to MM:SS format
 */
function formatTime(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

function resolveCodeAtEventIndex(events: RecordedEvent[], targetIndex: number): string {
  let code = typeof events[0]?.content === 'string' ? events[0].content : '';
  const limit = Math.min(targetIndex, events.length - 1);
  for (let i = 0; i <= limit; i++) {
    const event = events[i];
    if (event.type === 'edit' && typeof event.content === 'string') {
      code = event.content;
    } else if (
      event.type === 'reset' &&
      typeof event.content === 'string' &&
      event.content !== ''
    ) {
      code = event.content;
    }
  }
  return code;
}

/**
 * CodeReplayPlayer component
 * Interactive player for replaying recorded code editing sessions with controls and timeline
 *
 * @param {CodeReplayPlayerProps} props - Component props
 * @returns {ReactElement} Code replay player interface
 */
export default function CodeReplayPlayer({ missionId, recording, onClose }: CodeReplayPlayerProps): ReactElement {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentEventIndex, setCurrentEventIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [currentCode, setCurrentCode] = useState(() =>
    recording ? resolveCodeAtEventIndex(recording.events, 0) : ''
  );
  const [currentTime, setCurrentTime] = useState(0);
  const duration = recording?.duration || 0;

  const intervalRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editorRef = useRef<MonacoEditor.IStandaloneCodeEditor | null>(null);

  // Handle editor mount
  const handleEditorDidMount = (editor: MonacoEditor.IStandaloneCodeEditor): void => {
    editorRef.current = editor;
    // Make editor read-only
    editor.updateOptions({ readOnly: true });
  };

  // Play/pause functionality
  const togglePlayPause = useCallback((): void => {
    if (!recording || currentEventIndex >= recording.events.length - 1) return;
    setIsPlaying(prev => !prev);
  }, [recording, currentEventIndex]);

  // Step to next event
  const stepNext = useCallback((): void => {
    if (recording && currentEventIndex < recording.events.length - 1) {
      const nextIndex = currentEventIndex + 1;
      const nextEvent = recording.events[nextIndex];
      
      setCurrentEventIndex(nextIndex);
      setCurrentTime(nextEvent.timestamp);
      
      if (
        (nextEvent.type === 'edit' && typeof nextEvent.content === 'string') ||
        (nextEvent.type === 'reset' &&
          typeof nextEvent.content === 'string' &&
          nextEvent.content !== '')
      ) {
        setCurrentCode(nextEvent.content);
      }

      if (nextIndex >= recording.events.length - 1) {
        setIsPlaying(false);
      }
    }
  }, [currentEventIndex, recording]);

  // Step to previous event
  const stepPrevious = useCallback((): void => {
    if (recording && currentEventIndex > 0) {
      const prevIndex = currentEventIndex - 1;
      const prevEvent = recording.events[prevIndex];
      
      setCurrentEventIndex(prevIndex);
      setCurrentTime(prevEvent.timestamp);
      setCurrentCode(resolveCodeAtEventIndex(recording.events, prevIndex));
    }
  }, [currentEventIndex, recording]);

  // Jump to specific time
  const jumpToTime = useCallback((targetTime: number): void => {
    if (!recording) return;
    let targetIndex = 0;
    for (let i = 0; i < recording.events.length; i++) {
      if (recording.events[i].timestamp <= targetTime) {
        targetIndex = i;
      } else {
        break;
      }
    }

    setCurrentEventIndex(targetIndex);
    setCurrentTime(targetTime);
    setCurrentCode(resolveCodeAtEventIndex(recording.events, targetIndex));
    if (targetIndex >= recording.events.length - 1) {
      setIsPlaying(false);
    }
  }, [recording]);

  // Playback loop
  useEffect(() => {
    if (isPlaying && recording && currentEventIndex < recording.events.length - 1) {
      const nextEvent = recording.events[currentEventIndex + 1];
      const delay = Math.max(0, (nextEvent.timestamp - currentTime) / playbackSpeed);
      
      intervalRef.current = setTimeout(() => {
        stepNext();
      }, delay);
    }

    return () => {
      if (intervalRef.current) {
        clearTimeout(intervalRef.current);
      }
    };
  }, [isPlaying, currentEventIndex, currentTime, playbackSpeed, recording, stepNext]);

  if (!recording) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
        No recording available for this mission.
      </div>
    );
  }

  const isAtEnd = currentEventIndex >= recording.events.length - 1;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '1rem',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-secondary)'
      }}>
        <h3 style={{ margin: 0, color: 'var(--text-primary)' }}>
          📹 Code Replay - Mission {missionId}
        </h3>
        <button
          className="btn btn-ghost btn-sm"
          onClick={onClose}
          style={{ color: 'var(--text-muted)' }}
          aria-label="Close replay"
        >
          ✕
        </button>
      </div>

      {/* Playback Controls */}
      <div style={{
        padding: '1rem',
        borderBottom: '1px solid var(--border-subtle)',
        background: 'var(--bg-tertiary)'
      }}>
        {/* Main Controls */}
        <div style={{
          display: 'flex',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1rem'
        }}>
          {isAtEnd && !isPlaying ? (
            <span style={{
              color: '#34d399',
              fontSize: '0.85rem',
              fontWeight: 600,
              padding: '0.25rem 0.75rem',
              background: 'rgba(52,211,153,0.1)',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid rgba(52,211,153,0.3)'
            }}>
              ✓ Replay Complete
            </span>
          ) : (
            <button
              className="btn btn-primary btn-sm"
              onClick={togglePlayPause}
              disabled={currentEventIndex >= recording.events.length - 1}
            >
              {isPlaying ? '⏸ Pause' : '▶ Play'}
            </button>
          )}
          
          <button
            className="btn btn-ghost btn-sm"
            onClick={stepPrevious}
            disabled={currentEventIndex === 0}
          >
            ⏮ Step Back
          </button>
          
          <button
            className="btn btn-ghost btn-sm"
            onClick={stepNext}
            disabled={currentEventIndex >= recording.events.length - 1}
          >
            Step Forward ⏭
          </button>

          {/* Speed Control */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            marginLeft: 'auto'
          }}>
            <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>
              Speed:
            </span>
            {PLAYBACK_SPEEDS.map(speed => (
              <button
                key={speed}
                className={`btn btn-sm ${playbackSpeed === speed ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => setPlaybackSpeed(speed)}
                style={{ minWidth: '2.5rem' }}
                aria-label={`Playback speed ${speed}x`}
                aria-pressed={playbackSpeed === speed}
              >
                {speed}x
              </button>
            ))}
          </div>
        </div>

        {/* Timeline Scrubber */}
        <div style={{ marginBottom: '1rem' }}>
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
            marginBottom: '0.25rem'
          }}>
            <span>{formatTime(currentTime)}</span>
            <span>{formatTime(duration)}</span>
          </div>
          <input
            type="range"
            min="0"
            max={duration}
            value={currentTime}
            onChange={(e: ChangeEvent<HTMLInputElement>) => jumpToTime(Number(e.target.value))}
            aria-label={`Playback position: ${formatTime(currentTime)} of ${formatTime(duration)}`}
            style={{
              width: '100%',
              height: '4px',
              borderRadius: '2px',
              background: 'var(--border-subtle)',
              outline: 'none'
            }}
          />
        </div>

        {/* Current Event Info */}
        {recording.events[currentEventIndex] && (
          <div style={{
            fontSize: '0.85rem',
            color: 'var(--text-secondary)',
            textAlign: 'center',
            padding: '0.5rem',
            background: 'var(--bg-secondary)',
            borderRadius: 'var(--radius-sm)'
          }}>
            <span
              style={{
                color: getEventDisplay(recording.events[currentEventIndex].type).color,
                fontWeight: 'bold'
              }}
            >
              {getEventDisplay(recording.events[currentEventIndex].type).text}
            </span>
            <span style={{ marginLeft: '0.5rem' }}>
              Event {currentEventIndex + 1} of {recording.events.length}
            </span>
          </div>
        )}
      </div>

      {/* Editor */}
      <div style={{ flex: 1, position: 'relative' }}>
        <LazyMonacoEditor
          height="100%"
          defaultLanguage="rust"
          value={currentCode}
          theme="vs-dark"
          onMount={handleEditorDidMount}
          options={{
            fontSize: 14,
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
            readOnly: true,
            suggestOnTriggerCharacters: false,
            quickSuggestions: false,
            parameterHints: { enabled: false },
            hover: { enabled: false },
            contextmenu: false
          }}
        />
      </div>

      {/* Event Timeline */}
      <div style={{
        height: '120px',
        borderTop: '1px solid var(--border-subtle)',
        background: 'var(--bg-tertiary)',
        padding: '1rem',
        overflowY: 'auto'
      }}>
        <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.9rem', color: 'var(--text-primary)' }}>
          Event Timeline
        </h4>
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '0.25rem'
        }}>
          {recording.events.map((event, index) => {
            const display = getEventDisplay(event.type);
            const isActive = index === currentEventIndex;

            const handleSelect = (): void => {
              setCurrentEventIndex(index);
              setCurrentTime(event.timestamp);
              setCurrentCode(resolveCodeAtEventIndex(recording.events, index));
              if (index >= recording.events.length - 1) {
                setIsPlaying(false);
              }
            };

            return (
              <div
                key={index}
                role="button"
                tabIndex={0}
                aria-label={`${display.text} at ${formatTime(event.timestamp)}${isActive ? ', current' : ''}`}
                aria-current={isActive ? 'true' : undefined}
                onClick={handleSelect}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleSelect();
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.5rem',
                  padding: '0.25rem 0.5rem',
                  borderRadius: 'var(--radius-sm)',
                  cursor: 'pointer',
                  fontSize: '0.75rem',
                  background: isActive ? 'var(--bg-primary)' : 'transparent',
                  border: isActive ? `1px solid ${display.color}` : '1px solid transparent',
                  opacity: isActive ? 1 : 0.7,
                  transition: 'all 0.2s',
                  outline: 'none',
                }}
                onFocus={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'var(--bg-secondary)'; }}
                onBlur={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.background = 'transparent'; }}
                onMouseEnter={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.opacity = '1'; }}
                onMouseLeave={(e) => { if (!isActive) (e.currentTarget as HTMLElement).style.opacity = '0.7'; }}
              >
                <div
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    background: display.color
                  }}
                />
                <span style={{ color: 'var(--text-muted)', minWidth: '60px' }}>
                  {formatTime(event.timestamp)}
                </span>
                <span style={{ color: display.color, fontWeight: isActive ? 'bold' : 'normal' }}>
                  {display.text}
                </span>
                {event.type === 'hint' &&
                  event.content !== undefined &&
                  event.content !== '' &&
                  Number.isFinite(Number(event.content)) && (
                    <span style={{ color: 'var(--text-muted)', marginLeft: '0.5rem' }}>
                      #{Number(event.content) + 1}
                    </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
