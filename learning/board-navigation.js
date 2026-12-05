(() => {
  const initialLink=document.getElementById('learningUnitLecture');
  if(initialLink)initialLink.href='/learning/?course=30#stage=1&unit='+(Number(new URLSearchParams(location.search).get('unit'))||1)+'&view=video';
  let previous=-1;
  const timer=setInterval(() => {
    const state=window.teacherState;
    if(!state?.currentBook)return;
    const unit=state.currentChapterIndex+1;
    if(unit===previous)return;
    previous=unit;
    const link=document.getElementById('learningUnitLecture');
    if(link)link.href='/learning/?course=30#stage=1&unit='+unit+'&view=video';
    const route=new URL(location.href);route.searchParams.set('stage','1');route.searchParams.set('unit',String(unit));history.replaceState(null,'',route);
  },250);
  window.addEventListener('pagehide',()=>clearInterval(timer));
})();
