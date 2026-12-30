(() => {
  'use strict';
  const SW=3344,SH=1320;
  const scriptURL=document.currentScript?.src||location.href;
  async function boot(){
    const image=document.querySelector('.hero-art'),hero=image?.parentElement;
    if(!image||!hero||image.dataset.hamsterMouth!=='small-front-v2')return;
    window.BKSHamsterMouthFix?.destroy?.();
    let canvas,observer;
    try{
      const selected=new Image();
      selected.src=new URL('assets/hero-hamster-small-teeth-v2.webp',scriptURL).href;
      await Promise.all([image.decode(),selected.decode()]);
      if(image.naturalWidth!==SW||image.naturalHeight!==SH)throw Error('Unexpected hero dimensions');
      // The approved close-up is registered to this original hero crop.
      const reference=[2250,790,420,400],rect=[2368,912,80,63];
      const [x,y,w,h]=rect,sprite=document.createElement('canvas');
      sprite.width=w;sprite.height=h;
      const sx=sprite.getContext('2d');
      sx.drawImage(selected,(x-reference[0])/reference[2]*selected.naturalWidth,
        (y-reference[1])/reference[3]*selected.naturalHeight,
        w/reference[2]*selected.naturalWidth,h/reference[3]*selected.naturalHeight,0,0,w,h);
      sx.globalCompositeOperation='destination-in';
      sx.save();sx.translate(40,31.5);sx.scale(39,30.5);
      const mask=sx.createRadialGradient(0,0,0,0,0,1);
      mask.addColorStop(0,'#fff');mask.addColorStop(.86,'#fff');mask.addColorStop(1,'#fff0');
      sx.fillStyle=mask;sx.fillRect(-1,-1,2,2);sx.restore();
      canvas=document.createElement('canvas');canvas.id='bks-hamster-mouth-fix';
      canvas.setAttribute('aria-hidden','true');
      canvas.style.cssText='position:absolute;pointer-events:none;z-index:6';
      hero.append(canvas);
      const ctx=canvas.getContext('2d');
      function sync(){
        const r=image.getBoundingClientRect(),p=hero.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
        const width=r.width*w/SW,height=r.height*h/SH;
        Object.assign(canvas.style,{left:r.left-p.left+r.width*x/SW+'px',top:r.top-p.top+r.height*y/SH+'px',width:width+'px',height:height+'px'});
        canvas.width=Math.max(1,Math.round(width*d));canvas.height=Math.max(1,Math.round(height*d));
        ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
        if(width>0&&height>0)ctx.drawImage(sprite,0,0,canvas.width,canvas.height);
      }
      observer=new ResizeObserver(sync);observer.observe(image);sync();
      window.BKSHamsterMouthFix={
        status:()=>({ready:true,rect,reference,static:true,selected:'smaller-front-teeth',baseImageUnchanged:true}),
        destroy(){observer.disconnect();canvas.remove();}
      };
    }catch(e){observer?.disconnect();canvas?.remove();window.BKSHamsterMouthFix={status:()=>({ready:false,error:String(e.message)})};console.warn('[Hamster mouth]',e.message);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
