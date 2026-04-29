/* ============================================================
   VIRTUAL BOUTIQUE EMPIRE – SCRIPT.JS
   Complete Game Logic with All 10 Stages
   ============================================================ */

'use strict';

// ============================================================
// AUDIO ENGINE v2 — LOUD, RICH, MULTI-LAYER BGM
// ============================================================
const Audio = (() => {
  let ctx = null, muted = false;
  let bgTimers = [], bgOscillators = [], masterGain = null;
  let currentMode = null;

  function init() {
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      // Create master gain at HIGH volume
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.55; // LOUD master
      masterGain.connect(ctx.destination);
    } catch(e) { console.warn('AudioContext failed:', e); }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  // ── Low-level tone (SFX) ──────────────────────────────────
  function tone(freq, type = 'sine', dur = 0.15, vol = 0.4, delay = 0) {
    if (muted || !ctx || !masterGain) return;
    resume();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    const t = ctx.currentTime + delay;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(masterGain);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  // ── SFX ──────────────────────────────────────────────────
  function sfxClick()   { tone(900,  'sine',     0.07, 0.35); }
  function sfxError()   { tone(140,  'sawtooth', 0.30, 0.40); }
  function sfxSew()     { for(let i=0;i<6;i++) tone(200+i*35,'square',0.05,0.20,i*0.055); }
  function sfxDrop()    { tone(420,'sine',0.12,0.35,0); tone(310,'sine',0.12,0.28,0.09); }

  function sfxCash() {
    [1047,1319,1568,2093].forEach((f,i) => tone(f,'triangle',0.18,0.45,i*0.09));
  }
  function sfxSuccess() {
    [523,659,784,1047].forEach((f,i) => tone(f,'sine',0.18,0.45,i*0.10));
  }

  // ── BGM ENGINE ────────────────────────────────────────────
  // Creates a persistent oscillator that runs until stopBGM()
  function makeOsc(freq, type, vol, detune=0) {
    if (!ctx || !masterGain) return null;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    o.detune.value = detune;
    g.gain.value = vol;
    o.connect(g);
    g.connect(masterGain);
    o.start();
    bgOscillators.push({ osc: o, gain: g });
    return { osc: o, gain: g };
  }

  // Smoothly ramp a gain node
  function ramp(gainNode, from, to, dur=0.05) {
    gainNode.gain.cancelScheduledValues(ctx.currentTime);
    gainNode.gain.setValueAtTime(from, ctx.currentTime);
    gainNode.gain.linearRampToValueAtTime(to, ctx.currentTime + dur);
  }

  // Schedule a repeating melodic arpeggio pattern
  function scheduleArp(notes, interval, vol, type='triangle', offset=0) {
    let step = offset;
    function fire() {
      if (muted || !ctx || !masterGain) return;
      const freq = notes[step % notes.length];
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      const now = ctx.currentTime;
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, now + interval * 0.75);
      o.connect(g); g.connect(masterGain);
      o.start(now); o.stop(now + interval * 0.8);
      step++;
    }
    fire();
    const id = setInterval(fire, interval * 1000);
    bgTimers.push(id);
  }

  // Schedule a kick drum (thump)
  function scheduleKick(bpm) {
    const interval = 60 / bpm;
    function kick() {
      if (muted || !ctx || !masterGain) return;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(160, ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(40, ctx.currentTime + 0.12);
      g.gain.setValueAtTime(0.6, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.18);
      o.connect(g); g.connect(masterGain);
      o.start(); o.stop(ctx.currentTime + 0.2);
    }
    kick();
    const id = setInterval(kick, interval * 1000);
    bgTimers.push(id);
  }

  // Schedule a hi-hat
  function scheduleHihat(bpm, div=2) {
    const interval = (60 / bpm) / div;
    function hat() {
      if (muted || !ctx || !masterGain) return;
      const bufSize = ctx.sampleRate * 0.05;
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1);
      const src = ctx.createBufferSource();
      const g = ctx.createGain();
      const f = ctx.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 6000;
      src.buffer = buf;
      g.gain.setValueAtTime(0.18, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.05);
      src.connect(f); f.connect(g); g.connect(masterGain);
      src.start(); src.stop(ctx.currentTime + 0.06);
    }
    hat();
    const id = setInterval(hat, interval * 1000);
    bgTimers.push(id);
  }

  // ── MENU BGM: Warm elegant lounge ─────────────────────────
  function startMenuBGM() {
    const bpm = 76;
    // Bass drone on C
    makeOsc(65.4, 'sine', 0.28);       // C2 bass drone
    makeOsc(130.8, 'triangle', 0.18);  // C3 harmony

    // Chord pad: Cmaj (C E G)
    [261.6, 329.6, 392.0].forEach(f => makeOsc(f, 'sine', 0.14));
    // Detuned warm pad
    [261.6, 329.6, 392.0].forEach(f => makeOsc(f, 'triangle', 0.08, 8));

    // Melody arp — C major pentatonic
    scheduleArp([523, 659, 784, 880, 784, 659, 523, 440], 60/bpm, 0.22, 'triangle');
    // Counter-melody
    scheduleArp([392, 440, 523, 440, 392, 329], (60/bpm)*1.5, 0.14, 'sine', 2);

    // Soft kick every 2 beats
    const kickInt = (60/bpm)*2*1000;
    function softKick() {
      if(muted||!ctx||!masterGain) return;
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type='sine'; o.frequency.setValueAtTime(100,ctx.currentTime);
      o.frequency.exponentialRampToValueAtTime(35,ctx.currentTime+0.1);
      g.gain.setValueAtTime(0.35,ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.0001,ctx.currentTime+0.15);
      o.connect(g);g.connect(masterGain);o.start();o.stop(ctx.currentTime+0.18);
    }
    softKick();
    bgTimers.push(setInterval(softKick, kickInt));
  }

  // ── DESIGN BGM: Upbeat creative pop ───────────────────────
  function startDesignBGM() {
    const bpm = 105;
    // Bass: F
    makeOsc(87.3, 'sawtooth', 0.20);
    makeOsc(174.6, 'triangle', 0.14);

    // Chord pad: Fmaj (F A C)
    [349.2, 440.0, 523.3].forEach(f => makeOsc(f, 'sine', 0.13));

    // Bright melody arp — F major scale
    scheduleArp([698,784,880,1047,880,784,698,659,698], 60/bpm*0.5, 0.20, 'triangle');
    // Bass arp
    scheduleArp([174.6,220,261,220,174.6], 60/bpm, 0.22, 'sawtooth');

    scheduleKick(bpm);
    scheduleHihat(bpm, 2);
  }

  // ── RUNWAY BGM: High-energy fashion show banger ────────────
  function startRunwayBGM() {
    const bpm = 135;
    // Punchy bass — A minor
    makeOsc(55.0, 'sawtooth', 0.25);
    makeOsc(110.0,'square',   0.18);

    // Stab chords: Am (A C E)
    [220,261.6,329.6].forEach(f => makeOsc(f,'square',0.12));
    // Lead synth
    makeOsc(440, 'sawtooth', 0.16, 5);
    makeOsc(440, 'sawtooth', 0.10, -7);

    // Fast driving arp — A minor pentatonic
    scheduleArp([440,523,659,784,880,784,659,523], 60/bpm*0.5, 0.22, 'square');
    // Bass arp stabs
    scheduleArp([110,110,165,110,147,110], 60/bpm, 0.28, 'sawtooth');

    scheduleKick(bpm);
    scheduleHihat(bpm, 4);

    // Energetic 8th-note snare accent
    const snareInt = (60/bpm)*2*1000;
    function snare() {
      if(muted||!ctx||!masterGain) return;
      const bufSize = ctx.sampleRate*0.08;
      const buf = ctx.createBuffer(1,bufSize,ctx.sampleRate);
      const d = buf.getChannelData(0);
      for(let i=0;i<bufSize;i++) d[i]=(Math.random()*2-1)*Math.exp(-i/(bufSize*0.25));
      const src=ctx.createBufferSource();
      const g=ctx.createGain(),f=ctx.createBiquadFilter();
      f.type='bandpass'; f.frequency.value=1800; f.Q.value=0.8;
      src.buffer=buf; g.gain.value=0.45;
      src.connect(f); f.connect(g); g.connect(masterGain);
      src.start(); src.stop(ctx.currentTime+0.1);
    }
    snare();
    bgTimers.push(setInterval(snare, snareInt));
  }

  // ── Public: startBGM ──────────────────────────────────────
  function startBGM(mode = 'menu') {
    if (!ctx) return;
    if (currentMode === mode) return; // already playing this mode
    stopBGM();
    if (muted) return;
    currentMode = mode;
    resume();
    try {
      if (mode === 'menu')   startMenuBGM();
      if (mode === 'design') startDesignBGM();
      if (mode === 'runway') startRunwayBGM();
    } catch(e) { console.warn('BGM error:', e); }
  }

  function stopBGM() {
    currentMode = null;
    bgTimers.forEach(id => clearInterval(id));
    bgTimers = [];
    bgOscillators.forEach(({ osc, gain }) => {
      try { gain.gain.setValueAtTime(gain.gain.value, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.1);
            osc.stop(ctx.currentTime + 0.15); } catch(e){}
    });
    bgOscillators = [];
  }

  function toggleMute() {
    muted = !muted;
    if (muted) {
      stopBGM();
    } else {
      // Restart the last mode
      const mode = currentMode || 'menu';
      currentMode = null;
      startBGM(mode);
    }
    return muted;
  }

  return {
    init, sfxClick, sfxCash, sfxSuccess, sfxError, sfxSew, sfxDrop,
    startBGM, stopBGM, toggleMute,
    get muted() { return muted; }
  };
})();

// ============================================================
// GAME STATE
// ============================================================
const GS = {
  stage: 0,
  money: 50000,
  reputation: 0,
  brandName: '',
  targetAudience: '',
  pricingTier: '',
  trendReport: {},
  designs: [],
  currentDesign: { parts: [], color: '#d4a853' },
  manufacturer: '',
  fabricSource: '',
  productionQuality: 100,
  productionDelay: 0,
  storeTheme: 'luxury',
  storeLighting: 'warm',
  storeMusic: 'jazz',
  conversionRate: 55,
  prices: {},
  discounts: {},
  marketingSpend: 0,
  followers: 120,
  engagement: 4.2,
  marketingBonus: 1,
  customers: [],
  reviews: [],
  revenue: 0,
  expenses: 0,
  unitsSold: 0,
  inventory: {},
  competitors: [
    { name:'LuxeRival', share: 22, trend: 1 },
    { name:'StreetKings', share: 18, trend: -1 },
    { name:'EcoWear', share: 15, trend: 2 }
  ],
  economy: {
    silk: 1200, cotton: 400, polyester: 280, linen: 750,
    leather: 2100, denim: 560
  },
  randomEvents: [],
  finalScore: 0
};

