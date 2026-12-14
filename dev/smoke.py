import asyncio,sys
PORT=sys.argv[1] if len(sys.argv)>1 else '8800'
from playwright.async_api import async_playwright
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(args=['--autoplay-policy=no-user-gesture-required']);pg=await b.new_page(viewport={'width':412,'height':880})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    await pg.goto('http://localhost:%s/index.html'%PORT);await pg.wait_for_timeout(1200)
    r=await pg.evaluate("""async()=>{TRK.closeMod();const d=__dbg(),bad=[];const views=['song','chain','phrase','inst','imod','table','mix','fxs','proj','pool','scale','groove','sedit'];
      TRK.songToggle();await new Promise(r=>setTimeout(r,300));
      for(const v of views){try{d.enter(v);d.render()}catch(e){bad.push(v+':'+e.message)}}
      for(const m of ['orca','micro','idee','mat','trk']){try{TRK.setMode(m);await new Promise(r=>setTimeout(r,150))}catch(e){bad.push(m+':'+e.message)}}
      TRK.songToggle();await new Promise(r=>setTimeout(r,200));TRK.setMode('mat');await new Promise(r=>setTimeout(r,300));const p1=TRK.isPlaying();TRK.setMode('trk');const p2=TRK.isPlaying();
      return {bad,p1,p2}}""")
    print(r,errs[:6])
    await b.close()
asyncio.run(main())
