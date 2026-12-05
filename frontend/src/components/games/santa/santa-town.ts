import * as THREE from "three";

type Paint = (ctx: CanvasRenderingContext2D) => void;
function painted(width: number, height: number, paint: Paint) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) paint(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function poly(ctx: CanvasRenderingContext2D, color: string, points: number[][]) {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fill();
}
function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
}
const randomAt = (i: number) => THREE.MathUtils.euclideanModulo(Math.sin(i * 13.7 + 9.2) * 43758.54, 1);
const paints = ["#ae394b", "#337c86", "#b77345", "#476899", "#9c5173"];
const fairy = ["#fff2ba", "#ff717e", "#8bffed", "#ffb777"];

export function chaletTexture(index: number) {
  return painted(256, 192, c => {
    c.fillStyle = paints[index % paints.length];
    c.fillRect(0, 0, 256, 192);
    for (let y = 5; y < 192; y += 13) {
      c.fillStyle = "#42273a36"; c.fillRect(0, y, 256, 2);
    }
    c.fillStyle = "#592e46";
    for (const x of [5, 244]) c.fillRect(x, 0, 7, 192);
    c.fillRect(0, 169, 256, 7);
    for (const x of [43, 164]) {
      c.fillStyle = "#623746"; c.fillRect(x-6, 59, 57, 66);
      const light = c.createLinearGradient(0,65,0,120);
      light.addColorStop(0,"#fff4bc"); light.addColorStop(1,"#ffad52");
      c.fillStyle = light; c.fillRect(x, 64, 45, 56);
      c.fillStyle = "#754149"; c.fillRect(x+20,64,4,56); c.fillRect(x,85,45,4);
      c.fillStyle = "#fff1dc"; c.fillRect(x-9,122,63,5);
      c.fillStyle = "#fffae2"; c.fillRect(x+8,104,4,13);
      disc(c,x+10,101,3,"#fff394");
    }
    c.fillStyle="#523044"; c.fillRect(103,100,50,92);
    c.fillStyle="#855443"; c.fillRect(109,105,38,87);
    disc(c,128,93,17,"#204d53");disc(c,128,93,9,paints[index%paints.length]);
    for(let i=0;i<10;i++){const a=i*.628;disc(c,128+13*Math.cos(a),93+13*Math.sin(a),3,i%3?"#58927f":"#ea5756");}
    poly(c,"#ff686d",[[115,72],[128,78],[141,72],[140,85],[128,80],[115,85]]);
    c.fillStyle="#fff3e6";c.fillRect(0,0,256,8);
    for(let x=8;x<256;x+=16){disc(c,x,7,6+randomAt(x)*4,"#fff3e6");}
    c.beginPath();c.moveTo(0,18);c.quadraticCurveTo(128,48,256,18);c.strokeStyle="#563a50";c.lineWidth=2;c.stroke();
    for(let i=0;i<13;i++){const t=(i+.5)/13;disc(c,256*t,20+60*t*(1-t),3.6,fairy[i%4]);}
  });
}

export function snowTexture() {
  const tex = painted(512,512,c=>{
    c.fillStyle="#f3f8ff";c.fillRect(0,0,512,512);
    for(let i=0;i<260;i++){
      const x=randomAt(i)*512,y=randomAt(i+400)*512;
      c.fillStyle=i%4?"#dae6f0":"#ffffff";c.fillRect(x,y,1+randomAt(i+700)*5,1.6);
    }
    for(let i=0;i<10;i++){
      const x=72+i*9+(i%2)*8,y=75+i*13;
      c.beginPath();c.ellipse(x,y,2.7,5.4,-.52,0,Math.PI*2);c.fillStyle="#d1e0ef";c.fill();
    }
    for(let j=0;j<3;j++)for(let i=0;i<4-j;i++){
      c.fillStyle=(i+j)%2?"#e5ebf3":"#e0eaf3";
      c.beginPath();c.roundRect(270+i*27+j*13,300+j*13,25,11,3);c.fill();
    }
  });
  tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(45,45);return tex;
}