// ============================================================
// STAGE METADATA
// ============================================================
const STAGES = [
  { id:1,  label:'Foundation',   icon:'🏛️' },
  { id:2,  label:'Research',     icon:'🔬' },
  { id:3,  label:'Design',       icon:'✂️'  },
  { id:4,  label:'Supply',       icon:'🚚' },
  { id:5,  label:'Store',        icon:'🏪' },
  { id:6,  label:'Pricing',      icon:'💲' },
  { id:7,  label:'Marketing',    icon:'📱' },
  { id:8,  label:'Customers',    icon:'👥' },
  { id:9,  label:'Finance',      icon:'📊' },
  { id:10, label:'Runway',       icon:'👗' }
];

const PARTS = {
  tops:    [{ icon:'👕', name:'Tee', cost:200 }, { icon:'👔', name:'Shirt', cost:350 }, { icon:'🧥', name:'Jacket', cost:800 }, { icon:'🦺', name:'Vest', cost:450 }, { icon:'🎽', name:'Crop', cost:250 }, { icon:'👚', name:'Hoodie', cost:600 }],
  bottoms: [{ icon:'👖', name:'Jeans', cost:500 }, { icon:'🩲', name:'Shorts', cost:300 }, { icon:'👗', name:'Dress', cost:700 }, { icon:'🩴', name:'Skirt', cost:380 }, { icon:'🧣', name:'Scarf', cost:200 }, { icon:'🩱', name:'Bodysuit', cost:480 }],
  acc:     [{ icon:'👜', name:'Bag', cost:900 }, { icon:'👡', name:'Heels', cost:750 }, { icon:'🕶️', name:'Shades', cost:400 }, { icon:'💍', name:'Ring', cost:300 }, { icon:'🧢', name:'Cap', cost:250 }, { icon:'⌚', name:'Watch', cost:1200 }]
};

const COLORS = ['#d4a853','#f06292','#9c6fe4','#4caf82','#60a5fa','#f97316','#1a1a1a','#f0ece8','#e11d48','#0891b2'];

const RANDOM_EVENTS = [
  { icon:'🌟', title:'Design Goes Viral!', desc:'One of your designs was featured on Instagram by a mega-influencer!', effect:'+₹15,000 & +20 Reputation', money:15000, rep:20, positive:true },
  { icon:'⚡', title:'Flash Sale Trend!', desc:'A social media trend is driving massive traffic to boutiques like yours.', effect:'+₹8,000 Revenue Bonus', money:8000, rep:5, positive:true },
  { icon:'🚚', title:'Shipment Delayed!', desc:'Your supplier ran into logistics issues. Production delayed by 3 days.', effect:'-₹5,000 Rush Costs', money:-5000, rep:-5, positive:false },
  { icon:'😡', title:'Bad Review Trends!', desc:'A dissatisfied customer went viral complaining about sizing.', effect:'-10 Reputation', money:0, rep:-10, positive:false },
  { icon:'💸', title:'Material Prices Drop!', desc:'Cotton & silk prices dropped 20% — great time to restock!', effect:'+₹6,000 Savings', money:6000, rep:0, positive:true },
  { icon:'🏆', title:'Award Nomination!', desc:'Your brand has been nominated for "Best New Boutique of the Year"!', effect:'+25 Reputation', money:0, rep:25, positive:true },
  { icon:'🔥', title:'Competitor Collapse!', desc:'StreetKings had a PR crisis — their customers are flocking to you!', effect:'+12 Reputation & +₹10,000', money:10000, rep:12, positive:true },
  { icon:'📦', title:'Defective Batch!', desc:'Quality control flagged 30% of your latest batch as defective.', effect:'-₹8,000 & -8 Reputation', money:-8000, rep:-8, positive:false }
];

const TREND_DATA = {
  colors: [
    { name:'Coral Blush', val:88, color:'#f06292' },
    { name:'Gold Rush',   val:75, color:'#d4a853' },
    { name:'Deep Violet', val:92, color:'#9c6fe4' },
    { name:'Forest Grn',  val:63, color:'#4caf82' },
    { name:'Steel Blue',  val:71, color:'#60a5fa' }
  ],
  styles: [
    { name:'Cottagecore', val:84 },
    { name:'Techwear',    val:77 },
    { name:'Y2K Revival', val:91 },
    { name:'Minimalist',  val:68 },
    { name:'Maximalist',  val:59 }
  ]
};

// ============================================================
// UTILITY FUNCTIONS
// ============================================================
function fmt(n) { return '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN'); }
function fmtNum(n) { return Math.round(n).toLocaleString('en-IN'); }
function rand(min,max) { return Math.floor(Math.random()*(max-min+1))+min; }
function clamp(v,min,max) { return Math.min(Math.max(v,min),max); }

function toast(msg, type='info', icon='✨') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.innerHTML = `<span>${icon}</span><span>${msg}</span>`;
  c.appendChild(t);
  setTimeout(() => { t.style.opacity='0'; t.style.transform='translateX(60px)'; t.style.transition='0.4s'; setTimeout(()=>t.remove(),400); }, 3000);
}

function updateHUD() {
  document.getElementById('hudMoney').textContent = fmt(GS.money);
  document.getElementById('hudRep').textContent = GS.reputation;
}

function buildStageIndicators() {
  const c = document.getElementById('stageIndicators');
  c.innerHTML = STAGES.map((s,i) => `
    <div class="stage-dot ${i < GS.stage ? 'done' : i === GS.stage ? 'active' : ''}"
         data-label="${s.icon} ${s.label}"
         title="${s.label}"></div>
  `).join('');
}

function goToStage(n) {
  GS.stage = n;
  buildStageIndicators();
  updateHUD();
  const container = document.getElementById('stageContainer');
  container.innerHTML = '';
  const el = renderStage(n);
  el.classList.add('stage-enter');
  container.appendChild(el);
  window.scrollTo({top:0, behavior:'smooth'});
  // BGM
  if(n === 1) Audio.startBGM('menu');
  else if(n === 3) Audio.startBGM('design');
  else if(n === 10) Audio.startBGM('runway');
  // Random events after stage 4
  if(n >= 5 && Math.random() < 0.35) setTimeout(triggerRandomEvent, 2000);
  // Economy ticker update
  updateEconomyTicker();
}

function renderStage(n) {
  switch(n) {
    case 1:  return renderStage1();
    case 2:  return renderStage2();
    case 3:  return renderStage3();
    case 4:  return renderStage4();
    case 5:  return renderStage5();
    case 6:  return renderStage6();
    case 7:  return renderStage7();
    case 8:  return renderStage8();
    case 9:  return renderStage9();
    case 10: return renderStage10();
    default: return renderStage1();
  }
}

