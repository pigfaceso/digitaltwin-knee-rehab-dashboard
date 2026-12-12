const $ = selector => document.querySelector(selector);
const angleValue = $('#angleValue');
const phaseValue = $('#phaseValue');
const repValue = $('#repValue');
const repTarget = $('#repTarget');
const repProgress = $('#repProgress');
const angleProgress = $('#angleProgress');
const targetValue = $('#targetValue');
const targetLabel = $('#targetLabel');
const rangeBadge = $('#rangeBadge');
const thighValue = $('#thighValue');
const shankValue = $('#shankValue');
const thigh = $('#thigh');
const shank = $('#shank');
const knee = $('#knee');
const ankle = $('#ankle');
const hip = $('#hip');
const torso = $('#torso');
const head = $('#head');
const foot = $('#foot');
const kneeRef = $('#kneeRef');
const kneeLabel = $('#kneeLabel');
const arcLabel = $('#arcLabel');
const angleArc = $('#angleArc');
const poseLabel = $('#poseLabel');
const poseProps = $('#poseProps');
const chart = $('#angleChart');
const ctx = chart.getContext('2d');
const startButton = $('#startButton');
const resetButton = $('#resetButton');
const manualAngle = $('#manualAngle');
const targetAngle = $('#targetAngle');
const manualOutput = $('#manualOutput');
const targetOutput = $('#targetOutput');
const autoToggle = $('#autoToggle');
const telemetryJson = $('#telemetryJson');
const sequenceValue = $('#sequenceValue');
const startThreshold = $('#startThreshold');
const movementThreshold = $('#movementThreshold');
const programmeProgress = $('#programmeProgress');
const storageStatus = $('#storageStatus');
const clearButton = $('#clearButton');
const stageBadge = $('#stageBadge');
const stageToast = $('#stageToast');
const checkButton = $('#checkButton');
const analysisResult = $('#analysisResult');
const statusDot = $('#statusDot');
const connectionText = $('#connectionText');
const compareChart = $('#compareChart');
const compareCtx = compareChart.getContext('2d');
const compareCaption = $('#compareCaption');
const patientRows = $('#patientRows');
const patientStage = $('#patientStage');
const eventList = $('#eventList');
const stageCriteria = $('#stageCriteria');

const exercises = {
  heelSlide: {
    name: 'Heel Slide', category: 'Basic knee ROM', direction: 'flexion',
    startAngle: 5, minAngle: 5, maxAngle: 105, target: 90,
    readyThreshold: 20, duration: 5.8, goal: 5, thighBase: 7, thighAmplitude: 3
  },
  kneeExtension: {
    name: 'Knee Extension', category: 'Extension control', direction: 'extension',
    startAngle: 85, minAngle: 5, maxAngle: 85, target: 10,
    readyThreshold: 70, duration: 5.0, goal: 5, thighBase: 82, thighAmplitude: 2
  },
  sitToStand: {
    name: 'Sit-to-Stand', category: 'Functional movement', direction: 'extension',
    startAngle: 95, minAngle: 12, maxAngle: 95, target: 20,
    readyThreshold: 75, duration: 6.2, goal: 5, thighBase: 36, thighAmplitude: 24
  },
  squat: {
    name: 'Squat', category: 'Weight-bearing movement', direction: 'flexion',
    startAngle: 10, minAngle: 10, maxAngle: 100, target: 85,
    readyThreshold: 25, duration: 6.6, goal: 5, thighBase: 12, thighAmplitude: 28
  }
};

// Criteria-based progression, as in post-surgery knee protocols: a stage is
// entered when the knee meets range-of-motion and movement-quality goals, not
// after a number of exercises. `criteria` must all hold to enter the stage.
const TREATMENT_STAGES = [
  { name: 'Protection & Mobility', exercises: ['heelSlide', 'kneeExtension'], criteria: [] },
  {
    name: 'Strengthening', exercises: ['sitToStand'],
    criteria: [
      { label: 'Heel Slide set complete', met: () => setComplete('heelSlide') },
      { label: 'Knee Extension set complete', met: () => setComplete('kneeExtension') },
      { label: 'Flexion ≥ 90°', now: () => bestText('heelSlide'), met: () => bestAtLeast('heelSlide', 90) },
      { label: 'Extension ≤ 10°', now: () => bestText('kneeExtension'), met: () => bestAtMost('kneeExtension', 10) },
      { label: 'No rep rated incorrect', met: () => notIncorrect('heelSlide') && notIncorrect('kneeExtension') }
    ]
  },
  {
    name: 'Return to Function', exercises: ['squat'],
    criteria: [
      { label: 'Sit-to-Stand set complete', met: () => setComplete('sitToStand') },
      { label: 'Flexion ≥ 100°', now: () => bestText('heelSlide'), met: () => bestAtLeast('heelSlide', 100) },
      { label: 'Sit-to-Stand not rated incorrect', met: () => notIncorrect('sitToStand') }
    ]
  }
];

