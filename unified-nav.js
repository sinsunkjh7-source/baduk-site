// ========================================================
// BKS Unified Settings Synchronization Engine
// ========================================================
(function() {
  'use strict';
  
  var SETTING_FAMILIES = {
    boardSkin: {
      canonical: 'bks_board_skin',
      keys: ['baduk_board_skin', 'teacher_board_skin', 'sandbox_board_skin', 'play_board_skin', 'omok_board_skin', 'alkkagi_board_skin'],
      defaultVal: 'wood',
      normalize: function(v) {
        if (!v || v === 'green') return 'darkwood';
        return String(v);
      }
    },
    stoneStyle: {
      canonical: 'bks_stone_style',
      keys: ['baduk_stone_style', 'teacher_stone_style', 'sandbox_stone_style', 'play_stone_style', 'omok_stone_style', 'alkkagi_stone_style'],
      defaultVal: 'classic',
      normalize: function(v) {
        return String(v || 'classic');
      }
    },
    theme: {
      canonical: 'bks_theme',
      keys: ['baduk_bg_theme', 'teacher_theme', 'sandbox_theme', 'play_theme', 'omok_theme', 'alkkagi_theme'],
      defaultVal: 'green',
      normalize: function(v, targetKey) {
        if (!v) v = 'green';
        var clean = String(v).replace(/^theme-/, '');
        if (targetKey === 'teacher_theme') {
          return 'theme-' + clean;
        }
        return clean;
      }
    },
    soundType: {
      canonical: 'bks_sound_type',
      keys: ['baduk_audio_type', 'sandbox_audio_type', 'play_audio_type', 'teacher_audio_type', 'omok_audio_type', 'alkkagi_audio_type'],
      defaultVal: 'classic',
      normalize: function(v) {
        return String(v || 'classic');
      }
    },
    volume: {
      canonical: 'bks_volume',
      keys: ['baduk_audio_volume', 'bks.site.volume', 'sandbox_audio_volume', 'play_audio_volume', 'omok_audio_volume', 'alkkagi_audio_volume'],
      defaultVal: '1.0',
      normalize: function(v) {
        var num = parseFloat(v);
        if (isNaN(num)) num = 1.0;
        if (num > 1.0 && num <= 100) num = num / 100;
        if (num < 0) num = 0;
        if (num > 1) num = 1;
        return String(num);
      }
    },
    showAtari: {
      canonical: 'bks_show_atari',
      keys: ['teacher_show_atari', 'sandbox_show_atari', 'play_show_atari'],
      defaultVal: 'true',
      normalize: function(v) {
        return (v === 'false' || v === false) ? 'false' : 'true';
      }
    },
    showSweat: {
      canonical: 'bks_show_sweat',
      keys: ['teacher_show_sweat', 'sandbox_show_sweat', 'play_show_sweat'],
      defaultVal: 'true',
      normalize: function(v) {
        return (v === 'false' || v === false) ? 'false' : 'true';
      }
    },
    showNumbers: {
      canonical: 'bks_show_numbers',
      keys: ['teacher_show_step_numbers', 'sandbox_show_numbers', 'play_show_numbers'],
      defaultVal: 'false',
      normalize: function(v) {
        return (v === 'true' || v === true) ? 'true' : 'false';
      }
    },
    coordMode: {
      canonical: 'bks_coord_mode',
      keys: ['teacher_coord_mode', 'sandbox_coord_mode', 'play_show_coords'],
      defaultVal: 'right-bottom',
      normalize: function(v, targetKey) {
        if (targetKey === 'play_show_coords') {
          return (v === 'none' || v === 'false') ? 'false' : 'true';
        }
        if (v === 'true') return 'right-bottom';
        if (v === 'false') return 'none';
        return String(v || 'right-bottom');
      }
    }
  };

  var KEY_TO_FAMILY = {};
  for (var fName in SETTING_FAMILIES) {
    if (Object.prototype.hasOwnProperty.call(SETTING_FAMILIES, fName)) {
      var fam = SETTING_FAMILIES[fName];
      KEY_TO_FAMILY[fam.canonical] = fam;
      for (var i = 0; i < fam.keys.length; i++) {
        KEY_TO_FAMILY[fam.keys[i]] = fam;
      }
    }
  }

  var isSyncing = false;
  var origSetItem = Storage.prototype.setItem;
  var origGetItem = Storage.prototype.getItem;

  function syncFamily(fam, value) {
    if (isSyncing) return;
    isSyncing = true;
    try {
      var cleanVal = fam.normalize(value, fam.canonical);
      origSetItem.call(localStorage, fam.canonical, cleanVal);
      for (var i = 0; i < fam.keys.length; i++) {
        var k = fam.keys[i];
        var mapped = fam.normalize(cleanVal, k);
        origSetItem.call(localStorage, k, mapped);
      }
    } catch (e) {
    } finally {
      isSyncing = false;
    }
  }

  Storage.prototype.setItem = function(key, value) {
    origSetItem.call(this, key, value);
    if (this === localStorage && !isSyncing) {
      var fam = KEY_TO_FAMILY[key];
      if (fam) {
        syncFamily(fam, value);
        try {
          window.dispatchEvent(new CustomEvent('bks-setting-changed', {
            detail: { key: key, value: value }
          }));
        } catch (_) {}
      }
    }
  };

  Storage.prototype.getItem = function(key) {
    var val = origGetItem.call(this, key);
    if (val !== null && val !== undefined) return val;
    if (this === localStorage) {
      var fam = KEY_TO_FAMILY[key];
      if (fam) {
        var cVal = origGetItem.call(this, fam.canonical);
        if (cVal !== null && cVal !== undefined) {
          var mapped = fam.normalize(cVal, key);
          try { origSetItem.call(this, key, mapped); } catch (_) {}
          return mapped;
        }
        for (var i = 0; i < fam.keys.length; i++) {
          var sVal = origGetItem.call(this, fam.keys[i]);
          if (sVal !== null && sVal !== undefined) {
            var mapped2 = fam.normalize(sVal, key);
            syncFamily(fam, sVal);
            return mapped2;
          }
        }
      }
    }
    return val;
  };

  function initAllSettings() {
    for (var fName in SETTING_FAMILIES) {
      if (Object.prototype.hasOwnProperty.call(SETTING_FAMILIES, fName)) {
        var fam = SETTING_FAMILIES[fName];
        var foundVal = origGetItem.call(localStorage, fam.canonical);
        if (foundVal === null || foundVal === undefined) {
          for (var i = 0; i < fam.keys.length; i++) {
            var v = origGetItem.call(localStorage, fam.keys[i]);
            if (v !== null && v !== undefined) {
              foundVal = v;
              break;
            }
          }
        }
        if (foundVal !== null && foundVal !== undefined) {
          syncFamily(fam, foundVal);
        } else if (fam.defaultVal !== undefined) {
          syncFamily(fam, fam.defaultVal);
        }
      }
    }
  }

  window.addEventListener('storage', function(e) {
    if (!e || !e.key) return;
    var fam = KEY_TO_FAMILY[e.key];
    if (fam && e.newValue !== null) {
      syncFamily(fam, e.newValue);
      try {
        window.dispatchEvent(new CustomEvent('bks-setting-changed', {
          detail: { key: e.key, value: e.newValue }
        }));
      } catch (_) {}
    }
  });

  try { initAllSettings(); } catch (_) {}

  window.BKSCommonSettings = {
    families: SETTING_FAMILIES,
    init: initAllSettings,
    sync: syncFamily,
    get: function(fName) {
      var fam = SETTING_FAMILIES[fName];
      if (!fam) return null;
      return origGetItem.call(localStorage, fam.canonical) || fam.defaultVal;
    },
    set: function(fName, val) {
      var fam = SETTING_FAMILIES[fName];
      if (!fam) return;
      syncFamily(fam, val);
    }
  };
})();