// ============================================================
// STAGE 1 – BRAND FOUNDATION
// ============================================================
function renderStage1() {
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Brand <span>Foundation</span></div>
        <div class="stage-subtitle">Every empire begins with a name. Build yours.</div>
      </div>
      <div class="stage-badge">Stage 1 of 10</div>
    </div>
    <div style="display:grid;grid-template-columns:1fr 1fr;gap:24px;align-items:start">
      <div>
        <div class="brand-form">
          <div class="form-group">
            <label class="form-label">Brand Name</label>
            <input type="text" class="form-input" id="brandNameInput" placeholder="e.g. AURÈLE, Velvet Noir..." maxlength="30">
          </div>
          <div class="form-group">
            <label class="form-label">Target Audience</label>
            <div class="choice-grid">
              ${[{v:'Luxury',i:'💎',d:'High-end clientele'},{v:'Streetwear',i:'🔥',d:'Urban youth culture'},{v:'Sustainable',i:'🌿',d:'Eco-conscious buyers'},{v:'Gen Z',i:'⚡',d:'Trend-driven youth'}]
                .map(a=>`<div class="choice-card" onclick="selectAudience('${a.v}',this)">
                  <div class="choice-icon">${a.i}</div>
                  <div class="choice-label">${a.v}</div>
                  <div class="choice-desc">${a.d}</div>
                </div>`).join('')}
            </div>
          </div>
          <div class="form-group">
            <label class="form-label">Pricing Tier</label>
            <div class="choice-grid">
              ${[{v:'Budget',i:'🏷️',d:'₹500–₹2,000'},{v:'Premium',i:'✨',d:'₹2,000–₹8,000'},{v:'Luxury',i:'👑',d:'₹8,000+'}]
                .map(p=>`<div class="choice-card" onclick="selectPricing('${p.v}',this)">
                  <div class="choice-icon">${p.i}</div>
                  <div class="choice-label">${p.v}</div>
                  <div class="choice-desc">${p.d}</div>
                </div>`).join('')}
            </div>
          </div>
        </div>
      </div>
      <div>
        <div class="glass-card" style="padding:24px;margin-bottom:16px">
          <div class="section-label">Starting Capital</div>
          <div class="capital-display">
            <div>
              <div class="capital-amount" id="capitalAmt">₹50,000</div>
              <div class="capital-label">Seed Funding – Use it wisely!</div>
            </div>
            <span style="font-size:40px">💼</span>
          </div>
        </div>
        <div class="glass-card" style="padding:24px">
          <div class="section-label">Brand Preview</div>
          <div id="brandPreview" style="text-align:center;padding:24px 0">
            <div style="font-size:48px">👗</div>
            <div style="font-family:var(--font-display);font-size:24px;color:var(--accent);margin-top:12px" id="previewName">Your Brand</div>
            <div style="font-size:12px;color:var(--text3);margin-top:6px" id="previewSub">Choose audience & tier above</div>
          </div>
        </div>
        <div style="margin-top:20px;text-align:right">
          <button class="btn-primary" onclick="completeStage1()">Launch Brand →</button>
        </div>
      </div>
    </div>
  `;
  // Live preview update
  setTimeout(() => {
    const input = div.querySelector('#brandNameInput');
    input.addEventListener('input', e => {
      const pn = div.querySelector('#previewName');
      pn.textContent = e.target.value || 'Your Brand';
      GS.brandName = e.target.value;
    });
  }, 50);
  return div;
}

window.selectAudience = function(v, el) {
  Audio.sfxClick();
  document.querySelectorAll('.choice-card').forEach(c => { if([...c.parentElement.children].includes(el)) c.classList.remove('selected'); });
  // target just this grid
  el.parentElement.querySelectorAll('.choice-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  GS.targetAudience = v;
  updateBrandPreview();
};
window.selectPricing = function(v, el) {
  Audio.sfxClick();
  el.parentElement.querySelectorAll('.choice-card').forEach(c => c.classList.remove('selected'));
  el.classList.add('selected');
  GS.pricingTier = v;
  updateBrandPreview();
};
function updateBrandPreview() {
  const sub = document.getElementById('previewSub');
  if(sub && GS.targetAudience && GS.pricingTier) {
    sub.textContent = `${GS.pricingTier} ${GS.targetAudience} Fashion`;
  }
}

window.completeStage1 = function() {
  Audio.sfxClick();
  GS.brandName = document.getElementById('brandNameInput')?.value.trim() || 'Nouveau';
  if(!GS.brandName) { toast('Please enter a brand name!', 'warning', '⚠️'); return; }
  if(!GS.targetAudience) { toast('Select your target audience!', 'warning', '⚠️'); return; }
  if(!GS.pricingTier) { toast('Select a pricing tier!', 'warning', '⚠️'); return; }
  Audio.sfxSuccess();
  toast(`${GS.brandName} is born! 🎉`, 'success', '🏛️');
  setTimeout(() => goToStage(2), 600);
};

// ============================================================
// STAGE 2 – MARKET RESEARCH
// ============================================================
let trendPredicted = false;

function renderStage2() {
  trendPredicted = false;
  const correctAnswer = 'Y2K Revival';
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Market <span>Research Lab</span></div>
        <div class="stage-subtitle">Analyze trends and predict what's hot next season</div>
      </div>
      <div class="stage-badge">Stage 2 of 10</div>
    </div>
    <div class="research-grid">
      <div class="glass-card trend-card">
        <div class="trend-title">🎨 Color Trends</div>
        <div class="trend-bars" id="colorTrends"></div>
      </div>
      <div class="glass-card trend-card">
        <div class="trend-title">👗 Style Trends</div>
        <div class="trend-bars" id="styleTrends"></div>
      </div>
      <div class="glass-card predict-game">
        <div class="predict-title">🎯 Predict the Trend!</div>
        <div class="predict-sub">Which style will DOMINATE next season? Choose wisely — it affects your sales.</div>
        <div class="predict-options" id="predictOpts">
          ${['Y2K Revival','Minimalist','Cottagecore','Techwear'].map(o =>
            `<div class="predict-opt" onclick="predict('${o}','${correctAnswer}',this)">${o}</div>`
          ).join('')}
        </div>
        <div id="predictResult" style="margin-top:14px;font-size:14px;font-weight:700;min-height:20px"></div>
      </div>
      <div class="glass-card demand-widget">
        <div class="trend-title">📊 Customer Demand Indicators</div>
        <div class="demand-indicators">
          ${[
            {icon:'💎',label:'Luxury',val:'HIGH',color:'var(--accent)'},
            {icon:'🔥',label:'Streetwear',val:'VERY HIGH',color:'var(--pink)'},
            {icon:'🌿',label:'Sustainable',val:'RISING',color:'var(--green)'},
            {icon:'⚡',label:'Gen Z',val:'PEAK',color:'var(--purple)'}
          ].map(d=>`<div class="demand-ind">
            <div class="demand-ind-icon">${d.icon}</div>
            <div class="demand-ind-val" style="color:${d.color}">${d.val}</div>
            <div class="demand-ind-label">${d.label}</div>
          </div>`).join('')}
        </div>
      </div>
    </div>
    <div class="glass-card" style="padding:20px;margin-top:20px" id="trendReportDiv" style="display:none">
      <div class="section-label">📋 Trend Report Generated</div>
      <div id="trendReportContent" style="margin-top:12px;font-size:14px;color:var(--text2)"></div>
    </div>
    <div style="text-align:right;margin-top:24px">
      <button class="btn-primary" id="stage2Btn" onclick="completeStage2()">Continue to Design →</button>
    </div>
  `;
  setTimeout(() => {
    // Animate trend bars
    const colorContainer = div.querySelector('#colorTrends');
    const styleContainer = div.querySelector('#styleTrends');
    TREND_DATA.colors.forEach(t => {
      colorContainer.innerHTML += `<div class="trend-row">
        <div class="trend-name">${t.name}</div>
        <div class="trend-bar-bg"><div class="trend-bar-fill" style="background:${t.color};width:0%" data-val="${t.val}"></div></div>
        <div class="trend-val">${t.val}%</div>
      </div>`;
    });
    TREND_DATA.styles.forEach(t => {
      styleContainer.innerHTML += `<div class="trend-row">
        <div class="trend-name">${t.name}</div>
        <div class="trend-bar-bg"><div class="trend-bar-fill" style="background:var(--purple);width:0%" data-val="${t.val}"></div></div>
        <div class="trend-val">${t.val}%</div>
      </div>`;
    });
    setTimeout(() => {
      div.querySelectorAll('.trend-bar-fill').forEach(b => {
        b.style.width = b.dataset.val + '%';
      });
    }, 300);
  }, 100);
  return div;
}

window.predict = function(choice, correct, el) {
  if(trendPredicted) return;
  trendPredicted = true;
  Audio.sfxClick();
  const isCorrect = choice === correct;
  el.classList.add(isCorrect ? 'correct' : 'wrong');
  if(isCorrect) {
    document.querySelectorAll('.predict-opt').forEach(o => { if(o !== el) o.style.opacity='0.4'; });
    document.getElementById('predictResult').innerHTML = '<span style="color:var(--green)">✓ Correct! +₹5,000 Market Research Bonus</span>';
    GS.money += 5000; GS.trendReport.bonus = 1.3;
    Audio.sfxSuccess();
    toast('+₹5,000 Research Bonus!', 'success', '🎯');
  } else {
    document.querySelectorAll('.predict-opt').forEach(o => {
      if(o.textContent === correct) o.classList.add('correct');
    });
    document.getElementById('predictResult').innerHTML = `<span style="color:var(--red)">✗ The trend was ${correct}. -5 Reputation</span>`;
    GS.reputation = Math.max(0, GS.reputation - 5);
    GS.trendReport.bonus = 0.9;
    Audio.sfxError();
  }
  GS.trendReport.topColor = 'Deep Violet';
  GS.trendReport.topStyle = correct;
  updateHUD();

  // Show trend report
  const rDiv = document.getElementById('trendReportDiv');
  if(rDiv) {
    rDiv.style.display = 'block';
    document.getElementById('trendReportContent').innerHTML = `
      🎨 <b>Top Color:</b> Deep Violet &nbsp;|&nbsp; 
      👗 <b>Trending Style:</b> ${correct} &nbsp;|&nbsp; 
      📈 <b>Sales Multiplier:</b> ${GS.trendReport.bonus}x &nbsp;|&nbsp;
      🏆 <b>Recommendation:</b> Focus on ${GS.targetAudience} with ${GS.pricingTier} positioning for max impact.
    `;
  }
};

window.completeStage2 = function() {
  Audio.sfxClick();
  if(!trendPredicted) { toast('Complete the trend prediction first!', 'warning', '⚠️'); return; }
  setTimeout(() => goToStage(3), 400);
};