const setComplete = key => exerciseState[key].status === 'complete';
const bestAtLeast = (key, limit) => exerciseState[key].bestAngle !== null && exerciseState[key].bestAngle >= limit;
const bestAtMost = (key, limit) => exerciseState[key].bestAngle !== null && exerciseState[key].bestAngle <= limit;
const bestText = key => exerciseState[key].bestAngle === null ? 'not measured' : `${exerciseState[key].bestAngle.toFixed(0)}°`;
// No check yet passes: the simulation alone cannot be scored by the server.
const notIncorrect = key => exerciseState[key].lastVerdict !== 'incorrect';
const exerciseStage = key => TREATMENT_STAGES.findIndex(stage => stage.exercises.includes(key));

const STAGE_KEY = 'knee-demo-stage';

function loadStageIndex() {
  try {
    const stored = Number(localStorage.getItem(STAGE_KEY));
    return Number.isInteger(stored) && stored >= 0 && stored < TREATMENT_STAGES.length ? stored : 0;
  } catch {
    return 0;
  }
}

function saveStageIndex(index) {
  try {
    localStorage.setItem(STAGE_KEY, String(index));
  } catch {
    // shortcut: storage unavailable/full (private mode); stage won't persist
  }
}

function renderStageBadge(index) {
  stageBadge.textContent = `Stage ${index + 1} · ${TREATMENT_STAGES[index].name}`;
  stageBadge.dataset.stage = index + 1;
}

const MAX_EVENTS = 30;
let stageToastTimer;

// Toast + entry in the patient notification list; `system` also raises a
// browser notification for events a therapist must not miss.
function notify(message, { warn = false, system = false } = {}) {
  stageToast.textContent = message;
  stageToast.classList.toggle('warn', warn);
  stageToast.hidden = false;
  clearTimeout(stageToastTimer);
  stageToastTimer = setTimeout(() => { stageToast.hidden = true; }, 4000);

  const entry = document.createElement('li');
  entry.className = warn ? 'warn' : '';
  const time = document.createElement('time');
  time.textContent = new Date().toLocaleTimeString();
  entry.append(time, message);
  eventList.prepend(entry);
  while (eventList.children.length > MAX_EVENTS) eventList.lastChild.remove();

  if (system && 'Notification' in window && Notification.permission === 'granted') {
    new Notification('Knee rehab', { body: message });
  }
}

function notifyStageChange(index) {
  notify(`Advanced to Stage ${index + 1} · ${TREATMENT_STAGES[index].name}`, { system: true });
}

function requestNotificationPermission() {
  if ('Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission();
  }
}

// Stages are entered in order: stage 3 also needs every stage 2 criterion.
function derivedStageIndex() {
  let index = 0;
  while (index + 1 < TREATMENT_STAGES.length && TREATMENT_STAGES[index + 1].criteria.every(c => c.met())) index += 1;
  return index;
}

function warnIfAboveStage(key) {
  const needed = exerciseStage(key);
  if (needed > state.stageIndex) {
    notify(`${exercises[key].name} is a Stage ${needed + 1} exercise; the patient is in Stage ${state.stageIndex + 1}. Check with the therapist first.`, { warn: true });
  }
}

const exerciseState = Object.fromEntries(Object.keys(exercises).map(key => [key, {
  repetitions: 0,
  reachedTarget: false,
  bestAngle: null,
  lastCheck: null,
  lastVerdict: null,
  status: key === 'heelSlide' ? 'ready' : 'idle'
}]));

const state = {
  selected: 'heelSlide',
  running: false,
  angle: exercises.heelSlide.startAngle,
  startTime: performance.now(),
  sequence: 0,
  history: Array(120).fill(exercises.heelSlide.startAngle),
  lastSample: 0,
  lastPersist: 0,
  thighAngle: 0,
  stageIndex: loadStageIndex()
};

function currentExercise() { return exercises[state.selected]; }
function currentExerciseState() { return exerciseState[state.selected]; }

const wave = cycle => (1 - Math.cos(cycle * Math.PI * 2)) / 2;
const sweep = (exercise, movement) => exercise.direction === 'flexion'
  ? exercise.minAngle + (exercise.maxAngle - exercise.minAngle) * movement
  : exercise.maxAngle - (exercise.maxAngle - exercise.minAngle) * movement;
const appendHistory = value => { state.history.push(value); state.history.shift(); };

function statusText(status) {
  return {
    idle: 'Not started', ready: 'Ready', progress: 'In progress',
    target: 'Target reached', paused: 'Paused', complete: 'Complete'
  }[status];
}

