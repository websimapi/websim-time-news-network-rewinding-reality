import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";
import tz from "dayjs/plugin/timezone";
import relative from "dayjs/plugin/relativeTime";
dayjs.extend(utc); dayjs.extend(tz); dayjs.extend(relative);

const ui = {
  airdate: document.getElementById("airdate"),
  img: document.getElementById("segment-image"),
  ticker: document.getElementById("ticker"),
  headline: document.getElementById("headline"),
  go: document.getElementById("goBtn"),
  pause: document.getElementById("pauseBtn"),
  skip: document.getElementById("skipBtn"),
  speed: document.getElementById("speedRange"),
  speedOut: document.getElementById("speedOut"),
  yearRange: document.getElementById("yearRange"),
  yearOut: document.getElementById("yearOut"),
  voice: document.getElementById("voiceSelect"),
  volume: document.getElementById("volumeRange"),
  logList: document.getElementById("logList"),
  toggleCC: document.getElementById("toggleCCBtn"),
  dark: document.getElementById("darkBtn"),
  reset: document.getElementById("resetBtn"),
  livePill: document.getElementById("live-pill"),
  mobilePlay: document.getElementById("mobilePlayBtn"),
};
const captionsEl = document.createElement("div");
captionsEl.className = "caption";
captionsEl.hidden = true;
document.querySelector(".overlay").appendChild(captionsEl);

let conversationHistory = [];
let running = false;
let speed = 1;
let audio = new Audio();
audio.preload = "metadata";
audio.volume = parseFloat(ui.volume.value);
let currentYear = new Date().getFullYear();
const MIN_YEAR = parseInt(ui.yearRange.min, 10);
ui.yearRange.max = currentYear;
ui.yearRange.value = currentYear;
ui.yearOut.textContent = `${currentYear}`;
ui.airdate.textContent = dayjs().format("ddd, MMM D, YYYY • HH:mm");
ui.speedOut.textContent = `${speed.toFixed(2).replace(/\.00$/,"")}×`;

const state = {
  pointerYear: currentYear,
  targetYear: currentYear,
  accumulated: 0,
  epochBookmarks: [
    { y: 2020, tag: "pandemics, remote life, AI rise" },
    { y: 2007, tag: "smartphones, social feeds" },
    { y: 2001, tag: "early web 2, compact discs" },
    { y: 1991, tag: "dial-up, cold war sunset" },
    { y: 1980, tag: "analog TV, cassettes" },
    { y: 1969, tag: "moon landing, color TV" },
    { y: 1945, tag: "WWII ends, radio era" },
    { y: 1914, tag: "wireless, early flight" },
    { y: 1860, tag: "telegraph, steam age" },
    { y: 1440, tag: "printing press" },
    { y: 0, tag: "classical antiquity" },
    { y: -3000, tag: "early civilizations" },
    { y: -10000, tag: "late ice age" },
  ],
  events: [],
};

function setThemeToggle() {
  const dark = document.documentElement.classList.toggle("dark-mode");
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
}
ui.dark.addEventListener("click", setThemeToggle);

ui.toggleCC.addEventListener("click", () => {
  captionsEl.hidden = !captionsEl.hidden;
});

ui.volume.addEventListener("input", () => {
  audio.volume = parseFloat(ui.volume.value);
});

ui.speed.addEventListener("input", () => {
  speed = parseFloat(ui.speed.value);
  ui.speedOut.textContent = `${speed.toFixed(2).replace(/\.00$/,"")}×`;
});

ui.yearRange.addEventListener("input", () => {
  state.targetYear = parseInt(ui.yearRange.value, 10);
  ui.yearOut.textContent = `${state.targetYear}`;
});

function setRunning(next){
  running = next;
  ui.livePill.textContent = running ? "REWIND" : "PAUSED";
  if (ui.mobilePlay) ui.mobilePlay.textContent = running ? "Pause" : "Play";
  if (running) loopTick();
}

ui.go.addEventListener("click", () => { setRunning(true); });
ui.pause.addEventListener("click", () => { setRunning(false); });
ui.reset.addEventListener("click", () => {
  setRunning(false);
  state.pointerYear = currentYear;
  state.targetYear = currentYear;
  ui.yearRange.value = currentYear;
  ui.yearOut.textContent = `${currentYear}`;
  ui.headline.textContent = "Press Go Live to begin the rewind.";
  ui.ticker.textContent = "—";
  ui.img.removeAttribute("src");
  captionsEl.hidden = true;
  state.events = [];
  conversationHistory = [];
  ui.logList.innerHTML = "";
});
ui.skip.addEventListener("click", async () => {
  await createAndPlaySegment(true);
});
if (ui.mobilePlay) ui.mobilePlay.addEventListener("click", () => setRunning(!running));

