<script lang="ts">
import {onMount} from 'svelte';
import {resolve} from '$app/paths';
import {authState} from '#lib/platform/auth/client-auth.svelte.js';
import {themeState,toggleThemeMode} from '#lib/platform/theme.svelte.js';
import {getBrowserSessionStorage,readRawStorage,writeRawStorage} from '#lib/platform/storage/json-storage.js';
import {parseSave,summarize,type PongSave} from '../progression/state.js';
import {Match} from '../game/match.js';
import Court from './Court.svelte';
let {owner}:{owner:string|null}=$props();
let save=$state(parseSave({})),phase=$state<'setup'|'play'|'pause'|'result'>('setup');
let match=$state.raw<Match|null>(null),score=$state([0,0]),rally=$state(0),best=$state(0);
let id='',ready=$state(false),alive=true,pending:Promise<void>=Promise.resolve(),syncMessage=$state('');
const storage=getBrowserSessionStorage();
function key(){return 'sq_game_v1_ping-pong/'+(owner??'guest');}
function current(){return alive && (authState.user?.id??null)===owner;}
async function sync(upload:boolean){
 if(!owner||!current())return;
 const snapshot=readRawStorage(key(),storage);
 const body=JSON.stringify({...save,winIds:pendingWins()});
 try{
 const res=await fetch('/api/games/ping-pong/state',{method:upload?'PUT':'GET',headers:{'Content-Type':'application/json','X-Sidequest-Account':owner},body:upload?body:undefined});
 if(!res.ok)throw new Error('sync');const data=await res.json() as {envelope?:{state:unknown}};
 if(!data.envelope)throw new Error('offline');
 if(!current()||readRawStorage(key(),storage)!==snapshot)return;
 save=parseSave(data.envelope.state);writeRawStorage(key(),save,storage);writeRawStorage(key()+'/pending',[],storage);writeRawStorage(key()+'/dirty',false,storage);syncMessage='';
 await authState.refreshAccountOverview();
 }catch{if(current())syncMessage='Cloud sync pending';}
}
function pendingWins():string[]{try{return parseSave({winIds:JSON.parse(readRawStorage(key()+'/pending',storage)??'[]')}).winIds;}catch{return [];}}
function persist(){writeRawStorage(key(),save,storage);if(owner){writeRawStorage(key()+'/dirty',true,storage);pending=pending.then(()=>sync(true));}}
function restore(){pending=pending.then(()=>sync(readRawStorage(key()+'/dirty',storage)==='true'));return pending;}
onMount(()=>{try{save=parseSave(JSON.parse(readRawStorage(key(),storage)??'{}'));}catch{save=parseSave({});}
void restore().finally(()=>{if(alive)ready=true;});const retry=()=>void restore();window.addEventListener('online',retry);return ()=>{alive=false;window.removeEventListener('online',retry);};});
function start(){id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');match=new Match({...save});score=[0,0];rally=0;best=0;phase='play';}
function update(){if(!match)return;score=[match.pads[0].score,match.pads[1].score];rally=match.rally;best=match.best;
 if(match.winner<0||phase!=='play')return;phase='result';
 if(match.settings.mode==='solo'){
 save.bestRally=Math.max(save.bestRally,best);
 if(match.winner===0){save.winIds=[...save.winIds,id];if(owner)writeRawStorage(key()+'/pending',[...pendingWins(),id],storage);}
 persist();}}
function set<K extends keyof PongSave>(k:K,value:PongSave[K]){save[k]=value;persist();}
</script>
<main>
<header><a href={resolve('/')}>← Game Library</a><div><button onclick={toggleThemeMode}>{themeState.mode==='day'?'Night':'Day'} mode</button><button onclick={()=>set('muted',!save.muted)}>{save.muted?'Unmute':'Mute'}</button></div></header>
<h1>Ping Pong</h1>
{#if phase==='setup'}
<section class="setup"><div class="table" aria-hidden="true"><i></i><b></b></div>
<div class="options"><h2>Match setup</h2><label>Players<select value={save.mode} onchange={(e)=>set('mode',e.currentTarget.value==='duo'?'duo':'solo')}><option value="solo">Solo vs AI</option><option value="duo">Local two-player</option></select></label>
{#if save.mode==='solo'}<label>Opponent<select bind:value={save.ai} onchange={persist}><option value="rookie">Rookie</option><option value="pro">Pro</option><option value="overlord">Overlord</option></select></label>{/if}
<label>Rules<select bind:value={save.rules} onchange={persist}><option value="classic">Classic</option><option value="overdrive">Overdrive</option></select></label>
<label>First to<select bind:value={save.target} onchange={persist}>{#each [5,7,11] as n (n)}<option value={n}>{n} points</option>{/each}</select></label>
<button class="primary" disabled={!ready} onclick={start}>Start match</button><small>{summarize(save)}</small></div></section>
{:else if match}
<section class="game"><div class="line"><strong>Player 1　{score[0]} – {score[1]}　{save.mode==='duo'?'Player 2':save.ai}</strong><span>Rally {rally}</span></div>
<div class="arena">{#key match}<Court {match} playing={phase==='play'} muted={save.muted} onchange={update} onpause={()=>phase='pause'}/>{/key}
{#if phase!=='play'}<div class="overlay"><div><h2>{phase==='pause'?'Paused':match.winner===0?'Player 1 wins':save.mode==='duo'?'Player 2 wins':'Opponent wins'}</h2><p>Longest rally {best}</p>
{#if phase==='pause'}<button class="primary" onclick={()=>phase='play'}>Resume</button>{/if}<button onclick={start}>{phase==='result'?'Rematch':'Restart'}</button><button onclick={()=>phase='setup'}>Match setup</button></div></div>{/if}</div>
{#if phase==='play'}<button onclick={()=>phase='pause'}>Pause</button><button onclick={()=>match?.smash(0)}>P1 smash</button>{#if save.mode==='duo'}<button onclick={()=>match?.smash(1)}>P2 smash</button>{/if}{/if}</section>
{/if}
<p class="hint">W/S or drag to move · Space or tap to smash{save.mode==='duo'?' · Player 2 uses ↑/↓ and Enter, or the right half of the court.':'.'} {save.rules==='overdrive'?'Hit court pickups for multiball, a larger paddle, a shield, or a speed boost.':''}</p>
{#if syncMessage}<small role="status">{syncMessage}</small>{/if}
</main>
<style>
main{max-width:62rem;margin:auto;padding:clamp(1rem,4vw,3rem);color:var(--ka-ink)}header,.line,header div{display:flex;align-items:center;justify-content:space-between;gap:.5rem}a{text-decoration:underline}button,select{border:1px solid var(--ka-border);border-radius:.4rem;padding:.5rem .8rem;background:var(--ka-surface);color:var(--ka-ink);cursor:pointer}button:focus-visible,select:focus-visible{outline:3px solid #549574}h1{font-size:clamp(2.5rem,8vw,5rem);line-height:1.1;margin:1.5rem 0;font-weight:800;letter-spacing:-.06em}h2{font-size:1.6rem;font-weight:700}.setup{display:grid;grid-template-columns:1fr 1fr;border:1px solid var(--ka-border);border-radius:.7rem;overflow:hidden;background:var(--ka-surface)}.options{padding:1.5rem;display:grid;gap:.7rem}label{display:flex;align-items:center;justify-content:space-between}.primary{background:#1f6e4a;color:white;font-weight:700}.hint,small{color:var(--ka-ink-secondary);margin:1rem 0}.table{position:relative;background:#255d42;overflow:hidden}.table:before{content:'';position:absolute;inset:8%;border:2px solid #e5e7cd;background:linear-gradient(90deg,transparent 49.8%,#e5e7cd 49.8% 50.2%,transparent 50.2%)}.table i,.table b{position:absolute;width:8px;height:22%;top:20%;left:12%;background:ivory;border-radius:4px}.table b{left:86%;top:58%}.table:after{content:'';position:absolute;left:62%;top:37%;width:14px;height:14px;background:#ffe5a9;border-radius:50%}.arena{position:relative;margin:.6rem 0}.overlay{position:absolute;inset:0;display:grid;place-items:center;background:#12121166}.overlay div{padding:1.2rem;border-radius:.6rem;background:var(--ka-surface)}.game button{margin:.2rem}.arena{max-width:min(100%,115vh);margin-inline:auto}@media(max-width:600px){.setup{grid-template-columns:1fr}.table{height:8rem}.options{padding:1rem}header button{font-size:.8rem}}
</style>