function updateExerciseCards() {
  document.querySelectorAll('.exercise-card').forEach(card => {
    card.classList.toggle('active', card.dataset.exercise === state.selected);
  });
  Object.entries(exerciseState).forEach(([key, item]) => {
    const badge = document.querySelector(`[data-status="${key}"]`);
    badge.textContent = item.status === 'complete'
      ? `Complete · ${item.repetitions}/${exercises[key].goal}`
      : `${statusText(item.status)} · ${item.repetitions}/${exercises[key].goal}`;
    badge.className = `exercise-state ${item.status === 'paused' ? 'progress' : item.status}`;
  });
  const completed = Object.values(exerciseState).filter(item => item.status === 'complete').length;
  programmeProgress.textContent = `${completed} / 4 complete`;

  const derived = derivedStageIndex();
  if (derived > state.stageIndex) {
    state.stageIndex = derived;
    saveStageIndex(derived);
    notifyStageChange(derived);
  }
  renderStageBadge(state.stageIndex);
  renderPatientStatus();
}

// Best = deepest flexion or fullest extension reached so far.
function trackBestAngle(item, exercise, angle) {
  const better = exercise.direction === 'flexion' ? angle > item.bestAngle : angle < item.bestAngle;
  if (item.bestAngle === null || better) item.bestAngle = angle;
}

function renderPatientStatus() {
  patientStage.textContent = `Stage ${state.stageIndex + 1} · ${TREATMENT_STAGES[state.stageIndex].name}`;
  patientRows.innerHTML = Object.entries(exerciseState).map(([key, item]) => `
    <tr>
      <td>${exercises[key].name}</td>
      <td><span class="exercise-state ${item.status === 'paused' ? 'progress' : item.status}">${statusText(item.status)}</span></td>
      <td>${item.repetitions} / ${exercises[key].goal}</td>
      <td>${item.bestAngle === null ? '—' : `${item.bestAngle.toFixed(0)}°`}</td>
      <td>${item.lastCheck ?? '—'}</td>
    </tr>`).join('');

  const next = TREATMENT_STAGES[state.stageIndex + 1];
  stageCriteria.innerHTML = next
    ? `<p class="label">To reach Stage ${state.stageIndex + 2} · ${next.name}</p><ul>${next.criteria.map(c => `
        <li class="${c.met() ? 'met' : ''}">${c.met() ? '✓' : '○'} ${c.label}${c.now ? ` <span>· now ${c.now()}</span>` : ''}</li>`).join('')}</ul>`
    : '<p class="label">Final stage reached · continue the Squat programme</p>';
}

function selectExercise(key) {
  if (state.running) {
    const previous = currentExerciseState();
    if (previous.status !== 'complete') previous.status = 'paused';
  }
  state.running = false;
  state.selected = key;
  const exercise = currentExercise();
  const item = currentExerciseState();
  if (item.status === 'idle' || item.status === 'paused') item.status = 'ready';
  item.reachedTarget = false;
  state.angle = exercise.startAngle;
  state.thighAngle = exercise.thighBase;
  state.startTime = performance.now();
  state.history.fill(exercise.startAngle);
  startButton.textContent = 'Start';
  renderPoseProps();

  targetAngle.min = exercise.direction === 'flexion' ? 45 : 0;
  targetAngle.max = exercise.direction === 'flexion' ? 120 : 45;
  targetAngle.value = exercise.target;
  targetOutput.textContent = `${exercise.target}°`;
  targetLabel.textContent = exercise.direction === 'flexion' ? 'Target flexion' : 'Target extension';
  startThreshold.textContent = exercise.direction === 'flexion'
    ? `Extension / start: < ${exercise.readyThreshold}°`
    : `Flexed / start: > ${exercise.readyThreshold}°`;
  movementThreshold.textContent = exercise.direction === 'flexion'
    ? `Flexion target: ≥ ${exercise.target}°`
    : `Extension target: ≤ ${exercise.target}°`;
  updateExerciseCards();
  updateDisplay();
  drawChart();
  renderStorageStatus();
}

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  const rect = chart.getBoundingClientRect();
  chart.width = Math.max(600, Math.floor(rect.width * ratio));
  chart.height = Math.max(260, Math.floor(rect.height * ratio));
  drawChart();
}

