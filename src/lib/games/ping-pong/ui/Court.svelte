<script lang="ts">
 import {onMount} from 'svelte';
 import {FixedStepAccumulator} from '#lib/platform/loop.js';
 import type {Match} from '../game/match.js';
 import {drawCourt} from '../renderer/court.js';
 import {themeState} from '#lib/platform/theme.svelte.js';
 let {match,playing,muted,onchange,onpause}:{match:Match;playing:boolean;muted:boolean;onchange:()=>void;onpause:()=>void}=$props();
 let canvas:HTMLCanvasElement;
 let sound:AudioContext|undefined;
 const pointers=new Map<number,number>();
 function beep(){if(!sound||muted||sound.state!=='running')return;const osc=sound.createOscillator(),gain=sound.createGain();osc.frequency.value=500;gain.gain.setValueAtTime(.07,sound.currentTime);gain.gain.exponentialRampToValueAtTime(.001,sound.currentTime+.055);osc.connect(gain);gain.connect(sound.destination);osc.start();osc.stop(sound.currentTime+.06);osc.onended=()=>{osc.disconnect();gain.disconnect();};}
 function enableSound(){if(!muted){sound??=new AudioContext();if(sound.state==='suspended')void sound.resume();}}
 function point(e:PointerEvent,down=false){
 if(!playing)return;const r=canvas.getBoundingClientRect();
 if(down){enableSound();const side=match.settings.mode==='duo'&&e.clientX>r.left+r.width/2?1:0;pointers.set(e.pointerId,side);canvas.setPointerCapture(e.pointerId);match.smash(side);}
 const side=pointers.get(e.pointerId)??0;
 if(e.pointerType==='mouse'||pointers.has(e.pointerId))match.pointer[side]=(e.clientY-r.top)*620/r.height;
 }
 function release(e:PointerEvent){const side=pointers.get(e.pointerId);if(side!==undefined)match.pointer[side]=NaN;pointers.delete(e.pointerId);}
 onMount(()=>{
 const ctx=canvas.getContext('2d');if(!ctx)return;
 const loop=new FixedStepAccumulator();const keys=new Set<string>();let frame=0,last=0;
 function step(dt:number){match.step(dt);}
 function render(t:number){const before=match.hits,score=match.pads[0].score+match.pads[1].score;
 if(playing)loop.advance(last?(t-last)/1000:0,step);else loop.reset();
 if(match.hits!==before||score!==match.pads[0].score+match.pads[1].score){beep();onchange();}
 drawCourt(ctx!,match,themeState.mode==='night');last=t;frame=requestAnimationFrame(render);}
 function keyboard(e:KeyboardEvent){
 if(!playing||!['KeyW','KeyS','ArrowUp','ArrowDown','Space','KeyD','ShiftLeft','Enter','ArrowLeft','Escape','KeyP'].includes(e.code))return;
 if(e.target instanceof HTMLButtonElement && ['Enter','Space'].includes(e.code))return;
 e.preventDefault();const down=e.type==='keydown';
 if(down){enableSound();keys.add(e.code);}else keys.delete(e.code);
 if(down&&!e.repeat){if(e.code==='Escape'||e.code==='KeyP')onpause();if(['Space','KeyD','ShiftLeft'].includes(e.code))match.smash(0);if(['ArrowLeft','Enter'].includes(e.code)&&match.settings.mode==='duo')match.smash(1);}
 match.axis[0]=Number(keys.has('KeyS'))-Number(keys.has('KeyW'));match.axis[1]=Number(keys.has('ArrowDown'))-Number(keys.has('ArrowUp'));
 if(match.axis[0])match.pointer[0]=NaN;if(match.axis[1])match.pointer[1]=NaN;
 }
 function blur(){keys.clear();match.axis.fill(0);match.pointer.fill(NaN);if(playing)onpause();}
 window.addEventListener('keydown',keyboard);window.addEventListener('keyup',keyboard);window.addEventListener('blur',blur);
 frame=requestAnimationFrame(render);return ()=>{cancelAnimationFrame(frame);window.removeEventListener('keydown',keyboard);window.removeEventListener('keyup',keyboard);window.removeEventListener('blur',blur);if(sound)void sound.close();};
 });
</script>
<canvas bind:this={canvas} width="1000" height="620" aria-label="Ping Pong court" onpointerdown={(e)=>point(e,true)} onpointermove={(e)=>point(e)} onpointerup={release} onpointercancel={release}></canvas>
<style>canvas{display:block;width:100%;height:auto;touch-action:none;border-radius:.6rem}</style>
