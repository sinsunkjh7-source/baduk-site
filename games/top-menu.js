/* 상단 메뉴줄의 드롭다운(설정·규칙)을 바깥을 누르거나 Esc로 닫는다. */
(()=>{document.addEventListener('pointerdown',e=>{document.querySelectorAll('.bks-topbar .bks-tb-more[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;});},true);document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('.bks-topbar .bks-tb-more[open]').forEach(d=>{d.open=false;});});})();