﻿(()=>{'use strict';const VERSION='20261119-settings-sync-v1';const TITLE='바둑스쿨 · 아이들의 성장 놀이터';const svg=(name)=>{const shapes={logout:'<path d="M9 4H4v16h5M14 8l4 4-4 4M8 12h10"/>',home:'<path d="M3 10 12 3l9 7v11h-6v-7H9v7H3Z"/>',menu:'<path d="M4 6h16M4 12h16M4 18h16"/>',settings:'<path d="m10 3-.7 3-2.5 1.4L4 6.5 2 10l2.2 2-0.1 3L2 17l2 3.5 2.9-.9L9.4 21l.6 2h4l.6-2 2.5-1.4 2.9.9 2-3.5-2.1-2 .1-3L22 10l-2-3.5-2.8.9L14.7 6 14 3Z"/><circle cx="12" cy="13" r="3"/>',pen:'<path d="m4 16-1 5 5-1L21 7l-4-4Z"/><path d="m14 6 4 4"/>'};return '<svg viewBox="0 0 24 24" aria-hidden="true">'+shapes[name]+'</svg>';};function boot(){if(window.BKSUnifiedNav)return;const body=document.body,path=location.pathname;const page=body.dataset.bksPage||(path.includes('/sandbox/')?'sandbox':path.includes('/games/curling/')?'curling':path.includes('/games/chess/')?'chess':path.includes('/games/janggi/')?'janggi':path.includes('/games/billiards/')?'billiards':path.includes('/games/2048/')?'g2048':path.includes('/games/flagmap/')?'flagmap':path.includes('/games/spotdiff/')?'spotdiff':path.includes('/games/maze/')?'maze':path.includes('/games/hidden/')?'hidden':path.includes('/games/memory/')?'memory':path.includes('/games/othello/')?'othello':path.includes('/games/yut/')?'yut':path.includes('/games/omok/')?'omok':path.includes('/games/alkkagi/')?'alkkagi':path.includes('/games/chosung/')?'chosung':path.includes('/games/play/')?'play':path.includes('/teacher/')?'teacher':'home');body.dataset.bksPage=page;const names={learning:'바둑 학습',home:'홈',chess:'체스',janggi:'장기',othello:'오델로',yut:'윷놀이',billiards:'당구',curling:'컬링',g2048:'2048',flagmap:'국기 퀴즈',spotdiff:'다른 그림',maze:'미로 찾기',hidden:'숨은 그림',memory:'메모리',sandbox:'놓아보기',omok:'오목',alkkagi:'알까기',chosung:'초성 퀴즈',teacher:'Teaching Zone',play:'바둑대국','star-rail':'우주 코스터','crystal-cave':'수정동굴 탐사열차','crystal-video':'수정동굴 1분 영상','coaster-run':'롤러코스터 어드벤처','story-gosa':'고사성어','story-hanja':'바둑 한자','story-nanga':'난가대국','story-gaero':'개로왕과 도림','story':'Story'};const local=(hash)=>page==='home'?hash:'/'+hash;const links=(items)=>items.map(([label,hash])=>'<a href="'+local(hash)+'" data-bks-route="'+hash+'">'+label+'</a>').join('');const header=document.createElement('header');header.className='bks-nav';header.innerHTML='<div class="bks-nav-inner"><a class="bks-brand" href="'+local('#home')+'" aria-label="바둑스쿨 홈"><img src="/assets/baduk_logo_final.png" width="1887" height="492" alt="JH 바둑스쿨"><small>badukschool.com</small></a><a class="bks-nav-btn bks-home" href="'+local('#home')+'">'+svg('home')+'<span>홈</span></a><nav class="bks-nav-links" id="bks-global-menu" aria-label="주 메뉴">'+links([['바둑 학습','#learn'],['바둑 대국','#play']])+'<a href="/sandbox/index.html" data-bks-program="sandbox">놓아보기</a><a href="'+local('#fun')+'" data-bks-route="#fun" class="bks-nav-link-fun" aria-label="EduFun"><span class="fun-word"><span class="fun-prefix">Edu</span><span class="fun-core"><svg class="fun-burst" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12.00,0.60 14.65,6.50 20.91,4.89 17.95,10.64 23.11,14.54 16.77,15.80 16.95,22.27 12.00,18.10 7.05,22.27 7.23,15.80 0.89,14.54 6.05,10.64 3.09,4.89 9.35,6.50" fill="#FFD84D" stroke="#C62828" stroke-width="1.5" stroke-linejoin="round"/></svg><span class="fun-text">Fun</span></span></span>'+'</a><a href="'+local('#story')+'" data-bks-route="#story">Story</a><a href="'+local('#community')+'" data-bks-route="#community">Community</a><a href="'+local('#teacher')+'" data-bks-route="#teacher">Teaching Zone</a><a class="bks-account-link bks-account-first" href="'+local('#signup')+'">회원가입</a><a class="bks-account-link bks-login" href="'+local('#login')+'">로그인</a><button class="bks-account-link bks-logout" type="button" disabled title="회원 로그인 기능 준비 중" aria-label="로그아웃 (회원 로그인 기능 준비 중)">로그아웃</button></nav><div class="bks-nav-actions"><button class="bks-nav-btn bks-menu-toggle" type="button" aria-controls="bks-global-menu" aria-expanded="false">'+svg('menu')+'<span>메뉴</span></button><button class="bks-nav-btn bks-tools-toggle" type="button" hidden aria-expanded="false">'+svg('pen')+'<span>판서</span></button><button class="bks-nav-btn bks-settings-toggle" type="button" aria-controls="bks-settings" aria-expanded="false">'+svg('settings')+'<span>설정</span></button></div></div>';/* direct EduFun link */const navStyleLink=document.querySelector('link[href*="unified-nav.css"]');const navStyleStamp=navStyleLink?new URL(navStyleLink.href,location.origin).searchParams.get('v'):'';const navAssetStamp=(navStyleStamp?navStyleStamp+'-':'')+VERSION;header.querySelectorAll('a').forEach(a=>{const raw=a.getAttribute('href')||'';let target=raw;if(a.dataset.bksRoute==='#teacher')target='/teacher/index.html';if(target.startsWith('/games/')||target.startsWith('/sandbox/')||target.startsWith('/teacher/')||(page!=='home'&&target.startsWith('/#'))){const u=new URL(target,location.origin);u.searchParams.set('ui',navAssetStamp);a.setAttribute('href',u.pathname+u.search+u.hash);}});const oldHeader=document.querySelector('body>.site-header');if(oldHeader)oldHeader.replaceWith(header);else body.insertBefore(header,body.firstChild);const scrim=document.createElement('div');scrim.className='bks-scrim';scrim.hidden=true;const panel=document.createElement('aside');panel.className='bks-settings';panel.id='bks-settings';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','bks-settings-title');panel.innerHTML='<div class="bks-settings-head"><h2 id="bks-settings-title" style="display:none">설정</h2><button type="button" class="bks-button" id="bks-fullscreen">전체 화면</button><button type="button" class="bks-button" data-bks-close>닫기</button></div><section class="bks-section"><div class="bks-field"><label for="bks-common-volume">프로그램 소리 <output id="bks-common-volume-val"></output></label><input id="bks-common-volume" type="range" min="0" max="100" step="1"><p class="bks-note">음량은 다른 프로그램에서도 이어집니다.</p></div></section><section class="bks-section"><div class="bks-program-settings"></div></section>';body.append(scrim,panel);const logoutButton=header.querySelector('.bks-logout');function syncSession(){let signedIn=false;try{signedIn=window.BKSRuntime?.mode==='server'&&window.BKSRuntime.status()?.authenticated===true;}catch{}logoutButton.disabled=!signedIn;logoutButton.title=signedIn?'로그아웃':'회원 로그인 기능 준비 중';logoutButton.setAttribute('aria-label',signedIn?'로그아웃':'로그아웃 (회원 로그인 기능 준비 중)');header.querySelectorAll('.bks-account-link:not(.bks-logout)').forEach(a=>a.hidden=signedIn);}logoutButton.addEventListener('click',async()=>{const runtime=window.BKSRuntime;if(logoutButton.disabled||runtime?.mode!=='server'||runtime.status()?.authenticated!==true)return;if(!window.confirm('로그아웃할까요? 저장하지 않은 진행 내용이 있다면 먼저 저장해 주세요.'))return;logoutButton.disabled=true;try{await runtime.logout();if(runtime.status()?.authenticated)throw new Error('session still active');window.dispatchEvent(new Event('bks-session-change'));location.assign(local('#login'));}catch{window.alert('로그아웃하지 못했습니다. 잠시 후 다시 시도해 주세요.');}finally{syncSession();}});window.addEventListener('bks-session-change',syncSession);syncSession();window.BKSRuntime?.ready?.then(syncSession).catch(()=>{});const menu=header.querySelector('.bks-nav-links'),menuBtn=header.querySelector('.bks-menu-toggle'),settingsBtn=header.querySelector('.bks-settings-toggle'),toolsBtn=header.querySelector('.bks-tools-toggle'),program=panel.querySelector('.bks-program-settings'),volume=panel.querySelector('#bks-common-volume'),volumeVal=panel.querySelector('#bks-common-volume-val'),fullBtn=panel.querySelector('#bks-fullscreen');let nativePanel=null,nativeVolume=null,palette=null,paletteMode='',nativeDraw=null,teacherAdapted=false,settingsOpen=false;const gate=()=>page==='teacher'&&!!document.querySelector('#pinGate:not([hidden])');const storeGet=k=>{try{return localStorage.getItem(k)}catch{return null}};const storeSet=(k,v)=>{try{localStorage.setItem(k,String(v))}catch{}};function closeMenus(){menu.removeAttribute('data-open');menuBtn.setAttribute('aria-expanded','false');header.querySelectorAll('.bks-nav-sub').forEach(e=>e.hidden=true);header.querySelectorAll('[data-bks-sub]').forEach(e=>e.setAttribute('aria-expanded','false'));syncScrim();}function syncScrim(){scrim.hidden=!(settingsOpen||menu.hasAttribute('data-open')||!!header.querySelector('.bks-nav-sub:not([hidden])'));}function hideOld(el){if(el)el.classList.add('bks-legacy-control');}function closeSettings(focus=true){settingsOpen=false;panel.hidden=true;document.body.classList.remove('bks-settings-open');if(nativePanel)nativePanel.hidden=true;settingsBtn.setAttribute('aria-expanded','false');syncScrim();[0,100,250].forEach(d=>setTimeout(()=>window.dispatchEvent(new Event('resize')),d));if(focus)settingsBtn.focus();}function foldPalette(){if(palette)palette.setAttribute('data-bks-folded','');toolsBtn.setAttribute('aria-expanded','false');}function updateTools(){if(page==='teacher'){if(toolsBtn)toolsBtn.hidden=true;return;}let allowed=!!palette&&!gate();if(paletteMode==='placement')allowed=allowed&&palette.style.display!=='none';toolsBtn.hidden=!allowed;if(!allowed)return;const active=paletteMode==='drawing'?!palette.hidden:paletteMode==='placement'?palette.style.display!=='none':true;toolsBtn.setAttribute('aria-pressed',String(active));toolsBtn.setAttribute('aria-expanded',String(active&&!palette.hasAttribute('data-bks-folded')));toolsBtn.title=paletteMode==='drawing'?(active?'판서 중 · 도구함 열기/접기':'판서 도구 열기'):'도구함 열기/접기';}function setupPalette(el,mode,button){palette=el;paletteMode=mode;nativeDraw=button||null;el.classList.add(mode==='placement'?'bks-placement-tools':'bks-palette');if(mode==='drawing'&&button)el.hidden=!button.classList.contains('active');el.setAttribute('data-bks-folded','');toolsBtn.querySelector('span').textContent=mode==='drawing'?'판서':mode==='placement'?'배치':'도구';const foot=document.createElement('div');foot.className='bks-palette-foot';foot.innerHTML='<button type="button" class="bks-button" data-fold>도구함 접기</button>'+(mode==='drawing'?'<button type="button" class="bks-button" data-end>판서 종료</button>':'');el.append(foot);foot.querySelector('[data-fold]').addEventListener('click',e=>{e.stopPropagation();foldPalette();});foot.querySelector('[data-end]')?.addEventListener('click',e=>{e.stopPropagation();if(nativeDraw&&!palette.hidden)nativeDraw.click();foldPalette();updateTools();});new MutationObserver(updateTools).observe(el,{attributes:true,attributeFilter:['hidden','style']});updateTools();}toolsBtn.addEventListener('click',e=>{e.stopPropagation();closeSettings(false);closeMenus();if(!palette||gate())return;if(paletteMode==='drawing'&&palette.hidden){nativeDraw?.click();palette.removeAttribute('data-bks-folded');}else palette.toggleAttribute('data-bks-folded');updateTools();});function chooseNativeVolume(){nativeVolume=nativePanel?.querySelector('#volumeSlider,#volRange')||null;if(nativeVolume){volume.max=nativeVolume.max||'100';const group=nativeVolume.closest('.volume-slider-row,.volume-slider-box');if(group){group.dataset.bksVolumeLegacy='';if(group.parentElement.classList.contains('setting-group'))group.parentElement.dataset.bksVolumeLegacy='';}nativeVolume.addEventListener('input',()=>{volume.value=nativeVolume.value;volumeVal.textContent=volume.value+'%';});const saved=storeGet('bks.site.volume');volume.value=saved!==null?Math.min(+volume.max,Math.round(+saved*100)):nativeVolume.value;}else volume.value=Math.round(+(storeGet('bks.site.volume')??storeGet('baduk_audio_volume')??1)*100);volumeVal.textContent=volume.value+'%';if(storeGet('bks.site.volume')!==null)applyVolume(false);}function applyVolume(save=true){const n=+volume.value/100;volumeVal.textContent=volume.value+'%';if(nativeVolume){nativeVolume.value=volume.value;nativeVolume.dispatchEvent(new Event('input',{bubbles:true}));}if(window.badukAudio?.setVolume)window.badukAudio.setVolume(n);if(save){storeSet('bks.site.volume',n);for(const k of ['baduk_audio_volume'])storeSet(k,n);}}volume.addEventListener('input',()=>applyVolume(true));function mountNative(el){nativePanel=el;el.hidden=true;const close=el.querySelector('#btnCloseSettings');if(close){const parent=close.parentElement;if(parent&&parent.children.length<6&&!parent.querySelector('input,select'))parent.classList.add('bks-native-heading');hideOld(close);}program.append(el);chooseNativeVolume();}function adaptTeacher(){if(teacherAdapted||gate())return;const el=document.getElementById('settingsModal');if(!el)return;teacherAdapted=true;program.replaceChildren();mountNative(el);if(toolsBtn)toolsBtn.hidden=true;document.getElementById('btnSaveSettings')?.addEventListener('click',()=>closeSettings());setTimeout(()=>window.dispatchEvent(new Event('resize')),50);}
function renderCommonSettings(container) {
  if (!container) return;
  container.innerHTML = '<div class="bks-settings-sec">' +
    '<div class="bks-settings-group" data-bks-family="theme">' +
      '<div class="bks-setting-label">배경 테마</div>' +
      '<div class="bks-opt-grid">' +
        '<button type="button" class="bks-opt-btn" data-val="green">시그니처 초록</button>' +
        '<button type="button" class="bks-opt-btn" data-val="forest">포레스트</button>' +
        '<button type="button" class="bks-opt-btn" data-val="cream">크림화이트</button>' +
        '<button type="button" class="bks-opt-btn" data-val="slate">모던 슬레이트</button>' +
      '</div>' +
    '</div>' +
    '<div class="bks-settings-group" data-bks-family="boardSkin">' +
      '<div class="bks-setting-label">바둑판 재질</div>' +
      '<div class="bks-opt-grid">' +
        '<button type="button" class="bks-opt-btn" data-val="wood">밝은 비자목</button>' +
        '<button type="button" class="bks-opt-btn" data-val="darkwood">진한 원목</button>' +
        '<button type="button" class="bks-opt-btn" data-val="sky">시원한 스카이</button>' +
      '</div>' +
    '</div>' +
    '<div class="bks-settings-group" data-bks-family="stoneStyle">' +
      '<div class="bks-setting-label">바둑알 디자인</div>' +
      '<div class="bks-opt-grid">' +
        '<button type="button" class="bks-opt-btn" data-val="classic">전통 클래식</button>' +
        '<button type="button" class="bks-opt-btn" data-val="gem">영롱한 보석</button>' +
        '<button type="button" class="bks-opt-btn" data-val="cute">귀여운 눈</button>' +
        '<button type="button" class="bks-opt-btn" data-val="cat">3D 고양이</button>' +
        '<button type="button" class="bks-opt-btn" data-val="galaxy">우주 은하</button>' +
        '<button type="button" class="bks-opt-btn" data-val="crystal">크리스탈 다이아</button>' +
      '</div>' +
    '</div>' +
    '<div class="bks-settings-group" data-bks-family="soundType">' +
      '<div class="bks-setting-label">착수음 종류</div>' +
      '<div class="bks-opt-grid">' +
        '<button type="button" class="bks-opt-btn" data-val="classic">경쾌한 바둑돌</button>' +
        '<button type="button" class="bks-opt-btn" data-val="deep">둔탁한 묵직</button>' +
        '<button type="button" class="bks-opt-btn" data-val="crisp">맑은 딸깍</button>' +
        '<button type="button" class="bks-opt-btn" data-val="pop">귀여운 퐁퐁</button>' +
      '</div>' +
    '</div>' +
  '</div>';
  syncCommonSettingsUI(container);
  container.querySelectorAll('.bks-opt-btn').forEach(function(btn) {
    btn.addEventListener('click', function() {
      var group = btn.closest('[data-bks-family]');
      if (!group) return;
      var fName = group.dataset.bksFamily;
      var val = btn.dataset.val;
      if (window.BKSCommonSettings) window.BKSCommonSettings.set(fName, val);
      syncCommonSettingsUI(container);
      if (fName === 'soundType' && window.badukAudio) {
        window.badukAudio.setSoundType(val);
        if (typeof window.badukAudio.playStone === 'function') window.badukAudio.playStone();
        else if (typeof window.badukAudio.playPlaceSound === 'function') window.badukAudio.playPlaceSound(1);
      }
    });
  });
}
function syncCommonSettingsUI(container) {
  if (!container) return;
  var families = ['theme', 'boardSkin', 'stoneStyle', 'soundType'];
  families.forEach(function(fName) {
    var curVal = window.BKSCommonSettings ? window.BKSCommonSettings.get(fName) : null;
    if (fName === 'theme' && curVal) curVal = curVal.replace(/^theme-/, '');
    var group = container.querySelector('[data-bks-family="' + fName + '"]');
    if (group) {
      group.querySelectorAll('.bks-opt-btn').forEach(function(btn) {
        btn.classList.toggle('active', btn.dataset.val === curVal);
      });
    }
  });
}
function adapt(){for(const a of [...document.querySelectorAll('a')])if(!header.contains(a)&&!a.closest('footer')&&/^(?:←\s*)?(?:🏠\s*)?홈(?:으로(?:\s*나가기)?|\s*화면으로 돌아가기)?$/.test(a.textContent.trim()))hideOld(a);for(const el of document.querySelectorAll('#btnOpenSettings,#btnOpenSettingsTurn'))hideOld(el);if(page==='teacher'){const n=document.createElement('p');n.className='bks-note';n.textContent='강사모드 진입 후 수업 환경 설정을 사용할 수 있습니다.';program.append(n);adaptTeacher();const g=document.getElementById('pinGate');if(g)new MutationObserver(()=>{if(!gate())adaptTeacher();updateTools();}).observe(g,{attributes:true,attributeFilter:['hidden','class','style']});return;}const native=document.getElementById('settingsPanel');if(native)mountNative(native);else renderCommonSettings(program);if(page==='sandbox'){const size=document.getElementById('sizeSelector');if(size){const section=document.createElement('section');section.className='card';const h=document.createElement('h3');h.textContent='바둑판 줄 수';section.append(h,size);program.insertBefore(section,program.firstChild);}const draw=document.getElementById('drawToolbar'),toggle=document.getElementById('btnToggleDrawing');if(draw&&toggle)setupPalette(draw,'drawing',toggle);}if(page==='omok'){const side=document.querySelector('.wrap>aside.panel'),bar=document.querySelector('.turn-bar');if(side){for(const id of ['btnUndo','btnRestart']){const b=document.getElementById(id);if(b&&bar){b.textContent=id==='btnUndo'?'무르기':'새로 시작';bar.append(b);}}for(const card of [...side.children])if(card.querySelector('h2')?.textContent.trim()==='조작')card.remove();const area=document.querySelector('.board-area');if(area){const menu=document.createElement('div');menu.className='bks-omok-menu';for(const id of ['modeSeg','colorSeg','diffSeg']){const card=document.getElementById(id)?.closest('.card');if(card)menu.append(card);}const more=document.createElement('details');more.className='bks-omok-more';const summary=document.createElement('summary');summary.textContent='규칙·도움말';const pop=document.createElement('div');pop.className='bks-omok-pop';pop.append(...side.children);more.append(summary,pop);menu.append(more);document.addEventListener('click',e=>{if(!more.open||more.contains(e.target))return;more.open=false;if(e.target.id==='board')e.stopPropagation();},true);area.prepend(menu);}else program.insertBefore(side,program.firstChild);}}if(page==='alkkagi'){const side=document.getElementById('alkkagiSidePanel'),col=document.querySelector('.board-col');if(side&&col){const wrap=document.createElement('div');wrap.className='bks-alk-main';col.parentElement.insertBefore(wrap,col);const status=document.createElement('div');status.className='bks-game-status';const turn=side.querySelector('.omok-turn-card'),actions=side.querySelector('.match-action-group');if(turn)status.append(turn);if(actions)status.append(actions);wrap.append(status,col);const custom=document.getElementById('alkkagiCustomBox');if(custom){if(side.querySelector('[data-formation].active')?.dataset.formation!=='custom')custom.style.display='none';body.append(custom);setupPalette(custom,'placement');}const menu=document.createElement('div');menu.className='bks-alk-menu';const group=(name,...items)=>{const g=document.createElement('div');g.className=name;g.append(...items.filter(Boolean));menu.append(g);return g;};const drop=(label,content)=>{const d=document.createElement('details');d.className='bks-alk-drop';const s=document.createElement('summary');s.textContent=label;const pop=document.createElement('div');pop.className='bks-alk-pop';if(content)pop.append(content);d.append(s,pop);menu.append(d);return d;};group('bks-alk-mode',document.getElementById('btnAlkkagiModeAi'),document.getElementById('btnAlkkagiModePvp'));for(const id of ['alkkagiColorBox','alkkagiDiffRow']){const el=document.getElementById(id);if(el)menu.append(el);}const formations=drop('진형',side.querySelector('.omok-options-card'));const showFormation=()=>{const on=formations.querySelector('[data-formation].active');formations.querySelector('summary').textContent='진형: '+(on?.dataset.formation==='custom'?'자유 배치':on?.textContent.trim()||'');};showFormation();formations.addEventListener('click',e=>{const picked=e.target.closest('[data-formation]');if(!picked)return;formations.open=false;showFormation();if(picked.dataset.formation==='custom')setTimeout(()=>{palette?.removeAttribute('data-bks-folded');updateTools();},0);});drop('조작법',side.querySelector('.omok-help-card'));document.addEventListener('pointerdown',e=>{for(const d of menu.querySelectorAll('details[open]'))if(!d.contains(e.target))d.open=false;},true);wrap.prepend(menu);if(custom){let last='';const place=()=>{const shown=custom.style.display!=='none'&&!custom.hasAttribute('data-bks-folded'),root=wrap.parentElement,size=Math.min(wrap.clientWidth-36,root.clientHeight-menu.offsetHeight-38,1020),room=(innerWidth-size)/2,beside=room>=300;if(beside){if(custom.parentElement!==body)body.append(custom);body.style.setProperty('--alk-left',Math.round(innerWidth/2+size/2+16)+'px');body.style.setProperty('--alk-width',Math.round(Math.min(420,room-28))+'px');}else if(custom.parentElement!==wrap)menu.after(custom);body.classList.toggle('bks-alk-beside',shown&&beside);const now=shown+' '+beside;if(now!==last){last=now;requestAnimationFrame(()=>window.dispatchEvent(new Event('resize')));}};new MutationObserver(place).observe(custom,{attributes:true,attributeFilter:['style','data-bks-folded']});window.addEventListener('resize',place);place();}document.getElementById('btnAlkkagiStartCustomMatch')?.addEventListener('click',()=>setTimeout(updateTools,0));}}}function openSettings(){closeMenus();foldPalette();if(page==='teacher'&&!gate())adaptTeacher();if(nativePanel){if(page==='teacher'){const b=document.getElementById('btnOpenSettings');if(nativePanel.hidden)b?.click();}nativePanel.hidden=false;}else{syncCommonSettingsUI(program);}settingsOpen=true;panel.hidden=false;document.body.classList.add('bks-settings-open');settingsBtn.setAttribute('aria-expanded','true');syncScrim();[0,100,250].forEach(d=>setTimeout(()=>window.dispatchEvent(new Event('resize')),d));panel.querySelector('[data-bks-close]').focus();}settingsBtn.addEventListener('click',e=>{e.stopPropagation();settingsOpen?closeSettings():openSettings();});panel.querySelector('[data-bks-close]').addEventListener('click',()=>closeSettings());scrim.addEventListener('click',e=>{e.stopPropagation();closeSettings(false);closeMenus();});for(const t of ['pointerdown','mousedown','touchstart','click']){panel.addEventListener(t,e=>e.stopPropagation());header.addEventListener(t,e=>e.stopPropagation());}panel.addEventListener('keydown',e=>{e.stopPropagation();if(e.key==='Tab'){const all=[...panel.querySelectorAll('button,input,select,a[href]')].filter(a=>!a.disabled&&a.getBoundingClientRect().height>0);const first=all[0],last=all[all.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&(settingsOpen||!scrim.hidden)){e.preventDefault();e.stopImmediatePropagation();const wasSettings=settingsOpen;const opener=header.querySelector('[data-bks-sub][aria-expanded="true"]')||menuBtn;closeSettings(false);closeMenus();(wasSettings?settingsBtn:opener).focus();}else if(e.key==='Escape'&&palette&&!palette.hasAttribute('data-bks-folded')){e.preventDefault();foldPalette();}},true);menuBtn.addEventListener('click',()=>{closeSettings(false);const will=!menu.hasAttribute('data-open');header.querySelectorAll('.bks-nav-sub').forEach(e=>e.hidden=true);menu.toggleAttribute('data-open',will);menuBtn.setAttribute('aria-expanded',String(will));syncScrim();});header.querySelectorAll('[data-bks-sub]').forEach(b=>b.addEventListener('click',()=>{const el=document.getElementById(b.getAttribute('aria-controls')),open=el.hidden;header.querySelectorAll('.bks-nav-sub').forEach(s=>s.hidden=true);header.querySelectorAll('[data-bks-sub]').forEach(s=>s.setAttribute('aria-expanded','false'));el.hidden=!open;b.setAttribute('aria-expanded',String(open));syncScrim();}));header.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{closeSettings(false);closeMenus();}));function active(){const hash=page==='home'?(location.hash||'#home'):page==='sandbox'?'sandbox':'#'+page;header.querySelectorAll('a').forEach(a=>{const yes=a.dataset.bksRoute===hash||a.dataset.bksProgram===hash;if(yes)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});header.querySelector('a[data-bks-route="#play"]')?.toggleAttribute('data-active',['#play-ai','#play-normal','#play'].includes(hash)||page==='play');header.querySelector('a[data-bks-route="#fun"]')?.toggleAttribute('data-active',['omok','chess','janggi','othello','yut','alkkagi','billiards','curling','memory','g2048','flagmap','maze','chosung','fun'].includes(hash.replace('#',''))||['omok','chess','janggi','othello','yut','alkkagi','billiards','curling','memory','g2048','flagmap','maze','chosung'].includes(page));header.querySelector('a[data-bks-route="#story"]')?.toggleAttribute('data-active',['#story','#hanja','#idioms','#badukstory','#proverbs','#character'].includes(hash)||page==='story-gosa'||page==='story-hanja'||page==='story-nanga'||page==='story-gaero');if(page!=='home')document.title=names[page]+' | '+TITLE;}window.addEventListener('hashchange',()=>{closeMenus();closeSettings(false);active();});fullBtn.disabled=!document.fullscreenEnabled;fullBtn.addEventListener('click',async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{fullBtn.textContent='이 환경에서는 전체 화면을 열 수 없습니다.';}});document.addEventListener('fullscreenchange',()=>{fullBtn.textContent=document.fullscreenElement?'전체 화면 해제':'전체 화면';});document.addEventListener('click',e=>{const s=e.target.closest('[data-bks-soon]');if(!s)return;e.preventDefault();const t=document.createElement('div');t.className='bks-toast';t.textContent=(s.dataset.bksSoon||'이 게임')+' — 준비 중입니다';document.body.append(t);requestAnimationFrame(()=>t.classList.add('-show'));setTimeout(()=>{t.classList.remove('-show');setTimeout(()=>t.remove(),250)},1900);},true);if(/[?&]menu=fun/.test(location.search)){const fb=header.querySelector('[data-bks-sub=fun]');if(fb)setTimeout(()=>fb.click(),300);}adapt();if(!nativeVolume)chooseNativeVolume();active();if(page!=='home'&&!(page==='teacher'&&gate()))setTimeout(()=>window.dispatchEvent(new Event('resize')),60);window.BKSUnifiedNav={version:VERSION,status:()=>({version:VERSION,page,settingsOpen,menuOpen:!scrim.hidden&&!settingsOpen,paletteOpen:!!palette&&!palette.hidden&&!palette.hasAttribute('data-bks-folded'),drawingOn:paletteMode==='drawing'&&!!palette&&!palette.hidden,gateProtected:gate(),nativeSettingsAttached:!!nativePanel,headerHeight:header.getBoundingClientRect().height,volume:+volume.value,error:''})};}
// --- [BKS Auto No-Cache Enforcement] ---
(function() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function(regs) {
      for (var i = 0; i < regs.length; i++) regs[i].unregister();
    }).catch(function() {});
  }
  if ('caches' in window) {
    caches.keys().then(function(names) {
      for (var i = 0; i < names.length; i++) caches.delete(names[i]);
    }).catch(function() {});
  }
  document.addEventListener('click', function(e) {
    var a = e.target.closest('a[href]');
    if (!a) return;
    var href = a.getAttribute('href');
    if (!href) return;
    if ((href.startsWith('/') || href.startsWith('games/') || href.includes('.html')) && !href.startsWith('#') && !href.startsWith('http')) {
      if (!href.includes('_t=')) {
        var sep = href.includes('?') ? '&' : '?';
        a.setAttribute('href', href + sep + '_t=' + Date.now());
      }
    }
  }, true);
})();

if(document.readyState==='complete')boot();else document.addEventListener('DOMContentLoaded',()=>setTimeout(boot,0),{once:true});})();