// A single painted horizon gives distant roof lights and snowy mountains a silhouette even in portrait.
export function horizonTexture(seed: number) {
  const tex = painted(2048,256,c=>{
    const hill=(x:number)=>119+23*Math.cos(x*Math.PI/256)+14*Math.cos(x*Math.PI/128)+7*Math.cos(x*Math.PI/32);
    const mt:number[][]=[[0,256]];
    for(let x=0;x<=2048;x+=4)mt.push([x,hill(x)]);
    mt.push([2048,256]);poly(c,"#b5accc",mt);
    for(let x=0;x<2048;x+=4)poly(c,"#f8dce1",[[x,hill(x)],[x+4,hill(x+4)],[x+4,hill(x+4)+5+5*Math.cos(x/17)],[x,hill(x)+6]]);
    for(let i=0;i<124;i++){
      const x=i*17-12,y=174+randomAt(i+seed)*26,w=12+randomAt(i+2)*12,h=7+randomAt(i+6)*14;
      c.fillStyle=i%2?"#9a88ac":"#a891ac";c.fillRect(x,y,w,h+60);
      poly(c,"#ede0eb",[[x-2,y],[x+w*.43,y-h],[x+w+2,y]]);
      for(let k=3;k<w-2;k+=6){c.fillStyle="#ffe5ac";c.fillRect(x+k,y+5,2,3);}
      if(i%11===1){c.fillStyle="#9583a3";c.fillRect(x,y-18,5,25);poly(c,"#e9d2e0",[[x-2,y-18],[x+2,y-33],[x+7,y-18]]);}
    }
  });
  tex.wrapS=THREE.RepeatWrapping;return tex;
}

// Wires, lanterns and striped market booths are batched in short, independently culled blocks.
export function festivalBlock(start: number, width: number, lite: boolean) {
  const group=new THREE.Group();
  group.position.z=-start;
  const dummy=new THREE.Object3D();
  const cable:number[]=[];
  const shapes: {p:number[];s:number[];c:number;angle:number}[][]=[[],[]];
  function part(k:number,x:number,y:number,z:number,a:number,b:number,d:number,c:number,angle=0){
    shapes[k].push({p:[x,y,z],s:[a,b,d],c,angle});
  }
  const bulbs=[0xffde9d,0xff7584,0x8efae2,0xffb789];
  for(const side of [-1,1]){
    const x=side*(width+2), back=-42;
    part(0,x,7,back,.36,14,.36,0x804554);
    for(let h=2;h<14;h+=2)part(0,x,h,back,.4,.7,.4,0xffe3cc);
    const bx=side*(width+8),bz=-15;
    part(0,bx,1,bz,5.5,2,3.8,0xb24a52);
    for(const dx of [-2.4,2.4])for(const dz of [-1.5,1.5])part(0,bx+dx,2.6,bz+dz,.18,3.8,.18,0x884b48);
    for(let j=0;j<7;j++)for(const slope of [-1,1]){
      part(0,bx+(j-3)*.84,4.2,bz+slope*1.1,.85,.22,2.6,j%2?0xffe7ce:0xd84454,slope*.32);
    }
    for(let i=0;i<(lite?2:4);i++){
      part(0,bx-1.9+i,2.25,bz+.6,.76,.55,.68,bulbs[i]);part(0,bx-1.9+i,2.26,bz+.6,.13,.57,.7,0xffe7c1);
    }
  }
  const n=lite?22:34;
  const point=(t:number)=>[(2*t-1)*(width+2),13.9-23*t*(1-t),-42];
  for(let i=0;i<n;i++){cable.push(...point(i/n),...point((i+1)/n));const [x,y,z]=point((i+.5)/n);part(1,x,y-.2,z,.34,.52,.34,bulbs[i%4]);}
  const wire=new THREE.BufferGeometry();wire.setAttribute("position",new THREE.Float32BufferAttribute(cable,3));
  group.add(new THREE.LineSegments(wire,new THREE.LineBasicMaterial({color:0x806578})));
  const bulbMat=new THREE.MeshBasicMaterial({color:0xffffff});
  shapes.forEach((list,k)=>{
    const mesh=new THREE.InstancedMesh(k?new THREE.OctahedronGeometry(1):new THREE.BoxGeometry(),k?bulbMat:new THREE.MeshLambertMaterial(),list.length);
    list.forEach(({p,s,c,angle},i)=>{
      dummy.position.set(p[0],p[1],p[2]);dummy.scale.set(s[0],s[1],s[2]);dummy.rotation.x=angle;dummy.updateMatrix();
      mesh.setMatrixAt(i,dummy.matrix);mesh.setColorAt(i,new THREE.Color(c));
    });group.add(mesh);
  });
  return {group,bulbMat};
}