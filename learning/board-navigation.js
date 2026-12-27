(() => {
  const wanted=new URLSearchParams(location.search).get('stage');
  const stage=['2','3','4','5','6','7','8','9','10'].includes(wanted)?wanted:'1';
  const overviewLink=document.querySelector('.learning-return-links a[href$="view=overview"]');
  if(overviewLink)overviewLink.href='/learning/?course=30#stage='+stage+'&unit=1&view=overview';
  const initialLink=document.getElementById('learningUnitLecture');
  if(initialLink)initialLink.href='/learning/?course=30#stage='+stage+'&unit='+(Number(new URLSearchParams(location.search).get('unit'))||1)+'&view=video';
  let previous=-1;
  const timer=setInterval(() => {
    const state=window.teacherState;
    if(!state?.currentBook)return;
    const unit=state.currentChapterIndex+1;
    if(unit===previous)return;
    previous=unit;
    const link=document.getElementById('learningUnitLecture');
    if(link)link.href='/learning/?course=30#stage='+stage+'&unit='+unit+'&view=video';
    const route=new URL(location.href);route.searchParams.set('stage',stage);route.searchParams.set('unit',String(unit));history.replaceState(null,'',route);
  },250);
  window.addEventListener('pagehide',()=>clearInterval(timer));
})();
