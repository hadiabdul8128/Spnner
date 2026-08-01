"use client";

import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type SpinMode = "normal" | "elimination" | "order";
type RigMode = "random" | "forced" | "weighted";
type ThemeName = "pastel" | "bold" | "ocean" | "citrus";

type Entry = {
  id: string;
  label: string;
};

type SpinResult = {
  id: string;
  label: string;
  color: string;
};

const DEFAULT_ENTRIES: Entry[] = [
  { id: "pizza", label: "Pizza" },
  { id: "sushi", label: "Sushi" },
  { id: "tacos", label: "Tacos" },
  { id: "pasta", label: "Pasta" },
  { id: "burgers", label: "Burgers" },
  { id: "salad", label: "Salad" },
];

const THEMES: Record<ThemeName, string[]> = {
  pastel: ["#ef7373", "#f8ad45", "#ffed72", "#80b978", "#5ea0e5", "#9d4cbb"],
  bold: ["#ff4d6d", "#ff9f1c", "#ffd60a", "#2ec4b6", "#247ba0", "#7b2cbf"],
  ocean: ["#005f73", "#0a9396", "#94d2bd", "#e9d8a6", "#ee9b00", "#ca6702"],
  citrus: ["#006d77", "#83c5be", "#ffddd2", "#e29578", "#f4a261", "#e9c46a"],
};

const FAQS = [
  {
    question: "Is the wheel random?",
    answer:
      "Yes by default. The owner can also prepare a forced or weighted outcome before presenting the wheel.",
  },
  {
    question: "Can spectators tell when an outcome is prepared?",
    answer:
      "No extra badges, labels, or settings appear on the wheel. The spin animation and result presentation remain the same.",
  },
  {
    question: "Does it work on phones and tablets?",
    answer:
      "Yes. The editor stacks beneath the wheel on smaller screens and every control is designed for touch.",
  },
  {
    question: "What do the three spin modes do?",
    answer:
      "Normal keeps every choice, Elimination removes each winner, and Order creates a no-repeat sequence.",
  },
  {
    question: "Is my wheel uploaded anywhere?",
    answer:
      "No. Your choices and preferences stay in this browser on this device.",
  },
];

function makeEntry(label = "New option"): Entry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    label,
  };
}

function normalizeAngle(value: number) {
  return ((value % 360) + 360) % 360;
}

function clampLabel(value: string) {
  return value.trim() || "Untitled";
}