function randPick(arr){ return arr[Math.floor(Math.random()*arr.length)]}
function clamp(v, a, b){ return Math.max(a, Math.min(b, v))}
function yrStepForSpeed(spd){
  if (state.pointerYear > 1900) return 1 * spd;
  if (state.pointerYear > 1500) return 5 * spd;
  if (state.pointerYear > 0) return 10 * spd;
  if (state.pointerYear > -3000) return 25 * spd;
  return 100 * spd;
}

async function loopTick() {
  if (!running) return;
  // Progress pointer year toward target
  const step = yrStepForSpeed(speed);
  const dir = state.pointerYear > state.targetYear ? -1 : (state.pointerYear < state.targetYear ? 1 : 0);
  if (dir !== 0) {
    state.pointerYear = Math.round(state.pointerYear + dir * step);
    state.pointerYear = clamp(state.pointerYear, MIN_YEAR, currentYear);
    ui.yearRange.value = state.pointerYear;
    ui.yearOut.textContent = `${state.pointerYear}`;
  }

  // When moving backwards, trigger segments on crossing bookmarks or randomly
  if (dir < 0) {
    const crossed = state.epochBookmarks.find(b => state.pointerYear <= b.y && !state.events.includes(b.y));
    const randomTrigger = Math.random() < 0.08;
    if (crossed || randomTrigger) {
      if (crossed) state.events.push(crossed.y);
      await createAndPlaySegment(false);
    }
  }
  setTimeout(loopTick, 600);
}

function buildSystemPrompt(){
  return `You are the anchor of a surreal yet credible "Time News Network" (TNN).
As viewers watch, reality itself is rewinding: present-day artifacts vanish, technologies regress, borders reshape, and languages shift to earlier forms. You must sound like a live news anchor: calm, specific, with sharp imagery and verifiable-feeling details, but it's all a poetic reconstruction.

Respond ONLY with JSON matching this schema:
{
  "year": number, // the broadcast's destination year
  "headline": string, // uppercased concise headline
  "bulletin": string, // 3-6 sentences vivid audio script for the anchor
  "chyron": string, // short lower-third ticker text
  "sound_mood": "calm" | "urgent" | "solemn" | "marvel",
  "visual_prompt": string // image prompt for a photoreal or archival-looking visual
}

Style guidance:
- Treat changes as "reversions" (e.g., skyscrapers unbuilding, fiber lines unspooling).
- Avoid future predictions; only describe regression toward the given year.
- Ground with concrete sensory details (streets, tools, media, clothing).
- Keep language elegant, not sensationalist.`;
}

function buildUserPrompt(pointerYear, events, targetYear){
  const context = [
    `Current pointer year: ${pointerYear}`,
    `Viewer target year: ${targetYear}`,
    `Crossed bookmarks: ${events.slice(-6).join(", ") || "none"}`,
  ].join("\n");
  return `${context}

Create the next live segment as we pass this moment in the rewind.
Prefer unique angles. Avoid repeating earlier segments.`;
}

async function createAndPlaySegment(forceSkip){
  try {
    const sys = buildSystemPrompt();
    const user = buildUserPrompt(state.pointerYear, state.events, state.targetYear);
    const messages = [
      { role: "system", content: sys },
      { role: "user", content: [{ type: "text", text: user }] },
    ];
    conversationHistory.push({ role: "user", content: user });
    const completion = await websim.chat.completions.create({
      messages,
      json: true,
    });
    const result = JSON.parse(completion.content);
    // Cache history (last 10 messages behavior)
    conversationHistory.push(completion);
    conversationHistory = conversationHistory.slice(-10);

    const year = Number.isFinite(result.year) ? result.year : state.pointerYear;
    const headline = (result.headline || "HISTORICAL REVERSAL IN PROGRESS").toUpperCase();
    const chyron = result.chyron || "Reality rewinds on-air.";
    const bulletin = result.bulletin || "We witness a measured unraveling of the present into the past.";
    const visualPrompt = result.visual_prompt || defaultVisualPromptForYear(year);

    await updateVisual(visualPrompt, year);
    await narrateAndDisplay({ headline, chyron, bulletin, year, forceSkip });

    addLogEntry({ year, headline, chyron });
  } catch (err) {
    console.error(err);
    ui.headline.textContent = "Signal interference — attempting to recover…";
    ui.ticker.textContent = "Decoder resync…";
  }
}

