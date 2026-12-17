"""يرسم مشاهد الحركة إطارًا بإطار (30/ث) من scenes.html. الاستخدام: render_scenes.py scene:dur[,...] [--stills t1,t2]"""
import asyncio, sys, os
from playwright.async_api import async_playwright
async def main():
    specs=[s.split(':') for s in sys.argv[1].split(',')]
    stills=None
    if '--stills' in sys.argv: stills=[float(x) for x in sys.argv[sys.argv.index('--stills')+1].split(',')]
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--allow-file-access-from-files'])
        pg=await b.new_page(viewport={'width':1920,'height':1080})
        for sid,dur in specs:
            dur=float(dur)
            await pg.goto(f'file://{os.getcwd()}/scenes.html?s={sid}')
            await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(200)
            out=f'frames/{sid}'; os.makedirs(out,exist_ok=True)
            ts=stills if stills else [i/30 for i in range(int(round(dur*30)))]
            for i,t in enumerate(ts):
                await pg.evaluate(f'setT({t})')
                name=f'{out}/s_{t:05.2f}.jpg' if stills else f'{out}/{i:05d}.jpg'
                await pg.screenshot(path=name,type='jpeg',quality=93)
            print(sid,len(ts),flush=True)
        await b.close()
asyncio.run(main())
