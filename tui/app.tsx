import { useEffect, useRef, useState } from 'react';
import { SyntaxStyle, type TextareaRenderable } from '@opentui/core';
import { useKeyboard, useRenderer, useTerminalDimensions } from '@opentui/react';
import { mkdir } from 'node:fs/promises';
import type { Event, Lab, Report } from '../web/src/model';

import { modes } from '../web/src/model';
const variants=['minimal','production','broken'];
const colors={bg:'#111318',panel:'#1e293b',border:'#475569',text:'#e2e8f0',muted:'#94a3b8',accent:'#93c5fd'};
const syntax=SyntaxStyle.fromStyles({keyword:{fg:'#c4b5fd'},string:{fg:'#fcd34d'},comment:{fg:'#94a3b8'},function:{fg:'#93c5fd'},number:{fg:'#fdba74'},default:{fg:colors.text}});

export function TerminalApp({catalog,execute,initial,repository,initialMode='trace',functionName}:{catalog:Lab[];execute:(request:object,signal:AbortSignal)=>Promise<Report>;initial?:Report;initialMode?:string;functionName?:string;repository?:{dir:string;command:string[];entry:string}}){
  const renderer=useRenderer();
  const {width,height}=useTerminalDimensions();
  const [selected,setSelected]=useState(Math.max(0,catalog.findIndex(l=>l.id==='worker-pool'))),[version,setVersion]=useState(0),[tool,setTool]=useState(Math.max(0,modes.findIndex(m=>m===initialMode))),[focus,setFocus]=useState(0),[editing,setEditing]=useState(false);
  const [source,setSource]=useState(catalog[selected]?.variants.minimal??''),[report,setReport]=useState(initial),[previous,setPrevious]=useState<Report>(),[busy,setBusy]=useState(false),[message,setMessage]=useState('Ready. r runs real Go; e edits source; Tab changes focus.'),[event,setEvent]=useState<Event>(),[answer,setAnswer]=useState(false);
  const textarea=useRef<TextareaRenderable | null>(null),controller=useRef<AbortController | null>(null);
  const lab=catalog[selected];
  useEffect(()=>()=>controller.current?.abort(),[]);
  function choose(index:number){setSelected(index);setSource(catalog[index].variants[variants[version]]);setAnswer(false)}
  async function run(){if(busy)return;setBusy(true);setMessage('Collecting real toolchain evidence…');controller.current=new AbortController();try{const request={mode:modes[tool],gomaxprocs:2,gogc:100,timeoutMs:120000,function:functionName,...(repository??{source:textarea.current?.plainText??source})};const result=await execute(request,controller.current.signal);setPrevious(report);setReport(result);setEvent(undefined);setMessage(result.error??'Capture complete. Tab to events, arrows to inspect, s to export.')}catch(e){setMessage(String(e))}finally{setBusy(false);controller.current=null}}
  useKeyboard(key=>{
    if(key.ctrl&&key.name==='c'){controller.current?.abort();renderer.destroy();return}
    if(key.name==='escape'){if(editing){setSource(textarea.current?.plainText??source);setEditing(false);setFocus(0)}else controller.current?.abort();return}
    if(editing){if(key.ctrl&&key.name==='r')void run();return}
    if(key.name==='q'){controller.current?.abort();renderer.destroy()}
    if(key.name==='tab')setFocus(f=>(f+1)%3);
    if(key.name==='r')void run();
    if(key.name==='e'&&!repository){setEditing(true);setFocus(1)}
    if(key.name==='m')setTool(n=>(n+1)%modes.length);
    if(key.name==='v'){const next=(version+1)%variants.length;setVersion(next);setSource(lab.variants[variants[next]])}
    if(key.name==='a')setAnswer(a=>!a);
    if(key.name==='s'&&report)void mkdir('.gofunc',{recursive:true}).then(()=>Bun.write('.gofunc/latest.json',JSON.stringify(report,null,2))).then(()=>setMessage('Saved .gofunc/latest.json')).catch(e=>setMessage(String(e)));
  });
  const events=report?.trace?.events.filter(e=>e.to||e.category==='request')??[];
  const elapsed=report?`${report.durationMs.toFixed(1)} ms`: 'not run';
  return <box width="100%" height="100%" flexDirection="column" backgroundColor={colors.bg} padding={1}>
    <box height={3} border borderColor={colors.border} paddingLeft={1} flexDirection="row" justifyContent="space-between"><text fg={colors.accent}><strong>gofunc</strong>  /  RUNTIME LABORATORY</text><text fg={colors.muted}>{busy?'RUNNING':'LOCAL'} · {modes[tool]} · {variants[version]}</text></box>
    <box flexDirection="row" flexGrow={1} minHeight={0} gap={1} marginTop={1}>
      <box width={width<110?23:28} flexShrink={0} border borderColor={focus===0?colors.accent:colors.border} title=" Patterns " flexDirection="column"><select focused={focus===0&&!editing} flexGrow={1} options={catalog.map(l=>({name:l.title,description:l.category,value:l.id}))} selectedIndex={selected} onChange={index=>choose(index)} showDescription={false} backgroundColor={colors.bg} focusedBackgroundColor={colors.bg} textColor={colors.muted} selectedTextColor={colors.accent} selectedBackgroundColor={colors.panel}/></box>
      {(width>=110||focus===1||editing)&&<box flexDirection="column" width={width>=110?Math.floor((width-30)*.48):undefined} flexGrow={width<110?1:0} flexShrink={0} minHeight={0} border borderColor={focus===1?colors.accent:colors.border} title={repository?' Repository command ':editing?' Edit · Escape to finish ':' Source · e to edit '}>
        {repository?<text fg={colors.text}>{repository.dir+'\n\n'+JSON.stringify(repository.command)}</text>:editing?<textarea ref={textarea} initialValue={source} focused={true} flexGrow={1} backgroundColor={colors.panel} textColor={colors.text}/>:<scrollbox focused={focus===1} flexGrow={1}><code content={source} filetype="go" syntaxStyle={syntax} drawUnstyledText wrapMode="none"/></scrollbox>}
        <box border borderColor={colors.border} padding={1} flexDirection="column"><text fg={colors.accent}>{lab.question}</text><text fg={colors.muted}>{answer?lab.answer:'Predict before running. Press a to reveal the explanation.'}</text></box>
      </box>}
      {(width>=110||(!editing&&focus!==1))&&<box flexGrow={1} flexDirection="column" minWidth={20} minHeight={0}>
        <box height={4} flexShrink={0} border borderColor={colors.border} flexDirection="column" paddingLeft={1}><text fg={colors.text}>{elapsed} · {report?.trace?.goroutines.length??0} goroutines · {report?.trace?.events.length??0} events</text><text fg={colors.muted}>{previous?`Previous: ${previous.durationMs.toFixed(1)} ms. Instrumented timings are not benchmarks.`:'Real evidence; missing causality stays unknown.'}</text></box>
        <box border borderColor={focus===2?colors.accent:colors.border} title=" Events · arrows to inspect " flexGrow={1}><select focused={focus===2&&!editing} flexGrow={1} options={events.map(e=>({name:`${(e.time/1e6).toFixed(2)}ms  G${e.g}  ${e.to??e.kind}`,description:e.reason??e.category??'',value:e.id}))} onChange={(_index,option)=>setEvent(option?report?.trace?.events[option.value]:undefined)} showDescription={false} backgroundColor={colors.bg} focusedBackgroundColor={colors.bg} textColor={colors.muted} selectedTextColor={colors.accent} selectedBackgroundColor={colors.panel}/></box>
        <box height={height>=32?8:4} flexShrink={0} border borderColor={colors.border} title=" Evidence " paddingLeft={1}><scrollbox><text fg={colors.text}>{event?`${event.explanation}\n\nP${event.p} / M${event.m} · ${event.evidence}\n${event.stack.map(f=>`${f.function} (${f.file}:${f.line})`).join('\n')}`:report?[...report.warnings,'Artifacts: '+Object.keys(report.artifacts??{}).join(', '),'Press s to save the full report, including metrics and invocation logs.'].join('\n'):lab.description}</text></scrollbox></box>
        <box height={height>=32?6:4} flexShrink={0} border borderColor={colors.border} title=" Output " paddingLeft={1}><scrollbox><text fg={report?.error?'#e4a58f':colors.muted}>{report?.output||'Program output appears here.'}</text></scrollbox></box>
      </box>}
    </box>
    <box height={3} flexDirection="column" marginTop={1}><text fg={colors.accent}>{message}</text><text fg={colors.muted}>r run  m tool  v variant  e edit  a explain  s save  Tab focus  Esc cancel  q quit</text></box>
  </box>;
}