function drawChart() {
  const exercise = currentExercise();
  const width = chart.width;
  const height = chart.height;
  const pad = { left: 52, right: 18, top: 18, bottom: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const y = value => pad.top + plotH - (value / 120) * plotH;

  ctx.clearRect(0, 0, width, height);
  ctx.font = `${Math.max(11, width / 80)}px system-ui`;
  ctx.fillStyle = '#52697b';
  ctx.strokeStyle = 'rgba(20, 60, 90, .14)';
  ctx.lineWidth = 1;
  [0, 20, 40, 60, 80, 100, 120].forEach(value => {
    ctx.beginPath();
    ctx.moveTo(pad.left, y(value));
    ctx.lineTo(width - pad.right, y(value));
    ctx.stroke();
    ctx.fillText(`${value}°`, 8, y(value) + 4);
  });

  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(154, 91, 0, .55)';
  [exercise.readyThreshold, exercise.target].forEach(value => {
    ctx.beginPath();
    ctx.moveTo(pad.left, y(value));
    ctx.lineTo(width - pad.right, y(value));
    ctx.stroke();
  });
  ctx.setLineDash([]);

  const gradient = ctx.createLinearGradient(pad.left, 0, width - pad.right, 0);
  gradient.addColorStop(0, '#0b8578');
  gradient.addColorStop(1, '#1d64c2');
  ctx.strokeStyle = gradient;
  ctx.lineWidth = Math.max(2, width / 350);
  ctx.beginPath();
  state.history.forEach((value, index) => {
    const x = pad.left + (index / (state.history.length - 1)) * plotW;
    index === 0 ? ctx.moveTo(x, y(value)) : ctx.lineTo(x, y(value));
  });
  ctx.stroke();
  ctx.fillStyle = '#52697b';
  ctx.textAlign = 'center';
  ctx.fillText(`${exercise.name} · last 12 seconds`, pad.left + plotW / 2, height - 8);
  ctx.textAlign = 'left';

  // Ideal one-rep reference pattern (dashed) for visual comparison.
  ctx.setLineDash([8, 8]);
  ctx.strokeStyle = 'rgba(154, 91, 0, .45)';
  ctx.lineWidth = Math.max(1.5, width / 500);
  ctx.beginPath();
  state.history.forEach((_, index) => {
    const ref = sweep(exercise, wave((index % 60) / 60));
    const x = pad.left + (index / (state.history.length - 1)) * plotW;
    index === 0 ? ctx.moveTo(x, y(ref)) : ctx.lineTo(x, y(ref));
  });
  ctx.stroke();
  ctx.setLineDash([]);
}

// ---- 2D twin: each exercise has its own body position, driven only by the
// knee angle, so the motion reads the same live or simulated. SVG angles:
// 0deg = right, 90deg = down, -90deg = up; the person faces right.
const SEG = 110;
const TORSO = 80;
const FLOOR_Y = 409;
const rad = deg => deg * Math.PI / 180;
const step = (p, deg, len) => ({ x: p.x + Math.cos(rad(deg)) * len, y: p.y + Math.sin(rad(deg)) * len });
const dirDeg = (from, to) => Math.atan2(to.y - from.y, to.x - from.x) * 180 / Math.PI;

// Foot planted at a fixed ankle; shin and trunk lean forward as the knee bends.
function standingPose(knee, shinLean, trunkLean) {
  const ankle = { x: 170, y: 395 };
  const shinDeg = -90 + shinLean * knee;
  const kneePoint = step(ankle, shinDeg, SEG);
  return { hip: step(kneePoint, shinDeg - knee, SEG), knee: kneePoint, ankle, torsoDeg: -90 + trunkLean * knee };
}

function chair(seat, floorY) {
  const x = seat.x - 60;
  return `<rect class="prop" x="${x}" y="${seat.y}" width="85" height="10" rx="3"/>
    <rect class="prop" x="${x}" y="${seat.y - 95}" width="10" height="95" rx="3"/>
    <rect class="prop" x="${x + 4}" y="${seat.y + 10}" width="7" height="${floorY - seat.y - 10}"/>
    <rect class="prop" x="${x + 72}" y="${seat.y + 10}" width="7" height="${floorY - seat.y - 10}"/>`;
}
const floor = y => `<line class="floor" x1="0" y1="${y}" x2="360" y2="${y}"/>`;

const POSES = {
  heelSlide: {
    label: 'Lying on back · slide the heel toward the hip',
    // Thigh and shin are equal, so the heel stays on the mat.
    pose: knee => {
      const hipPoint = { x: 122, y: 330 };
      const kneePoint = step(hipPoint, -knee / 2, SEG);
      return { hip: hipPoint, knee: kneePoint, ankle: step(kneePoint, knee / 2, SEG), torsoDeg: 180 };
    },
    props: () => '<rect class="prop" x="0" y="345" width="360" height="16" rx="5"/>'
  },
  kneeExtension: {
    label: 'Sitting · straighten the knee',
    pose: knee => {
      const hipPoint = { x: 80, y: 190 };
      const kneePoint = step(hipPoint, 0, SEG);
      return { hip: hipPoint, knee: kneePoint, ankle: step(kneePoint, knee, SEG), torsoDeg: -95 };
    },
    props: () => chair({ x: 85, y: 206 }, 330) + floor(330)
  },
  sitToStand: {
    label: 'Chair · stand up, then sit back down',
    pose: knee => standingPose(knee, 0.2, 0.4),
    props: () => {
      const seated = standingPose(95, 0.2, 0.4).hip;
      return chair({ x: seated.x, y: seated.y + 16 }, FLOOR_Y) + floor(FLOOR_Y);
    }
  },
  squat: {
    label: 'Standing · bend both knees, hips back',
    pose: knee => standingPose(knee, 0.4, 0.45),
    props: () => floor(FLOOR_Y)
  }
};

function renderPoseProps() {
  poseLabel.textContent = POSES[state.selected].label;
  poseProps.innerHTML = POSES[state.selected].props();
}

const setLine = (el, a, b) => {
  el.setAttribute('x1', a.x.toFixed(1)); el.setAttribute('y1', a.y.toFixed(1));
  el.setAttribute('x2', b.x.toFixed(1)); el.setAttribute('y2', b.y.toFixed(1));
};
const setCircle = (el, p) => { el.setAttribute('cx', p.x.toFixed(1)); el.setAttribute('cy', p.y.toFixed(1)); };
const setText = (el, p) => { el.setAttribute('x', p.x.toFixed(1)); el.setAttribute('y', p.y.toFixed(1)); };

function updateLeg() {
  // Clamp sensor noise so the figure never folds into an impossible pose.
  const angle = Math.max(-5, Math.min(140, state.angle));
  const pose = POSES[state.selected].pose(angle);
  const thighDeg = dirDeg(pose.hip, pose.knee);
  const shinDeg = dirDeg(pose.knee, pose.ankle);

  setLine(torso, pose.hip, step(pose.hip, pose.torsoDeg, TORSO));
  setCircle(head, step(pose.hip, pose.torsoDeg, TORSO + 20));
  setLine(thigh, pose.hip, pose.knee);
  setLine(shank, pose.knee, pose.ankle);
  setLine(foot, pose.ankle, step(pose.ankle, shinDeg - 90, 30));
  setCircle(hip, pose.hip);
  setCircle(knee, pose.knee);
  setCircle(ankle, pose.ankle);

  // Dashed line = straight leg; the arc between it and the shin is the flexion.
  const delta = ((shinDeg - thighDeg + 540) % 360) - 180;
  const from = step(pose.knee, thighDeg, 34);
  const to = step(pose.knee, shinDeg, 34);
  setLine(kneeRef, pose.knee, step(pose.knee, thighDeg, 48));
  angleArc.setAttribute('d', `M${from.x.toFixed(1)} ${from.y.toFixed(1)} A34 34 0 0 ${delta > 0 ? 1 : 0} ${to.x.toFixed(1)} ${to.y.toFixed(1)}`);
  setText(arcLabel, step(pose.knee, thighDeg + delta / 2, 58));
  arcLabel.textContent = `${state.angle.toFixed(0)}°`;
  setText(kneeLabel, step(pose.knee, thighDeg + delta / 2 + 180, 36));
}

function targetReached(angle, exercise) {
  return exercise.direction === 'flexion' ? angle >= exercise.target : angle <= exercise.target;
}

function returnedToReady(angle, exercise) {
  return exercise.direction === 'flexion'
    ? angle <= exercise.readyThreshold
    : angle >= exercise.readyThreshold;
}

function processAngle(angle) {
  const exercise = currentExercise();
  const item = currentExerciseState();
  trackBestAngle(item, exercise, angle);
  if (targetReached(angle, exercise)) {
    item.reachedTarget = true;
    if (item.status !== 'complete') item.status = 'target';
  }
  if (item.reachedTarget && returnedToReady(angle, exercise)) {
    item.repetitions += 1;
    item.reachedTarget = false;
    item.status = item.repetitions >= exercise.goal ? 'complete' : 'progress';
    if (item.status === 'complete') {
      state.running = false;
      startButton.textContent = 'Start';
      notify(`${exercise.name} complete · ${item.repetitions}/${exercise.goal} reps`, { system: true });
    }
  }
  updateExerciseCards();
}

function progressPercent(angle, exercise) {
  if (exercise.direction === 'flexion') {
    return Math.max(0, Math.min(100, (angle - exercise.minAngle) / (exercise.target - exercise.minAngle) * 100));
  }
  return Math.max(0, Math.min(100, (exercise.startAngle - angle) / (exercise.startAngle - exercise.target) * 100));
}

function buildPayload() {
  const item = currentExerciseState();
  const shankAngle = state.thighAngle + state.angle;
  return {
    timestamp_ms: Date.now(),
    sequence: state.sequence,
    exercise_key: state.selected,
    exercise_status: statusText(item.status),
    calibrated: true,
    thigh_angle: Number(state.thighAngle.toFixed(1)),
    shank_angle: Number(shankAngle.toFixed(1)),
    knee_angle: Number(state.angle.toFixed(1)),
    repetitions: item.repetitions
  };
}

const STORAGE_KEY = 'knee-demo-samples';
const MAX_SAMPLES = 1000;

function loadSamples() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveSamples(samples) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(samples));
  } catch {
    // shortcut: storage unavailable/full (private mode); drop the write
  }
}

