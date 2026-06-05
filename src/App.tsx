import { FormEvent, useMemo, useState } from 'react';

type FoodEntry = {
  id: string;
  date: string;
  name: string;
  calories: number;
  note: string;
  createdAt: string;
  updatedAt: string;
};

type TrackerState = {
  entries: FoodEntry[];
  dailyGoal: number;
};

type EntryDraft = {
  name: string;
  calories: string;
  note: string;
};

const STORAGE_KEY = 'calorie-tracker:v1';
const DEFAULT_DAILY_GOAL = 2000;

const emptyDraft: EntryDraft = {
  name: '',
  calories: '',
  note: '',
};

function todayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function readStoredState(): TrackerState {
  const fallback: TrackerState = {
    entries: [],
    dailyGoal: DEFAULT_DAILY_GOAL,
  };

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);

    if (!raw) {
      return fallback;
    }

    const parsed = JSON.parse(raw) as Partial<TrackerState>;
    const entries = Array.isArray(parsed.entries)
      ? parsed.entries.filter(isFoodEntry)
      : [];
    const dailyGoal =
      typeof parsed.dailyGoal === 'number' && parsed.dailyGoal > 0
        ? Math.round(parsed.dailyGoal)
        : DEFAULT_DAILY_GOAL;

    return { entries, dailyGoal };
  } catch {
    return fallback;
  }
}

function isFoodEntry(value: unknown): value is FoodEntry {
  if (!value || typeof value !== 'object') {
    return false;
  }

  const candidate = value as FoodEntry;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.date === 'string' &&
    typeof candidate.name === 'string' &&
    typeof candidate.calories === 'number' &&
    Number.isFinite(candidate.calories) &&
    candidate.calories > 0 &&
    typeof candidate.note === 'string' &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}

function persistState(nextState: TrackerState) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
}

