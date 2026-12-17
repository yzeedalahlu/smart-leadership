import os
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--allow-file-access-from-files'])
        pg = await b.new_page(viewport={'width':1920,'height':1080})
        await pg.goto('file://' + os.path.join(os.path.dirname(os.path.abspath(__file__)), 'assets.html'))
        await pg.evaluate('document.fonts.ready')
        ids = await pg.evaluate('ids()')
        only = sys.argv[1:]
        for i in ids:
            if only and i not in only: continue
            await pg.evaluate(f'show("{i}")')
            await pg.wait_for_timeout(30)
            await pg.screenshot(path=f'L/{i}.png', omit_background=True)
        await b.close()
        print(len(ids))
asyncio.run(main())