function renderStorageStatus() {
  const samples = loadSamples();
  const last = samples[samples.length - 1];
  const mine = samples.filter(sample => sample.exercise_key === state.selected);
  storageStatus.innerHTML = `
    <div class="storage-grid">
      <div class="storage-item"><span>Total samples</span><strong>${samples.length}</strong></div>
      <div class="storage-item"><span>${currentExercise().name}</span><strong>${mine.length}</strong></div>
      <div class="storage-item"><span>Last angle</span><strong>${last ? `${last.knee_angle.toFixed(1)}°` : '—'}</strong></div>
      <div class="storage-item"><span>Stored repetitions</span><strong>${last ? last.repetitions : 0}</strong></div>
    </div>
    <p class="storage-meta">Browser storage · ${last ? last.stored_at : 'No samples stored'}</p>`;
}

function persistSample() {
  const samples = loadSamples();
  samples.push({ ...buildPayload(), stored_at: new Date().toISOString() });
  saveSamples(samples.slice(-MAX_SAMPLES));
  renderStorageStatus();
}

function updateDisplay() {
  const exercise = currentExercise();
  const item = currentExerciseState();
  const angle = state.angle;
  const shankAngle = state.thighAngle + angle;
  angleValue.textContent = angle.toFixed(0);
  manualAngle.value = angle.toFixed(0);
  manualOutput.textContent = `${angle.toFixed(0)}°`;
  repValue.textContent = item.repetitions;
  repTarget.textContent = ` / ${exercise.goal}`;
  repProgress.style.width = `${Math.min(100, item.repetitions / exercise.goal * 100)}%`;
  angleProgress.style.width = `${progressPercent(angle, exercise)}%`;
  targetValue.textContent = exercise.target;
  thighValue.textContent = `${state.thighAngle.toFixed(1)}°`;
  shankValue.textContent = `${shankAngle.toFixed(1)}°`;
  updateLeg();

  const atTarget = targetReached(angle, exercise);
  const atReady = returnedToReady(angle, exercise);
  if (item.status === 'complete') {
    phaseValue.textContent = `${exercise.name} complete`;
    rangeBadge.textContent = 'Exercise complete';
  } else if (atTarget) {
    phaseValue.textContent = exercise.direction === 'flexion' ? 'Flexion target reached' : 'Extension target reached';
    rangeBadge.textContent = 'Target reached';
  } else if (atReady) {
    phaseValue.textContent = exercise.direction === 'flexion' ? 'Ready / extended' : 'Ready / flexed';
    rangeBadge.textContent = 'Start position';
  } else {
    phaseValue.textContent = exercise.direction === 'flexion' ? 'Flexing knee' : 'Extending knee';
    rangeBadge.textContent = 'Active movement';
  }

  const payload = buildPayload();
  telemetryJson.textContent = JSON.stringify(payload, null, 2);
  sequenceValue.textContent = `seq ${state.sequence}`;
}