// ============================================================
// STAGE 3 – COLLECTION DESIGN
// ============================================================
function renderStage3() {
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Collection <span>Design</span></div>
        <div class="stage-subtitle">Drag parts onto the mannequin to create outfits. Budget: ${fmt(GS.money)}</div>
      </div>
      <div class="stage-badge">Stage 3 of 10</div>
    </div>
    <div class="design-workspace">
      <div class="glass-card parts-panel">
        <div class="parts-section">
          <div class="parts-section-title">👕 Tops</div>
          <div class="parts-grid">
            ${PARTS.tops.map(p=>`<div class="part-item" draggable="true" data-icon="${p.icon}" data-name="${p.name}" data-cost="${p.cost}" data-cat="top">
              <div class="part-icon">${p.icon}</div>
              <div class="part-name">${p.name}</div>
              <div style="font-size:9px;color:var(--accent)">₹${p.cost}</div>
            </div>`).join('')}
          </div>
        </div>
        <div class="parts-section">
          <div class="parts-section-title">👖 Bottoms</div>
          <div class="parts-grid">
            ${PARTS.bottoms.map(p=>`<div class="part-item" draggable="true" data-icon="${p.icon}" data-name="${p.name}" data-cost="${p.cost}" data-cat="bottom">
              <div class="part-icon">${p.icon}</div>
              <div class="part-name">${p.name}</div>
              <div style="font-size:9px;color:var(--accent)">₹${p.cost}</div>
            </div>`).join('')}
          </div>
        </div>
        <div class="parts-section">
          <div class="parts-section-title">💍 Accessories</div>
          <div class="parts-grid">
            ${PARTS.acc.map(p=>`<div class="part-item" draggable="true" data-icon="${p.icon}" data-name="${p.name}" data-cost="${p.cost}" data-cat="acc">
              <div class="part-icon">${p.icon}</div>
              <div class="part-name">${p.name}</div>
              <div style="font-size:9px;color:var(--accent)">₹${p.cost}</div>
            </div>`).join('')}
          </div>
        </div>
        <div class="parts-section">
          <div class="parts-section-title">🎨 Color Palette</div>
          <div class="color-picker-row">
            ${COLORS.map(c=>`<div class="color-swatch ${c===GS.currentDesign.color?'selected':''}" style="background:${c}" onclick="pickColor('${c}',this)"></div>`).join('')}
          </div>
        </div>
      </div>
      <div>
        <div class="glass-card outfit-canvas">
          <div class="section-label">Design Canvas – Drop Parts Below</div>
          <div class="canvas-mannequin" id="mannequin">
            <div class="mannequin-base">🧍</div>
            <div class="outfit-parts" id="outfitParts"></div>
          </div>
          <div class="design-stats">
            <div class="stat-box"><div class="stat-box-label">⭐ Style</div><div class="stat-box-val text-accent" id="statStyle">0</div></div>
            <div class="stat-box"><div class="stat-box-label">💰 Cost</div><div class="stat-box-val text-red" id="statCost">₹0</div></div>
            <div class="stat-box"><div class="stat-box-label">📈 Trend</div><div class="stat-box-val text-green" id="statTrend">0</div></div>
            <div class="stat-box"><div class="stat-box-label">😌 Comfort</div><div class="stat-box-val" style="color:var(--purple)" id="statComfort">0</div></div>
          </div>
          <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap;justify-content:center">
            <button class="btn-sm" onclick="clearDesign()">🗑️ Clear</button>
            <button class="btn-sm" onclick="saveDesign()">💾 Save Design</button>
          </div>
        </div>
        <div class="designs-gallery glass-card" style="padding:20px;margin-top:16px">
          <div class="section-label">Saved Designs (<span id="designCount">0</span>/5)</div>
          <div class="designs-row" id="designsRow">
            <div style="font-size:13px;color:var(--text3);padding:10px">Drop parts and save designs to continue</div>
          </div>
          <div style="margin-top:16px;text-align:right">
            <button class="btn-primary" onclick="completeStage3()">Go to Production →</button>
          </div>
        </div>
      </div>
    </div>
  `;
  setTimeout(() => setupDragDrop(div), 100);
  return div;
}

function setupDragDrop(container) {
  let dragData = null;
  container.querySelectorAll('.part-item').forEach(item => {
    item.addEventListener('dragstart', e => {
      dragData = { icon: item.dataset.icon, name: item.dataset.name, cost: parseInt(item.dataset.cost), cat: item.dataset.cat };
      item.style.opacity = '0.5';
    });
    item.addEventListener('dragend', e => { item.style.opacity = '1'; });
    // Touch support
    item.addEventListener('click', e => {
      dragData = { icon: item.dataset.icon, name: item.dataset.name, cost: parseInt(item.dataset.cost), cat: item.dataset.cat };
      dropOnMannequin(dragData);
    });
  });

  const mannequin = container.querySelector('#mannequin');
  if(!mannequin) return;
  mannequin.addEventListener('dragover', e => { e.preventDefault(); mannequin.classList.add('drag-over'); });
  mannequin.addEventListener('dragleave', () => mannequin.classList.remove('drag-over'));
  mannequin.addEventListener('drop', e => {
    e.preventDefault();
    mannequin.classList.remove('drag-over');
    if(dragData) { dropOnMannequin(dragData); dragData = null; }
  });
}

function dropOnMannequin(data) {
  Audio.sfxDrop();
  if(GS.currentDesign.parts.length >= 4) { toast('Max 4 pieces per outfit!', 'warning', '⚠️'); return; }
  GS.currentDesign.parts.push(data);
  const el = document.createElement('div');
  el.className = 'placed-part';
  el.textContent = data.icon;
  const parts = document.getElementById('outfitParts');
  if(parts) { parts.appendChild(el); Audio.sfxSew(); }
  updateDesignStats();
}

function updateDesignStats() {
  const parts = GS.currentDesign.parts;
  const totalCost = parts.reduce((s,p) => s + p.cost, 0);
  const style = clamp(Math.round(parts.length * 18 + rand(5,20) + (GS.trendReport.bonus||1)*10), 0, 100);
  const trend = clamp(Math.round((GS.trendReport.bonus||1) * 40 + rand(10,30)), 0, 100);
  const comfort = clamp(rand(50,90), 0, 100);
  const statStyle = document.getElementById('statStyle');
  const statCost = document.getElementById('statCost');
  const statTrend = document.getElementById('statTrend');
  const statComfort = document.getElementById('statComfort');
  if(statStyle) statStyle.textContent = style;
  if(statCost) statCost.textContent = fmt(totalCost);
  if(statTrend) statTrend.textContent = trend;
  if(statComfort) statComfort.textContent = comfort;
  GS.currentDesign.stats = { style, cost: totalCost, trend, comfort };
}

window.pickColor = function(color, el) {
  Audio.sfxClick();
  document.querySelectorAll('.color-swatch').forEach(s => s.classList.remove('selected'));
  el.classList.add('selected');
  GS.currentDesign.color = color;
  const mannequin = document.getElementById('mannequin');
  if(mannequin) mannequin.style.background = `radial-gradient(ellipse at 50% 30%, ${color}22, transparent)`;
};

window.clearDesign = function() {
  Audio.sfxClick();
  GS.currentDesign.parts = [];
  const parts = document.getElementById('outfitParts');
  if(parts) parts.innerHTML = '';
  updateDesignStats();
};

window.saveDesign = function() {
  if(GS.designs.length >= 5) { toast('Max 5 designs allowed!', 'warning', '⚠️'); return; }
  if(GS.currentDesign.parts.length === 0) { toast('Add at least one piece!', 'warning', '⚠️'); return; }
  const cost = GS.currentDesign.stats?.cost || 0;
  if(GS.money < cost) { toast('Not enough budget!', 'error', '💸'); return; }
  GS.money -= cost;
  const design = {
    id: Date.now(),
    parts: [...GS.currentDesign.parts],
    color: GS.currentDesign.color,
    stats: {...GS.currentDesign.stats},
    name: `Design ${GS.designs.length + 1}`,
    icon: GS.currentDesign.parts[0]?.icon || '👗',
    stock: 20
  };
  GS.designs.push(design);
  GS.inventory[design.id] = 20;
  updateHUD();
  Audio.sfxCash();
  toast(`${design.name} saved! -${fmt(cost)}`, 'success', '✂️');

  // Update gallery
  const row = document.getElementById('designsRow');
  const count = document.getElementById('designCount');
  if(row) {
    if(GS.designs.length === 1) row.innerHTML = '';
    row.innerHTML += `<div class="design-thumb">
      <div>${design.parts.map(p=>p.icon).join('')}</div>
      <div class="design-thumb-label">${design.name}<br><span style="color:var(--accent);font-family:var(--font-mono)">${fmt(design.stats.cost)}</span></div>
    </div>`;
  }
  if(count) count.textContent = GS.designs.length;
  clearDesign();
};

window.completeStage3 = function() {
  Audio.sfxClick();
  if(GS.designs.length === 0) { toast('Design at least 1 outfit!', 'warning', '⚠️'); return; }
  toast(`${GS.designs.length} designs ready for production!`, 'success', '🎨');
  setTimeout(() => goToStage(4), 600);
};

// ============================================================
// STAGE 4 – SUPPLY CHAIN
// ============================================================
let productionInterval = null;

function renderStage4() {
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Supply Chain & <span>Production</span></div>
        <div class="stage-subtitle">Choose your manufacturing partners and start production</div>
      </div>
      <div class="stage-badge">Stage 4 of 10</div>
    </div>
    <div class="supply-grid">
      <div class="glass-card supply-card">
        <div class="trend-title">🏭 Manufacturer</div>
        <div class="supply-options">
          ${[
            {v:'cheap',icon:'🏚️',name:'Budget Factory',desc:'Fast delivery, higher defect risk',cost:'₹2,000/unit',risk:'high'},
            {v:'mid',icon:'🏢',name:'Mid-Range Maker',desc:'Balanced quality and cost',cost:'₹4,500/unit',risk:'med'},
            {v:'premium',icon:'🏛️',name:'Premium Atelier',desc:'Exceptional quality, slower turnaround',cost:'₹9,000/unit',risk:'low'}
          ].map(o=>`<div class="supply-option" onclick="selectManufacturer('${o.v}',this)">
            <div class="supply-opt-icon">${o.icon}</div>
            <div>
              <div class="supply-opt-name">${o.name}</div>
              <div class="supply-opt-desc">${o.desc}</div>
              <div class="supply-opt-cost">${o.cost} &nbsp; <span class="risk-badge risk-${o.risk}">${o.risk} risk</span></div>
            </div>
          </div>`).join('')}
        </div>
      </div>
      <div class="glass-card supply-card">
        <div class="trend-title">🧵 Fabric Source</div>
        <div class="supply-options">
          ${[
            {v:'local',icon:'🇮🇳',name:'Local Suppliers',desc:'Faster delivery, supports local economy',cost:'₹800/meter',risk:'low'},
            {v:'imported',icon:'🌍',name:'International Import',desc:'Premium fabrics, possible customs delay',cost:'₹1,800/meter',risk:'med'},
            {v:'recycled',icon:'♻️',name:'Recycled Fabrics',desc:'Eco-friendly, great for sustainable brand',cost:'₹1,100/meter',risk:'low'}
          ].map(o=>`<div class="supply-option" onclick="selectFabric('${o.v}',this)">
            <div class="supply-opt-icon">${o.icon}</div>
            <div>
              <div class="supply-opt-name">${o.name}</div>
              <div class="supply-opt-desc">${o.desc}</div>
              <div class="supply-opt-cost">${o.cost} &nbsp; <span class="risk-badge risk-${o.risk}">${o.risk} risk</span></div>
            </div>
          </div>`).join('')}
        </div>
      </div>
    </div>
    <div class="glass-card production-bar-wrap" id="productionSection" style="display:none">
      <div class="trend-title">⚙️ Production Status</div>
      <div class="prod-bar-bg"><div class="prod-bar-fill" id="prodBar"></div></div>
      <div id="prodStatus" style="font-size:13px;color:var(--text2);margin-top:6px">Initializing production line...</div>
      <div class="prod-stats">
        <div class="prod-stat">Manufacturer: <span id="pManuf">—</span></div>
        <div class="prod-stat">Fabric: <span id="pFabric">—</span></div>
        <div class="prod-stat">Quality: <span id="pQuality">—</span></div>
        <div class="prod-stat">Delay: <span id="pDelay">—</span></div>
      </div>
    </div>
    <div style="text-align:right;margin-top:20px">
      <button class="btn-primary" onclick="startProduction()">▶ Start Production</button>
    </div>
    <div id="stage4Next" style="text-align:right;margin-top:16px;display:none">
      <button class="btn-primary" onclick="completeStage4()">Open Your Store →</button>
    </div>
  `;
  return div;
}

