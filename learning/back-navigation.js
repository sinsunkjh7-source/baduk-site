(() => {
  const boardPage=location.pathname.endsWith('/board.html');
  function destination(){
    const params=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1));
    if(boardPage){
      const previous=params.get('back');
      if(previous){try{const target=new URL(previous,location.origin);if(target.origin===location.origin&&target.pathname.startsWith('/learning/')&&!target.pathname.endsWith('/board.html'))return {href:target.pathname+target.search+target.hash,label:'이전에 보던 메뉴'};}catch(e){}}
      const unit=window.teacherState?.currentBook?window.teacherState.currentChapterIndex+1:Number(params.get('unit'))||1;
      return {href:'/learning/?course=30#stage='+(Number(params.get('stage'))||1)+'&unit='+unit+'&view=overview',label:(Number(params.get('stage'))||1)+'단계 단원 목록'};
    }
    const course=params.get('course')||(hash.has('stage')?'30':'');
    if(course==='30'){
      if(!hash.has('stage'))return {href:'/learning/',label:'학습 과정 선택'};
      const stage=Number(hash.get('stage'))||1;
      if(hash.get('view')==='overview'||hash.get('view')==='choose'||!hash.get('view'))return {href:'/learning/?course=30',label:'30단계 목록'};
      if(hash.get('view')==='video'||hash.get('view')==='practice')return {href:'/learning/?course=30#stage='+stage+'&unit=1&view=overview',label:stage+'단계 단원 목록'};
      return {href:'/learning/?course=30#stage='+stage+'&unit=1&view=overview',label:stage+'단계 단원 목록'};
    }
    if(course==='intro'||course==='master'){
      if(params.has('unit')){params.delete('unit');return {href:'/learning/?'+params,label:'이 주제의 단원 목록'};}
      if(params.has('topic')){params.delete('topic');return {href:'/learning/?'+params,label:course==='intro'?'입문 학습 목록':'기법·분야 목록'};}
      if(params.has('group'))return {href:'/learning/?course=master',label:'기법·분야 전체 목록'};
      return {href:'/learning/',label:'학습 과정 선택'};
    }
    return {href:'/#learn',label:'바둑학습 메뉴'};
  }
  function update(){
    const host=document.querySelector(boardPage?'.learning-return-links':'#app');if(!host)return;
    let link=document.getElementById('learningBack');
    if(!link){
      link=document.createElement('a');link.id='learningBack';link.className='learning-back-link';link.textContent='← 이전 메뉴로';
      if(boardPage)host.prepend(link);
      else{const row=document.createElement('nav');row.className='learning-back-row';row.setAttribute('aria-label','이전 메뉴 이동');const caption=document.createElement('span');caption.id='learningBackDestination';row.append(link,caption);host.prepend(row);}
    }
    const target=destination();link.href=target.href;link.setAttribute('aria-label','이전 메뉴로: '+target.label);link.title=target.label;
    const caption=document.getElementById('learningBackDestination');if(caption)caption.textContent=document.querySelector('.road-page-title')?'바둑학습 › 30단계 종합 과정':target.label;
  }
  // Keep the return target for the dedicated board without relying on
  // browser history, which can contain problem changes or external sites.
  document.addEventListener('click',event=>{const link=event.target.closest('a[href]');if(!link||boardPage)return;const target=new URL(link.href,location.href);if(target.origin===location.origin&&target.pathname==='/learning/board.html'){target.searchParams.set('back',location.pathname+location.search+location.hash);link.href=target.href;}},true);
  update();
  if(!boardPage){const host=document.getElementById('app');if(host)new MutationObserver(update).observe(host,{childList:true});}
  window.addEventListener('hashchange',update);
})();
