import { test, expect } from 'bun:test';
import { testRender } from '@opentui/react/test-utils';
import { act } from 'react';
import { TerminalApp } from './app';
import type { Lab } from '../web/src/model';

test('OpenTUI renders catalog and changes tooling modes',async()=>{
  const catalog=await Bun.file(new URL('../internal/labs/catalog.json',import.meta.url)).json() as Lab[];
  const setup=await testRender(<TerminalApp catalog={catalog} execute={async()=>{throw new Error('not invoked')}}/>,{width:120,height:35});
  try{
    await setup.renderOnce();
    await setup.waitForFrame(frame=>frame.includes('gofunc'));
    expect(setup.captureCharFrame()).toContain('Worker Pool');
    await act(async()=>{setup.mockInput.pressKey('m')});
    await setup.renderOnce();
    await setup.waitForFrame(frame=>frame.includes('profile'));
    expect(setup.captureCharFrame()).toContain('profile');
  }finally{setup.renderer.destroy()}
});
