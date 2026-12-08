import {powers,type Match} from '../game/match.js';
export function drawCourt(ctx:CanvasRenderingContext2D,m:Match,night:boolean){
ctx.fillStyle=night?'#183d30':'#236447';ctx.fillRect(0,0,1000,620);
ctx.strokeStyle='#c4d5c2';ctx.lineWidth=3;ctx.strokeRect(17,17,966,586);
ctx.fillStyle='#afc6af';ctx.fillRect(499,18,2,584);
ctx.globalAlpha=.4;ctx.fillRect(18,309,964,2);ctx.globalAlpha=1;
for(let i=0;i<2;i++){
 const p=m.pads[i];ctx.fillStyle=p.armed>0?'#ffc477':'#f8f4e4';ctx.fillRect(i===0?31:956,p.y-p.height/2,13,p.height);
 if(p.shield){ctx.fillStyle='#c4d5c2';ctx.fillRect(i===0?5:991,20,4,580);}
}
ctx.fillStyle='#ffe5a9';
for(const b of m.balls){if(!b.active)continue;ctx.beginPath();ctx.arc(b.x,b.y,8,0,Math.PI*2);ctx.fill();}
if(m.orb.life>0){ctx.fillStyle='#f6e8c8';ctx.beginPath();ctx.arc(m.orb.x,m.orb.y,22,0,Math.PI*2);ctx.fill();ctx.fillStyle='#183d30';ctx.textAlign='center';ctx.font='bold 18px system-ui';ctx.fillText(['2×','↕','S','»'][m.orb.kind],m.orb.x,m.orb.y+6);}
}
export {powers};
