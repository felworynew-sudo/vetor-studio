import { srt,vtt,sbv } from './lib/subsrt.js';

const stamp='(?:(\\d{1,3}):)?([0-5]?\\d):([0-5]\\d)[.,](\\d{1,3})';
const arrow=new RegExp('^'+stamp+'\\s*-->\\s*'+stamp+'(?:\\s+.*)?$');
const comma=new RegExp('^'+stamp+'\\s*,\\s*'+stamp+'$');
const toMs=(parts,i)=>(Number(parts[i]||0)*3600+Number(parts[i+1])*60+Number(parts[i+2]))*1000+Number(parts[i+3].padEnd(3,'0'));
export function captions(source,shift,format,t) {
  const values=[];
  let skipped=false;
  const opts={eol:'\n'};
  if(!source.trim())return {text:'',count:0};
  const blocks=source.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim().split(/\n[ \t]*\n+/);
  for(const [index,block] of blocks.entries()){
    const lines=block.trim().split('\n');
    if(/^(?:WEBVTT|NOTE|STYLE|REGION)(?:[ \t]|$)/.test(lines[0])&&!block.includes('-->')){skipped=true;continue}
    const loc=lines.findIndex(line=>arrow.test(line.trim())||comma.test(line.trim()));
    const fault=t('Проверьте время и текст в блоке ','Check timing and text in block ')+(index+1);
    if(loc<0||loc>1||loc===lines.length-1||lines.slice(loc+1).some(l=>l.includes('-->')||comma.test(l.trim()))||(loc===1&&lines[0].includes('-->')))return {error:fault};
    const timing=lines[loc].trim(),m=arrow.exec(timing)||comma.exec(timing);
    const start=toMs(m,1),end=toMs(m,5);
    if(end<=start)return {error:fault};
    if(start+shift<0)return {error:t('Сдвиг уводит реплику за начало видео. Блок ','The cue would start before zero. Block ')+(index+1)};
    const raw=lines.slice(loc+1).join('\n'),text=raw.replace(/<\/?(?:c|i|u|b|ruby|rt|v|lang|font)(?:[.\s][^>]*)?>|<\d[\d.:]*>/gi,'').trim();
    if(!text)return {error:fault};
    if(raw!==text||/\d\s+\w+:/.test(timing))skipped=true;
    values.push({type:'caption',start:start+shift,end:end+shift,text});
  }
  if(!values.length)return {error:t('Нет реплик с таймкодами.','No timed cues found.')};
  const text=format==='txt'?values.map(v=>v.text).join('\n'):{srt,vtt,sbv}[format].build(values,opts);
  return {text,count:values.length,skipped};
}
