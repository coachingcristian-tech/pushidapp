import { useEffect, useRef, useState } from 'react';
const ENDPOINT='https://metodorebuild.com/api/commercial/track';
const CHOICE='cn_analytics_choice_v1', SID='cn_analytics_session_v1', TIMES='cn_analytics_times_v1', SOURCE='cn_analytics_source_v1';
const get=k=>{try{return sessionStorage.getItem(k);}catch{return null;}};
const put=(k,v)=>{try{if(v===null)sessionStorage.removeItem(k);else sessionStorage.setItem(k,v);}catch{}};
function source(){
 try{
 const hint=(new URLSearchParams(location.search).get('utm_source')||'').toLowerCase();
 if(['ig','instagram'].includes(hint))return 'instagram';
 if(['fb','facebook'].includes(hint))return 'facebook';
 if(['tiktok','tt'].includes(hint))return 'tiktok';
 if(hint==='google')return 'google';
 if(hint)return 'other';
 const host=document.referrer?new URL(document.referrer).hostname.toLowerCase():'';
 for(const k of ['instagram','facebook','tiktok','google'])if(host===k+'.com'||host.endsWith('.'+k+'.com'))return k;
 return host?'other':'direct';
 }catch{return 'other';}
}
export function useCommercialAnalytics(setCurrent){
 const [choice,setChoice]=useState(()=>get(CHOICE)||'unset');
 const [privacyError,setError]=useState('');
 const enabled=useRef(get(CHOICE)==='yes');
 const sid=useRef(get(SID));
 const origin=useRef(get(SOURCE)||source());
 const pending=useRef(new Set());
 const seen=useRef(new Set());
 const times=useRef((()=>{try{return JSON.parse(get(TIMES)||'{}')}catch{return {}}})());
 const active=useRef(null), since=useRef(0);
 function request(payload){
   const promise=fetch(ENDPOINT,{method:'POST',mode:'cors',credentials:'omit',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),keepalive:true});
   pending.current.add(promise);promise.finally(()=>pending.current.delete(promise)).catch(()=>{});
   return promise;
 }
 function ensureSession(){if(!sid.current&&globalThis.crypto?.randomUUID){sid.current=crypto.randomUUID();put(SID,sid.current);put(SOURCE,origin.current);}return sid.current;}
 function record(type,section,seconds=0){
   if(!enabled.current||!['www.cristiannunez.com','cristiannunez.com'].includes(location.hostname)||!ensureSession())return;
   if(type==='view'){
     if(seen.current.has(section))return;
     seen.current.add(section);
   }
   request({session:sid.current,consent:true,type,section,source:origin.current,seconds}).then(r=>{if(!r.ok&&type==='view')seen.current.delete(section)}).catch(()=>{if(type==='view')seen.current.delete(section)});
 }
 function stopTime(){
   if(!active.current||!since.current)return;
   const section=active.current;
   const elapsed=Math.max(0,Math.round((performance.now()-since.current)/1000));
   since.current=0;
   if(!elapsed||!enabled.current)return;
   const total=Math.min(3600,(Number(times.current[section])||0)+elapsed);times.current[section]=total;
   put(TIMES,JSON.stringify(times.current));record('duration',section,total);
 }
 function startTime(section){active.current=section;if(enabled.current&&document.visibilityState==='visible'&&section)since.current=performance.now();}
 function choose(value){
   setError('');
   if(value==='settings'){setChoice(value);return;}
   enabled.current=value==='yes';put(CHOICE,value);setChoice(value);
   if(enabled.current){ensureSession();if(active.current&&document.visibilityState==='visible'){record('view',active.current);startTime(active.current);}}
 }
 async function withdraw(){
   stopTime();enabled.current=false;put(CHOICE,'no');setError('');
   if(sid.current&&['www.cristiannunez.com','cristiannunez.com'].includes(location.hostname)){
     await Promise.allSettled([...pending.current]);
     try{const r=await request({action:'withdraw',session:sid.current});if(!r.ok)throw Error('withdraw');}catch{setChoice('settings');setError('La medición está desactivada. No pudimos borrar los eventos previos; puedes reintentar.');return;}
   }
   sid.current=null;seen.current.clear();times.current={};put(SID,null);put(TIMES,null);put(SOURCE,null);setChoice('no');
 }
 useEffect(()=>{
   function switchSection(section){if(active.current===section)return;stopTime();setCurrent(section);startTime(section);if(document.visibilityState==='visible')record('view',section);}
   const observer=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting);if(visible.length)switchSection(visible[visible.length-1].target.id);else if(entries.some(e=>e.target.id===active.current&&!e.isIntersecting)){stopTime();active.current=null;}},{threshold:0,rootMargin:'-25% 0px -55% 0px'});
   document.querySelectorAll('[data-pilot-section]').forEach(el=>observer.observe(el));
   const onVisibility=()=>{if(document.visibilityState==='hidden')stopTime();else if(active.current){record('view',active.current);startTime(active.current);}};
   const onPageHide=()=>stopTime();
   const interval=setInterval(()=>{if(active.current&&document.visibilityState==='visible'){stopTime();record('view',active.current);startTime(active.current);}},15000);
   document.addEventListener('visibilitychange',onVisibility);window.addEventListener('pagehide',onPageHide);
   return()=>{observer.disconnect();clearInterval(interval);document.removeEventListener('visibilitychange',onVisibility);window.removeEventListener('pagehide',onPageHide);stopTime();};
 },[]);
 return {choice,choose,withdraw,privacyError,record};
}