function tick(now) {
  const exercise = currentExercise();
  if (state.running && autoToggle.checked && !live.connected) {
    const elapsed = (now - state.startTime) / 1000;
    const movement = wave((elapsed % exercise.duration) / exercise.duration);
    state.angle = sweep(exercise, movement);
    state.thighAngle = exercise.thighBase + exercise.thighAmplitude * movement;
  }

  if (state.running && now - state.lastSample > 100) {
    processAngle(state.angle);
    appendHistory(state.angle);
    state.sequence += 1;
    state.lastSample = now;
    drawChart();
  }
  if (state.running && !live.connected && now - state.lastPersist > 500) {
    persistSample();
    state.lastPersist = now;
  }
  updateDisplay();
  requestAnimationFrame(tick);
}

document.querySelectorAll('.exercise-card').forEach(card => {
  card.addEventListener('click', () => {
    if (live.connected && card.dataset.exercise !== state.selected) {
      notify('The device sets the exercise: change EXERCISE_KEY in hardware/config.h');
      return;
    }
    warnIfAboveStage(card.dataset.exercise);
    selectExercise(card.dataset.exercise);
  });
});

// Show each exercise's stage on its card, from TREATMENT_STAGES.
document.querySelectorAll('.exercise-card small').forEach(small => {
  const key = small.closest('.exercise-card').dataset.exercise;
  small.textContent += ` · Stage ${exerciseStage(key) + 1}`;
});

startButton.addEventListener('click', () => {
  requestNotificationPermission();
  const item = currentExerciseState();
  if (item.status === 'complete') {
    item.repetitions = 0;
    item.reachedTarget = false;
  }
  state.running = !state.running;
  state.startTime = performance.now();
  item.status = state.running ? 'progress' : 'paused';
  startButton.textContent = state.running ? 'Pause' : 'Start';
  updateExerciseCards();
});

