(() => {
  'use strict';
  const root=document.currentScript.src;
  async function boot(){
    const image=document.querySelector('.hero-art');
    if(!image)return;
    const specs=[
      {name:'stone',rect:[815,1050,215,145],ellipses:[[105,88,103,55]]},
      {name:'gap',rect:[1060,920,200,180],ellipses:[[48,98,48,58]]},
      {name:'forest',rect:[850,560,220,190],ellipses:[[120,66,40,46],[152,3,22,19]]}
    ];
    const textures=await Promise.all(specs.map(async s=>{const a=new Image();a.src=new URL('assets/hero-clean-'+s.name+(s.name==='forest'?'-v2.webp':'-v1.webp'),root);await a.decode();return a;}));
    await image.decode();
    let pending;
    const mount=()=>{
      const host=document.querySelector('.bks-hero-dog');
      if(!host)return;
      pending?.disconnect();
      const figure=host.querySelector('.bks-dog-figure');
      const layers=specs.map((s,i)=>{
        const c=document.createElement('canvas'),[x,y,w,h]=s.rect;
        c.width=w*2;c.height=h*2;c.dataset.retouch=s.name;c.setAttribute('aria-hidden','true');
        c.style.cssText='position:absolute;pointer-events:none;left:'+x/3344*100+'%;top:'+y/1320*100+'%;width:'+w/3344*100+'%;height:'+h/1320*100+'%';
        const ctx=c.getContext('2d');ctx.scale(2,2);ctx.drawImage(textures[i],0,0,w,h);
        const mask=document.createElement('canvas');mask.width=w*2;mask.height=h*2;
        const m=mask.getContext('2d');m.scale(2,2);m.filter='blur(5px)';m.fillStyle='#fff';
        for(const [cx,cy,rx,ry] of s.ellipses){m.beginPath();m.ellipse(cx,cy,rx,ry,0,0,Math.PI*2);m.fill();}
        ctx.globalCompositeOperation='destination-in';ctx.drawImage(mask,0,0,w,h);
        host.insertBefore(c,figure);return c;
      });
      window.BKSBackgroundRetouch={status:()=>({ready:true,static:true,regions:specs.map(s=>s.name)}),destroy(){layers.forEach(c=>c.remove());}};
    };
    pending=new MutationObserver(mount);
    pending.observe(image.parentElement,{childList:true});
    mount();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>boot().catch(console.warn),{once:true});else boot().catch(console.warn);
})();