function defaultVisualPromptForYear(y){
  if (y > 2000) return "A realistic newsroom overlay on a city slowly losing modern billboards, cables recoiling, phones fading, dusk lighting, shallow depth of field, cinematic";
  if (y > 1950) return "Archival-looking black and white city street with automobiles unspooling into simpler models, film grain, soft vignette";
  if (y > 1900) return "Sepia-toned town square where electric lines fade and gas lamps reappear, early photography aesthetic";
  if (y > 1500) return "Painterly market scene losing printed posters, hand-copied signs reappearing, overcast, oil painting realism";
  return "Wide landscape with settlements thinning into tents and stone tools reappearing, muted tones, natural light, photorealistic";
}

async function updateVisual(prompt, year){
  ui.ticker.textContent = `TNN • YEAR: ${year} • REWIND IN EFFECT`;
  // generate image
  try {
    const result = await websim.imageGen({
      prompt: `${prompt}. Keep it grounded and plausible. No text overlays.`,
      aspect_ratio: "16:9",
      seed: Math.floor(Math.random()*100000),
    });
    if (result?.url) {
      ui.img.classList.remove("vis-glitch");
      ui.img.src = result.url;
      void ui.img.offsetWidth; // reflow
      ui.img.classList.add("vis-glitch");
    }
  } catch(e) {
    console.warn("Image generation failed", e);
  }
}

async function narrateAndDisplay({ headline, chyron, bulletin, year, forceSkip }){
  ui.headline.textContent = headline;
  ui.ticker.textContent = chyron;
  captionsEl.textContent = bulletin;
  const voice = ui.voice.value;
  let ttsUrl = "";
  try {
    const res = await websim.textToSpeech({
      text: `[Time News Network — Year ${year}] ${bulletin}`,
      voice,
    });
    ttsUrl = res.url;
  } catch(e) {
    console.warn("TTS failed, falling back to captions only", e);
  }
  if (ttsUrl) {
    await playAudio(ttsUrl, forceSkip);
  }
}

function playAudio(url, forceSkip){
  return new Promise((resolve) => {
    if (!forceSkip && !audio.paused) {
      // queue: when current ends, we will resolve then play new
      audio.onended = () => {
        audio = new Audio(url);
        audio.volume = parseFloat(ui.volume.value);
        audio.onended = () => resolve();
        audio.onerror = () => resolve();
        audio.play().catch(() => resolve());
      };
      audio.pause();
      audio.dispatchEvent(new Event("ended"));
      return;
    }
    audio.src = url;
    audio.volume = parseFloat(ui.volume.value);
    audio.onended = () => resolve();
    audio.onerror = () => resolve();
    audio.play().catch(() => resolve());
  });
}

function addLogEntry({ year, headline, chyron }){
  const li = document.createElement("li");
  li.innerHTML = `<strong>${year}:</strong> ${headline}<br><span style="color:var(--muted)">${chyron}</span>`;
  ui.logList.prepend(li);
}

// Kick off airdate updater
setInterval(() => {
  ui.airdate.textContent = dayjs().format("ddd, MMM D, YYYY • HH:mm");
}, 30_000);

// Accessibility keyboard
document.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    setRunning(!running);
    if (e.key === "ArrowLeft") {
      ui.yearRange.value = +ui.yearRange.value - 1;
      ui.yearRange.dispatchEvent(new Event("input"));
    } else if (e.key === "ArrowRight") {
      ui.yearRange.value = +ui.yearRange.value + 1;
      ui.yearRange.dispatchEvent(new Event("input"));
    }
  }
});

const viewportEl = document.querySelector(".viewport");
let tSX=0,tSY=0,tST=0;
if (viewportEl) {
  viewportEl.addEventListener("touchstart",(e)=>{const t=e.touches[0];tSX=t.clientX;tSY=t.clientY;tST=Date.now();},{passive:true});
  viewportEl.addEventListener("touchend",(e)=>{
    const dt=Date.now()-tST; const t=e.changedTouches[0];
    const dx=(t.clientX - tSX), dy=Math.abs(t.clientY - tSY);
    if (Math.abs(dx)>50 && dy<40){ ui.yearRange.value = +ui.yearRange.value + (dx>0? 5 : -5); ui.yearRange.dispatchEvent(new Event("input")); }
    else if (Math.abs(dx)<10 && dy<10 && dt<250){ captionsEl.hidden = !captionsEl.hidden; }
  },{passive:true});
}