resetButton.addEventListener('click', () => {
  const exercise = currentExercise();
  const item = currentExerciseState();
  state.running = false;
  state.angle = exercise.startAngle;
  state.thighAngle = exercise.thighBase;
  item.repetitions = 0;
  item.reachedTarget = false;
  item.status = 'ready';
  state.sequence = 0;
  state.history.fill(exercise.startAngle);
  startButton.textContent = 'Start';
  updateExerciseCards();
  drawChart();
});

clearButton.addEventListener('click', () => {
  if (!window.confirm('Clear stored samples and reset the patient to Stage 1?')) return;
  saveSamples([]);
  state.stageIndex = 0;
  saveStageIndex(0);
  renderStageBadge(0);
  renderStorageStatus();
  renderPatientStatus();
});

manualAngle.addEventListener('input', event => {
  autoToggle.checked = false;
  state.angle = Number(event.target.value);
  const item = currentExerciseState();
  if (item.status === 'ready' || item.status === 'paused') item.status = 'progress';
  processAngle(state.angle);
  appendHistory(state.angle);
  state.sequence += 1;
  persistSample();
  updateDisplay();
  drawChart();
});

targetAngle.addEventListener('input', event => {
  const exercise = currentExercise();
  exercise.target = Number(event.target.value);
  targetOutput.textContent = `${exercise.target}°`;
  movementThreshold.textContent = exercise.direction === 'flexion'
    ? `Flexion target: ≥ ${exercise.target}°`
    : `Extension target: ≤ ${exercise.target}°`;
  updateDisplay();
  drawChart();
});

autoToggle.addEventListener('change', () => {
  state.startTime = performance.now();
});

const VERDICT_LABELS = { correct: 'Correct', 'partially correct': 'Partially correct', incorrect: 'Incorrect' };

async function checkExercise() {
  const key = state.selected;
  const exercise = exercises[key];
  analysisResult.textContent = 'Checking…';
  analysisResult.className = 'analysis-result';
  try {
    const response = await fetch(`/api/analysis?exercise=${encodeURIComponent(key)}`);
    const data = await response.json();
    if (!response.ok) {
      analysisResult.textContent = data.detail || 'Analysis failed';
      return;
    }
    const label = VERDICT_LABELS[data.verdict];
    const percent = Math.round(data.similarity * 100);
    analysisResult.textContent = `${label} · similarity ${percent}% (${data.samples_used} samples)`;
    analysisResult.className = `analysis-result ${data.verdict.replace(' ', '-')}`;
    exerciseState[key].lastCheck = `${label} ${percent}%`;
    exerciseState[key].lastVerdict = data.verdict;
    renderPatientStatus();
    drawCompare(data, exercise);
    if (data.verdict === 'incorrect') {
      notify(`${exercise.name} rep ${data.repetition}: incorrect movement (${percent}%)`, { warn: true, system: true });
    }
  } catch {
    analysisResult.textContent = 'Analysis unavailable';
  }
}

checkButton.addEventListener('click', checkExercise);