export function WheelStudio() {
  const [entries, setEntries] = useState<Entry[]>(DEFAULT_ENTRIES);
  const [mode, setMode] = useState<SpinMode>("normal");
  const [duration, setDuration] = useState(5);
  const [theme, setTheme] = useState<ThemeName>("pastel");
  const [soundOn, setSoundOn] = useState(true);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [history, setHistory] = useState<SpinResult[]>([]);
  const [result, setResult] = useState<SpinResult | null>(null);
  const [orderDrawn, setOrderDrawn] = useState<string[]>([]);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteValue, setPasteValue] = useState("");
  const [ownerOpen, setOwnerOpen] = useState(false);
  const [rigMode, setRigMode] = useState<RigMode>("random");
  const [forcedId, setForcedId] = useState(DEFAULT_ENTRIES[0].id);
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [hydrated, setHydrated] = useState(false);
  const clickCount = useRef(0);
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spinTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const palette = THEMES[theme];
  const slice = 360 / entries.length;
  const wheelBackground = useMemo(
    () =>
      `conic-gradient(${entries
        .map((_, index) => {
          const start = index * slice;
          const end = (index + 1) * slice;
          return `${palette[index % palette.length]} ${start}deg ${end}deg`;
        })
        .join(", ")})`,
    [entries, palette, slice],
  );

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("spin-wheel-settings");
      if (saved) {
        const value = JSON.parse(saved) as {
          entries?: Entry[];
          duration?: number;
          theme?: ThemeName;
          soundOn?: boolean;
        };
        if (value.entries && value.entries.length >= 2) setEntries(value.entries.slice(0, 12));
        if (value.duration) setDuration(value.duration);
        if (value.theme && THEMES[value.theme]) setTheme(value.theme);
        if (typeof value.soundOn === "boolean") setSoundOn(value.soundOn);
      }
    } catch {
      // A malformed local preference should never block the wheel.
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    window.localStorage.setItem(
      "spin-wheel-settings",
      JSON.stringify({ entries, duration, theme, soundOn }),
    );
  }, [duration, entries, hydrated, soundOn, theme]);

  useEffect(() => {
    const revealOwnerControls = (event: KeyboardEvent) => {
      if (event.altKey && event.shiftKey && event.key.toLowerCase() === "s") {
        event.preventDefault();
        setOwnerOpen(true);
      }
    };
    window.addEventListener("keydown", revealOwnerControls);
    return () => window.removeEventListener("keydown", revealOwnerControls);
  }, []);

  useEffect(
    () => () => {
      if (clickTimer.current) clearTimeout(clickTimer.current);
      if (holdTimer.current) clearTimeout(holdTimer.current);
      if (spinTimer.current) clearTimeout(spinTimer.current);
    },
    [],
  );

  useEffect(() => {
    if (!entries.some((entry) => entry.id === forcedId)) {
      setForcedId(entries[0]?.id ?? "");
    }
    setOrderDrawn((current) => current.filter((id) => entries.some((entry) => entry.id === id)));
  }, [entries, forcedId]);

  function playTone(frequency: number, length = 0.12) {
    if (!soundOn) return;
    try {
      const context = new AudioContext();
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = frequency;
      oscillator.type = "sine";
      gain.gain.setValueAtTime(0.06, context.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + length);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start();
      oscillator.stop(context.currentTime + length);
      oscillator.addEventListener("ended", () => void context.close());
    } catch {
      // Audio feedback is optional.
    }
  }

  function pickWinner(candidates: Entry[]) {
    if (rigMode === "forced") {
      const forced = candidates.find((entry) => entry.id === forcedId);
      if (forced) return forced;
    }

    if (rigMode === "weighted") {
      const total = candidates.reduce((sum, entry) => sum + (weights[entry.id] ?? 1), 0);
      let marker = Math.random() * total;
      for (const entry of candidates) {
        marker -= weights[entry.id] ?? 1;
        if (marker <= 0) return entry;
      }
    }

    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function spin() {
    if (spinning || entries.length < 2) return;

    let candidates = entries;
    if (mode === "order") {
      const remaining = entries.filter((entry) => !orderDrawn.includes(entry.id));
      candidates = remaining.length ? remaining : entries;
      if (!remaining.length) setOrderDrawn([]);
    }

    const winner = pickWinner(candidates);
    const winnerIndex = entries.findIndex((entry) => entry.id === winner.id);
    const target = normalizeAngle(-(winnerIndex + 0.5) * slice);
    const current = normalizeAngle(rotation);
    const landingDelta = normalizeAngle(target - current);
    const nextRotation = rotation + 360 * (5 + Math.floor(Math.random() * 3)) + landingDelta;

    setResult(null);
    setSpinning(true);
    setRotation(nextRotation);
    playTone(430, 0.18);

    spinTimer.current = setTimeout(() => {
      const nextResult = {
        id: winner.id,
        label: winner.label,
        color: palette[winnerIndex % palette.length],
      };
      setResult(nextResult);
      setHistory((currentHistory) => [nextResult, ...currentHistory].slice(0, 8));
      if (mode === "order") {
        setOrderDrawn((currentOrder) => [...currentOrder, winner.id]);
      }
      setSpinning(false);
      playTone(720, 0.35);
    }, duration * 1000 + 80);
  }

  function dismissResult() {
    if (result && mode === "elimination" && entries.length > 2) {
      setEntries((current) => current.filter((entry) => entry.id !== result.id));
    }
    setResult(null);
  }

  function updateEntry(id: string, label: string) {
    setEntries((current) =>
      current.map((entry) => (entry.id === id ? { ...entry, label } : entry)),
    );
  }

  function removeEntry(id: string) {
    if (entries.length <= 2 || spinning) return;
    setEntries((current) => current.filter((entry) => entry.id !== id));
  }

  function addEntry() {
    if (entries.length >= 12 || spinning) return;
    const next = makeEntry();
    setEntries((current) => [...current, next]);
    requestAnimationFrame(() => {
      document.getElementById(`entry-${next.id}`)?.focus();
    });
  }

  function clearAll() {
    if (spinning) return;
    setEntries([makeEntry("Option one"), makeEntry("Option two")]);
    setHistory([]);
    setOrderDrawn([]);
  }

  function openPaste() {
    setPasteValue(entries.map((entry) => entry.label).join("\n"));
    setPasteOpen(true);
  }

  function applyPaste() {
    const labels = pasteValue
      .split(/[\n,]+/)
      .map(clampLabel)
      .filter(Boolean)
      .slice(0, 12);
    if (labels.length >= 2) {
      setEntries(labels.map((label) => makeEntry(label)));
      setOrderDrawn([]);
      setPasteOpen(false);
    }
  }

  function registerBrandClick() {
    clickCount.current += 1;
    if (clickTimer.current) clearTimeout(clickTimer.current);
    if (clickCount.current >= 5) {
      clickCount.current = 0;
      setOwnerOpen(true);
      return;
    }
    clickTimer.current = setTimeout(() => {
      clickCount.current = 0;
    }, 1800);
  }

  function beginBrandHold() {
    holdTimer.current = setTimeout(() => setOwnerOpen(true), 1200);
  }

  function endBrandHold() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch {
      // Some embedded browsers do not allow full-screen mode.
    }
  }

  const wheelStyle = {
    background: wheelBackground,
    transform: `rotate(${rotation}deg)`,
    transitionDuration: `${duration}s`,
  } as CSSProperties;

  return (
    <div className="site-shell">
      <header className="topbar">
        <button
          className="brand-lock"
          type="button"
          onClick={registerBrandClick}
          onPointerDown={beginBrandHold}
          onPointerUp={endBrandHold}
          onPointerLeave={endBrandHold}
          aria-label="Spin the Wheel"
        >
          Spin the Wheel
        </button>
        <div className="top-actions">
          <button
            className="quiet-button"
            type="button"
            onClick={() => setSoundOn((value) => !value)}
            aria-pressed={soundOn}
          >
            Sound {soundOn ? "on" : "off"}
          </button>
          <label className="language-select">
            <span className="sr-only">Language</span>
            <select defaultValue="en" aria-label="Language">
              <option value="en">English</option>
            </select>
          </label>
        </div>
      </header>

      <main>
        <section className="wheel-workspace" aria-labelledby="workspace-title">
          <div className="wheel-stage">
            <div className="stage-heading">
              <div>
                <p className="eyebrow">Decision studio</p>
                <h1 id="workspace-title">Add your choices and spin.</h1>
              </div>
              <button className="quiet-button" type="button" onClick={toggleFullscreen}>
                Full screen
              </button>
            </div>

            <div className="wheel-wrap">
              <div className="pointer" aria-hidden="true" />
              <div className="wheel-shadow" aria-hidden="true" />
              <div className={`wheel ${spinning ? "is-spinning" : ""}`} style={wheelStyle}>
                {entries.map((entry, index) => {
                  const angle = (index + 0.5) * slice;
                  return (
                    <span
                      className="wheel-label"
                      key={entry.id}
                      style={
                        {
                          "--label-angle": `${angle}deg`,
                          "--counter-angle": `${-angle}deg`,
                        } as CSSProperties
                      }
                    >
                      {clampLabel(entry.label).slice(0, 16)}
                    </span>
                  );
                })}
              </div>
              <button
                className="spin-button"
                type="button"
                onClick={spin}
                disabled={spinning || entries.length < 2}
                aria-label={spinning ? "Wheel is spinning" : "Spin the wheel"}
              >
                {spinning ? "…" : "SPIN"}
              </button>
            </div>
            <p className="stage-note" aria-live="polite">
              {mode === "normal" && "Every choice stays in the wheel."}
              {mode === "elimination" && "Each winner leaves the wheel after the reveal."}
              {mode === "order" &&
                `${orderDrawn.length} of ${entries.length} places drawn without repeats.`}
            </p>
          </div>

          <aside className="control-panel" aria-label="Wheel controls">
            <section className="control-section">
              <p className="control-label">Spin mode</p>
              <div className="segmented-control" role="group" aria-label="Spin mode">
                {(["normal", "elimination", "order"] as SpinMode[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={mode === value ? "active" : ""}
                    onClick={() => {
                      setMode(value);
                      if (value !== "order") setOrderDrawn([]);
                    }}
                    aria-pressed={mode === value}
                  >
                    {value.charAt(0).toUpperCase() + value.slice(1)}
                  </button>
                ))}
              </div>
            </section>

            <section className="control-section entry-section">
              <div className="section-row">
                <div>
                  <p className="control-label">Choices</p>
                  <p className="helper-text">{entries.length} of 12 entries</p>
                </div>
                <div className="inline-actions">
                  <button type="button" className="text-button" onClick={openPaste}>
                    Paste list
                  </button>
                  <button type="button" className="text-button danger" onClick={clearAll}>
                    Clear
                  </button>
                </div>
              </div>

              <div className="entry-list">
                {entries.map((entry, index) => (
                  <div className="entry-row" key={entry.id}>
                    <span
                      className="color-dot"
                      style={{ background: palette[index % palette.length] }}
                      aria-hidden="true"
                    />
                    <input
                      id={`entry-${entry.id}`}
                      value={entry.label}
                      onChange={(event) => updateEntry(entry.id, event.target.value)}
                      onBlur={(event) => updateEntry(entry.id, clampLabel(event.target.value))}
                      aria-label={`Wheel entry ${index + 1}`}
                      maxLength={40}
                      disabled={spinning}
                    />
                    <button
                      type="button"
                      className="remove-button"
                      onClick={() => removeEntry(entry.id)}
                      disabled={entries.length <= 2 || spinning}
                      aria-label={`Remove ${clampLabel(entry.label)}`}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="add-button"
                type="button"
                onClick={addEntry}
                disabled={entries.length >= 12 || spinning}
              >
                <span aria-hidden="true">+</span> Add entry
              </button>
            </section>

            <section className="control-section duration-section">
              <div className="section-row">
                <label className="control-label" htmlFor="spin-duration">
                  Spin duration
                </label>
                <span className="duration-value">{duration} sec</span>
              </div>
              <input
                id="spin-duration"
                className="range"
                type="range"
                min="2"
                max="10"
                step="1"
                value={duration}
                onChange={(event) => setDuration(Number(event.target.value))}
                disabled={spinning}
              />
            </section>

            <section className="control-section history-section">
              <div className="section-row">
                <p className="control-label">Spin history</p>
                {history.length > 0 && (
                  <button className="text-button" type="button" onClick={() => setHistory([])}>
                    Reset
                  </button>
                )}
              </div>
              {history.length === 0 ? (
                <p className="empty-state">No spins yet — give the wheel a go.</p>
              ) : (
                <ol className="history-list">
                  {history.map((item, index) => (
                    <li key={`${item.id}-${index}`}>
                      <span className="history-rank">{history.length - index}</span>
                      <span className="color-dot" style={{ background: item.color }} />
                      <span>{item.label}</span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </aside>
        </section>

        <section className="info-section" aria-labelledby="how-title">
          <div className="info-intro">
            <p className="eyebrow">Simple by design</p>
            <h2 id="how-title">A fair-looking wheel for every kind of decision.</h2>
            <p>
              Add names, meals, games, or tasks. Choose how winners behave, then spin from
              the center of the wheel. Everything is saved locally so your setup is waiting
              when you return.
            </p>
          </div>
          <ol className="steps-grid">
            <li><span>01</span><strong>Add choices</strong><p>Type options one at a time or paste a whole list.</p></li>
            <li><span>02</span><strong>Choose a mode</strong><p>Keep winners, remove them, or build an ordered draw.</p></li>
            <li><span>03</span><strong>Spin</strong><p>Press the center and let the wheel build the suspense.</p></li>
          </ol>
        </section>

        <section className="use-section" aria-labelledby="use-title">
          <div className="section-title-row">
            <div>
              <p className="eyebrow">Made for real moments</p>
              <h2 id="use-title">One wheel, plenty of uses.</h2>
            </div>
          </div>
          <div className="use-grid">
            <article><span>Game night</span><h3>Settle the tie</h3><p>Pick the movie, the next game, or who gets the final slice without another round of debate.</p></article>
            <article><span>Classrooms</span><h3>Make selection feel fun</h3><p>Choose students, discussion prompts, or groups with a moment everyone can see.</p></article>
            <article><span>Teams</span><h3>Move decisions along</h3><p>Break meeting deadlocks, rotate chores, or choose the next team activity in seconds.</p></article>
            <article><span>Content</span><h3>Create real suspense</h3><p>Run challenges, dares, giveaways, and no-repeat draws that stay easy to follow.</p></article>
          </div>
        </section>

        <section className="faq-section" aria-labelledby="faq-title">
          <p className="eyebrow">Good to know</p>
          <h2 id="faq-title">Frequently asked questions.</h2>
          <div className="faq-list">
            {FAQS.map((faq) => (
              <details key={faq.question}>
                <summary>{faq.question}<span aria-hidden="true">+</span></summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </section>
      </main>

      <footer>
        <strong>Spin the Wheel</strong>
        <p>Private by design. Choices stay on your device.</p>
        <span>© 2026</span>
      </footer>

      <button className="sr-only" type="button" onClick={() => setOwnerOpen(true)}>
        Open owner controls
      </button>

      {result && (
        <div className="modal-backdrop" role="presentation" onMouseDown={dismissResult}>
          <section
            className="result-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="result-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <span className="result-dot" style={{ background: result.color }} aria-hidden="true" />
            <p className="eyebrow">The wheel chose</p>
            <h2 id="result-title">{result.label}</h2>
            <p>
              {mode === "elimination" && entries.length > 2
                ? "This choice will leave the wheel when you continue."
                : "Ready for another round?"}
            </p>
            <button className="primary-button" type="button" onClick={dismissResult} autoFocus>
              Continue
            </button>
          </section>
        </div>
      )}

      {pasteOpen && (
        <div className="modal-backdrop" role="presentation" onMouseDown={() => setPasteOpen(false)}>
          <section
            className="dialog-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="paste-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <p className="eyebrow">Quick entry</p>
            <h2 id="paste-title">Paste your choices</h2>
            <p className="dialog-copy">Use a new line or comma between choices. The first 12 will be added.</p>
            <label htmlFor="paste-options">Choices</label>
            <textarea
              id="paste-options"
              value={pasteValue}
              onChange={(event) => setPasteValue(event.target.value)}
              autoFocus
            />
            <div className="dialog-actions">
              <button className="secondary-button" type="button" onClick={() => setPasteOpen(false)}>Cancel</button>
              <button className="primary-button" type="button" onClick={applyPaste}>Use this list</button>
            </div>
          </section>
        </div>
      )}

      {ownerOpen && (
        <div className="modal-backdrop owner-backdrop" role="presentation" onMouseDown={() => setOwnerOpen(false)}>
          <section
            className="dialog-card owner-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="owner-title"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="owner-heading">
              <div>
                <p className="eyebrow">Private setup</p>
                <h2 id="owner-title">Owner controls</h2>
              </div>
              <button className="close-button" type="button" onClick={() => setOwnerOpen(false)} aria-label="Close owner controls">×</button>
            </div>
            <p className="dialog-copy">
              These settings leave no visible indicator on the wheel. Close this panel before presenting.
            </p>

            <div className="owner-section">
              <p className="control-label">Outcome behavior</p>
              <div className="owner-options">
                {(["random", "forced", "weighted"] as RigMode[]).map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={rigMode === value ? "active" : ""}
                    onClick={() => setRigMode(value)}
                    aria-pressed={rigMode === value}
                  >
                    <strong>{value === "random" ? "Natural" : value.charAt(0).toUpperCase() + value.slice(1)}</strong>
                    <span>{value === "random" ? "Equal chance" : value === "forced" ? "Choose the next winner" : "Adjust the odds"}</span>
                  </button>
                ))}
              </div>
            </div>

            {rigMode === "forced" && (
              <div className="owner-section">
                <label className="control-label" htmlFor="forced-winner">Next winner</label>
                <select id="forced-winner" value={forcedId} onChange={(event) => setForcedId(event.target.value)}>
                  {entries.map((entry) => <option value={entry.id} key={entry.id}>{clampLabel(entry.label)}</option>)}
                </select>
              </div>
            )}

            {rigMode === "weighted" && (
              <div className="owner-section">
                <p className="control-label">Relative chance</p>
                <div className="weight-list">
                  {entries.map((entry) => (
                    <label key={entry.id}>
                      <span>{clampLabel(entry.label)}</span>
                      <input
                        type="range"
                        min="0"
                        max="10"
                        step="1"
                        value={weights[entry.id] ?? 1}
                        onChange={(event) => setWeights((current) => ({ ...current, [entry.id]: Number(event.target.value) }))}
                      />
                      <output>{weights[entry.id] ?? 1}×</output>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="owner-section">
              <p className="control-label">Wheel palette</p>
              <div className="palette-options">
                {(Object.keys(THEMES) as ThemeName[]).map((value) => (
                  <button
                    type="button"
                    key={value}
                    className={theme === value ? "active" : ""}
                    onClick={() => setTheme(value)}
                    aria-pressed={theme === value}
                  >
                    <span className="palette-swatch" style={{ background: `linear-gradient(90deg, ${THEMES[value].slice(0, 4).join(",")})` }} />
                    {value.charAt(0).toUpperCase() + value.slice(1)}
                  </button>
                ))}
              </div>
            </div>

            <div className="owner-footer">
              <p>Shortcut: <kbd>Alt</kbd> + <kbd>Shift</kbd> + <kbd>S</kbd></p>
              <button className="primary-button" type="button" onClick={() => setOwnerOpen(false)}>Done</button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