window.selectManufacturer = function(v, el) {
  Audio.sfxClick();
  el.closest('.supply-options').querySelectorAll('.supply-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  GS.manufacturer = v;
};
window.selectFabric = function(v, el) {
  Audio.sfxClick();
  el.closest('.supply-options').querySelectorAll('.supply-option').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  GS.fabricSource = v;
};

window.startProduction = function() {
  Audio.sfxClick();
  if(!GS.manufacturer) { toast('Select a manufacturer!', 'warning', '⚠️'); return; }
  if(!GS.fabricSource) { toast('Select a fabric source!', 'warning', '⚠️'); return; }

  const cost = { cheap: 2000, mid: 4500, premium: 9000 }[GS.manufacturer] * GS.designs.length;
  if(GS.money < cost) { toast('Not enough budget for production!', 'error', '💸'); return; }

  GS.money -= cost;
  updateHUD();

  // Quality & delay
  const qualityMap = { cheap: rand(55,72), mid: rand(75,88), premium: rand(90,98) };
  const delayMap = { cheap: rand(2,5), mid: rand(0,2), premium: rand(0,1) };
  GS.productionQuality = qualityMap[GS.manufacturer];
  GS.productionDelay = delayMap[GS.manufacturer];
  if(GS.fabricSource === 'imported') GS.productionDelay += rand(1,3);

  const section = document.getElementById('productionSection');
  if(section) section.style.display = 'block';
  document.getElementById('pManuf').textContent = GS.manufacturer;
  document.getElementById('pFabric').textContent = GS.fabricSource;
  document.getElementById('pQuality').textContent = GS.productionQuality + '%';
  document.getElementById('pDelay').textContent = GS.productionDelay + ' days';

  let progress = 0;
  const bar = document.getElementById('prodBar');
  const status = document.getElementById('prodStatus');
  const statuses = ['Cutting fabric...','Stitching seams...','Quality check...','Packaging items...','Ready for dispatch!'];

  if(productionInterval) clearInterval(productionInterval);
  productionInterval = setInterval(() => {
    progress += rand(3,8);
    if(progress >= 100) { progress = 100; clearInterval(productionInterval); }
    if(bar) bar.style.width = progress + '%';
    const si = Math.min(Math.floor(progress/25), 4);
    if(status) status.textContent = statuses[si];
    if(progress >= 100) {
      Audio.sfxSuccess();
      toast(`Production complete! Quality: ${GS.productionQuality}%`, 'success', '✅');
      const next = document.getElementById('stage4Next');
      if(next) next.style.display = 'block';
    }
  }, 200);
};

window.completeStage4 = function() {
  Audio.sfxClick();
  setTimeout(() => goToStage(5), 400);
};

// ============================================================
// STAGE 5 – STORE SETUP
// ============================================================
function renderStage5() {
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Store <span>Setup</span></div>
        <div class="stage-subtitle">Design your boutique experience to maximize conversions</div>
      </div>
      <div class="stage-badge">Stage 5 of 10</div>
    </div>
    <div class="store-layout">
      <div>
        <div class="store-preview store-theme-luxury" id="storePreview">
          <div class="store-preview-inner">
            <div class="store-preview-name" id="storePreviewName">${GS.brandName || 'Your Brand'}</div>
            <div class="store-preview-sub" id="storePreviewSub">Luxury Boutique</div>
            <div style="font-size:48px;margin-top:16px" id="storeEmoji">✨</div>
          </div>
        </div>
        <div class="conversion-meter glass-card" style="padding:20px;margin-top:16px">
          <div class="conversion-label">Conversion Rate</div>
          <div class="conv-bar-bg"><div class="conv-bar-fill" id="convBar" style="width:55%"></div></div>
          <div class="conv-val" id="convVal">55%</div>
        </div>
      </div>
      <div class="glass-card store-controls">
        <div class="control-group">
          <div class="control-group-title">Store Theme</div>
          <div class="control-opts">
            ${[{v:'luxury',l:'💎 Luxury'},{v:'minimal',l:'◻️ Minimal'},{v:'street',l:'🔥 Street'},{v:'pastel',l:'🌸 Pastel'}]
              .map(t=>`<div class="control-opt ${t.v==='luxury'?'selected':''}" onclick="setStoreTheme('${t.v}',this)">${t.l}</div>`).join('')}
          </div>
        </div>
        <div class="divider"></div>
        <div class="control-group">
          <div class="control-group-title">Lighting</div>
          <div class="control-opts">
            ${[{v:'warm',l:'🕯️ Warm'},{v:'cool',l:'💡 Cool'},{v:'neon',l:'🌈 Neon'},{v:'natural',l:'☀️ Natural'}]
              .map(t=>`<div class="control-opt ${t.v==='warm'?'selected':''}" onclick="setLighting('${t.v}',this)">${t.l}</div>`).join('')}
          </div>
        </div>
        <div class="divider"></div>
        <div class="control-group">
          <div class="control-group-title">Background Music</div>
          <div class="control-opts">
            ${[{v:'jazz',l:'🎷 Jazz'},{v:'lofi',l:'🎧 Lo-Fi'},{v:'pop',l:'🎵 Pop'},{v:'classical',l:'🎻 Classical'}]
              .map(t=>`<div class="control-opt ${t.v==='jazz'?'selected':''}" onclick="setStoreMusic('${t.v}',this)">${t.l}</div>`).join('')}
          </div>
        </div>
        <div class="divider"></div>
        <div class="control-group">
          <div class="control-group-title">Layout</div>
          <div class="control-opts">
            ${[{v:'grid',l:'⊞ Grid'},{v:'runway',l:'↕️ Runway'},{v:'editorial',l:'📰 Editorial'}]
              .map(t=>`<div class="control-opt ${t.v==='grid'?'selected':''}" onclick="setLayout('${t.v}',this)">${t.l}</div>`).join('')}
          </div>
        </div>
        <div style="margin-top:20px">
          <button class="btn-primary w-100" onclick="completeStage5()">Finalize Store →</button>
        </div>
      </div>
    </div>
  `;
  return div;
}

function calcConversion() {
  let base = 50;
  const themeBonus = { luxury:15, minimal:10, street:12, pastel:8 };
  const lightBonus = { warm:8, cool:5, neon:10, natural:6 };
  const musicBonus = { jazz:5, lofi:7, pop:6, classical:4 };
  base += (themeBonus[GS.storeTheme]||0) + (lightBonus[GS.storeLighting]||0) + (musicBonus[GS.storeMusic]||0);
  // Audience match bonus
  if((GS.targetAudience==='Luxury' && GS.storeTheme==='luxury') ||
     (GS.targetAudience==='Streetwear' && GS.storeTheme==='street') ||
     (GS.targetAudience==='Gen Z' && GS.storeTheme==='street')) base += 12;
  GS.conversionRate = clamp(base, 30, 95);
  const bar = document.getElementById('convBar');
  const val = document.getElementById('convVal');
  if(bar) bar.style.width = GS.conversionRate + '%';
  if(val) val.textContent = GS.conversionRate + '%';
}

const STORE_THEMES = {
  luxury: { class:'store-theme-luxury', emoji:'✨', sub:'Luxury Boutique', bg:'linear-gradient(135deg,#1a1008,#2d1e0e)' },
  minimal: { class:'store-theme-minimal', emoji:'◻️', sub:'Clean & Minimal', bg:'linear-gradient(135deg,#f5f5f5,#e8e8e8)' },
  street: { class:'store-theme-street', emoji:'🔥', sub:'Urban Streetwear', bg:'linear-gradient(135deg,#0d0d0d,#1a1a2e)' },
  pastel: { class:'store-theme-pastel', emoji:'🌸', sub:'Soft & Dreamy', bg:'linear-gradient(135deg,#fce4ec,#f3e5f5)' }
};

window.setStoreTheme = function(v, el) {
  Audio.sfxClick();
  el.closest('.control-opts').querySelectorAll('.control-opt').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  GS.storeTheme = v;
  const p = document.getElementById('storePreview');
  const t = STORE_THEMES[v];
  if(p) {
    p.className = `store-preview ${t.class}`;
    document.getElementById('storeEmoji').textContent = t.emoji;
    document.getElementById('storePreviewSub').textContent = t.sub;
  }
  calcConversion();
};
window.setLighting = function(v, el) {
  Audio.sfxClick();
  el.closest('.control-opts').querySelectorAll('.control-opt').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  GS.storeLighting = v; calcConversion();
};
window.setStoreMusic = function(v, el) {
  Audio.sfxClick();
  el.closest('.control-opts').querySelectorAll('.control-opt').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
  GS.storeMusic = v; calcConversion();
};
window.setLayout = function(v, el) {
  Audio.sfxClick();
  el.closest('.control-opts').querySelectorAll('.control-opt').forEach(o => o.classList.remove('selected'));
  el.classList.add('selected');
};

window.completeStage5 = function() {
  Audio.sfxClick();
  toast(`Store ready! Conversion: ${GS.conversionRate}%`, 'success', '🏪');
  setTimeout(() => goToStage(6), 600);
};

// ============================================================
// STAGE 6 – PRICING STRATEGY
// ============================================================
function renderStage6() {
  const baseCosts = { Budget: 800, Premium: 3500, Luxury: 12000 };
  const suggestedMarkup = { Budget: 2.5, Premium: 3, Luxury: 4 };
  const base = baseCosts[GS.pricingTier] || 2000;
  const markup = suggestedMarkup[GS.pricingTier] || 2.5;

  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Pricing <span>Strategy</span></div>
        <div class="stage-subtitle">Set prices that balance demand and profit margins</div>
      </div>
      <div class="stage-badge">Stage 6 of 10</div>
    </div>
    <div class="glass-card" style="padding:24px;margin-bottom:20px">
      <table class="pricing-table">
        <thead>
          <tr>
            <th>Design</th>
            <th>Production Cost</th>
            <th>Your Price</th>
            <th>Margin</th>
            <th>Demand</th>
          </tr>
        </thead>
        <tbody id="pricingBody">
        </tbody>
      </table>
    </div>
    <div class="glass-card" style="padding:20px;margin-bottom:20px">
      <div class="section-label">Special Offers</div>
      <div style="display:flex;flex-direction:column;gap:14px;margin-top:12px">
        <div class="discount-row">
          <label class="toggle-switch"><input type="checkbox" id="discountToggle" onchange="toggleDiscount()"><span class="toggle-slider"></span></label>
          <div><div style="font-size:14px;font-weight:600">Flash Sale (20% off)</div><div style="font-size:12px;color:var(--text2)">Boosts volume by 40% but reduces margin</div></div>
        </div>
        <div class="discount-row">
          <label class="toggle-switch"><input type="checkbox" id="limEdToggle" onchange="toggleLimited()"><span class="toggle-slider"></span></label>
          <div><div style="font-size:14px;font-weight:600">Limited Edition Badge</div><div style="font-size:12px;color:var(--text2)">+25% price premium, higher perceived value</div></div>
        </div>
      </div>
    </div>
    <div style="text-align:right">
      <button class="btn-primary" onclick="completeStage6()">Set Prices & Continue →</button>
    </div>
  `;

  setTimeout(() => {
    const tbody = div.querySelector('#pricingBody');
    if(!tbody) return;
    GS.designs.forEach((d, i) => {
      const cost = d.stats.cost || base;
      const suggested = Math.round(cost * markup);
      GS.prices[d.id] = suggested;
      const row = document.createElement('tr');
      row.innerHTML = `
        <td><span style="font-size:20px">${d.parts.map(p=>p.icon).slice(0,2).join('')}</span> ${d.name}</td>
        <td class="fw-mono">${fmt(cost)}</td>
        <td><input class="price-input" type="number" id="price_${d.id}" value="${suggested}" min="${cost}" onchange="updatePrice(${d.id},this.value,${cost})"></td>
        <td><span class="margin-badge margin-good" id="margin_${d.id}">+${Math.round((suggested-cost)/cost*100)}%</span></td>
        <td><div class="demand-indicator"><div class="demand-bar-mini"><div class="demand-bar-mini-fill" id="dem_${d.id}" style="background:var(--green);width:70%"></div></div></div></td>
      `;
      tbody.appendChild(row);
    });
  }, 50);
  return div;
}

window.updatePrice = function(id, val, cost) {
  val = parseFloat(val);
  GS.prices[id] = val;
  const margin = (val - cost) / cost * 100;
  const badge = document.getElementById('margin_' + id);
  const demBar = document.getElementById('dem_' + id);
  if(badge) {
    const cls = margin > 50 ? 'margin-good' : margin > 20 ? 'margin-ok' : 'margin-bad';
    badge.className = `margin-badge ${cls}`;
    badge.textContent = (margin >= 0 ? '+' : '') + Math.round(margin) + '%';
  }
  // Demand inversely correlated with price
  const demPct = clamp(100 - (val / (cost * 5)) * 60, 10, 95);
  if(demBar) { demBar.style.width = demPct + '%'; demBar.style.background = demPct > 60 ? 'var(--green)' : demPct > 35 ? 'var(--accent)' : 'var(--red)'; }
};

window.toggleDiscount = function() {
  Audio.sfxClick();
  GS.discounts.flash = document.getElementById('discountToggle').checked;
};
window.toggleLimited = function() {
  Audio.sfxClick();
  GS.discounts.limited = document.getElementById('limEdToggle').checked;
};

window.completeStage6 = function() {
  Audio.sfxClick();
  toast('Pricing set! Ready to market.', 'success', '💲');
  setTimeout(() => goToStage(7), 400);
};

// ============================================================
// STAGE 7 – MARKETING & SOCIAL MEDIA
// ============================================================
let timingActive = false, timingResult = null;

function renderStage7() {
  timingActive = false; timingResult = null;
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Marketing & <span>Social Media</span></div>
        <div class="stage-subtitle">Grow your audience and drive traffic to your boutique</div>
      </div>
      <div class="stage-badge">Stage 7 of 10</div>
    </div>
    <div class="marketing-grid">
      <div class="glass-card marketing-card">
        <div class="trend-title">📣 Marketing Channels</div>
        <div class="marketing-options">
          ${[
            {v:'influencer',icon:'🌟',name:'Influencer Collab',desc:'Partner with 50K+ follower influencer',cost:'₹12,000',fol:5000,eng:0.8},
            {v:'ads',icon:'📢',name:'Social Media Ads',desc:'Targeted Instagram & Facebook ads',cost:'₹6,000',fol:2000,eng:0.4},
            {v:'reels',icon:'🎬',name:'Viral Reels Campaign',desc:'Create trend-driven short video content',cost:'₹3,500',fol:8000,eng:1.2},
            {v:'pr',icon:'📰',name:'Fashion PR Package',desc:'Magazine features & press releases',cost:'₹15,000',fol:3000,eng:0.6}
          ].map(o=>`<div class="marketing-opt">
            <div class="mkt-opt-info">
              <div class="mkt-opt-icon">${o.icon}</div>
              <div>
                <div class="mkt-opt-name">${o.name}</div>
                <div class="mkt-opt-desc">${o.desc}</div>
              </div>
            </div>
            <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px">
              <div class="mkt-opt-cost">${o.cost}</div>
              <button class="btn-sm" onclick="buyMarketing('${o.v}',${o.cost.replace('₹','').replace(',','')},${o.fol},${o.eng})">Activate</button>
            </div>
          </div>`).join('')}
        </div>
      </div>
      <div>
        <div class="glass-card marketing-card" style="margin-bottom:16px">
          <div class="trend-title">📊 Social Stats</div>
          <div class="social-stats">
            <div class="social-stat"><div class="social-stat-val text-pink" id="statFollowers">${fmtNum(GS.followers)}</div><div class="social-stat-label">Followers</div></div>
            <div class="social-stat"><div class="social-stat-val text-accent" id="statEngagement">${GS.engagement}%</div><div class="social-stat-label">Engagement</div></div>
            <div class="social-stat"><div class="social-stat-val text-green" id="statReach">0</div><div class="social-stat-label">Est. Reach</div></div>
          </div>
          <div id="mktBonusDisplay" style="margin-top:12px;font-size:13px;color:var(--text2)">
            Marketing Multiplier: <span style="color:var(--accent);font-weight:700">${GS.marketingBonus}x</span>
          </div>
        </div>
        <div class="glass-card timing-game">
          <div class="trend-title">⏱️ Perfect Timing Mini-Game</div>
          <div class="predict-sub">Click when the bar is in the GREEN ZONE for maximum post impact!</div>
          <div class="timing-bar-wrap">
            <div class="timing-bar" id="timingBar">
              <div class="timing-zone" id="timingZone"></div>
              <div class="timing-indicator" id="timingIndicator"></div>
            </div>
          </div>
          <button class="btn-primary timing-btn" id="timingBtn" onclick="doTimingTap()">POST NOW!</button>
          <div class="timing-feedback" id="timingFeedback"></div>
        </div>
      </div>
    </div>
    <div style="text-align:right;margin-top:20px">
      <button class="btn-primary" onclick="completeStage7()">Open for Business →</button>
    </div>
  `;
  setTimeout(() => setupTimingGame(div), 100);
  return div;
}

function setupTimingGame(container) {
  const bar = container.querySelector('#timingBar');
  const zone = container.querySelector('#timingZone');
  if(!bar || !zone) return;
  const zoneStart = rand(20, 60);
  const zoneWidth = rand(20, 35);
  zone.style.left = zoneStart + '%';
  zone.style.width = zoneWidth + '%';
  timingActive = true;
}

window.doTimingTap = function() {
  if(!timingActive || timingResult) return;
  Audio.sfxClick();
  const indicator = document.getElementById('timingIndicator');
  const zone = document.getElementById('timingZone');
  const feedback = document.getElementById('timingFeedback');
  const btn = document.getElementById('timingBtn');
  if(!indicator || !zone || !feedback) return;

  const indPct = parseFloat(indicator.style.left || '0') / (indicator.parentElement.offsetWidth || 1) * 100;
  const zoneStart = parseFloat(zone.style.left);
  const zoneEnd = zoneStart + parseFloat(zone.style.width);
  const hit = indPct >= zoneStart - 5 && indPct <= zoneEnd + 5;
  timingResult = hit;

  if(hit) {
    feedback.innerHTML = '<span style="color:var(--green)">🎯 PERFECT TIMING! +30% engagement boost!</span>';
    GS.followers += 3000; GS.engagement += 1.5; GS.marketingBonus += 0.3;
    Audio.sfxSuccess();
    toast('Perfect Post! Engagement skyrockets! 📈', 'success', '🎯');
  } else {
    feedback.innerHTML = '<span style="color:var(--accent)">⏰ Decent timing. Some boost gained.</span>';
    GS.followers += 800; GS.engagement += 0.3; GS.marketingBonus += 0.1;
  }

  if(btn) btn.disabled = true;
  indicator.style.animationPlayState = 'paused';
  document.getElementById('statFollowers').textContent = fmtNum(GS.followers);
  document.getElementById('statEngagement').textContent = GS.engagement.toFixed(1) + '%';
  document.getElementById('statReach').textContent = fmtNum(GS.followers * GS.engagement / 100 * 1000);
  document.getElementById('mktBonusDisplay').innerHTML = `Marketing Multiplier: <span style="color:var(--accent);font-weight:700">${GS.marketingBonus.toFixed(2)}x</span>`;
  updateHUD();
};

window.buyMarketing = function(type, cost, followers, engBoost) {
  Audio.sfxClick();
  if(GS.money < cost) { toast('Not enough budget!', 'error', '💸'); return; }
  GS.money -= cost;
  GS.followers += followers;
  GS.engagement = Math.min(15, GS.engagement + engBoost);
  GS.marketingBonus += 0.15;
  GS.marketingSpend += cost;
  updateHUD();
  Audio.sfxCash();
  toast(`Campaign activated! +${fmtNum(followers)} followers`, 'success', '📈');
  document.getElementById('statFollowers').textContent = fmtNum(GS.followers);
  document.getElementById('statEngagement').textContent = GS.engagement.toFixed(1) + '%';
  document.getElementById('statReach').textContent = fmtNum(GS.followers * GS.engagement / 100 * 1000);
  document.getElementById('mktBonusDisplay').innerHTML = `Marketing Multiplier: <span style="color:var(--accent);font-weight:700">${GS.marketingBonus.toFixed(2)}x</span>`;
};

window.completeStage7 = function() {
  Audio.sfxClick();
  toast('Marketing live! Customers incoming...', 'success', '📱');
  setTimeout(() => goToStage(8), 600);
};

// ============================================================
// STAGE 8 – CUSTOMER SIMULATION
// ============================================================
const CUSTOMER_TYPES = [
  { name:'Priya S.',   avatar:'👩', type:'Trend Lover',   action:'bought', msg:'Obsessed with the Y2K vibes! 🔥', stars:5 },
  { name:'Rahul M.',   avatar:'🧑', type:'Budget Buyer',  action:'browsed', msg:'Nice styles but slightly pricey', stars:3 },
  { name:'Ananya K.',  avatar:'👩‍🦱', type:'Luxury Client', action:'bought', msg:'Exceptional quality. Worth every rupee!', stars:5 },
  { name:'Dev P.',     avatar:'🧔', type:'Influencer',    action:'bought', msg:'Already posting this to my 200K followers!', stars:5 },
  { name:'Meera T.',   avatar:'👩‍🦰', type:'Eco Buyer',     action:'returned', msg:'The fabric felt synthetic, not eco as claimed.', stars:2 },
  { name:'Arjun V.',   avatar:'👦', type:'Gen Z Shopper', action:'bought', msg:'This goes HARD no cap 🔥', stars:5 },
  { name:'Sunita R.',  avatar:'👴', type:'Classic Buyer', action:'browsed', msg:'Interesting collection, a bit too trendy for me', stars:3 },
  { name:'Kabir L.',   avatar:'🧑‍💼', type:'Corporate',    action:'bought', msg:'Bought 3 pieces for my fashion segment piece', stars:4 }
];

function renderStage8() {
  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Customer <span>Simulation</span></div>
        <div class="stage-subtitle">Watch AI customers browse, buy, and review your collection</div>
      </div>
      <div class="stage-badge">Stage 8 of 10</div>
    </div>
    <div class="customer-sim-grid">
      <div>
        <div class="section-label">Live Customer Feed</div>
        <div class="customers-list" id="customersList"></div>
        <div class="sales-ticker glass-card" style="margin-top:16px;padding:16px">
          <span>🛒 Total Sales:</span>
          <span class="ticker-val" id="salesTotal">₹0</span>
          <span style="color:var(--text3);font-size:13px" id="unitsSoldDisplay">0 units sold</span>
        </div>
      </div>
      <div>
        <div class="section-label">Customer Reviews</div>
        <div class="reviews-feed" id="reviewsFeed"></div>
      </div>
    </div>
    <div style="text-align:right;margin-top:20px">
      <button class="btn-primary" id="simBtn" onclick="startCustomerSim()">▶ Start Simulation</button>
    </div>
    <div id="stage8Next" style="text-align:right;margin-top:16px;display:none">
      <button class="btn-primary" onclick="completeStage8()">View Financials →</button>
    </div>
  `;
  return div;
}

let simInterval = null;
window.startCustomerSim = function() {
  const btn = document.getElementById('simBtn');
  if(btn) btn.disabled = true;
  Audio.sfxClick();
  let i = 0;
  const shuffled = [...CUSTOMER_TYPES].sort(() => Math.random() - 0.5);

  simInterval = setInterval(() => {
    if(i >= shuffled.length) {
      clearInterval(simInterval);
      const next = document.getElementById('stage8Next');
      if(next) next.style.display = 'block';
      toast('Simulation complete!', 'success', '🎉');
      return;
    }
    const c = shuffled[i];
    addCustomerToFeed(c);
    i++;
  }, 800);
};

function addCustomerToFeed(c) {
  const list = document.getElementById('customersList');
  const feed = document.getElementById('reviewsFeed');
  if(!list) return;

  // Revenue calculation
  let saleAmount = 0;
  if(c.action === 'bought' && GS.designs.length > 0) {
    const design = GS.designs[rand(0, GS.designs.length - 1)];
    let price = GS.prices[design.id] || 3000;
    if(GS.discounts.flash) price *= 0.8;
    if(GS.discounts.limited) price *= 1.25;
    saleAmount = Math.round(price * GS.marketingBonus * (GS.conversionRate / 100 + 0.5));
    GS.revenue += saleAmount;
    GS.unitsSold++;
    Audio.sfxCash();
    const st = document.getElementById('salesTotal');
    const us = document.getElementById('unitsSoldDisplay');
    if(st) st.textContent = fmt(GS.revenue);
    if(us) us.textContent = GS.unitsSold + ' units sold';
  }

  // Customer card
  const card = document.createElement('div');
  card.className = 'customer-card';
  card.style.animationDelay = '0s';
  card.innerHTML = `
    <div class="customer-avatar">${c.avatar}</div>
    <div style="flex:1">
      <div class="customer-name">${c.name}</div>
      <div class="customer-type">${c.type}</div>
      <div class="customer-action ${c.action}">${
        c.action==='bought' ? `✅ Purchased — ${fmt(saleAmount)}` :
        c.action==='returned' ? '↩️ Returned item' : '👀 Browsed collection'
      }</div>
    </div>
  `;
  list.insertBefore(card, list.firstChild);

  // Review
  if(c.action !== 'browsed' && feed) {
    GS.reviews.push(c);
    const r = document.createElement('div');
    r.className = 'review-card';
    r.innerHTML = `
      <div class="review-stars">${'⭐'.repeat(c.stars)}${'☆'.repeat(5-c.stars)}</div>
      <div class="review-text">"${c.msg}"</div>
      <div class="review-from">— ${c.name}, ${c.type}</div>
    `;
    feed.insertBefore(r, feed.firstChild);
  }

  updateHUD();
  GS.reputation += c.action === 'bought' ? 3 : c.action === 'returned' ? -2 : 0;
}

window.completeStage8 = function() {
  Audio.sfxClick();
  // Calculate expenses
  GS.expenses = GS.marketingSpend + GS.designs.reduce((s,d)=>s+d.stats.cost*20,0) + (GS.manufacturer==='premium'?9000:GS.manufacturer==='mid'?4500:2000) * GS.designs.length;
  setTimeout(() => goToStage(9), 400);
};

// ============================================================
// STAGE 9 – FINANCE DASHBOARD
// ============================================================
function renderStage9() {
  const profit = GS.revenue - GS.expenses;
  const profitPct = GS.expenses > 0 ? Math.round((profit / GS.expenses) * 100) : 0;
  const isBankrupt = GS.money < 5000;

  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Finance <span>Dashboard</span></div>
        <div class="stage-subtitle">Your brand's financial performance at a glance</div>
      </div>
      <div class="stage-badge">Stage 9 of 10</div>
    </div>
    ${isBankrupt ? `<div class="bankruptcy-warning">⚠️ <b>Low Funds Warning!</b> — You're running low on capital. Consider your next steps carefully.</div>` : ''}
    <div class="finance-kpis">
      <div class="kpi-card">
        <div class="kpi-label">Total Revenue</div>
        <div class="kpi-val text-green">${fmt(GS.revenue)}</div>
        <div class="kpi-change kpi-positive">↑ From ${GS.unitsSold} units</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Total Expenses</div>
        <div class="kpi-val text-red">${fmt(GS.expenses)}</div>
        <div class="kpi-change kpi-negative">Production + Marketing</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Net Profit</div>
        <div class="kpi-val ${profit>=0?'text-green':'text-red'}">${profit>=0?'+':''}${fmt(profit)}</div>
        <div class="kpi-change ${profit>=0?'kpi-positive':'kpi-negative'}">${profitPct}% margin</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Current Balance</div>
        <div class="kpi-val text-accent">${fmt(GS.money + Math.max(0, GS.revenue))}</div>
        <div class="kpi-change kpi-positive">Available capital</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Brand Reputation</div>
        <div class="kpi-val text-purple">${GS.reputation}</div>
        <div class="kpi-change kpi-positive">↑ +${Math.round(GS.reputation * 0.3)} this season</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">Followers</div>
        <div class="kpi-val" style="color:var(--pink)">${fmtNum(GS.followers)}</div>
        <div class="kpi-change kpi-positive">${GS.engagement.toFixed(1)}% engagement</div>
      </div>
    </div>
    <div class="finance-charts">
      <div class="glass-card chart-card">
        <div class="chart-title">📈 Revenue Breakdown</div>
        <div class="bar-chart" id="revenueChart"></div>
      </div>
      <div class="glass-card chart-card">
        <div class="chart-title">📦 Inventory Status</div>
        <table class="inventory-table">
          <thead><tr><th>Design</th><th>Stock</th><th>Price</th><th>Status</th></tr></thead>
          <tbody id="inventoryBody"></tbody>
        </table>
      </div>
    </div>
    <div class="glass-card" style="padding:20px;margin-top:20px">
      <div class="section-label">🏆 Competitor Analysis</div>
      <div style="display:flex;gap:16px;flex-wrap:wrap;margin-top:12px">
        ${GS.competitors.map(c=>`<div class="glass-card" style="padding:14px;flex:1;min-width:150px">
          <div style="font-size:14px;font-weight:700">${c.name}</div>
          <div style="font-size:20px;font-weight:900;font-family:var(--font-mono);color:var(--text2)">${c.share}%</div>
          <div style="font-size:12px;color:${c.trend>0?'var(--green)':'var(--red)'}">${c.trend>0?'↑':'↓'} Market Share</div>
        </div>`).join('')}
        <div class="glass-card" style="padding:14px;flex:1;min-width:150px;border-color:var(--accent)">
          <div style="font-size:14px;font-weight:700;color:var(--accent)">${GS.brandName}</div>
          <div style="font-size:20px;font-weight:900;font-family:var(--font-mono);color:var(--accent)">${Math.max(5,100-GS.competitors.reduce((s,c)=>s+c.share,0))}%</div>
          <div style="font-size:12px;color:var(--green)">↑ Your Share</div>
        </div>
      </div>
    </div>
    <div style="text-align:right;margin-top:24px">
      <button class="btn-primary" onclick="completeStage9()">Fashion Week →</button>
    </div>
  `;

  setTimeout(() => {
    // Revenue chart
    const chart = div.querySelector('#revenueChart');
    if(chart) {
      const items = [
        { label:'Revenue', val: GS.revenue, color:'var(--green)' },
        { label:'Expenses', val: GS.expenses, color:'var(--red)' },
        { label:'Profit', val: Math.max(0, profit), color:'var(--accent)' },
        { label:'Marketing', val: GS.marketingSpend, color:'var(--purple)' }
      ];
      const maxVal = Math.max(...items.map(i=>i.val), 1);
      chart.innerHTML = items.map(item => `
        <div class="bar-col">
          <div class="bar-fill" style="background:${item.color};height:${Math.max(4,item.val/maxVal*140)}px"></div>
          <div class="bar-label">${item.label}</div>
        </div>
      `).join('');
    }

    // Inventory
    const tbody = div.querySelector('#inventoryBody');
    if(tbody) {
      GS.designs.forEach(d => {
        const stock = GS.inventory[d.id] || 20;
        const sold = 20 - stock;
        const status = stock > 10 ? 'HIGH' : stock > 4 ? 'MED' : 'LOW';
        const row = document.createElement('tr');
        row.innerHTML = `
          <td>${d.parts[0]?.icon||'👗'} ${d.name}</td>
          <td class="fw-mono">${stock}</td>
          <td class="fw-mono">${fmt(GS.prices[d.id]||0)}</td>
          <td><span class="stock-badge stock-${status.toLowerCase()}">${status}</span></td>
        `;
        tbody.appendChild(row);
      });
    }
  }, 100);

  return div;
}

window.completeStage9 = function() {
  Audio.sfxClick();
  toast('Time for Fashion Week! 🎭', 'success', '👗');
  setTimeout(() => goToStage(10), 600);
};

// ============================================================
// STAGE 10 – FASHION WEEK FINALE
// ============================================================
function renderStage10() {
  const profit = GS.revenue - GS.expenses;
  const profitScore  = clamp(Math.round(profit / 1000), 0, 40);
  const popScore     = clamp(Math.round(GS.reputation / 2), 0, 30);
  const creativityScore = clamp(GS.designs.reduce((s,d)=>s+(d.stats.style||0),0) / Math.max(GS.designs.length,1) / 100 * 30, 0, 30);
  GS.finalScore = Math.round(profitScore + popScore + creativityScore);

  const grade = GS.finalScore >= 80 ? { g:'S', t:'Fashion Mogul', d:'An absolute icon. You built an empire from scratch!' } :
                GS.finalScore >= 65 ? { g:'A', t:'Rising Star', d:'Impressive debut! The industry is watching you.' } :
                GS.finalScore >= 50 ? { g:'B', t:'Promising Designer', d:'Good foundations. Season 2 will be even better!' } :
                GS.finalScore >= 35 ? { g:'C', t:'Fashion Learner', d:'Rough start, but you know what to improve next.' } :
                                      { g:'D', t:'Back to Basics', d:'Every legend had a stumble. Try again!' };

  const outfitEmojis = GS.designs.length > 0 ? GS.designs.map(d => d.parts[0]?.icon || '👗') : ['👗','💃','🥻'];

  const div = document.createElement('div');
  div.innerHTML = `
    <div class="stage-header">
      <div>
        <div class="stage-title">Fashion Week <span>Finale</span></div>
        <div class="stage-subtitle">The grand runway reveal of ${GS.brandName}</div>
      </div>
      <div class="stage-badge">Stage 10 of 10</div>
    </div>
    <div class="runway-stage" id="runwayStage">
      <div class="runway-lights" id="runwayLights"></div>
      <div class="runway-models">
        ${outfitEmojis.slice(0,3).map((e,i)=>`
          <div class="runway-model-figure">
            <span class="model-outfit">${e}</span>
            <div class="model-name">Look ${i+1}</div>
          </div>
        `).join('')}
      </div>
    </div>
    <div class="judges-scores" id="judgesScores">
      ${[
        {avatar:'👩‍⚖️',name:'Maya Kapoor',cat:'Profitability',score:Math.min(10,Math.round(profitScore/4)),comment:profit>0?'Financially sound strategy!':'Losses need to be addressed.'},
        {avatar:'👨‍🎨',name:'Étienne Blanc',cat:'Creativity',score:Math.min(10,Math.round(creativityScore/3)),comment:GS.designs.length>=3?'Diverse & bold collection!':'A bit limited in range.'},
        {avatar:'📱',name:'Zara Singh',cat:'Popularity',score:Math.min(10,Math.round(popScore/3)),comment:GS.reputation>=30?'The people love you!':'Build that following!'}
      ].map(j=>`<div class="glass-card judge-card">
        <div class="judge-avatar">${j.avatar}</div>
        <div class="judge-name">${j.name}<br><span style="font-size:11px;color:var(--text3)">${j.cat}</span></div>
        <div class="judge-score-display" id="score_${j.cat.split(' ')[0]}" style="opacity:0">${j.score}/10</div>
        <div class="judge-comment">${j.comment}</div>
      </div>`).join('')}
    </div>
    <div class="glass-card final-score-card">
      <div class="final-grade" id="finalGrade" style="opacity:0">${grade.g}</div>
      <div class="final-title" id="finalTitle" style="opacity:0">${grade.t}</div>
      <div class="final-desc">${grade.d}</div>
      <div style="font-size:14px;color:var(--text2);margin-bottom:20px">
        Final Score: <span style="color:var(--accent);font-weight:900;font-family:var(--font-mono)">${GS.finalScore}/100</span>
        &nbsp;|&nbsp; Revenue: <span style="color:var(--green)">${fmt(GS.revenue)}</span>
        &nbsp;|&nbsp; Followers: <span style="color:var(--pink)">${fmtNum(GS.followers)}</span>
      </div>
      <div style="display:flex;gap:12px;justify-content:center;flex-wrap:wrap">
        <button class="btn-primary" onclick="restartGame()">🔄 Play Again</button>
        <button class="btn-secondary" onclick="shareScore()">📤 Share Score</button>
      </div>
    </div>
  `;

  // Build runway lights
  setTimeout(() => {
    const lights = div.querySelector('#runwayLights');
    if(lights) {
      for(let i=0;i<12;i++) {
        const l = document.createElement('div');
        l.className = 'runway-light';
        lights.appendChild(l);
      }
    }
    // Animate scores in
    setTimeout(() => {
      div.querySelectorAll('.judge-score-display').forEach((el,i) => {
        setTimeout(() => { el.style.transition='opacity 0.5s'; el.style.opacity='1'; Audio.sfxSuccess(); }, i * 600);
      });
    }, 800);
    setTimeout(() => {
      const g = div.querySelector('#finalGrade');
      const t = div.querySelector('#finalTitle');
      if(g) { g.style.transition='opacity 0.8s,transform 0.8s'; g.style.opacity='1'; g.style.transform='scale(1)'; Audio.sfxCash(); }
      setTimeout(() => { if(t) { t.style.transition='opacity 0.6s'; t.style.opacity='1'; } }, 400);
    }, 2800);
  }, 100);

  Audio.startBGM('runway');
  return div;
}

window.restartGame = function() {
  Audio.sfxClick();
  // Reset state
  Object.assign(GS, {
    stage:0, money:50000, reputation:0, brandName:'', targetAudience:'', pricingTier:'',
    trendReport:{}, designs:[], currentDesign:{parts:[],color:'#d4a853'},
    manufacturer:'', fabricSource:'', productionQuality:100, productionDelay:0,
    storeTheme:'luxury', storeLighting:'warm', storeMusic:'jazz', conversionRate:55,
    prices:{}, discounts:{}, marketingSpend:0, followers:120, engagement:4.2,
    marketingBonus:1, customers:[], reviews:[], revenue:0, expenses:0, unitsSold:0,
    inventory:{}, finalScore:0
  });
  Audio.startBGM('menu');
  goToStage(1);
};

window.shareScore = function() {
  Audio.sfxClick();
  const text = `I scored ${GS.finalScore}/100 as a Fashion Mogul in Virtual Boutique Empire! 👗✨ Revenue: ${fmt(GS.revenue)}`;
  if(navigator.clipboard) {
    navigator.clipboard.writeText(text).then(() => toast('Score copied to clipboard!', 'success', '📋'));
  } else toast('Share: ' + text, 'info', '📤');
};

// ============================================================
// RANDOM EVENTS
// ============================================================
function triggerRandomEvent() {
  const e = RANDOM_EVENTS[rand(0, RANDOM_EVENTS.length - 1)];
  const overlay = document.getElementById('eventOverlay');
  if(!overlay) return;
  document.getElementById('eventIcon').textContent = e.icon;
  document.getElementById('eventTitle').textContent = e.title;
  document.getElementById('eventDesc').textContent = e.desc;
  const eff = document.getElementById('eventEffect');
  eff.textContent = e.effect;
  eff.className = `event-effect ${e.positive ? 'positive' : 'negative'}`;
  overlay.classList.remove('hidden');
  GS.money += e.money;
  GS.reputation = Math.max(0, GS.reputation + e.rep);
  if(e.positive) Audio.sfxSuccess(); else Audio.sfxError();
  updateHUD();
}

window.closeEvent = function() {
  Audio.sfxClick();
  document.getElementById('eventOverlay').classList.add('hidden');
};

// ============================================================
// ECONOMY TICKER
// ============================================================
function buildEconomyTicker() {
  const ticker = document.createElement('div');
  ticker.className = 'economy-ticker';
  ticker.id = 'economyTicker';
  document.body.appendChild(ticker);
  updateEconomyTicker();
  setInterval(updateEconomyTicker, 8000);
}

function updateEconomyTicker() {
  const ticker = document.getElementById('economyTicker');
  if(!ticker) return;
  // Fluctuate prices
  Object.keys(GS.economy).forEach(k => {
    GS.economy[k] = Math.round(GS.economy[k] * (0.95 + Math.random() * 0.1));
  });
  // Competitor shares
  GS.competitors.forEach(c => {
    c.share = clamp(c.share + (Math.random() > 0.5 ? 1 : -1), 5, 35);
    c.trend = Math.random() > 0.5 ? 1 : -1;
  });
  ticker.innerHTML = Object.entries(GS.economy).map(([k,v]) => {
    const up = Math.random() > 0.5;
    return `<div class="ticker-item">🧵 ${k.toUpperCase()} <span class="${up?'ticker-up':'ticker-down'}">${up?'▲':'▼'} ₹${v}</span></div>`;
  }).join('') + GS.competitors.map(c =>
    `<div class="ticker-item">🏢 ${c.name} <span class="${c.trend>0?'ticker-up':'ticker-down'}">${c.trend>0?'▲':'▼'} ${c.share}%</span></div>`
  ).join('');
}

// ============================================================
// GUIDE MODAL
// ============================================================
window.closeGuide = function() {
  Audio.sfxClick();
  document.getElementById('guideModal').classList.add('hidden');
};

// ============================================================
// THEME TOGGLE
// ============================================================
function toggleTheme() {
  const html = document.documentElement;
  const isDark = html.getAttribute('data-theme') === 'dark';
  html.setAttribute('data-theme', isDark ? 'light' : 'dark');
  document.getElementById('themeBtn').textContent = isDark ? '☀️' : '🌙';
  Audio.sfxClick();
}

// ============================================================
// LOADER SEQUENCE
// ============================================================
function runLoader() {
  const fill = document.getElementById('loaderFill');
  const status = document.getElementById('loaderStatus');
  const msgs = [
    'Stitching your empire...',
    'Sourcing premium fabrics...',
    'Setting up the runway...',
    'Hiring top designers...',
    'Briefing the judges...',
    'Opening the doors...'
  ];
  let progress = 0, msgIdx = 0;

  const interval = setInterval(() => {
    progress += rand(8, 18);
    if(progress >= 100) progress = 100;
    fill.style.width = progress + '%';

    const newMsgIdx = Math.min(Math.floor(progress / 20), msgs.length - 1);
    if(newMsgIdx !== msgIdx) {
      msgIdx = newMsgIdx;
      status.style.opacity = '0';
      setTimeout(() => { status.textContent = msgs[msgIdx]; status.style.transition='opacity 0.3s'; status.style.opacity='1'; }, 200);
    }

    if(progress >= 100) {
      clearInterval(interval);
      setTimeout(() => {
        const loader = document.getElementById('loader');
        loader.style.transition = 'opacity 0.8s, transform 0.8s';
        loader.style.opacity = '0';
        loader.style.transform = 'scale(1.05)';
        setTimeout(() => {
          loader.classList.add('hidden');
          const app = document.getElementById('app');
          app.classList.remove('hidden');
          app.style.opacity = '0';
          app.style.transition = 'opacity 0.6s';
          setTimeout(() => { app.style.opacity = '1'; }, 50);
          goToStage(1);
          // Show guide on first launch
          setTimeout(() => {
            document.getElementById('guideModal').classList.remove('hidden');
          }, 800);
        }, 800);
      }, 400);
    }
  }, 120);
}

// ============================================================
// INIT
// ============================================================
document.addEventListener('DOMContentLoaded', () => {
  Audio.init();

  // Mute button
  document.getElementById('muteBtn').addEventListener('click', () => {
    const m = Audio.toggleMute();
    document.getElementById('muteBtn').textContent = m ? '🔇' : '🔊';
  });

  document.getElementById('themeBtn').addEventListener('click', toggleTheme);

  document.getElementById('guideBtn').addEventListener('click', () => {
    Audio.sfxClick();
    document.getElementById('guideModal').classList.remove('hidden');
  });

  // CRITICAL: browsers block audio until a user gesture fires.
  // Unlock + start BGM on the very first interaction.
  function unlockAudio() {
    Audio.startBGM('menu');
    document.body.removeEventListener('click',    unlockAudio);
    document.body.removeEventListener('touchend', unlockAudio);
    document.body.removeEventListener('keydown',  unlockAudio);
  }
  document.body.addEventListener('click',    unlockAudio);
  document.body.addEventListener('touchend', unlockAudio);
  document.body.addEventListener('keydown',  unlockAudio);

  buildEconomyTicker();
  buildStageIndicators();
  runLoader();
});