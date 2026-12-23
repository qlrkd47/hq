/* =========================================================
   AI비서 작전 본부 — 앱 로직
   동기화 백엔드: MantleDB (무인증 · CORS 허용 JSON KV)
   ========================================================= */
(function () {
  'use strict';

  /* ── 설정 ───────────────────────────────────────────── */
  const API = 'https://mantledb.sh/v2/hq-6f2c9d7a1b';
  const K_MSG = 'messages';
  const K_MIS = 'missions';
  const POLL_MS = 10000;
  const MAX_MSGS = 300;
  const MAX_TEXT = 2000;
  const LS = {
    msg: 'hq.messages.v1',
    mis: 'hq.missions.v1',
    sender: 'hq.sender.v1',
    last: 'hq.lastSync.v1'
  };
  const TZ = 'Asia/Seoul';
  const OWNERS = ['피클', '키링', '버드'];
  // 예전 이름(2026-12-23 이전) 데이터 호환 — '비광' → '피클', '부이' → '버드'
  const OWNER_ALIAS = { '비광': '피클', '부이': '버드' };

  const SENDER_CLASS = { '박효정': 'user', '피클': 'pickle', '키링': 'keyring', '버드': 'bird' };
  const SENDER_INITIAL = { '박효정': '박', '피클': '피', '키링': '키', '버드': '버' };
  const MENTION_CLASS = { '피클': 'm-pickle', '키링': 'm-keyring', '버드': 'm-bird', '전체': 'm-all' };

  const WELCOME = {
    sender: '피클',
    text: 'AI비서 작전 본부 다크모드 가동 완료! 지시하실 일 있으면 @피클, @키링, @버드, @전체로 편하게 남겨 주세요.'
  };
  const BIRD_GREETING = {
    sender: '버드',
    text: '버드입니다. 오늘부터 이 본부에서 함께합니다. 폰에서든 PC에서든 여기 남겨 주시면 바로 확인할게요.'
  };

  /* ── 작전 본부에 글 올리는 방법 (미션 보드 맨 위 안내 카드) ──
     버드(네이버 Bird)·키링이 그대로 읽고 따라 할 수 있도록
     '전체 복사' 버튼 하나로 이 글 전문이 복사된다. */
  const GUIDE_ID = 'guide-how-to-upload';
  const GUIDE_TITLE = '작전 본부에 글 올리는 방법';
  const GUIDE_TEXT = `작전 본부에 글 올리는 방법 — 피클 · 키링 · 버드 공통

■ 저장소
· https://github.com/qlrkd47/hq  (main 브랜치, 공개 저장소)
· 화면 주소: https://qlrkd47.github.io/hq/

■ ① 사진 zip 올리기
· 사진은 화면에 싣지 않고 zip 하나로 넣는다.
· 경로: assets/photos/{id}-photos.zip — {id}는 아래 원고의 id와 똑같이.
· zip 안 파일 이름: photo1.jpg, photo2.jpg, photo3.jpg … (본문의 [사진 1], [사진 2] 순서와 같은 번호)
· zip 파일의 실제 바이트 수를 잰다 (아래 zipBytes에 적는다).

■ ② 원고 추가 — assets/articles.js
· window.HQ_ARTICLES = [ 바로 아래, 배열 맨 위에 객체 1개를 추가한다.
· 기존 92편은 고치거나 지우지 않는다.
· 아래 예시를 복사해 값만 바꾼다 (그대로 유효한 형식):

  {
    "id": "example-drama-ep1-2026-12-24",
    "title": "제목｜검색어 되는 핵심 단어를 앞에, 40자 안팎",
    "tags": ["태그1", "태그2", "태그3", "태그4", "태그5", "태그6", "태그7", "태그8"],
    "body": "첫 줄\\n둘째 줄\\n\\n[사진 1]\\n사진 출처: OO\\n\\n■ 소제목\\n본문 …\\n",
    "date": "2026-12-24",
    "category": "방송·연예",
    "label": "짧은 이름",
    "media": "사진 설명 3장",
    "photoCount": 3,
    "zipUrl": "./assets/photos/example-drama-ep1-2026-12-24-photos.zip",
    "zipBytes": 123456
  },

· id: 영문 소문자·숫자·하이픈. zip 파일 이름의 {id}와 반드시 같게.
· tags: 정확히 8개, 큰따옴표 문자열.
· body: 줄바꿈은 전부 \\n 로 쓴다 (실제 줄바꿈 금지). 사진 자리는 [사진 1], [사진 2] …
· date: YYYY-MM-DD / category: 방송·연예 · 요리·내돈내산 · 여행·나들이 · 개미일기 중 하나.
· label: 카드에 붙는 짧은 이름 / media: 사진 설명(예: "SBS 공식 스틸 3장(…)") / photoCount: 사진 장수.
· zipUrl: "./assets/photos/{id}-photos.zip" 상대 경로 / zipBytes: zip 파일 바이트 수.
· 객체 끝 } 뒤에 쉼표(,)를 꼭 붙인다 (다음 원고와 이어지게).

■ ③ 캐시 버전 올리기 (PWA 갱신)
· index.html: ?v=20261223d 를 새 값으로 바꾼다 (style.css · articles.js · app.js 세 곳 모두, 예: ?v=20261224a).
· sw.js: VERSION = '2026-12-23.4' 를 새 값으로(예: '2026-12-24.1'), PRECACHE 안의 ?v= 세 개도 같은 값으로.
· index.html: 탭 배지 #count-drafts 숫자와 "원고 N편" 문구를 실제 편수로 맞춘다.

■ ④ 푸시하고 확인
· git pull --rebase
· git add assets/articles.js assets/photos/{id}-photos.zip index.html sw.js
· git commit -m "원고 추가: {제목} (N편) + 사진 zip, 캐시 v=새값"
· git push origin main
· 1~2분 뒤 https://qlrkd47.github.io/hq/ 에서 새 카드와 사진 zip 버튼을 확인한다.

■ 주의
· JSON 문법(쉼표·따옴표·\\n·대괄호)이 틀리면 원고 보관함 전체가 안 열린다. 푸시 전에 확인한다.
· 공개 페이지다. 전화번호·주소·계좌 같은 개인정보는 넣지 않는다.
· 발행은 사용자가 직접 한다. 여기까지는 '본부에 올려 두기'다.`;
  const GUIDE_MISSION = {
    id: GUIDE_ID,
    owner: '공통',
    kind: 'guide',
    state: '안내',
    title: GUIDE_TITLE,
    text: GUIDE_TEXT,
    done: false,
    createdAt: '2026-12-23T06:30:00.000Z',
    doneAt: null
  };
  function isGuide(m) { return !!m && (m.kind === 'guide' || m.id === GUIDE_ID); }
  function cloneGuide() { return Object.assign({}, GUIDE_MISSION); }

  const SEED_MISSIONS = [
    { owner: '피클', text: '김수현 대만 출국 글 원고·사진 준비 완료', done: true },
    { owner: '피클', text: '중드 《절월량: 달을 만났을 때》 원고·사진 준비 완료', done: true },
    { owner: '피클', text: '오늘 밤 21:50 《라이어》 11회 본방 챙기기', done: false },
    { owner: '키링', text: '네이버 로그인·블로그 발행 테스트', done: false }
  ];

  /* ── 상태 ───────────────────────────────────────────── */
  const CHAT = !!document.getElementById('messages');   // 톡방 화면이 남아 있을 때만 대화 기능을 건다
  const state = {
    tab: 'drafts',
    sender: localStorage.getItem(LS.sender) || '박효정',
    filter: 'all',
    messages: [],
    missions: [],
    sending: 0,
    booted: false,
    lastSync: null,
    status: 'loading',
    draftShown: 0
  };

  /* ── 유틸 ───────────────────────────────────────────── */
  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.prototype.slice.call((root || document).querySelectorAll(sel));

  function uid() {
    return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function richText(text) {
    return esc(text).replace(/@(피클|키링|버드|전체)/g, function (m, name) {
      return '<span class="mention ' + MENTION_CLASS[name] + '">' + m + '</span>';
    });
  }
  function fmtBytes(n) {
    if (!n || n < 1024) return (n || 0) + 'B';
    if (n < 1024 * 1024) return Math.round(n / 1024) + 'KB';
    return (n / (1024 * 1024)).toFixed(1) + 'MB';
  }
  function fmtTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ
      }).format(d);
    } catch (e) { return ''; }
  }
  function fmtDayTime(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return '';
    try {
      return new Intl.DateTimeFormat('ko-KR', {
        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: TZ
      }).format(d) + ' 기준';
    } catch (e) { return ''; }
  }
  function todayLabel() {
    try {
      return new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', timeZone: TZ }).format(new Date());
    } catch (e) { return ''; }
  }

  let toastTimer = null;
  function toast(msg, isErr) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.toggle('err', !!isErr);
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2400);
  }

  /* ── 서버 통신 ──────────────────────────────────────── */
  function timeoutSignal(ms) {
    if (typeof AbortController === 'undefined') return undefined;
    const c = new AbortController();
    setTimeout(function () { c.abort(); }, ms || 9000);
    return c.signal;
  }

  async function getJSON(key) {
    const res = await fetch(API + '/' + key + '?_=' + Date.now(), {
      method: 'GET',
      cache: 'no-store',
      signal: timeoutSignal()
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error('GET ' + key + ' → HTTP ' + res.status);
    return await res.json();
  }

  async function putJSON(key, value) {
    const res = await fetch(API + '/' + key, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(value),
      signal: timeoutSignal()
    });
    if (!res.ok) throw new Error('POST ' + key + ' → HTTP ' + res.status);
    return true;
  }

  /* ── 상태 저장 ──────────────────────────────────────── */
  function saveLocal() {
    try {
      localStorage.setItem(LS.msg, JSON.stringify(state.messages.slice(-MAX_MSGS)));
      localStorage.setItem(LS.mis, JSON.stringify(state.missions));
    } catch (e) { /* 저장 공간 부족 등은 무시 */ }
  }
  function loadLocal() {
    try {
      const m = JSON.parse(localStorage.getItem(LS.msg) || 'null');
      const mi = JSON.parse(localStorage.getItem(LS.mis) || 'null');
      if (Array.isArray(m)) state.messages = m;
      if (Array.isArray(mi)) state.missions = normalizeMissions(mi);
    } catch (e) { /* 무시 */ }
  }

  function setStatus(kind, text) {
    state.status = kind;
    const badge = $('#sync-badge');
    badge.classList.remove('is-loading', 'is-ok', 'is-error');
    badge.classList.add('is-' + kind);
    $('.sync-text', badge).textContent = text;
    if (kind === 'ok') {
      state.lastSync = new Date();
      try { localStorage.setItem(LS.last, state.lastSync.toISOString()); } catch (e) {}
    }
    const foot = $('#foot-sync');
    const sub = $('#chat-sub');   // 톡방 화면이 있을 때만 있는 요소
    const setSub = function (t) { if (sub) sub.textContent = t; };
    if (kind === 'ok') {
      const t = fmtTime(state.lastSync.toISOString());
      if (foot) foot.textContent = '서버 동기화 ' + t + ' · 10초마다 자동 확인';
      setSub('폰 · PC 어디서 열어도 같은 대화 · 마지막 확인 ' + t);
    } else if (kind === 'error') {
      if (foot) foot.textContent = '서버 연결 실패 · 이 기기에만 저장 중';
      setSub('서버에 연결하지 못했습니다. 새로고침을 눌러 주세요.');
    } else {
      if (foot) foot.textContent = '동기화 준비 중';
      setSub('폰 · PC 어디서 열어도 같은 대화');
    }
  }

  /* ── 초기 데이터 ────────────────────────────────────── */
  function defaultMessages() {
    const now = Date.now();
    return [
      { id: 'seed-welcome', sender: WELCOME.sender, text: WELCOME.text, at: new Date(now - 60000).toISOString() },
      { id: 'seed-bird', sender: BIRD_GREETING.sender, text: BIRD_GREETING.text, at: new Date(now - 30000).toISOString() }
    ];
  }
  function defaultMissions() {
    const now = new Date().toISOString();
    const seeds = SEED_MISSIONS.map(function (m, i) {
      return {
        id: 'seed-m' + (i + 1),
        owner: m.owner,
        text: m.text,
        done: !!m.done,
        createdAt: now,
        doneAt: m.done ? now : null
      };
    });
    return [cloneGuide()].concat(seeds);
  }

  /* 예전 이름으로 저장된 미션을 새 이름으로 바꾸고, 안내 카드가 없으면 맨 위에 끼워 넣는다 */
  function normalizeMissions(list) {
    const guides = [];
    const tasks = [];
    let seenGuide = false;
    (Array.isArray(list) ? list : []).forEach(function (m) {
      if (!m || typeof m !== 'object') return;
      const n = Object.assign({}, m, { owner: OWNER_ALIAS[m.owner] || m.owner });
      if (isGuide(n)) {
        if (seenGuide) return;
        seenGuide = true;
        guides.push(n);
      } else {
        tasks.push(n);
      }
    });
    if (!seenGuide) guides.push(cloneGuide());
    return guides.concat(tasks);
  }

  async function boot() {
    loadLocal();
    renderAll();
    setStatus('loading', '연결 중…');

    try {
      const remote = await Promise.all([CHAT ? getJSON(K_MSG) : Promise.resolve(null), getJSON(K_MIS)]);

      let needMsgSeed = false;
      let needMisSeed = false;

      if (CHAT) {
        if (remote[0] && Array.isArray(remote[0].messages)) {
          state.messages = remote[0].messages;
        } else {
          state.messages = defaultMessages();
          needMsgSeed = true;
        }
      }
      if (remote[1] && Array.isArray(remote[1].missions)) {
        state.missions = normalizeMissions(remote[1].missions);
        // 예전 이름이나 빠진 안내 카드를 정리한 결과가 서버와 다르면 서버 쪽도 고쳐 둔다
        if (JSON.stringify(state.missions) !== JSON.stringify(remote[1].missions)) needMisSeed = true;
      } else {
        state.missions = defaultMissions();
        needMisSeed = true;
      }

      renderAll();
      saveLocal();
      setStatus('ok', '연결됨');

      if (needMsgSeed) await putJSON(K_MSG, { messages: state.messages, updatedAt: new Date().toISOString() });
      if (needMisSeed) await putJSON(K_MIS, { missions: state.missions });
    } catch (err) {
      console.warn('[HQ] 초기 동기화 실패:', err && err.message);
      if (!state.messages.length) state.messages = defaultMessages();
      if (!state.missions.length) state.missions = defaultMissions();
      renderAll();
      saveLocal();
      setStatus('error', '오프라인');
    }
    state.booted = true;
    scrollChatToEnd(true);
  }

  /* ── 새로고침 / 폴링 ────────────────────────────────── */
  let refreshing = false;
  async function refresh(opts) {
    opts = opts || {};
    if (refreshing) return;
    if (opts.manual) {
      setStatus('loading', '동기화 중…');
      $('#btn-refresh').classList.add('spin');
    }
    refreshing = true;
    try {
      const remote = await Promise.all([CHAT ? getJSON(K_MSG) : Promise.resolve(null), getJSON(K_MIS)]);
      if (remote[0] && Array.isArray(remote[0].messages) && state.sending === 0) {
        const incoming = remote[0].messages;
        if (JSON.stringify(incoming) !== JSON.stringify(state.messages)) {
          state.messages = incoming;
          renderMessages();
          scrollChatToEnd();
        }
      }
      if (remote[1] && Array.isArray(remote[1].missions)) {
        const incoming = normalizeMissions(remote[1].missions);
        if (JSON.stringify(incoming) !== JSON.stringify(state.missions)) {
          state.missions = incoming;
          renderMissions();
        }
      }
      saveLocal();
      setStatus('ok', '연결됨');
      if (opts.manual) toast('서버에서 최신 상태를 불러왔어요');
    } catch (err) {
      console.warn('[HQ] 새로고침 실패:', err && err.message);
      setStatus('error', '오프라인');
      if (opts.manual) toast('서버에 연결하지 못했어요. 이 기기 저장분을 보여 줍니다.', true);
    } finally {
      refreshing = false;
      setTimeout(function () { $('#btn-refresh').classList.remove('spin'); }, 260);
    }
  }

  setInterval(function () {
    if (document.hidden) return;
    if (state.sending > 0) return;
    refresh({});
  }, POLL_MS);

  /* ── 새로고침 버튼: 화면·원고까지 실제로 새로 받아온다 ── */
  let hardReloading = false;
  function hardRefresh() {
    if (hardReloading) return;
    hardReloading = true;
    setStatus('loading', '최신 화면 불러오는 중…');
    $('#btn-refresh').classList.add('spin');
    toast('최신 화면·원고를 다시 불러옵니다…');

    // 현재 보고 있던 탭을 유지하면서, 문서 캐시를 우회하는 새 주소로 이동한다
    const target = location.pathname + '?v=' + Date.now() + '&tab=' + state.tab;
    let moved = false;
    function go() {
      if (moved) return;
      moved = true;
      location.replace(target);
    }

    // 서비스 워커 캐시·등록부터 갱신하고, 늦어져도 1.5초 뒤에는 무조건 새 화면으로
    setTimeout(go, 1500);
    try {
      if (!('serviceWorker' in navigator)) { go(); return; }
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) return go();
        const clearCaches = function () {
          if (!window.caches) return Promise.resolve();
          return caches.keys().then(function (keys) {
            return Promise.all(keys.map(function (k) {
              if (k.indexOf('hq-') === 0) return caches.delete(k);
            }));
          });
        };
        // 새 워커가 대기 중이면 바로 활성화 요청
        if (reg.waiting) reg.waiting.postMessage('SKIP_WAITING');
        return Promise.all([
          reg.update().catch(function () {}),
          clearCaches().catch(function () {})
        ]);
      }).catch(function () {}).then(go);
    } catch (e) {
      go();
    }
  }

  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) refresh({});
  });

  /* ── 탭 ─────────────────────────────────────────────── */
  function switchTab(tab) {
    if (tab !== 'drafts' && tab !== 'missions') tab = 'drafts';
    state.tab = tab;
    $$('.tab').forEach(function (b) { b.classList.toggle('is-active', b.dataset.tab === tab); });
    $$('.tabbar-btn').forEach(function (b) { b.classList.toggle('is-active', b.dataset.tab === tab); });
    $$('.panel').forEach(function (p) { p.classList.toggle('is-active', p.id === 'panel-' + tab); });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (tab === 'chat') scrollChatToEnd(true);
  }

  /* ── 톡방 렌더 ──────────────────────────────────────── */
  function renderMessages() {
    const box = $('#messages');
    if (!box) return;
    const list = state.messages;
    box.innerHTML = '';

    if (!list.length) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '아직 대화가 없습니다. 아래에서 첫 지시를 남겨 주세요.';
      box.appendChild(empty);
    }

    const frag = document.createDocumentFragment();
    list.forEach(function (m) {
      const sender = SENDER_CLASS[m.sender] ? m.sender : '피클';
      const cls = SENDER_CLASS[sender];
      const wrap = document.createElement('div');
      wrap.className = 'msg s-' + cls + (m.sender === '박효정' ? ' is-mine' : '') + (m.pending ? ' is-pending' : '') + (m.failed ? ' is-failed' : '');
      wrap.dataset.id = m.id;

      const av = document.createElement('span');
      av.className = 'avatar';
      av.textContent = SENDER_INITIAL[sender];

      const body = document.createElement('div');
      body.className = 'msg-body';

      const meta = document.createElement('div');
      meta.className = 'msg-meta';
      const who = document.createElement('b');
      who.textContent = sender;
      const time = document.createElement('time');
      time.dateTime = m.at || '';
      time.textContent = fmtTime(m.at) + (m.pending ? ' · 전송 중' : m.failed ? ' · 실패' : '');
      meta.appendChild(who);
      meta.appendChild(time);

      const bubble = document.createElement('div');
      bubble.className = 'bubble';
      bubble.innerHTML = richText(m.text);

      body.appendChild(meta);
      body.appendChild(bubble);

      if (m.failed) {
        const f = document.createElement('div');
        f.className = 'msg-fail';
        f.textContent = '서버로 보내지 못했습니다. 새로고침 후 다시 보내 주세요.';
        body.appendChild(f);
      }

      wrap.appendChild(av);
      wrap.appendChild(body);
      frag.appendChild(wrap);
    });
    box.appendChild(frag);

    const count = $('#msg-count');
    if (count) count.textContent = list.length + '개';
    scrollChatToEnd();
  }

  function scrollChatToEnd(force) {
    const box = $('#messages');
    if (!box) return;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
    if (force || nearBottom) box.scrollTop = box.scrollHeight;
  }

  /* ── 메시지 전송 ────────────────────────────────────── */
  async function sendMessage(rawText) {
    const text = String(rawText || '').trim().slice(0, MAX_TEXT);
    if (!text) { toast('보낼 내용을 적어 주세요', true); return; }

    const msg = {
      id: uid(),
      sender: state.sender,
      text: text,
      at: new Date().toISOString(),
      pending: true
    };
    state.messages.push(msg);
    state.sending++;
    renderMessages();
    scrollChatToEnd(true);

    try {
      const latest = await getJSON(K_MSG);
      let base = (latest && Array.isArray(latest.messages)) ? latest.messages.slice() : state.messages.filter(function (m) { return !m.pending; });
      base = base.filter(function (m) { return m && m.id !== msg.id; });
      const clean = { id: msg.id, sender: msg.sender, text: msg.text, at: msg.at };
      base.push(clean);
      base = base.slice(-MAX_MSGS);

      await putJSON(K_MSG, { messages: base, updatedAt: new Date().toISOString() });
      state.messages = base;
      saveLocal();
      renderMessages();
      setStatus('ok', '연결됨');
      scrollChatToEnd(true);
    } catch (err) {
      console.warn('[HQ] 전송 실패:', err && err.message);
      msg.pending = false;
      msg.failed = true;
      renderMessages();
      setStatus('error', '오프라인');
      toast('서버로 보내지 못했어요. 연결을 확인해 주세요.', true);
    } finally {
      state.sending--;
    }
  }

  /* ── 미션 렌더 ──────────────────────────────────────── */
  function ownerMeta(owner) {
    return {
      cls: SENDER_CLASS[owner] || 'pickle',
      initial: SENDER_INITIAL[owner] || '피'
    };
  }

  /* 작전 본부에 글 올리는 방법 — 미션 보드 맨 위 안내 카드 */
  function buildGuideCard(m) {
    const card = document.createElement('article');
    card.className = 'guide-card';
    card.dataset.id = m.id;

    const head = document.createElement('div');
    head.className = 'guide-head';

    const badge = document.createElement('span');
    badge.className = 'guide-badge';
    badge.textContent = m.state || '안내';

    const title = document.createElement('b');
    title.className = 'guide-title';
    title.textContent = m.title || GUIDE_TITLE;

    const who = document.createElement('span');
    who.className = 'guide-who';
    who.textContent = '공통 · 피클 · 키링 · 버드';

    const spacer = document.createElement('span');
    spacer.className = 'spacer';

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'copy-btn small guide-copy';
    copy.textContent = '전체 복사';
    copy.title = '글 올리는 방법 전문을 복사합니다 (버드·키링에게 그대로 전달)';
    copy.addEventListener('click', function () {
      copyText(m.text, copy, '복사했어요. 버드·키링에게 그대로 붙여 넣으세요.');
    });

    head.appendChild(badge);
    head.appendChild(title);
    head.appendChild(who);
    head.appendChild(spacer);
    head.appendChild(copy);
    card.appendChild(head);

    const pre = document.createElement('pre');
    pre.className = 'guide-text';
    pre.textContent = m.text;
    card.appendChild(pre);

    return card;
  }

  function renderMissions() {
    const board = $('#board');
    board.innerHTML = '';
    const filter = state.filter;

    const guides = state.missions.filter(isGuide);
    const tasks = state.missions.filter(function (m) { return !isGuide(m); });

    const visibleOwners = filter === 'all' || filter === 'done'
      ? OWNERS
      : OWNERS.filter(function (o) { return o === filter; });

    let totalDone = 0;
    tasks.forEach(function (m) { if (m.done) totalDone++; });
    $('#mission-sub').textContent = todayLabel() + ' · 남은 미션 ' + (tasks.length - totalDone) + '개 / 완료 ' + totalDone + '개' + (guides.length ? ' · 안내 ' + guides.length + '건' : '');

    let shown = 0;
    // 안내 카드는 '전체'와 '공통'에서 맨 위에, 보드 전체 폭으로 놓인다
    if (filter === 'all' || filter === '공통') {
      guides.forEach(function (m) { board.appendChild(buildGuideCard(m)); shown++; });
    }

    visibleOwners.forEach(function (owner) {
      let items = tasks.filter(function (m) { return m.owner === owner; });
      if (filter === 'done') items = items.filter(function (m) { return m.done; });
      if (items.length) shown += items.length;

      const meta = ownerMeta(owner);
      const col = document.createElement('section');
      col.className = 'column';
      col.dataset.owner = owner;

      const head = document.createElement('div');
      head.className = 'column-head';
      head.innerHTML = '<span class="avatar">' + esc(meta.initial) + '</span>' +
        '<b>' + esc(owner) + '</b>' +
        '<span class="count"></span>';
      $('.count', head).textContent = items.filter(function (m) { return !m.done; }).length + ' / ' + items.length;
      col.appendChild(head);

      const body = document.createElement('div');
      body.className = 'col-body';

      if (!items.length) {
        const e = document.createElement('div');
        e.className = 'col-empty';
        e.textContent = filter === 'done' ? '완료된 미션이 없어요' : '아직 미션이 없어요';
        body.appendChild(e);
      }

      items.forEach(function (m) {
        const card = document.createElement('article');
        card.className = 'mission' + (m.done ? ' is-done' : '');
        card.dataset.id = m.id;

        const labelText = m.title || m.text;
        const check = document.createElement('button');
        check.type = 'button';
        check.className = 'check';
        check.setAttribute('role', 'checkbox');
        check.setAttribute('aria-checked', m.done ? 'true' : 'false');
        check.setAttribute('aria-label', (m.done ? '완료 취소: ' : '완료 처리: ') + labelText);
        check.innerHTML = '<svg viewBox="0 0 24 24" fill="none"><path d="M4.5 12.5 9.5 17.5 19.5 6.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        check.addEventListener('click', function () { toggleMission(m.id); });

        const right = document.createElement('div');
        right.style.flex = '1';
        right.style.minWidth = '0';

        // 제목이 있는 지시형 미션(버드가 그대로 읽고 실행하는 카드)은 제목을 굵게, 본문은 줄바꿈 그대로
        if (m.title) {
          const ttl = document.createElement('div');
          ttl.className = 'mission-title';
          ttl.textContent = m.title;
          right.appendChild(ttl);
        }

        const txt = document.createElement('div');
        txt.className = 'mission-text';
        txt.textContent = m.text;

        const metaRow = document.createElement('div');
        metaRow.className = 'mission-meta';
        const span = document.createElement('span');
        span.textContent = m.done ? ('완료 · ' + fmtDayTime(m.doneAt || m.createdAt)) : ('대기 · ' + fmtDayTime(m.createdAt));
        metaRow.appendChild(span);

        const fullText = m.title ? (m.title + '\n\n' + m.text) : m.text;
        if (m.title || /\n/.test(m.text || '') || (m.text || '').length > 120) {
          const cp = document.createElement('button');
          cp.type = 'button';
          cp.className = 'copy-btn small mission-copy';
          cp.textContent = '내용 복사';
          cp.title = '미션 내용 전체를 복사합니다';
          cp.addEventListener('click', function () { copyText(fullText, cp, '복사했어요. 버드에게 그대로 붙여 넣으세요.'); });
          metaRow.appendChild(cp);
        }

        right.appendChild(txt);
        right.appendChild(metaRow);

        const del = document.createElement('button');
        del.type = 'button';
        del.className = 'del';
        del.setAttribute('aria-label', '미션 삭제: ' + labelText);
        del.title = '미션 삭제';
        del.textContent = '×';
        del.addEventListener('click', function () { deleteMission(m.id); });

        card.appendChild(check);
        card.appendChild(right);
        card.appendChild(del);
        body.appendChild(card);
      });

      col.appendChild(body);
      board.appendChild(col);
    });

    if (!shown && filter === 'done') {
      const e = document.createElement('div');
      e.className = 'empty';
      e.textContent = '아직 완료한 미션이 없어요. 카드를 눌러 하나씩 끝내 보세요.';
      board.appendChild(e);
    }

    const pending = tasks.filter(function (m) { return !m.done; }).length;
    const c = $('#count-missions');
    c.textContent = pending;
    c.hidden = pending === 0;
    $('#count-drafts').textContent = (window.HQ_ARTICLES || []).length;
  }

  async function toggleMission(id) {
    const current = state.missions.filter(function (m) { return m.id === id; })[0];
    if (!current) return;
    const nextDone = !current.done;

    state.missions = state.missions.map(function (m) {
      return m.id === id ? Object.assign({}, m, { done: nextDone, doneAt: nextDone ? new Date().toISOString() : null }) : m;
    });
    renderMissions();

    try {
      const latest = await getJSON(K_MIS);
      let base = (latest && Array.isArray(latest.missions)) ? latest.missions : state.missions;
      base = base.map(function (m) {
        return m.id === id ? Object.assign({}, m, { done: nextDone, doneAt: nextDone ? new Date().toISOString() : null }) : m;
      });
      await putJSON(K_MIS, { missions: base });
      state.missions = base;
      saveLocal();
      renderMissions();
      setStatus('ok', '연결됨');
    } catch (err) {
      console.warn('[HQ] 미션 저장 실패:', err && err.message);
      setStatus('error', '오프라인');
      toast('미션 저장에 실패했어요. 새로고침 후 다시 시도해 주세요.', true);
      refresh({});
    }
  }

  async function addMission(owner, text) {
    const clean = String(text || '').trim().slice(0, 120);
    if (!clean) return false;
    if (OWNERS.indexOf(owner) === -1) owner = '피클';

    const item = {
      id: uid(),
      owner: owner,
      text: clean,
      done: false,
      createdAt: new Date().toISOString(),
      doneAt: null
    };

    state.missions = state.missions.concat([item]);
    renderMissions();

    try {
      const latest = await getJSON(K_MIS);
      const base = (latest && Array.isArray(latest.missions)) ? latest.missions.slice() : state.missions;
      base.push(item);
      await putJSON(K_MIS, { missions: base });
      state.missions = base;
      saveLocal();
      renderMissions();
      setStatus('ok', '연결됨');
      return true;
    } catch (err) {
      console.warn('[HQ] 미션 추가 실패:', err && err.message);
      setStatus('error', '오프라인');
      toast('미션을 서버에 저장하지 못했어요.', true);
      return false;
    }
  }

  async function deleteMission(id) {
    const target = state.missions.filter(function (m) { return m.id === id; })[0];
    if (!target) return;
    if (!window.confirm('이 미션을 지울까요?\n\n' + target.text)) return;

    state.missions = state.missions.filter(function (m) { return m.id !== id; });
    renderMissions();

    try {
      const latest = await getJSON(K_MIS);
      const base = ((latest && Array.isArray(latest.missions)) ? latest.missions : state.missions)
        .filter(function (m) { return m.id !== id; });
      await putJSON(K_MIS, { missions: base });
      state.missions = base;
      saveLocal();
      renderMissions();
      setStatus('ok', '연결됨');
    } catch (err) {
      setStatus('error', '오프라인');
      toast('삭제를 서버에 반영하지 못했어요.', true);
      refresh({});
    }
  }

  /* ── 복사 ───────────────────────────────────────────── */
  async function copyText(text, btn, okMsg) {
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch (e) { ok = false; }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.top = '-1000px';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch (e) { ok = false; }
    }

    if (ok) {
      toast(okMsg || '복사했어요. 네이버 블로그에 붙여 넣으세요.');
      if (btn) {
        const label = btn.dataset.label || btn.textContent.trim();
        btn.dataset.label = label;
        btn.classList.add('is-done');
        btn.textContent = '복사됨 ✓';
        setTimeout(function () {
          btn.classList.remove('is-done');
          btn.textContent = btn.dataset.label;
        }, 1500);
      }
    } else {
      toast('복사가 막혔어요. 본문을 길게 눌러 직접 선택해 주세요.', true);
    }
  }

  /* ── 원고 보관함 (10편씩 끊어서 그린다) ─────────────── */
  const DRAFT_PAGE = 10;

  function buildDraftCard(a) {
      const card = document.createElement('article');
      card.className = 'draft';

      const top = document.createElement('div');
      top.className = 'draft-top';
      top.innerHTML =
        '<span class="badge">' + esc(a.category || '방송·연예') + '</span>' +
        '<span class="badge date">' + esc(a.date) + '</span>' +
        '<span class="badge media">사진 ' + esc(a.media || '') + '</span>' +
        '<span class="spacer"></span>' +
        '<span class="badge date">태그 ' + (a.tags || []).length + '개</span>';
      card.appendChild(top);

      const titleRow = document.createElement('div');
      titleRow.className = 'title-row';
      const h3 = document.createElement('h3');
      h3.textContent = a.title;
      const copyTitle = document.createElement('button');
      copyTitle.type = 'button';
      copyTitle.className = 'copy-btn small';
      copyTitle.textContent = '제목 복사';
      copyTitle.addEventListener('click', function () { copyText(a.title, copyTitle); });
      titleRow.appendChild(h3);
      titleRow.appendChild(copyTitle);
      card.appendChild(titleRow);

      const tagRow = document.createElement('div');
      tagRow.className = 'tag-row';
      (a.tags || []).forEach(function (t) {
        const s = document.createElement('span');
        s.className = 'tag';
        s.textContent = '#' + t;
        tagRow.appendChild(s);
      });
      const copyTags = document.createElement('button');
      copyTags.type = 'button';
      copyTags.className = 'copy-btn small';
      copyTags.textContent = '태그 전체 복사';
      copyTags.addEventListener('click', function () {
        copyText((a.tags || []).map(function (t) { return '#' + t; }).join(' '), copyTags);
      });
      tagRow.appendChild(copyTags);
      card.appendChild(tagRow);

      const bodyWrap = document.createElement('div');
      bodyWrap.className = 'draft-body-wrap';
      const pre = document.createElement('pre');
      pre.className = 'draft-body';
      pre.textContent = a.body;
      bodyWrap.appendChild(pre);
      card.appendChild(bodyWrap);

      const actions = document.createElement('div');
      actions.className = 'draft-actions';

      if (a.zipUrl) {
        const zip = document.createElement('a');
        zip.className = 'copy-btn zip-btn';
        zip.href = a.zipUrl;
        zip.setAttribute('download', a.zipUrl.split('/').pop());
        zip.setAttribute('rel', 'noopener');
        zip.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.5v11M7.5 10 12 14.5 16.5 10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 16.5v2a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>사진 zip 받기';
        if (a.photoCount) {
          const cnt = document.createElement('span');
          cnt.className = 'zip-meta';
          cnt.textContent = a.photoCount + '장' + (a.zipBytes ? ' · ' + fmtBytes(a.zipBytes) : '');
          zip.appendChild(cnt);
        }
        actions.appendChild(zip);
      }

      const copyBody = document.createElement('button');
      copyBody.type = 'button';
      copyBody.className = 'copy-btn';
      copyBody.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2.5" stroke="currentColor" stroke-width="1.7"/><path d="M15 5.5H6.5A2 2 0 0 0 4.5 7.5V16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>본문 복사';
      copyBody.addEventListener('click', function () { copyText(a.body, copyBody); });
      actions.appendChild(copyBody);

      const copyAll = document.createElement('button');
      copyAll.type = 'button';
      copyAll.className = 'copy-btn';
      copyAll.innerHTML = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 6h14M5 12h14M5 18h9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>제목+태그+본문 복사';
      copyAll.addEventListener('click', function () {
        copyText(a.title + '\n\n' + a.body + '\n\n' + (a.tags || []).map(function (t) { return '#' + t; }).join(' '), copyAll);
      });
      actions.appendChild(copyAll);

      const toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'toggle-body';
      toggle.textContent = '본문 펼치기';
      toggle.addEventListener('click', function () {
        const open = bodyWrap.classList.toggle('is-open');
        toggle.textContent = open ? '본문 접기' : '본문 펼치기';
      });
      actions.appendChild(toggle);

      card.appendChild(actions);

      const note = document.createElement('p');
      note.className = 'draft-note';
      note.innerHTML = '<span>📎</span><span><b>사진은 저작권 때문에 화면에 싣지 않았습니다.</b> 위 <code class="draft-code">사진 zip 받기</code> 버튼으로 한 번에 내려받아, 본문의 <code class="draft-code">[사진1]</code> 자리에 넣고 발행하면 됩니다.</span>';
      card.appendChild(note);

    return card;
  }

  function renderDrafts() {
    const wrap = $('#drafts');
    if (!wrap) return;
    const articles = window.HQ_ARTICLES || [];
    wrap.innerHTML = '';

    if (!state.draftShown) state.draftShown = DRAFT_PAGE;
    const shown = Math.min(state.draftShown, articles.length);
    state.draftShown = shown;

    const frag = document.createDocumentFragment();
    for (let i = 0; i < shown; i++) frag.appendChild(buildDraftCard(articles[i]));
    wrap.appendChild(frag);

    const rest = articles.length - shown;
    if (rest > 0) {
      const step = Math.min(DRAFT_PAGE, rest);
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'draft-more';
      more.id = 'draft-more';
      more.innerHTML = '<span class="draft-more-label">이전 원고 더 보기</span>' +
        '<span class="draft-more-meta">' + step + '편 더 보기 · 남은 ' + rest + '편</span>';
      more.addEventListener('click', function () {
        state.draftShown = Math.min(articles.length, shown + DRAFT_PAGE);
        renderDrafts();
        const first = $('#drafts').children[shown];
        if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
      wrap.appendChild(more);
    } else if (articles.length > DRAFT_PAGE) {
      const end = document.createElement('p');
      end.className = 'draft-end';
      end.textContent = '원고 ' + articles.length + '편을 모두 펼쳤습니다.';
      wrap.appendChild(end);
    }
  }

  /* ── 렌더 전체 ──────────────────────────────────────── */
  function renderAll() {
    if (CHAT) renderMessages();
    renderMissions();
    renderDrafts();
    if (CHAT) applySender();
  }

  function applySender() {
    $$('#sender-toggle button').forEach(function (b) {
      b.classList.toggle('is-active', b.dataset.sender === state.sender);
    });
  }

  /* 톡방 화면이 남아 있을 때만 대화 조작을 건다 */
  function bindChat() {
    $$('#sender-toggle button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.sender = b.dataset.sender;
        try { localStorage.setItem(LS.sender, state.sender); } catch (e) {}
        applySender();
        $('#msg-input').focus();
      });
    });

    $$('.mention-chip').forEach(function (b) {
      b.addEventListener('click', function () {
        const input = $('#msg-input');
        const tag = b.dataset.mention;
        const start = input.selectionStart == null ? input.value.length : input.selectionStart;
        const before = input.value.slice(0, start);
        const after = input.value.slice(start);
        const pad = before && !/\s$/.test(before) ? ' ' : '';
        input.value = before + pad + tag + ' ' + after;
        const pos = (before + pad + tag + ' ').length;
        input.focus();
        input.setSelectionRange(pos, pos);
        autoGrow(input);
      });
    });

    const input = $('#msg-input');
    input.addEventListener('input', function () { autoGrow(input); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        submitMessage();
      }
    });
    $('#btn-send').addEventListener('click', submitMessage);

    function submitMessage() {
      const text = input.value;
      if (!text.trim()) { toast('보낼 내용을 적어 주세요', true); return; }
      input.value = '';
      autoGrow(input);
      sendMessage(text);
    }

  }

  /* ── 이벤트 ─────────────────────────────────────────── */
  function bind() {
    $('#btn-refresh').addEventListener('click', function () { hardRefresh(); });

    $$('.tab').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });
    $$('.tabbar-btn').forEach(function (b) {
      b.addEventListener('click', function () { switchTab(b.dataset.tab); });
    });

    if (CHAT) bindChat();

    $$('#mission-filters .chip').forEach(function (b) {
      b.addEventListener('click', function () {
        state.filter = b.dataset.filter;
        $$('#mission-filters .chip').forEach(function (x) { x.classList.toggle('is-active', x === b); });
        renderMissions();
      });
    });

    $('#mission-form').addEventListener('submit', async function (e) {
      e.preventDefault();
      const textEl = $('#mission-input');
      const ownerEl = $('#mission-owner');
      const ok = await addMission(ownerEl.value, textEl.value);
      if (ok) {
        textEl.value = '';
        toast(ownerEl.value + '에게 미션을 추가했어요');
      }
      textEl.focus();
    });

    window.addEventListener('resize', function () { autoGrow($('#msg-input')); updatePlaceholder(); });
  }

  function updatePlaceholder() {
    const el = $('#msg-input');
    if (!el) return;
    el.placeholder = window.innerWidth <= 760
      ? '지시할 일을 남겨 주세요 (Enter 전송)'
      : '지시할 일을 남겨 주세요. (Enter 전송 · Shift+Enter 줄바꿈)';
  }

  function autoGrow(el) {
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 150) + 'px';
  }

  /* ── 웹 앱(PWA) ─────────────────────────────────────── */
  function registerServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function (err) {
      // 등록 실패해도 사이트는 그대로 동작한다 (캐시·오프라인 기능만 빠짐)
      console.warn('서비스 워커 등록 실패:', err);
    });
  }

  function initialTab() {
    const valid = ['drafts', 'missions'];
    let tab = null;
    try { tab = new URLSearchParams(location.search).get('tab'); } catch (e) { /* 무시 */ }
    if (!tab && location.hash) tab = location.hash.replace('#', '');
    if (valid.indexOf(tab) !== -1) switchTab(tab);
  }

  /* ── 시작 ───────────────────────────────────────────── */
  document.addEventListener('DOMContentLoaded', function () {
    initialTab();
    bind();
    updatePlaceholder();
    boot();
    registerServiceWorker();
  });
})();
