import React, { useState, useEffect, useRef, useCallback } from "react";

const PALETTE = [
  { name: "blush", hex: "#F2AFC0" },
  { name: "lavender", hex: "#B9A6E0" },
  { name: "mint", hex: "#8FCBAE" },
  { name: "butter", hex: "#EFC873" },
  { name: "sky", hex: "#8FC1E3" },
  { name: "peach", hex: "#EFA680" },
];

const CATEGORIES = [
  { key: "work", label: "Work", color: PALETTE[4].hex },
  { key: "chore", label: "Chore", color: PALETTE[2].hex },
  { key: "hobby", label: "Hobby", color: PALETTE[1].hex },
  { key: "personal", label: "Personal", color: PALETTE[0].hex },
];

const DURATIONS = [15, 30, 45, 60, 90, 120];

// Carry-over tracking: how many times a task has been put off. Longer-waiting tasks get a bigger slice on the wheel.
const MAX_WAIT = 5;
const waitOf = (t) => Math.min(MAX_WAIT, (t && t.waitCount) || 0);

const QUOTES = [
  "Small steps still move the day forward.",
  "You don't have to finish it today. You just have to start it.",
  "A slow morning is still a morning.",
  "Rest is part of the plan, not a break from it.",
  "One task, done gently, beats five done anxiously.",
  "Let today be soft on you.",
  "The wheel doesn't judge — it just decides. Let it help.",
  "Progress looks quieter than people think.",
  "You're allowed to change your mind about today's plan.",
  "Some days are for doing. Some are for tending.",
  "Little rituals make ordinary days feel held.",
  "Not knowing where to start is not the same as not caring.",
  "You get to define what 'productive' means today.",
  "A tidy corner can settle a messy mind.",
  "Choose one thing. Let the rest wait its turn.",
  "Comparison steals softness. Stay in your own day.",
  "Even hobbies deserve a place on the schedule.",
  "Done is warmer than perfect.",
  "You are not behind. You are exactly on your own time.",
  "A spin of the wheel is just permission to stop deciding alone.",
  "Small joys count as real accomplishments.",
  "Today only needs to be a little better than nothing.",
  "It's okay to need a nudge. That's what today is for.",
  "Let your to-do list breathe a little.",
  "Some tasks are just easier once you stop overthinking them.",
  "You're building a life, not just clearing a list.",
  "Gentle consistency beats fierce bursts.",
  "The mundane tasks are still tending to something you love.",
  "You get to enjoy the in-between moments too.",
  "Today's plan is a suggestion, not a sentence.",
];

let idCounter = 1;
const nextId = () => idCounter++;

