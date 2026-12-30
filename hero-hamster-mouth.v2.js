(() => {
  'use strict';
  const SW=3344,SH=1320;
  const scriptURL=document.currentScript?.src||location.href;
  async function boot(){
    const image=document.querySelector('.hero-art'),hero=image?.parentElement;
    if(!image||!hero||image.dataset.hamsterMouth!=='balanced-front-v3')return;
    window.BKSHamsterMouthFix?.destroy?.();
    let canvas,observer;
    try{
      const selected=new Image();
      selected.src=new URL('assets/hero-hamster-small-teeth-v2.webp',scriptURL).href;
      await Promise.all([image.decode(),selected.decode()]);
      if(image.naturalWidth!==SW||image.naturalHeight!==SH)throw Error('Unexpected hero dimensions');
      // The approved close-up is registered to this original hero crop.
      const reference=[2250,790,420,400],rect=[2330,883,140,98];
      const [x,y,w,h]=rect,sprite=document.createElement('canvas');
      sprite.width=w;sprite.height=h;
      const sx=sprite.getContext('2d');
      sx.drawImage(selected,(x-reference[0])/reference[2]*selected.naturalWidth,
        (y-reference[1])/reference[3]*selected.naturalHeight,
        w/reference[2]*selected.naturalWidth,h/reference[3]*selected.naturalHeight,0,0,w,h);
      sx.globalCompositeOperation='destination-in';
      // Follow the muzzle outline so the approved closed eyes never bleed
      // into the independent blinking eye layers.
      sx.filter='blur(2px)';
      sx.fillStyle='#fff';
      sx.beginPath();sx.moveTo(55,8);
      sx.quadraticCurveTo(70,1,85,8);sx.lineTo(88,20);
      sx.quadraticCurveTo(118,22,130,44);
      sx.quadraticCurveTo(135,72,100,90);
      sx.quadraticCurveTo(70,103,40,90);
      sx.quadraticCurveTo(5,72,10,44);
      sx.quadraticCurveTo(22,22,52,20);sx.closePath();sx.fill();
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
        status:()=>({ready:true,rect,reference,static:true,selected:'approved-small-teeth-whole-muzzle',baseImageUnchanged:true}),
        destroy(){observer.disconnect();canvas.remove();}
      };
    }catch(e){observer?.disconnect();canvas?.remove();window.BKSHamsterMouthFix={status:()=>({ready:false,error:String(e.message)})};console.warn('[Hamster mouth]',e.message);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
