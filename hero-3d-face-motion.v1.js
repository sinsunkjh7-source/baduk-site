(() => {
  'use strict';
  const SW = 3344, SH = 1320;
  const scriptURL = document.currentScript?.src || location.href;
  const smooth = x => .5 - .5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
  function masterState(t) {
    const q = t % 6.8;
    if (q < 2.4) return 0;
    if (q < 2.46) return smooth((q - 2.4) / .06);
    if (q < 4.83) return 1;
    if (q < 4.9) return 1 - smooth((q - 4.83) / .07);
    return 0;
  }
  function laughState(t) {
    const q = t % 7.077 - 3.154;
    if (q < 0 || q > .16 + 1.385 + .169) return 0;
    if (q < .16) return smooth(q / .16);
    if (q < .16 + 1.385) return 1;
    return 1 - smooth((q - .16 - 1.385) / .169);
  }
  async function boot() {
    const image = document.querySelector('.hero-art'), hero = image?.parentElement;
    const home = document.getElementById('home-screen');
    if (!image || !hero || image.dataset.faceMotion !== '3d-v1') return;
    window.BKS3DFaceMotion?.destroy?.();
    let layers = [], disposed = false, manual = false, visible = true;
    let raf = 0, last = 0, elapsed = 0, frames = 0, lastDraw = 0;
    let ro, io, mo;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)');
    try {
      const alternate = new Image();
      alternate.src = new URL('assets/hero-3d-expression-alternate-v1.webp', scriptURL).href;
      await Promise.all([image.decode(), alternate.decode()]);
      if (image.naturalWidth !== SW || image.naturalHeight !== SH) throw Error('Unexpected hero dimensions');
      const specs = [
        {name:'master-left', rect:[1607,434,95,71], ellipse:[47,35,46,34], kind:'master'},
        {name:'master-right',rect:[1709,420,95,71], ellipse:[47,35,46,34], kind:'master'},
        {name:'capy-mouth',rect:[1495,784,199,126],ellipse:[99,63,97,60],kind:'capy'}
      ];
      layers = specs.map(spec => {
        const [x,y,w,h] = spec.rect;
        const sprite = document.createElement('canvas'); sprite.width=w; sprite.height=h;
        const sx=sprite.getContext('2d');
        sx.drawImage(alternate,x/SW*alternate.naturalWidth,y/SH*alternate.naturalHeight,
          w/SW*alternate.naturalWidth,h/SH*alternate.naturalHeight,0,0,w,h);
        sx.globalCompositeOperation='destination-in';
        const [cx,cy,rx,ry]=spec.ellipse;
        sx.save();sx.translate(cx,cy);sx.scale(rx,ry);
        const gradient=sx.createRadialGradient(0,0,0,0,0,1);
        gradient.addColorStop(0,'#fff');gradient.addColorStop(.74,'#fff');gradient.addColorStop(1,'#fff0');
        sx.fillStyle=gradient;sx.fillRect(-1,-1,2,2);sx.restore();
        const canvas=document.createElement('canvas');
        canvas.id='bks-3d-'+spec.name;canvas.setAttribute('aria-hidden','true');
        canvas.style.cssText='position:absolute;pointer-events:none;z-index:5';hero.append(canvas);
        return {...spec,sprite,canvas,ctx:canvas.getContext('2d')};
      });
      function draw() {
        for (const l of layers) {
          const alpha = l.kind==='master' ? masterState(elapsed) : 1-laughState(elapsed);
          if(l.lastAlpha===alpha)continue;
          l.lastAlpha=alpha;
          l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height);
          l.ctx.globalAlpha=alpha;l.ctx.drawImage(l.sprite,0,0,l.canvas.width,l.canvas.height);
          l.canvas.dataset.expression=alpha.toFixed(4);
        }
        frames++;
      }
      function allowed() {return !disposed&&!manual&&!document.hidden&&visible&&!home?.hidden&&!reduce.matches;}
      function tick(now) {
        raf=0;if(!allowed()){for(const l of layers){l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height);l.lastAlpha=undefined;}last=0;return;}
        if(last)elapsed+=(now-last)/1000;last=now;
        if(now-lastDraw>=16){draw();lastDraw=now;}
        raf=requestAnimationFrame(tick);
      }
      function sync() {
        if(disposed)return;
        const r=image.getBoundingClientRect(),h=hero.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2);
        for(const l of layers){
          const [x,y,w,ht]=l.rect,cw=r.width*w/SW,ch=r.height*ht/SH;
          Object.assign(l.canvas.style,{left:r.left-h.left+r.width*x/SW+'px',top:r.top-h.top+r.height*y/SH+'px',width:cw+'px',height:ch+'px'});
          const pw=Math.max(1,Math.round(cw*d)),ph=Math.max(1,Math.round(ch*d));
          if(l.canvas.width!==pw||l.canvas.height!==ph){l.canvas.width=pw;l.canvas.height=ph;l.lastAlpha=undefined;}
        }
        if(reduce.matches||home?.hidden||!visible||document.hidden){for(const l of layers){l.ctx.clearRect(0,0,l.canvas.width,l.canvas.height);l.lastAlpha=undefined;}}
        else draw();
        if(allowed()){if(!raf){last=0;raf=requestAnimationFrame(tick);}}
        else{cancelAnimationFrame(raf);raf=0;last=0;}
      }
      ro=new ResizeObserver(sync);ro.observe(image);
      io=new IntersectionObserver(e=>{visible=e[0].isIntersecting;sync();},{threshold:.01});io.observe(image);
      mo=new MutationObserver(sync);if(home)mo.observe(home,{attributes:true,attributeFilter:['hidden']});
      document.addEventListener('visibilitychange',sync);reduce.addEventListener('change',sync);
      window.BKS3DFaceMotion={
        status:()=>({ready:true,running:!!raf,elapsed,frames,master:masterState(elapsed),capySmile:laughState(elapsed),reduced:reduce.matches,homeHidden:!!home?.hidden,regions:specs.map(s=>({name:s.name,rect:s.rect}))}),
        preview(t){manual=true;cancelAnimationFrame(raf);raf=0;elapsed=Math.max(0,t);sync();},
        resume(){manual=false;last=0;sync();},
        destroy(){disposed=true;cancelAnimationFrame(raf);ro.disconnect();io.disconnect();mo.disconnect();document.removeEventListener('visibilitychange',sync);reduce.removeEventListener('change',sync);layers.forEach(l=>l.canvas.remove());}
      };
      sync();
    } catch(e) {
      layers.forEach(l=>l.canvas.remove());
      window.BKS3DFaceMotion={status:()=>({ready:false,error:String(e.message)})};
      console.warn('[3D face motion]',e.message);
    }
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
})();