function nowHHMM() {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}
function formatTime12(hhmm) {
  if (!hhmm) return "";
  const [h, m] = hhmm.split(":").map(Number);
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${period}`;
}
function getDateKey(d = new Date()) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const DEFAULT_TASKS = [
  { id: nextId(), title: "Write project outline", time: "09:00", duration: 45, category: "work", done: false, notified: false },
  { id: nextId(), title: "Water the balcony plants", time: "10:30", duration: 10, category: "chore", done: false, notified: false },
  { id: nextId(), title: "Sketch in the notebook", time: "18:00", duration: 30, category: "hobby", done: false, notified: false },
];
const DEFAULT_WHEELS = {
  Chores: ["Do the dishes", "Fold laundry", "Wipe kitchen counters", "Take out trash", "Vacuum living room"],
  Hobbies: ["Sketch for 15 min", "Practice guitar", "Read a chapter", "Water the plants", "Journal for 10 min"],
  "Decide dinner": ["Pasta", "Stir fry", "Tacos", "Soup", "Leftovers", "Order in"],
};

function lsGet(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
function lsSet(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {}
}

function pickDailyQuote() {
  const todayKey = getDateKey();
  const history = lsGet("orbit:quote-history") || [];
  const existing = history.find((h) => h.date === todayKey);
  if (existing) return QUOTES[existing.index];

  const recentIndices = new Set(
    history
      .filter((h) => (new Date(todayKey) - new Date(h.date)) / 86400000 < 7)
      .map((h) => h.index)
  );
  let pool = QUOTES.map((_, i) => i).filter((i) => !recentIndices.has(i));
  if (pool.length === 0) pool = QUOTES.map((_, i) => i);
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const newHistory = [
    ...history.filter((h) => (new Date(todayKey) - new Date(h.date)) / 86400000 < 30),
    { date: todayKey, index: chosen },
  ];
  lsSet("orbit:quote-history", newHistory);
  return QUOTES[chosen];
}

function Toast({ toast, onDone, onSnooze, onDismiss }) {
  if (!toast) return null;
  return (
    <div className="orbit-toast" role="alert">
      <div className="orbit-toast-dot" />
      <div className="orbit-toast-body">
        <div className="orbit-toast-title">Time for: {toast.title}</div>
        <div className="orbit-toast-sub">{formatTime12(toast.time)}</div>
      </div>
      <div className="orbit-toast-actions">
        <button onClick={() => onSnooze(toast.id)}>Snooze 10m</button>
        <button onClick={() => onDone(toast.id)} className="orbit-toast-primary">Done</button>
        <button onClick={() => onDismiss(toast.id)} className="orbit-toast-x" aria-label="Dismiss">×</button>
      </div>
    </div>
  );
}

function AddTaskForm({ onAdd, onClose }) {
  const [title, setTitle] = useState("");
  const [time, setTime] = useState(nowHHMM());
  const [duration, setDuration] = useState(30);
  const [category, setCategory] = useState("work");

  const submit = (e) => {
    e.preventDefault();
    if (!title.trim()) return;
    onAdd({ id: nextId(), title: title.trim(), time, duration, category, done: false, notified: false, waitCount: 0 });
    setTitle("");
    onClose();
  };

  return (
    <form className="orbit-add-form" onSubmit={submit}>
      <input autoFocus className="orbit-input" placeholder="What do you need to do?" value={title} onChange={(e) => setTitle(e.target.value)} />
      <div className="orbit-add-row">
        <label className="orbit-field">
          <span>Start</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="orbit-input orbit-input-sm" />
        </label>
        <label className="orbit-field">
          <span>Duration</span>
          <select value={duration} onChange={(e) => setDuration(Number(e.target.value))} className="orbit-input orbit-input-sm">
            {DURATIONS.map((d) => <option key={d} value={d}>{d}m</option>)}
          </select>
        </label>
      </div>
      <div className="orbit-chip-row">
        {CATEGORIES.map((c) => (
          <button type="button" key={c.key} onClick={() => setCategory(c.key)} className={"orbit-chip" + (category === c.key ? " orbit-chip-active" : "")} style={{ "--chip-color": c.color }}>
            <span className="orbit-dot" style={{ background: c.color }} />
            {c.label}
          </button>
        ))}
      </div>
      <div className="orbit-add-actions">
        <button type="button" className="orbit-btn-ghost" onClick={onClose}>Cancel</button>
        <button type="submit" className="orbit-btn-primary">Add task</button>
      </div>
    </form>
  );
}

function TaskCard({ task, onToggle, onDelete, onCarry }) {
  const cat = CATEGORIES.find((c) => c.key === task.category) || CATEGORIES[0];
  const wc = task.done ? 0 : waitOf(task);
  const waitText = `Carried over ${task.waitCount} time${task.waitCount === 1 ? "" : "s"} \u2014 bigger slice on the wheel`;
  return (
    <div className={"orbit-task" + (task.done ? " orbit-task-done" : "")}>
      <button className="orbit-check" onClick={() => onToggle(task.id)} style={{ borderColor: cat.color, background: task.done ? cat.color : "transparent" }} aria-label={task.done ? "Mark as not done" : "Mark as done"}>
        {task.done && (
          <svg width="11" height="9" viewBox="0 0 11 9" fill="none">
            <path d="M1 4.2L4 7.5L10 1" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </button>
      <div className="orbit-task-body">
        <div className="orbit-task-title">{task.title}</div>
        <div className="orbit-task-meta">
          <span className="orbit-time-chip">{formatTime12(task.time)}</span>
          <span className="orbit-duration">~{task.duration}m</span>
          <span className="orbit-cat" style={{ color: cat.color }}>{cat.label}</span>
        </div>
      </div>
      {wc > 0 && (
        <div className="orbit-wdots" role="img" aria-label={waitText} title={waitText}>
          {Array.from({ length: wc }).map((_, i) => (
            <span key={i} className="orbit-wdot" style={{ width: 5 + i * 1.5, height: 5 + i * 1.5 }} />
          ))}
        </div>
      )}
      {!task.done && (
        <button className="orbit-carry" onClick={() => onCarry(task.id)} aria-label="Carry over (gives this task a bigger slice on the wheel)" title="Carry over \u2014 bigger slice on the wheel">
          <svg width="14" height="12" viewBox="0 0 14 12" fill="none">
            <path d="M2 1.5L6 6L2 10.5M7.5 1.5L11.5 6L7.5 10.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
      <button className="orbit-delete" onClick={() => onDelete(task.id)} aria-label="Delete task">
        <svg width="13" height="13" viewBox="0 0 13 13" fill="none">
          <path d="M1 1L12 12M12 1L1 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </button>
    </div>
  );
}

function TodayView({ tasks, setTasks, notifPermission, requestNotif }) {
  const [showForm, setShowForm] = useState(false);
  const sorted = [...tasks].sort((a, b) => a.time.localeCompare(b.time));
  const pending = sorted.filter((t) => !t.done);
  const done = sorted.filter((t) => t.done);
  const toggle = (id) => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: !t.done, waitCount: 0 } : t)));
  const carry = (id) => setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, waitCount: (t.waitCount || 0) + 1 } : t)));
  const del = (id) => setTasks((ts) => ts.filter((t) => t.id !== id));

  return (
    <div className="orbit-panel">
      <div className="orbit-panel-header">
        <div>
          <h2>Today</h2>
          <p className="orbit-sub">{pending.length} task{pending.length !== 1 ? "s" : ""} left</p>
        </div>
        {notifPermission !== "granted" && (
          <button className="orbit-btn-ghost orbit-btn-tiny" onClick={requestNotif}>Enable notifications</button>
        )}
      </div>

      {pending.length === 0 && done.length === 0 && (
        <div className="orbit-empty">
          <p>Nothing on the books yet.</p>
          <p className="orbit-empty-sub">Add a task, or spin the wheel if you're not sure where to start.</p>
        </div>
      )}

      <div className="orbit-task-list">
        {pending.map((t) => <TaskCard key={t.id} task={t} onToggle={toggle} onDelete={del} onCarry={carry} />)}
      </div>

      {done.length > 0 && (
        <div className="orbit-done-section">
          <p className="orbit-done-label">Completed</p>
          <div className="orbit-task-list">
            {done.map((t) => <TaskCard key={t.id} task={t} onToggle={toggle} onDelete={del} onCarry={carry} />)}
          </div>
        </div>
      )}

      {showForm ? (
        <AddTaskForm onAdd={(t) => setTasks((ts) => [...ts, t])} onClose={() => setShowForm(false)} />
      ) : (
        <button className="orbit-add-btn" onClick={() => setShowForm(true)}><span>+</span> Add a task</button>
      )}
    </div>
  );
}

function polar(cx, cy, radius, angleDeg) {
  const rad = (angleDeg * Math.PI) / 180;
  return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
}
function truncate(s, n) {
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

function Wheel({ options, weights, spinning, rotation }) {
  const size = 260;
  const r = size / 2;
  const total = weights.reduce((x, y) => x + y, 0) || 1;
  let cursor = -90;

  const paths = options.map((opt, i) => {
    const sliceAngle = 360 * (weights[i] / total);
    const startAngle = cursor;
    const endAngle = startAngle + sliceAngle;
    cursor = endAngle;
    const start = polar(r, r, r - 4, startAngle);
    const end = polar(r, r, r - 4, endAngle);
    const largeArc = sliceAngle > 180 ? 1 : 0;
    const color = PALETTE[i % PALETTE.length].hex;
    const midAngle = startAngle + sliceAngle / 2;
    const label = truncate(opt, 14);
    const lr = r * 0.62;
    const labelPos = polar(r, r, lr, midAngle);
    const half = (sliceAngle * Math.PI) / 360;

    // Labels run across the slice as before. If a slice is too narrow for that,
    // the label runs along the slice instead (and shrinks if needed) so text never overlaps.
    const roomAcross = sliceAngle >= 170 ? Infinity : 2 * lr * Math.tan(half) * 0.95;
    let text = null;
    if (label.length * 10.5 * 0.6 <= roomAcross) {
      text = (
        <text x={labelPos.x} y={labelPos.y} fill="#4A4459" fontSize="10.5" fontFamily="Quicksand, sans-serif" fontWeight="700" textAnchor="middle" transform={`rotate(${midAngle + 90}, ${labelPos.x}, ${labelPos.y})`}>
          {label}
        </text>
      );
    } else {
      let fs = Math.min(10.5, 78 / (label.length * 0.6));
      const inner = lr - (label.length * 0.6 * fs) / 2;
      fs = Math.min(fs, (2 * inner * Math.tan(half)) / 1.15);
      if (fs >= 6.5) {
        const m = ((midAngle % 360) + 360) % 360;
        const rot = m > 90 && m < 270 ? midAngle + 180 : midAngle;
        text = (
          <text x={labelPos.x} y={labelPos.y} fill="#4A4459" fontSize={fs} fontFamily="Quicksand, sans-serif" fontWeight="700" textAnchor="middle" dominantBaseline="central" transform={`rotate(${rot}, ${labelPos.x}, ${labelPos.y})`}>
            {label}
          </text>
        );
      }
    }

    return (
      <g key={i}>
        {options.length === 1 ? (
          <circle cx={r} cy={r} r={r - 4} fill={color} opacity={0.85} stroke="#FFF8F3" strokeWidth="3" />
        ) : (
          <path d={`M ${r} ${r} L ${start.x} ${start.y} A ${r - 4} ${r - 4} 0 ${largeArc} 1 ${end.x} ${end.y} Z`} fill={color} opacity={0.85} stroke="#FFF8F3" strokeWidth="3" />
        )}
        {text}
      </g>
    );
  });

  return (
    <div className="orbit-wheel-wrap">
      <div className="orbit-wheel-pointer" />
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="orbit-wheel-svg" style={{ transform: `rotate(${rotation}deg)`, transition: spinning ? "transform 3.6s cubic-bezier(0.12, 0.85, 0.12, 1)" : "none" }}>
        <circle cx={r} cy={r} r={r - 2} fill="#FFFBF7" stroke="#F3E4EC" strokeWidth="3" />
        {paths}
        <circle cx={r} cy={r} r="15" fill="#FFFBF7" stroke="#E8D5E8" strokeWidth="2" />
      </svg>
    </div>
  );
}

function SpinView({ tasks, setTasks, wheels, setWheels, activeWheel, setActiveWheel }) {
  const [newOption, setNewOption] = useState("");
  const [newWheelName, setNewWheelName] = useState("");
  const [showNewWheel, setShowNewWheel] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState(null);
  const [resultWait, setResultWait] = useState(0);
  const [lastPick, setLastPick] = useState(null);
  const [spinWeights, setSpinWeights] = useState(null);
  const options = wheels[activeWheel] || [];
  const optionsKey = options.join("\u0001");

  // A wheel option counts as a task when its text matches a task that is still pending.
  const matchTask = (opt) => {
    const key = opt.trim().toLowerCase();
    let best = null;
    tasks.forEach((t) => {
      if (!t.done && t.title.trim().toLowerCase() === key && (!best || waitOf(t) > waitOf(best))) best = t;
    });
    return best;
  };
  // Every option starts with an equal slice. Each time a task is carried over its slice grows,
  // but never to 100%. The option picked last time is shrunk for the next spin so a re-spin gives something different.
  const weightOf = (opt, avoid) => {
    const t = matchTask(opt);
    const w = 1 + 1.5 * (t ? waitOf(t) : 0);
    return avoid !== null && opt === avoid ? w * 0.08 : w;
  };
  // While a result is on screen the wheel keeps the exact layout it landed on.
  const weights = spinWeights && spinWeights.length === options.length ? spinWeights : options.map((o) => weightOf(o, lastPick));

  useEffect(() => {
    setSpinWeights(null);
    setLastPick(null);
  }, [activeWheel, optionsKey]);

  const spin = () => {
    if (spinning || options.length === 0) return;
    setResult(null);
    const w = options.map((o) => weightOf(o, lastPick));
    setSpinWeights(w);
    setSpinning(true);
    const total = w.reduce((x, y) => x + y, 0);
    let pick = Math.random() * total;
    let winnerIndex = w.length - 1;
    for (let i = 0; i < w.length; i++) {
      if (pick < w[i]) { winnerIndex = i; break; }
      pick -= w[i];
    }
    const before = w.slice(0, winnerIndex).reduce((x, y) => x + y, 0);
    const targetSliceCenter = (360 * (before + w[winnerIndex] / 2)) / total;
    const spins = 5 + Math.floor(Math.random() * 2);
    const finalRotation = rotation + spins * 360 + (360 - targetSliceCenter) - (rotation % 360);
    setRotation(finalRotation);
    const picked = options[winnerIndex];
    const pickedTask = matchTask(picked);
    window.setTimeout(() => {
      setSpinning(false);
      setResult(picked);
      setResultWait(pickedTask ? waitOf(pickedTask) : 0);
      setLastPick(picked);
    }, 3650);
  };

  const startResult = () => {
    const t = result && matchTask(result);
    if (t) setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, done: true, waitCount: 0 } : x)));
    setResult(null);
    setSpinWeights(null);
  };
  const laterResult = () => {
    const t = result && matchTask(result);
    if (t) setTasks((ts) => ts.map((x) => (x.id === t.id ? { ...x, waitCount: (x.waitCount || 0) + 1 } : x)));
    setResult(null);
    setSpinWeights(null);
  };

  const addOption = () => {
    if (!newOption.trim()) return;
    setWheels((w) => ({ ...w, [activeWheel]: [...(w[activeWheel] || []), newOption.trim()] }));
    setNewOption("");
  };
  const removeOption = (idx) => setWheels((w) => ({ ...w, [activeWheel]: w[activeWheel].filter((_, i) => i !== idx) }));
  const addWheel = () => {
    const name = newWheelName.trim();
    if (!name || wheels[name]) return;
    setWheels((w) => ({ ...w, [name]: [] }));
    setActiveWheel(name);
    setNewWheelName("");
    setShowNewWheel(false);
  };
  const pullFromTasks = () => {
    const undone = tasks.filter((t) => !t.done).map((t) => t.title);
    if (undone.length === 0) return;
    setWheels((w) => ({ ...w, "Today's tasks": undone }));
    setActiveWheel("Today's tasks");
  };
  const addResultAsTask = () => {
    if (!result) return;
    const d = new Date();
    d.setMinutes(d.getMinutes() + 5);
    const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    setTasks((ts) => [...ts, { id: nextId(), title: result, time: hhmm, duration: 30, category: "hobby", done: false, notified: false, waitCount: 0 }]);
    setResult(null);
  };

  return (
    <div className="orbit-panel">
      <div className="orbit-panel-header">
        <div>
          <h2>Spin</h2>
          <p className="orbit-sub">Can't decide? Let the wheel.</p>
        </div>
      </div>

      <div className="orbit-wheel-select-row">
        <select className="orbit-input orbit-input-sm" value={activeWheel} onChange={(e) => setActiveWheel(e.target.value)}>
          {Object.keys(wheels).map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
        <button className="orbit-btn-ghost orbit-btn-tiny" onClick={() => setShowNewWheel((s) => !s)}>+ New wheel</button>
        <button className="orbit-btn-ghost orbit-btn-tiny" onClick={pullFromTasks}>Pull from today's tasks</button>
      </div>

      {showNewWheel && (
        <div className="orbit-new-wheel-row">
          <input className="orbit-input" placeholder="Wheel name (e.g. Weekend plans)" value={newWheelName} onChange={(e) => setNewWheelName(e.target.value)} />
          <button className="orbit-btn-primary orbit-btn-tiny" onClick={addWheel}>Create</button>
        </div>
      )}

      <Wheel options={options} weights={weights} spinning={spinning} rotation={rotation} />

      {options.some((o) => matchTask(o) && waitOf(matchTask(o)) > 0) && (
        <p className="orbit-wheel-hint">Bigger slice = it's been waiting longer</p>
      )}

      <button className="orbit-spin-btn" onClick={spin} disabled={spinning || options.length === 0}>
        {spinning ? "Spinning…" : "Spin the wheel"}
      </button>

      {result && (
        <div className="orbit-result">
          <p className="orbit-result-label">You got:</p>
          <p className="orbit-result-value">{result}</p>
          {resultWait >= 2 && <p className="orbit-odds-note">this one's been waiting a while, so it had better odds</p>}
          {matchTask(result) && (
            <div className="orbit-result-actions">
              <button className="orbit-btn-primary orbit-btn-tiny" onClick={startResult}>Start it</button>
              <button className="orbit-btn-ghost orbit-btn-tiny" onClick={laterResult}>Maybe later</button>
            </div>
          )}
          <button className={matchTask(result) ? "orbit-btn-ghost orbit-btn-tiny" : "orbit-btn-primary orbit-btn-tiny"} onClick={addResultAsTask}>Add as a task</button>
        </div>
      )}

      <div className="orbit-options-editor">
        <p className="orbit-done-label">Options in "{activeWheel}"</p>
        {options.length === 0 && <p className="orbit-empty-sub">No options yet — add one below.</p>}
        <div className="orbit-option-list">
          {options.map((opt, i) => (
            <div key={i} className="orbit-option-row">
              <span className="orbit-dot" style={{ background: PALETTE[i % PALETTE.length].hex }} />
              <span className="orbit-option-text">{opt}</span>
              <button className="orbit-delete" onClick={() => removeOption(i)} aria-label="Remove option">
                <svg width="11" height="11" viewBox="0 0 13 13" fill="none">
                  <path d="M1 1L12 12M12 1L1 12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ))}
        </div>
        <div className="orbit-add-option-row">
          <input className="orbit-input" placeholder="Add an option…" value={newOption} onChange={(e) => setNewOption(e.target.value)} onKeyDown={(e) => e.key === "Enter" && addOption()} />
          <button className="orbit-btn-primary orbit-btn-tiny" onClick={addOption}>Add</button>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [tab, setTab] = useState("today");
  const [tasks, setTasks] = useState(() => {
    const saved = lsGet("orbit:tasks") || DEFAULT_TASKS;
    const maxId = saved.reduce((m, t) => Math.max(m, t.id || 0), 0);
    if (maxId >= idCounter) idCounter = maxId + 1;
    return saved;
  });
  const [wheels, setWheels] = useState(() => lsGet("orbit:wheels") || DEFAULT_WHEELS);
  const [activeWheel, setActiveWheel] = useState(() => lsGet("orbit:active-wheel") || "Chores");
  const [toast, setToast] = useState(null);
  const [notifPermission, setNotifPermission] = useState("default");
  const [clock, setClock] = useState(new Date());
  const [quote] = useState(() => pickDailyQuote());
  const tasksRef = useRef(tasks);
  tasksRef.current = tasks;

  useEffect(() => {
    try {
      if (typeof Notification !== "undefined") setNotifPermission(Notification.permission);
    } catch (e) {}
  }, []);

  useEffect(() => {
    const clockId = setInterval(() => setClock(new Date()), 1000 * 30);
    return () => clearInterval(clockId);
  }, []);

  useEffect(() => { lsSet("orbit:tasks", tasks); }, [tasks]);
  useEffect(() => { lsSet("orbit:wheels", wheels); }, [wheels]);
  useEffect(() => { lsSet("orbit:active-wheel", activeWheel); }, [activeWheel]);

  const requestNotif = useCallback(() => {
    try {
      if (typeof Notification !== "undefined") {
        Notification.requestPermission().then((p) => setNotifPermission(p));
      }
    } catch (e) {}
  }, []);

  useEffect(() => {
    const check = () => {
      const hhmm = nowHHMM();
      const due = tasksRef.current.find((t) => t.time === hhmm && !t.done && !t.notified);
      if (due) {
        setTasks((ts) => ts.map((t) => (t.id === due.id ? { ...t, notified: true } : t)));
        setToast(due);
        try {
          if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            new Notification("Orbit", { body: `Time for: ${due.title}` });
          }
        } catch (e) {}
      }
    };
    const id = setInterval(check, 15000);
    return () => clearInterval(id);
  }, []);

  const snooze = (id) => {
    setTasks((ts) => ts.map((t) => {
      if (t.id !== id) return t;
      const [h, m] = t.time.split(":").map(Number);
      const d = new Date();
      d.setHours(h, m + 10);
      const newTime = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      return { ...t, time: newTime, notified: false };
    }));
    setToast(null);
  };
  const markDone = (id) => {
    setTasks((ts) => ts.map((t) => (t.id === id ? { ...t, done: true } : t)));
    setToast(null);
  };

  return (
    <div className="orbit-root">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Dancing+Script:wght@500;600;700&family=Quicksand:wght@400;500;600;700&family=IBM+Plex+Mono:wght@500&display=swap');
        * { box-sizing: border-box; }
        body { margin: 0; }
        .orbit-root {
          --bg-a: #FDEFF6; --bg-b: #F1EBFB; --bg-c: #EAF5F2;
          --ink: #4A4459; --ink-soft: #8C82A0;
          --card: #FFFDFB; --border: #F0E1EC;
          --accent: #C79FE0; --accent-deep: #A87DC9;
          font-family: 'Quicksand', sans-serif;
          background: linear-gradient(150deg, var(--bg-a) 0%, var(--bg-b) 55%, var(--bg-c) 100%);
          color: var(--ink);
          min-height: 100vh;
          padding: 28px 16px 60px;
          display: flex;
          justify-content: center;
        }
        .orbit-shell { width: 100%; max-width: 440px; }
        .orbit-header { margin-bottom: 14px; text-align: center; }
        .orbit-header h1 { font-family: 'Dancing Script', cursive; font-weight: 700; font-size: 46px; margin: 0; color: var(--accent-deep); }
        .orbit-header .orbit-tagline { font-size: 13px; color: var(--ink-soft); margin: 0 0 4px; }
        .orbit-header .orbit-clock { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--ink-soft); }
        .orbit-quote-banner { text-align: center; padding: 14px 18px; margin: 14px 0 18px; background: rgba(255,255,255,0.55); border: 1px solid var(--border); border-radius: 18px; }
        .orbit-quote-text { font-family: 'Dancing Script', cursive; font-weight: 600; font-size: 19px; color: var(--ink); margin: 0; line-height: 1.35; }
        .orbit-tabs { display: flex; gap: 24px; justify-content: center; border-bottom: 1px solid var(--border); margin-bottom: 20px; }
        .orbit-tab { background: none; border: none; font-family: 'Quicksand', sans-serif; font-size: 14.5px; font-weight: 700; color: var(--ink-soft); padding: 0 0 12px; cursor: pointer; position: relative; }
        .orbit-tab.active { color: var(--accent-deep); }
        .orbit-tab.active::after { content: ''; position: absolute; left: 0; right: 0; bottom: -1px; height: 3px; background: var(--accent); border-radius: 3px; }
        .orbit-panel { display: flex; flex-direction: column; gap: 16px; }
        .orbit-panel-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
        .orbit-panel-header h2 { font-family: 'Dancing Script', cursive; font-weight: 700; font-size: 28px; margin: 0; color: var(--accent-deep); }
        .orbit-sub { font-size: 13px; color: var(--ink-soft); margin: 2px 0 0; }
        .orbit-empty { padding: 30px 8px; text-align: center; }
        .orbit-empty p { margin: 4px 0; }
        .orbit-empty-sub { font-size: 13px; color: var(--ink-soft); }
        .orbit-task-list { display: flex; flex-direction: column; gap: 8px; }
        .orbit-task { display: flex; align-items: center; gap: 12px; background: var(--card); border: 1px solid var(--border); border-radius: 18px; padding: 12px 14px; box-shadow: 0 3px 10px rgba(199,159,224,0.08); }
        .orbit-task-done { opacity: 0.5; }
        .orbit-task-done .orbit-task-title { text-decoration: line-through; }
        .orbit-check { flex-shrink: 0; width: 22px; height: 22px; border-radius: 50%; border: 2px solid; display: flex; align-items: center; justify-content: center; cursor: pointer; background: transparent; }
        .orbit-task-body { flex: 1; min-width: 0; }
        .orbit-task-title { font-size: 14.5px; font-weight: 600; }
        .orbit-task-meta { display: flex; gap: 8px; align-items: center; margin-top: 4px; flex-wrap: wrap; }
        .orbit-time-chip { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: var(--ink-soft); }
        .orbit-duration { font-size: 11px; color: var(--ink-soft); }
        .orbit-cat { font-size: 11px; font-weight: 700; }
        .orbit-delete { background: none; border: none; cursor: pointer; color: var(--ink-soft); padding: 4px; flex-shrink: 0; }
        .orbit-delete:hover { color: var(--accent-deep); }
        .orbit-done-section { margin-top: 4px; }
        .orbit-done-label { font-size: 12px; font-weight: 700; color: var(--ink-soft); text-transform: uppercase; letter-spacing: 0.04em; margin: 0 0 8px; }
        .orbit-add-btn { border: 1.5px dashed var(--border); background: rgba(255,255,255,0.4); border-radius: 18px; padding: 13px; font-size: 14px; font-weight: 700; color: var(--accent-deep); cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; }
        .orbit-add-btn:hover { border-color: var(--accent); background: rgba(255,255,255,0.7); }
        .orbit-add-form { background: var(--card); border: 1px solid var(--border); border-radius: 18px; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
        .orbit-input { font-family: 'Quicksand', sans-serif; font-weight: 600; border: 1px solid var(--border); background: #fff; border-radius: 12px; padding: 9px 11px; font-size: 14px; color: var(--ink); width: 100%; }
        .orbit-input:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .orbit-input-sm { width: auto; }
        .orbit-add-row { display: flex; gap: 10px; }
        .orbit-field { display: flex; flex-direction: column; gap: 4px; font-size: 11px; color: var(--ink-soft); flex: 1; }
        .orbit-chip-row { display: flex; gap: 6px; flex-wrap: wrap; }
        .orbit-chip { display: flex; align-items: center; gap: 5px; border: 1px solid var(--border); background: #fff; border-radius: 999px; padding: 5px 10px; font-size: 12px; font-weight: 600; cursor: pointer; }
        .orbit-chip-active { border-color: var(--chip-color); background: color-mix(in srgb, var(--chip-color) 18%, white); }
        .orbit-dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
        .orbit-add-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 2px; }
        .orbit-btn-primary { background: var(--accent-deep); color: #FFFBF8; border: none; border-radius: 999px; padding: 9px 16px; font-size: 13.5px; font-weight: 700; cursor: pointer; }
        .orbit-btn-ghost { background: rgba(255,255,255,0.5); border: 1px solid var(--border); border-radius: 999px; padding: 8px 14px; font-size: 13px; font-weight: 700; color: var(--accent-deep); cursor: pointer; }
        .orbit-btn-tiny { padding: 6px 12px; font-size: 12px; }
        .orbit-wheel-select-row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
        .orbit-new-wheel-row { display: flex; gap: 8px; }
        .orbit-wheel-wrap { display: flex; justify-content: center; position: relative; padding: 10px 0; }
        .orbit-wheel-pointer { position: absolute; top: 4px; left: 50%; transform: translateX(-50%); width: 0; height: 0; border-left: 9px solid transparent; border-right: 9px solid transparent; border-top: 16px solid var(--accent-deep); z-index: 2; }
        .orbit-wheel-svg { display: block; filter: drop-shadow(0 8px 18px rgba(168,125,201,0.18)); }
        .orbit-spin-btn { background: linear-gradient(120deg, var(--accent-deep), var(--accent)); color: #FFFBF8; border: none; border-radius: 999px; padding: 13px; font-size: 15px; font-weight: 700; cursor: pointer; }
        .orbit-spin-btn:disabled { opacity: 0.6; cursor: default; }
        .orbit-result { text-align: center; background: var(--card); border: 1px solid var(--border); border-radius: 18px; padding: 14px; }
        .orbit-result-label { font-size: 12px; color: var(--ink-soft); margin: 0; }
        .orbit-result-value { font-family: 'Dancing Script', cursive; font-weight: 700; font-size: 24px; margin: 2px 0 10px; color: var(--accent-deep); }
        .orbit-options-editor { border-top: 1px solid var(--border); padding-top: 14px; }
        .orbit-option-list { display: flex; flex-direction: column; gap: 6px; margin: 8px 0 10px; }
        .orbit-option-row { display: flex; align-items: center; gap: 8px; background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 7px 10px; }
        .orbit-option-text { flex: 1; font-size: 13.5px; font-weight: 600; }
        .orbit-add-option-row { display: flex; gap: 8px; }
        .orbit-toast { position: fixed; top: 18px; left: 50%; transform: translateX(-50%); width: calc(100% - 32px); max-width: 420px; background: var(--accent-deep); color: #FFFBF8; border-radius: 18px; padding: 12px 12px 12px 14px; display: flex; align-items: center; gap: 10px; box-shadow: 0 10px 30px rgba(168,125,201,0.35); z-index: 50; }
        .orbit-toast-dot { width: 8px; height: 8px; border-radius: 50%; background: #EFC873; flex-shrink: 0; }
        .orbit-toast-body { flex: 1; min-width: 0; }
        .orbit-toast-title { font-size: 13.5px; font-weight: 700; }
        .orbit-toast-sub { font-family: 'IBM Plex Mono', monospace; font-size: 11px; opacity: 0.8; }
        .orbit-toast-actions { display: flex; gap: 6px; align-items: center; flex-shrink: 0; }
        .orbit-toast-actions button { background: rgba(255,255,255,0.2); border: none; color: #FFFBF8; border-radius: 999px; padding: 6px 10px; font-size: 11.5px; font-weight: 700; cursor: pointer; }
        .orbit-toast-primary { background: #EFC873 !important; color: #4A4459 !important; }
        .orbit-toast-x { background: none !important; padding: 4px !important; font-size: 16px !important; }
        .orbit-wdots { display: flex; align-items: center; gap: 3px; flex-shrink: 0; }
        .orbit-wdot { display: inline-block; border-radius: 50%; background: var(--accent-deep); opacity: 0.85; }
        .orbit-carry { background: none; border: none; cursor: pointer; color: var(--ink-soft); padding: 4px; flex-shrink: 0; display: flex; align-items: center; }
        .orbit-carry:hover { color: var(--accent-deep); }
        .orbit-wheel-hint { text-align: center; font-size: 12px; color: var(--ink-soft); margin: -4px 0 0; }
        .orbit-odds-note { font-size: 12px; color: var(--ink-soft); margin: -4px 0 10px; }
        .orbit-result-actions { display: flex; gap: 8px; justify-content: center; margin-bottom: 8px; }
        @media (prefers-reduced-motion: reduce) { .orbit-wheel-svg { transition: none !important; } }
      `}</style>

      <div className="orbit-shell">
        <div className="orbit-header">
          <h1>Orbit</h1>
          <p className="orbit-tagline">Plan your day. Spin your down-time.</p>
          <p className="orbit-clock">{clock.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" })} · {clock.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}</p>
        </div>

        {quote && (
          <div className="orbit-quote-banner">
            <p className="orbit-quote-text">"{quote}"</p>
          </div>
        )}

        <div className="orbit-tabs">
          <button className={"orbit-tab" + (tab === "today" ? " active" : "")} onClick={() => setTab("today")}>Today</button>
          <button className={"orbit-tab" + (tab === "spin" ? " active" : "")} onClick={() => setTab("spin")}>Spin</button>
        </div>

        {tab === "today" ? (
          <TodayView tasks={tasks} setTasks={setTasks} notifPermission={notifPermission} requestNotif={requestNotif} />
        ) : (
          <SpinView tasks={tasks} setTasks={setTasks} wheels={wheels} setWheels={setWheels} activeWheel={activeWheel} setActiveWheel={setActiveWheel} />
        )}
      </div>

      <Toast toast={toast} onDone={markDone} onSnooze={snooze} onDismiss={() => setToast(null)} />
    </div>
  );
}