function createId() {
  if ('randomUUID' in crypto) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

function parseCalories(value: string) {
  const calories = Number(value);
  return Number.isFinite(calories) && calories > 0 ? Math.round(calories) : null;
}

function sortNewestFirst(entries: FoodEntry[]) {
  return [...entries].sort(
    (first, second) =>
      new Date(second.createdAt).getTime() - new Date(first.createdAt).getTime(),
  );
}

export default function App() {
  const [trackerState, setTrackerState] = useState(readStoredState);
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [draft, setDraft] = useState<EntryDraft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [goalDraft, setGoalDraft] = useState(String(trackerState.dailyGoal));
  const [error, setError] = useState('');

  const selectedEntries = useMemo(
    () =>
      sortNewestFirst(
        trackerState.entries.filter((entry) => entry.date === selectedDate),
      ),
    [selectedDate, trackerState.entries],
  );

  const totalCalories = useMemo(
    () => selectedEntries.reduce((total, entry) => total + entry.calories, 0),
    [selectedEntries],
  );

  const caloriesRemaining = trackerState.dailyGoal - totalCalories;
  const progressPercent = Math.min(
    Math.round((totalCalories / trackerState.dailyGoal) * 100),
    100,
  );

  function saveState(nextState: TrackerState) {
    setTrackerState(nextState);
    persistState(nextState);
  }

  function resetForm() {
    setDraft(emptyDraft);
    setEditingId(null);
    setError('');
  }

  function handleEntrySubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const name = draft.name.trim();
    const calories = parseCalories(draft.calories);
    const note = draft.note.trim();

    if (!name) {
      setError('Add a food name before saving.');
      return;
    }

    if (!calories) {
      setError('Calories must be a positive number.');
      return;
    }

    const now = new Date().toISOString();

    if (editingId) {
      const nextEntries = trackerState.entries.map((entry) =>
        entry.id === editingId
          ? {
              ...entry,
              date: selectedDate,
              name,
              calories,
              note,
              updatedAt: now,
            }
          : entry,
      );

      saveState({ ...trackerState, entries: nextEntries });
      resetForm();
      return;
    }

    const nextEntry: FoodEntry = {
      id: createId(),
      date: selectedDate,
      name,
      calories,
      note,
      createdAt: now,
      updatedAt: now,
    };

    saveState({
      ...trackerState,
      entries: [...trackerState.entries, nextEntry],
    });
    resetForm();
  }

  function startEditing(entry: FoodEntry) {
    setSelectedDate(entry.date);
    setEditingId(entry.id);
    setDraft({
      name: entry.name,
      calories: String(entry.calories),
      note: entry.note,
    });
    setError('');
  }

  function deleteEntry(entryId: string) {
    const nextEntries = trackerState.entries.filter((entry) => entry.id !== entryId);
    saveState({ ...trackerState, entries: nextEntries });

    if (editingId === entryId) {
      resetForm();
    }
  }

  function handleGoalSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const nextGoal = parseCalories(goalDraft);

    if (!nextGoal) {
      setGoalDraft(String(trackerState.dailyGoal));
      return;
    }

    saveState({ ...trackerState, dailyGoal: nextGoal });
    setGoalDraft(String(nextGoal));
  }

  return (
    <main className="app-shell">
      <section className="tracker-panel" aria-labelledby="page-title">
        <div className="title-row">
          <div>
            <p className="eyebrow">Local calorie log</p>
            <h1 id="page-title">Daily tracker</h1>
          </div>

          <label className="date-control">
            <span>Date</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(event) => {
                setSelectedDate(event.target.value);
                resetForm();
              }}
            />
          </label>
        </div>

        <section className="summary-grid" aria-label="Daily calorie summary">
          <article className="summary-card primary">
            <span>Total</span>
            <strong>{totalCalories.toLocaleString()}</strong>
            <small>kcal logged</small>
          </article>
          <article className="summary-card">
            <span>Goal</span>
            <strong>{trackerState.dailyGoal.toLocaleString()}</strong>
            <small>kcal per day</small>
          </article>
          <article className={caloriesRemaining >= 0 ? 'summary-card' : 'summary-card over'}>
            <span>{caloriesRemaining >= 0 ? 'Remaining' : 'Over goal'}</span>
            <strong>{Math.abs(caloriesRemaining).toLocaleString()}</strong>
            <small>kcal</small>
          </article>
        </section>

        <div className="progress-track" aria-label={`${progressPercent}% of daily goal`}>
          <div style={{ width: `${progressPercent}%` }} />
        </div>

        <div className="work-grid">
          <section className="form-panel" aria-labelledby="entry-form-title">
            <div className="section-heading">
              <h2 id="entry-form-title">{editingId ? 'Edit entry' : 'Add food'}</h2>
              {editingId ? (
                <button className="ghost-button" type="button" onClick={resetForm}>
                  Cancel
                </button>
              ) : null}
            </div>

            <form className="entry-form" onSubmit={handleEntrySubmit}>
              <label>
                <span>Food</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, name: event.target.value }))
                  }
                  placeholder="Oats, dosa, sandwich..."
                />
              </label>

              <label>
                <span>Calories</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={draft.calories}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, calories: event.target.value }))
                  }
                  placeholder="350"
                />
              </label>

              <label>
                <span>Quantity / note</span>
                <input
                  type="text"
                  value={draft.note}
                  onChange={(event) =>
                    setDraft((current) => ({ ...current, note: event.target.value }))
                  }
                  placeholder="1 bowl, homemade, evening snack"
                />
              </label>

              {error ? <p className="form-error">{error}</p> : null}

              <button className="primary-button" type="submit">
                {editingId ? 'Save changes' : 'Add entry'}
              </button>
            </form>

            <form className="goal-form" onSubmit={handleGoalSubmit}>
              <label>
                <span>Daily goal</span>
                <input
                  type="number"
                  min="1"
                  step="1"
                  inputMode="numeric"
                  value={goalDraft}
                  onChange={(event) => setGoalDraft(event.target.value)}
                />
              </label>
              <button className="secondary-button" type="submit">
                Set goal
              </button>
            </form>
          </section>

          <section className="entries-panel" aria-labelledby="entries-title">
            <div className="section-heading">
              <h2 id="entries-title">Entries</h2>
              <span>{selectedEntries.length} item{selectedEntries.length === 1 ? '' : 's'}</span>
            </div>

            {selectedEntries.length > 0 ? (
              <ul className="entry-list">
                {selectedEntries.map((entry) => (
                  <li className="entry-item" key={entry.id}>
                    <div>
                      <h3>{entry.name}</h3>
                      {entry.note ? <p>{entry.note}</p> : null}
                    </div>
                    <div className="entry-actions">
                      <strong>{entry.calories.toLocaleString()} kcal</strong>
                      <button type="button" onClick={() => startEditing(entry)}>
                        Edit
                      </button>
                      <button type="button" onClick={() => deleteEntry(entry.id)}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="empty-state">
                <h3>No entries yet</h3>
                <p>Add the first food for this date.</p>
              </div>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}
