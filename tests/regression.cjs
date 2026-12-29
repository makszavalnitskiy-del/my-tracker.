/*
 * Dependency-free JS regression tests against the actual inline application script.
 * Run: node tests/regression.cjs
 * DOM and network are simulated; this does not replace a real browser visual test.
 */
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const realDate=Date, now=new Date("2026-12-29T08:00:00Z");
class FixedDate extends Date{
  constructor(...args){super(...(args.length?args:[now.getTime()]));}
  static now(){return now.getTime();}
}
process.env.TZ="America/Los_Angeles";
class Element{
  constructor(tag="div"){
    this.tagName=tag.toUpperCase();this.attributes={};this.style={};this.dataset={};
    this.children=[];this.handlers={};this.value="";this.className="";this.disabled=false;this._text="";this._html="";
    this.classList={
      contains:c=>this.className.split(/\s+/).includes(c),
      add:(...cs)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...cs])].join(" ");},
      remove:(...cs)=>{this.className=this.className.split(/\s+/).filter(c=>c&&!cs.includes(c)).join(" ");},
      toggle:(c,on)=>{if(on===undefined)on=!this.classList.contains(c);on?this.classList.add(c):this.classList.remove(c);return on;}
    };
  }
  set textContent(value){this._text=String(value);this._html="";this.children=[];}
  get textContent(){return this._text+this._html.replace(/<[^>]+>/g,"")+this.children.map(c=>c.textContent).join(" ");}
  set innerHTML(value){this._html=String(value);this._text="";this.children=[];}
  get innerHTML(){return this._html;}
  appendChild(child){this.children.push(child);return child;}
  append(...children){children.forEach(child=>this.appendChild(child));}
  replaceChildren(...children){this.textContent="";this.append(...children);}
  setAttribute(name,value){this.attributes[name]=String(value);}
  getAttribute(name){return this.attributes[name]??null;}
  removeAttribute(name){delete this.attributes[name];}
  addEventListener(name,fn){(this.handlers[name]??=[]).push(fn);}
  dispatchEvent(event){for(const fn of this.handlers[event.type]||[])fn(event);return true;}
  click(){if(!this.disabled){this.dispatchEvent({type:"click",preventDefault(){},target:this});return this.onclick?.();}}
  scrollIntoView(){}
  focus(){document.activeElement=this;}
  querySelectorAll(selector){
    const test=el=>selector.startsWith(".")?el.classList.contains(selector.slice(1)):el.tagName.toLowerCase()===selector;
    return this.children.flatMap(child=>[...(test(child)?[child]:[]),...child.querySelectorAll(selector)]);
  }
}
const nodes=new Map();
const all=[];
for(const m of html.matchAll(/<([a-z][a-z0-9-]*)\b([^>]*?)>/gi)){
  const [_,tag,attrs]=m;
  if(!/\b(?:id|data-[\w-]+)="/.test(attrs))continue;
  const el=new Element(tag);
  for(const a of attrs.matchAll(/([\w-]+)="([^"]*)"/g)){
    const [,k,v]=a;
    el.setAttribute(k,v);
    if(k==="id"){el.id=v;nodes.set(v,el);}
    else if(k==="class")el.className=v;
    else if(k.startsWith("data-"))el.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=v;
  }
  all.push(el);
}
const document={
  body:new Element("body"),activeElement:null,
  getElementById:id=>nodes.get(id)||findById(id),
  createElement:tag=>new Element(tag),
  querySelectorAll:sel=>{
    const m=/^\[data-([\w-]+)\]$/.exec(sel);
    if(!m)return [];
    const key=m[1].replace(/-([a-z])/g,(_,x)=>x.toUpperCase());
    return all.filter(e=>Object.hasOwn(e.dataset,key));
  },
  querySelector:sel=>{
    if(sel.startsWith("meta"))return new Element("meta");
    const m=/^\[data-([\w-]+)="([^"]+)"\]$/.exec(sel);
    if(m)return all.find(e=>e.dataset[m[1].replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]===m[2]);
    return null;
  }
};
function findById(id){
  const search=el=>el.id===id?el:el.children.map(search).find(Boolean);
  return [...nodes.values()].map(search).find(Boolean)||null;
}
const el=id=>document.getElementById(id);
const group="Г.ПГ.26.С1";
const lesson={groupOid:280,groupName:group,discipline:"Геодезия",lessonNumberStart:2,lessonNumberEnd:2};
const days={
  "2026-12-28":[],
  "2026-12-29":[lesson,lesson,{...lesson,discipline:"Топографическое черчение",lessonNumberStart:4,lessonNumberEnd:4,subGroupName:group+" (2)"},{...lesson,discipline:"Информатика",subGroupName:group+" (1)"}],
  "2026-12-30":[],
  "2027-01-02":{unexpected:true},
  "2027-01-03":[]
};
const response=(body,status=200)=>({ok:status>=200&&status<300,status,json:async()=>body});
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
let slowRuz=false,slowTrain=false,badTrain=false;
let calls=[];
async function fetch(url,options={}){
  calls.push(url);
  if(options.signal?.aborted)throw new DOMException("Aborted","AbortError");
  if(url.startsWith("data/ruz/")){
    const key=url.split("/").pop().replace(".json","");
    if(key==="groups")return response([{name:group,groupOid:280}]);
    if(key==="updated")return response({updatedAt:"2026-12-29T09:00:00+03:00"});
    if(slowRuz&&key==="2027-01-04")await wait(80);
    return Object.hasOwn(days,key)?response(days[key]):response({},404);
  }
  if(url.includes("assistant"))return response({ok:true,configured:true,provider:"Workers AI",mode:"text-only",freePlanConfirmed:true});
  const parsed=new URL(url);
  if(parsed.pathname==="/stations"){
    const q=parsed.searchParams.get("q");
    if(q==="ЛЬВОВСКАЯ")return response({},503);
    return response({stations:[
      {code:"s1",title:"Львовская",country:"Россия"},
      {code:"bad",title:"Львовская",country:"Украина"},
      {code:"unknown",title:"Львовская"},
      {code:"s2",title:"Москва-Курская",country:"Россия"}
    ].filter(x=>x.title.toLowerCase().includes(q.toLowerCase()))});
  }
  if(slowTrain){slowTrain=false;await wait(100);}
  if(badTrain)return response({unexpected:true});
  const timestamp=minutes=>new realDate(now.getTime()+minutes*60000).toISOString();
  return response({segments:[35,5,-15].map(m=>({departure:timestamp(m),arrival:timestamp(m+60)}))});
}
let saved=JSON.stringify({days:{"2026-12-28":{checks:{oldTask:true}}},settings:{ruzGroup:group,ruzSubgroup:"2"}});
const sandbox=vm.createContext({
  console,document,fetch,Date:FixedDate,Intl,URLSearchParams,URL,AbortController,AbortSignal,DOMException,Event,
  localStorage:{getItem:()=>saved,setItem:(key,value)=>{saved=value;}},
  setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},
  window:{location:{reload(){}}},alert(){}
});
const run=code=>vm.runInContext(code,sandbox);
const flush=()=>wait(25);
const check=name=>console.log("PASS",name);
(async()=>{
  run(script);await flush();
  assert.equal(el("ruzDate").value,"2026-12-29");
  assert.match(el("ruzStatus").textContent,/2\. Нет данных на 3 из 7/);
  assert.match(el("ruzStatus").textContent,/МСК/);
  assert.match(el("schedule").textContent,/Геодезия/);
  assert.doesNotMatch(el("schedule").textContent,/Информатика/);
  assert.match(el("ruzLiveProgress").textContent,/Сейчас идёт: 2 пара/);
  el("ruzGapsBtn").click();assert.match(el("schedule").textContent,/3-я пара/);assert.doesNotMatch(el("schedule").textContent,/1-я пара/);
  check("RUZ auto-load, deduplication, subgroup, Moscow clock and gap calculation");
  el("ruzDayTabs").children[2].click();assert.match(el("schedule").textContent,/Занятий нет/);
  el("ruzDayTabs").children[3].click();assert.match(el("schedule").textContent,/Нет данных в кэше/);
  el("ruzDayTabs").children[5].click();assert.match(el("schedule").textContent,/Не удалось загрузить/);
  check("confirmed empty, missing and malformed cache are distinct");
  await run('ruzViewMode="week";loadRuzWeek()');
  assert.equal(el("schedule").children.length,7);
  assert.match(el("schedule").children[3].textContent,/Нет данных/);
  el("ruzDate").value="2026-12-29";await run('ruzViewMode="month";loadRuzWeek()');
  assert.equal(el("ruzMonthGrid").children.length,49);
  const boundary=el("ruzMonthGrid").children.find(x=>x.getAttribute("aria-label")?.startsWith("2027-01-01"));
  boundary.click();await flush();
  assert.equal(el("ruzDate").value,"2027-01-01");
  assert.match(el("schedule").textContent,/Нет данных/);
  slowRuz=true;
  run('shiftRuzPeriod(1)');run('shiftRuzPeriod(-1)');await wait(150);
  assert.equal(el("ruzDate").value,"2026-12-28");
  assert.match(el("ruzStatus").textContent,/Загружено занятий/);
  check("month boundary and stale period request");
  el("ruzGroup").value="Несуществующая";await run("loadRuzWeek()");
  assert.match(el("ruzStatus").textContent,/Группа не найдена/);
  assert.match(el("assistantStatusText").textContent,/Локальный помощник/);assert.equal(el("assistantCloudMode").disabled,false);
  check("unknown group and initial assistant health check");
  assert.equal(el("totalDone").textContent,"1");
  el("activityTodayBtn").click();
  assert.equal(el("totalDone").textContent,"2");assert.equal(el("streak").textContent,"2");assert.equal(el("weekRate").textContent,"2/7");
  el("activityTodayBtn").click();assert.equal(el("totalDone").textContent,"1");
  el("activityTodayBtn").click();assert.equal(JSON.parse(saved).days["2026-12-29"].checks.rhythmDailyActivity,true);
  check("activity, streak, undo and local persistence");
  const from=el("trainFrom"),to=el("trainTo");
  from.focus();from.value="Львовская";from.dispatchEvent({type:"input"});await wait(240);
  assert.equal(el("trainFromSuggestions").children.length,1);
  el("trainFromSuggestions").children[0].click();
  assert.equal(run("trainSearchState.fromCode"),"s1");
  to.focus();to.value="Львовская";to.dispatchEvent({type:"input"});await wait(240);
  el("trainToSuggestions").children[0].click();await run("trainSearch()");
  assert.match(el("trainSearchMessage").textContent,/должны различаться/);
  to.focus();to.value="Москва";to.dispatchEvent({type:"input"});await wait(240);
  el("trainToSuggestions").children[0].click();
  await run("trainSearch()");
  assert.equal(run("trainSegments.length"),3);
  assert.equal(run("Date.parse(trainSegments[0].departure)<Date.parse(trainSegments[1].departure)"),true);
  assert.match(el("trainResults").textContent,/через 5 мин/);
  run('trainCurrentFilter="upcoming";trainRenderSegments()');
  assert.equal(el("trainResults").querySelectorAll(".tm-train-card").length,2);
  check("station suggestions, Russia-only, partial failure, same station, sorting and filters");
  slowTrain=true;const first=run("trainSearch()");
  el("trainSwap").click();const second=run("trainSearch()");
  await Promise.all([first,second]);
  assert.match(el("trainRouteSummary").textContent,/Москва-Курская → Львовская/);
  assert.equal(el("trainSearchButton").disabled,false);
  badTrain=true;await run("trainSearch()");
  assert.match(el("trainResults").textContent,/Не удалось загрузить/);
  check("route switch abort and malformed train response");
  el("themeToggle").click();assert.equal(document.body.dataset.theme,"dark");
  check("theme toggle");
  const best=run(`chooseCommute([
    {departure:"2026-12-30T06:00:00+03:00",arrival:"2026-12-30T07:40:00+03:00"},
    {departure:"2026-12-30T06:40:00+03:00",arrival:"2026-12-30T08:05:00+03:00"},
    {departure:"2026-12-30T06:45:00+03:00",arrival:"2026-12-30T08:05:00+03:00",delay_minutes:1},
    {departure:"2026-12-30T06:50:00+03:00",arrival:"2026-12-30T08:04:00+03:00",cancelled:true}
  ],"2026-12-30","08:30",15,10)`);
  assert.equal(best.departure,Date.parse("2026-12-30T06:40:00+03:00"));
  assert.equal(run('chooseCommute([],"2026-12-30","08:30",15,10)'),null);
  badTrain=false;
  el("ruzGroup").value=group;
  days["2026-12-30"]=[lesson];
  el("ruzDate").value="2026-12-30";
  await run("loadRuzWeek()");
  assert.equal(el("commute").classList.contains("hidden"),false);
  el("commuteSearch").click();await flush();
  assert.equal(el("trainDate").value,"2026-12-30");
  assert(calls.some(url=>url.includes("date=2026-12-30")));
  check("commute cutoff, delay, cancellation and empty results");
  const planned=run(`chooseCommute([
    {departure:"2026-12-30T06:00:00+03:00",arrival:"2026-12-30T07:40:00+03:00"},
    {departure:"2026-12-30T06:40:00+03:00",arrival:"2026-12-30T08:05:00+03:00"}
  ],"2026-12-30","08:30",15,10,Date.parse("2026-12-30T06:26:00+03:00"),10,5)`);
  assert.equal(planned,null,"cannot catch a train if the home departure deadline passed");
  const exact=run(`chooseCommute([
    {departure:"2026-12-30T06:40:00+03:00",arrival:"2026-12-30T08:05:00+03:00"}
  ],"2026-12-30","08:30",15,10,Date.parse("2026-12-30T06:25:00+03:00"),10,5)`);
  assert.equal(exact.leave,Date.parse("2026-12-30T06:25:00+03:00"));
  assert.equal(exact.reachStation,Date.parse("2026-12-30T06:35:00+03:00"));
  assert.equal(exact.reachCampus,Date.parse("2026-12-30T08:20:00+03:00"));
  assert.match(run('commuteClock(Date.parse("2026-12-29T23:55:00+03:00"),"2026-12-30")'),/29\.12\.2026 23:55/);
  assert.equal(run('chooseCommute([],"2026-12-30","08:30",15,10,Date.now(),-1,5)'),null);
  assert.equal(el("commuteHome").value,"10");
  assert.equal(el("commuteBoard").value,"5");
  run(`trainSegments=[{departure:"2026-12-30T08:00:00+03:00",arrival:"2026-12-30T09:30:00+03:00"}];trainLastUpdated=new Date();renderCommute()`);
  assert.match(el("commuteTimeline").textContent,/Выйти из дома не позднее 07:45/);
  assert.match(el("commuteTimeline").textContent,/Примерно в вузе 09:45/);
  el("commuteHome").value="20";el("commuteHome").dispatchEvent({type:"input"});
  assert.match(el("commuteTimeline").textContent,/07:35/);
  assert.equal(JSON.parse(saved).settings.commuteHome,20);
  el("commuteHome").value="";el("commuteHome").dispatchEvent({type:"input"});
  assert.equal(el("commuteSearch").disabled,true);
  assert.equal(el("commuteTimeline").classList.contains("hidden"),true);
  assert.equal(JSON.parse(saved).settings.commuteHome,20);
  run("syncCommuteFields();renderCommute()");
  assert.equal(el("commuteHome").value,"20");
  el("trainSwap").click();
  assert.equal(el("commuteTimeline").classList.contains("hidden"),true);
  check("door-to-campus timing, boarding buffer, Moscow date boundary, persistence and route invalidation");
  const reverse=run(`chooseReturn([
    {departure:"2026-12-30T11:50:00+03:00",arrival:"2026-12-30T13:10:00+03:00"},
    {departure:"2026-12-30T12:05:00+03:00",arrival:"2026-12-30T13:00:00+03:00"},
    {departure:"2026-12-30T11:59:00+03:00",arrival:"2026-12-30T12:30:00+03:00",cancelled:true}
  ],"2026-12-30","11:40",[10,5,15,10],Date.parse("2026-12-30T11:35:00+03:00"))`);
  assert.equal(reverse.reachHome,Date.parse("2026-12-30T13:10:00+03:00"));
  assert.equal(reverse.departure,Date.parse("2026-12-30T12:05:00+03:00"));
  const oldFrom=run("trainSearchState.fromCode"),oldTo=run("trainSearchState.toCode");
  await run("searchReturn()");
  assert(calls.some(url=>url.includes("from="+oldTo+"&to="+oldFrom+"&date=2026-12-30")));
  assert.equal(run("trainSearchState.fromCode"),oldFrom);
  assert.match(run('assistantLocalReply("Какие пары?")'),/Геодезия/);
  const oldCalls=calls.length;await run('assistantSendMessage("Какие пары?")');
  assert.equal(calls.length,oldCalls);
  assert.match(el("assistantMessages").textContent,/Геодезия/);
  const nav=document.querySelectorAll("[data-page-target]");
  nav.find(x=>x.dataset.pageTarget==="study").click();
  assert.equal(el("page-study").classList.contains("page-hidden"),false);
  assert.equal(el("page-trains").classList.contains("page-hidden"),true);
  assert.equal(JSON.parse(saved).settings.appPage,"study");
  el("trainCollapseToggle").click();
  assert.equal(el("page-study").classList.contains("page-hidden"),false);
  check("return route, offline helper, independent page navigation");
  console.log("11 regression scenarios passed (simulated DOM/network).");
})().catch(err=>{console.error(err);process.exitCode=1;});