// Measured knee angle of the last repetition (solid) over the ideal curve
// scaled to the same range (dashed).
function drawCompare(data, exercise) {
  const ratio = window.devicePixelRatio || 1;
  const rect = compareChart.getBoundingClientRect();
  compareChart.width = Math.max(600, Math.floor(rect.width * ratio));
  compareChart.height = Math.max(260, Math.floor(rect.height * ratio));
  const width = compareChart.width;
  const height = compareChart.height;
  const pad = { left: 52, right: 18, top: 18, bottom: 34 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const values = [...data.angles, ...data.reference];
  const low = Math.floor(Math.min(...values) / 10) * 10 - 10;
  const high = Math.ceil(Math.max(...values) / 10) * 10 + 10;
  const x = index => pad.left + (index / (data.angles.length - 1)) * plotW;
  const y = value => pad.top + plotH - ((value - low) / (high - low)) * plotH;

  compareCtx.clearRect(0, 0, width, height);
  compareCtx.font = `${Math.max(11, width / 80)}px system-ui`;
  compareCtx.fillStyle = '#52697b';
  compareCtx.strokeStyle = 'rgba(20, 60, 90, .14)';
  compareCtx.lineWidth = 1;
  const step = (high - low) > 80 ? 20 : 10;
  for (let value = low; value <= high; value += step) {
    compareCtx.beginPath();
    compareCtx.moveTo(pad.left, y(value));
    compareCtx.lineTo(width - pad.right, y(value));
    compareCtx.stroke();
    compareCtx.fillText(`${value}°`, 8, y(value) + 4);
  }

  const line = (points, color, dash) => {
    compareCtx.setLineDash(dash);
    compareCtx.strokeStyle = color;
    compareCtx.lineWidth = Math.max(2, width / 350);
    compareCtx.beginPath();
    points.forEach((value, index) => index === 0 ? compareCtx.moveTo(x(index), y(value)) : compareCtx.lineTo(x(index), y(value)));
    compareCtx.stroke();
    compareCtx.setLineDash([]);
  };
  line(data.reference, 'rgba(154, 91, 0, .7)', [8, 8]);
  line(data.angles, '#0b8578', []);

  compareCtx.textAlign = 'center';
  compareCtx.fillText(`${exercise.name} · repetition ${data.repetition} · ${data.samples_used} samples`, pad.left + plotW / 2, height - 8);
  compareCtx.textAlign = 'left';
  compareCaption.textContent = `Similarity to the ideal movement: ${Math.round(data.similarity * 100)}% · ${VERDICT_LABELS[data.verdict]}`;
  compareCaption.className = `analysis-result ${data.verdict.replace(' ', '-')}`;
}

// ---- Live device: poll the samples the thigh KidBright stores via MQTT ----
const POLL_MS = 500;
const LIVE_TIMEOUT_MS = 3000;
const live = { connected: false, lastId: null, lastSeen: 0 };

function applyLiveSample(row) {
  if (!Object.hasOwn(exercises, row.exercise_key)) return;
  if (row.exercise_key !== state.selected) {
    warnIfAboveStage(row.exercise_key);
    selectExercise(row.exercise_key);
  }
  const exercise = currentExercise();
  const item = currentExerciseState();
  const previousReps = item.repetitions;

  state.angle = row.knee_angle;
  state.thighAngle = row.thigh_angle;
  state.sequence = row.sequence;
  appendHistory(row.knee_angle);
  trackBestAngle(item, exercise, row.knee_angle);

  if (row.repetitions < previousReps) notify('Device re-zeroed: repetition count restarted');
  item.repetitions = row.repetitions;
  if (targetReached(row.knee_angle, exercise)) item.reachedTarget = true;
  if (row.repetitions > previousReps) {
    item.reachedTarget = false;
    notify(`${exercise.name}: rep ${row.repetitions} of ${exercise.goal} done`);
    checkExercise();
  }

  const wasComplete = item.status === 'complete';
  item.status = item.repetitions >= exercise.goal ? 'complete'
    : item.reachedTarget ? 'target' : 'progress';
  if (item.status === 'complete' && !wasComplete) {
    notify(`${exercise.name} complete · ${item.repetitions}/${exercise.goal} reps`, { system: true });
  }
}

function setConnected(connected) {
  if (connected === live.connected) return;
  live.connected = connected;
  statusDot.classList.toggle('offline', !connected);
  connectionText.textContent = connected ? 'Device live · KidBright sensors' : 'Simulation · no device';
  startButton.disabled = connected;
  manualAngle.disabled = connected;
  if (connected) {
    state.running = false;
    startButton.textContent = 'Start';
    requestNotificationPermission();
    notify('Device connected: showing live sensor data');
  } else {
    notify('Device disconnected: no data for 3 seconds', { warn: true, system: true });
  }
}

async function pollDevice() {
  try {
    const response = await fetch('/api/samples?limit=50');
    if (response.ok) {
      const rows = await response.json();  // newest first
      if (live.lastId === null) {
        // First poll: older rows are history, not a live device.
        live.lastId = rows.length ? rows[0].id : 0;
      } else {
        const fresh = rows.filter(row => row.id > live.lastId).reverse();
        if (fresh.length) {
          live.lastId = fresh[fresh.length - 1].id;
          live.lastSeen = performance.now();
          setConnected(true);
          fresh.forEach(applyLiveSample);
          updateExerciseCards();
          drawChart();
        }
      }
    }
  } catch {
    // No API (static GitLab Page) or server down: keep the simulation.
  }
  if (live.connected && performance.now() - live.lastSeen > LIVE_TIMEOUT_MS) setConnected(false);
  setTimeout(pollDevice, POLL_MS);
}

window.addEventListener('resize', resizeCanvas);

function configurePresentationSnapshot() {
  const parameters = new URLSearchParams(window.location.search);
  const requestedExercise = parameters.get('exercise');
  const exerciseKey = Object.hasOwn(exercises, requestedExercise) ? requestedExercise : 'heelSlide';
  selectExercise(exerciseKey);

  if (parameters.get('snapshot') !== 'target') return;

  const exercise = currentExercise();
  const item = currentExerciseState();
  state.angle = exercise.direction === 'flexion' ? exercise.maxAngle : exercise.minAngle;
  state.thighAngle = exercise.thighBase + exercise.thighAmplitude;
  state.sequence = 24;
  item.reachedTarget = true;
  item.status = 'target';
  state.history = Array.from({ length: 120 }, (_, index) => sweep(exercise, wave((index % 60) / 60)));
  updateExerciseCards();
  updateDisplay();
  drawChart();

  // Optional query flag for storing this reproducible snapshot through HTMX.
  if (parameters.get('store') === '1') window.setTimeout(persistSample, 300);
}

configurePresentationSnapshot();
renderStageBadge(state.stageIndex);
renderPatientStatus();
resizeCanvas();
requestAnimationFrame(tick);
pollDevice();
