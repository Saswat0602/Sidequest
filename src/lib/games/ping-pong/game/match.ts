import type {Settings} from '../progression/state.js';
const clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const paddle=()=>({y:310,vy:0,height:96,cooldown:0,armed:0,mega:0,shield:false,score:0});
const ball=()=>({x:500,y:310,vx:0,vy:0,spin:0,owner:0,active:false});
export const powers=['Multiball','Mega paddle','Goal shield','Hyper surge'] as const;
const profiles={rookie:[430,.22,58,.14],pro:[640,.11,24,.36],overlord:[860,.04,7,.62]};
export class Match{
 readonly pads=[paddle(),paddle()];
 readonly balls=[ball(),ball(),ball()];
 readonly axis=[0,0];readonly pointer=[NaN,NaN];
 readonly orb={x:0,y:0,kind:0,life:0};
 rally=0;best=0;winner=-1;serve=.85;direction=1;hits=0;
 private spawn=5; private reaction=0; private aim=310;
 constructor(readonly settings:Settings,private random:()=>number=Math.random){this.direction=random()<.5?-1:1;}
 smash(side:number){const p=this.pads[side];if(p.cooldown<=0){p.armed=.24;p.cooldown=2.2;}}
 private move(side:number,dt:number){
 const p=this.pads[side];p.armed-=dt;p.cooldown-=dt;p.mega-=dt;p.height=p.mega>0?150:96;
 let target=this.pointer[side],speed=1500;
 if(side===1 && this.settings.mode==='solo'){
 const [max,delay,error,chance]=profiles[this.settings.ai];speed=max;this.reaction-=dt;
 if(this.reaction<=0){this.reaction=delay;let b=this.balls[0];for(const next of this.balls)if(next.active && (!b.active||next.x>b.x))b=next;
 const t=b.active&&b.vx>0?Math.max(0,(950-b.x)/b.vx):0;
 const projected=(b.y+b.vy*t-24)%1144;this.aim=b.vx>0?24+572-Math.abs(Math.abs(projected)-572)+(this.random()-.5)*2*error:310;
 if(b.x>800&&this.random()<chance)this.smash(1);
 }target=this.aim;
 }
 const delta=Number.isFinite(target)?clamp(target-p.y,-speed*dt,speed*dt):this.axis[side]*700*dt;
 const y=clamp(p.y+delta,16+p.height/2,604-p.height/2);p.vy=(y-p.y)/dt;p.y=y;
 }
 private power(b:ReturnType<typeof ball>){
 const o=this.orb,p=this.pads[b.owner];o.life=0;
 if(o.kind===0){const clone=this.balls.find(item=>!item.active);if(clone)Object.assign(clone,b,{vy:-b.vy+80});}
 if(o.kind===1)p.mega=9;
 if(o.kind===2)p.shield=true;
 if(o.kind===3){const scale=Math.min(1.28,1320/Math.hypot(b.vx,b.vy));b.vx*=scale;b.vy*=scale;b.spin+=380;}
 }
 private advance(b:ReturnType<typeof ball>,dt:number){
 const side=b.vx<0?0:1,sign=side===0?1:-1,p=this.pads[side];
 const old=b.x;b.vy=clamp(b.vy+b.spin*dt,-1100,1100);b.spin*=Math.exp(-1.3*dt);b.x+=b.vx*dt;b.y+=b.vy*dt;
 if(b.y<24||b.y>596){b.y=clamp(b.y,24,596);b.vy=b.y===24?Math.abs(b.vy):-Math.abs(b.vy);}
 const face=side===0?52:948;
 if((old-face)*sign>=0 && (b.x-face)*sign<=0 && Math.abs(b.y-p.y)<=p.height/2+8){
 const angle=clamp((b.y-p.y)/(p.height/2),-1,1)*1.02;
 const speed=Math.min(1320,Math.hypot(b.vx,b.vy)*(p.armed>0?1.42:1.05));
 b.x=face+sign;b.vx=sign*speed*Math.cos(angle);b.vy=speed*Math.sin(angle);b.spin=clamp(p.vy*.42,-520,520);b.owner=side;p.armed=0;
 this.rally++;this.best=Math.max(this.best,this.rally);this.hits++;
 }
 if(this.orb.life>0 && Math.hypot(b.x-this.orb.x,b.y-this.orb.y)<30)this.power(b);
 if(b.x>=-8 && b.x<=1008)return;
 if(p.shield){p.shield=false;b.vx=sign*Math.abs(b.vx);b.x=side===0?9:991;return;}
 b.active=false;const scorer=1-side;
 if(++this.pads[scorer].score>=this.settings.target){this.winner=scorer;return;}
 if(!this.balls.some(item=>item.active)){this.direction=scorer===0?1:-1;this.serve=.85;this.rally=0;this.orb.life=0;}
 }
 step(dt:number){
 if(this.winner>=0)return;
 this.move(0,dt);this.move(1,dt);
 if(this.serve>0){this.serve-=dt;if(this.serve<=0){const b=this.balls[0];b.active=true;b.x=500;b.y=310;b.vx=this.direction*430;b.vy=(this.random()-.5)*300;b.spin=0;b.owner=this.direction>0?0:1;}return;}
 if(this.settings.rules==='overdrive'){
 this.orb.life-=dt;this.spawn-=dt;
 if(this.spawn<=0){this.spawn=6.2+this.random()*3.5;this.orb.x=340+320*this.random();this.orb.y=95+430*this.random();this.orb.kind=Math.floor(this.random()*4);this.orb.life=11;}
 }
 for(const b of this.balls)if(b.active && this.winner<0)this.advance(b,dt);
 }
}
