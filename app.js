
(function() {
  const hour = new Date().getHours();
  const htmlEl = document.documentElement;
  const savedTheme = localStorage.getItem('pakjai_theme');
  if (savedTheme) {
    htmlEl.setAttribute('data-theme', savedTheme);
  } else if (hour >= 19 || hour < 6) {
    htmlEl.setAttribute('data-theme', 'dark');
  }

  const toggleBtn = document.getElementById('themeToggle');
  function syncIcon() {
    if (!toggleBtn) return;
    toggleBtn.textContent = htmlEl.getAttribute('data-theme') === 'dark' ? '☀️' : '🌙';
  }
  syncIcon();

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const next = htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      htmlEl.setAttribute('data-theme', next);
      localStorage.setItem('pakjai_theme', next);
      syncIcon();
    });
  }
})();

function openHelpline() {
  const m = document.getElementById('helplineModal');
  if (m) m.classList.add('open');
}
function closeHelpline() {
  const m = document.getElementById('helplineModal');
  if (m) m.classList.remove('open');
}
document.addEventListener('click', (e) => {
  const m = document.getElementById('helplineModal');
  if (m && e.target === m) m.classList.remove('open');
});

function playSoftChime() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(528, ctx.currentTime);
    gain.gain.setValueAtTime(0.001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.06, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 1.15);
  } catch (e) {}
}

// Online Presence & Matchmaking Bus across open tabs/windows on the same origin
(function() {
  const TAB_ID = 'tab_' + Math.random().toString(36).slice(2, 10);
  const STORAGE_KEY = 'pakjai_online_peers_v1';
  const CHANNEL_NAME = 'pakjai_matchmaking_channel_v1';

  const channel = ('BroadcastChannel' in window) ? new BroadcastChannel(CHANNEL_NAME) : null;
  const listeners = new Set();

  function readPeers() {
    try {
      const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
      const now = Date.now();
      const active = {};
      for (const [id, info] of Object.entries(raw)) {
        if (info && now - info.lastSeen < 6500) {
          active[id] = info;
        }
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(active));
      return active;
    } catch (e) {
      return {};
    }
  }

  function writeMyState(patch) {
    const peers = readPeers();
    const prev = peers[TAB_ID] || {
      id: TAB_ID,
      role: 'vent',
      topic: 'เรื่องเรียน / การงาน',
      status: 'browsing',
      roomId: null,
      matchedWith: null,
      page: window.location.pathname.split('/').pop() || 'index.html'
    };
    peers[TAB_ID] = {
      ...prev,
      ...patch,
      id: TAB_ID,
      lastSeen: Date.now()
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(peers));
    } catch (e) {}
    return peers[TAB_ID];
  }

  function removeMyState() {
    try {
      const peers = readPeers();
      delete peers[TAB_ID];
      localStorage.setItem(STORAGE_KEY, JSON.stringify(peers));
    } catch (e) {}
  }

  function broadcast(type, payload) {
    const msg = { type, from: TAB_ID, payload, ts: Date.now() };
    if (channel) channel.postMessage(msg);
    try {
      localStorage.setItem('pakjai_bus_event', JSON.stringify(msg));
    } catch (e) {}
  }

  writeMyState({});
  setInterval(() => {
    const peers = readPeers();
    if (peers[TAB_ID]) writeMyState({});
    listeners.forEach(fn => fn({ type: 'tick', peers: readPeers() }));
  }, 2000);

  window.addEventListener('beforeunload', () => {
    const peers = readPeers();
    const me = peers[TAB_ID];
    if (me && me.roomId) {
      broadcast('peer_left', { roomId: me.roomId, leftId: TAB_ID });
    }
    removeMyState();
  });

  if (channel) {
    channel.onmessage = (ev) => {
      if (!ev.data || ev.data.from === TAB_ID) return;
      listeners.forEach(fn => fn(ev.data));
    };
  }

  window.addEventListener('storage', (ev) => {
    if (ev.key === 'pakjai_bus_event' && ev.newValue) {
      try {
        const msg = JSON.parse(ev.newValue);
        if (msg && msg.from !== TAB_ID) {
          listeners.forEach(fn => fn(msg));
        }
      } catch (e) {}
    } else if (ev.key === STORAGE_KEY) {
      listeners.forEach(fn => fn({ type: 'peers_updated', peers: readPeers() }));
    }
  });

  window.PakJaiBus = {
    tabId: TAB_ID,
    getPeers: readPeers,
    updateState: writeMyState,
    sendEvent: broadcast,
    onEvent(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    }
  };
})();
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getDatabase, ref, set, onValue, onDisconnect } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

const app = initializeApp({ databaseURL: "https://YOUR-PROJECT.firebaseio.com" });
const db = getDatabase(app);
const clientId = crypto.randomUUID();
const myRef = ref(db, `presence/pakjai/${clientId}`);

onDisconnect(myRef).remove();
const ping = () => set(myRef, { lastSeen: Date.now() });
ping();
setInterval(ping, 5000);

onValue(ref(db, "presence/pakjai"), (snap) => {
  const data = snap.val() || {};
  const now = Date.now();
  const onlineCount = Object.values(data).filter((u) => now - u.lastSeen < 15000).length;
  document.querySelector("#online-count").textContent = onlineCount;
});
