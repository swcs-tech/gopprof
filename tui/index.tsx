import { createCliRenderer } from '@opentui/core';
import { createRoot } from '@opentui/react';
import { resolve } from 'node:path';
import { TerminalApp } from './app';
import { importJSON, modes } from '../web/src/model';
import type { Lab, Report } from '../web/src/model';

const exe=process.platform==='win32'?'.exe':'';
const binary=process.env.GOFUNC_BIN??resolve(import.meta.dir,`../bin/gofunc${exe}`);
if(!await Bun.file(binary).exists())throw new Error(`Build the engine first: go build -o bin/gofunc${exe} ./cmd/gofunc`);
const catalog=await Bun.file(resolve(import.meta.dir,'../internal/labs/catalog.json')).json() as Lab[];
const args=process.argv.slice(2);
const option=(name:string)=>{const i=args.indexOf(name);if(i<0)return undefined;if(!args[i+1])throw new Error(`${name} requires a value`);return args[i+1]};
let initial:Report|undefined;
const importPath=option('--import');if(importPath)initial=importJSON(await Bun.file(importPath).json());
const initialMode=option('--mode')??'trace';
if(!modes.some(m=>m===initialMode))throw new Error('Unknown mode: '+initialMode);
const functionName=option('--function');
const dir=option('--dir');const repository=dir?{dir,command:JSON.parse(option('--command')??'["go","test","."]'),entry:option('--entry')??'.'}:undefined;
async function execute(request:object,signal:AbortSignal):Promise<Report>{
  const child=Bun.spawn([binary,'request'],{stdin:'pipe',stdout:'pipe',stderr:'pipe'});
  const abort=()=>{child.kill('SIGTERM')};signal.addEventListener('abort',abort,{once:true});
  child.stdin.write(JSON.stringify(request));child.stdin.end();
  try{const [out,err,exit]=await Promise.all([new Response(child.stdout).text(),new Response(child.stderr).text(),child.exited]);if(signal.aborted)throw new Error('Experiment canceled');if(!out)throw new Error(err||`Engine exited ${exit}`);return JSON.parse(out)}finally{signal.removeEventListener('abort',abort)}
}
const renderer=await createCliRenderer({exitOnCtrlC:false});
createRoot(renderer).render(<TerminalApp catalog={catalog} execute={execute} initial={initial} repository={repository} initialMode={initialMode} functionName={functionName}/>);
