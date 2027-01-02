/* Original low-poly skinned characters. glTF 2.0, metres, Y-up, facing +Z. */
import fs from 'node:fs';
import * as T from '../static/js/adventure/vendor/three.js';
const palette={skin:0xf2bf94,hair:0x171b28,white:0xf8faf6,blue:0x2851b4,navy:0x202e4d,ink:0x272332,pink:0xc97b76,sole:0xd9e4e8};
const folder='static/assets/avatars/';
const bones=[
 ['Hips',-1,[0,.75,0]],['Spine',0,[0,.18,0]],['Chest',1,[0,.2,0]],['Neck',2,[0,.145,0]],['Head',3,[0,.235,0]],
 ['LeftUpperArm',2,[.30,.015,0]],['LeftLowerArm',5,[.08,-.23,0]],['LeftHand',6,[.03,-.21,.015]],
 ['RightUpperArm',2,[-.30,.015,0]],['RightLowerArm',8,[-.08,-.23,0]],['RightHand',9,[-.03,-.21,.015]],
 ['LeftUpperLeg',0,[.13,-.055,0]],['LeftLowerLeg',11,[0,-.29,0]],['LeftFoot',12,[0,-.29,.035]],
 ['RightUpperLeg',0,[-.13,-.055,0]],['RightLowerLeg',14,[0,-.29,0]],['RightFoot',15,[0,-.29,.035]]
];
const globals=bones.map((b,i)=>{const v=new T.Vector3(...b[2]);if(b[1]>=0)v.add(new T.Vector3(...globalsSafe(b[1])));return v.toArray();});
function globalsSafe(i){const b=bones[i],a=[...b[2]];if(b[1]>=0){const p=globalsSafe(b[1]);for(let k=0;k<3;k++)a[k]+=p[k];}return a;}
function generate(gender){
 const doc={asset:{version:'2.0',generator:'Temporal Odyssey original UNETI chibi rig v1',copyright:'Original geometry and animations: project author. UNETI logo: official university asset, retained trademark.'},scene:0,scenes:[{nodes:[0]}],nodes:[{name:'Traveler-'+gender,children:[1,bones.length+1]}],meshes:[],skins:[],animations:[],bufferViews:[],accessors:[],buffers:[],materials:[{name:'Traveler-Atlas-PBR',doubleSided:false,pbrMetallicRoughness:{baseColorTexture:{index:0},metallicFactor:0,roughnessFactor:.84}}],textures:[{source:0,sampler:0}],samplers:[{magFilter:9729,minFilter:9987,wrapS:33071,wrapT:33071}],images:[]};
 const chunks=[];let offset=0;
 function buf(array,type,componentType=5126,target){
   const bytes=Buffer.from(array.buffer,array.byteOffset,array.byteLength),view=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:bytes.length,...(target?{target}:{})})-1;
   const pad=(4-bytes.length%4)%4;chunks.push(bytes,Buffer.alloc(pad));offset+=bytes.length+pad;
   const size={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16}[type],acc={bufferView:view,componentType,count:array.length/size,type};
   if(type==='VEC3'){acc.min=[0,1,2].map(k=>{let m=Infinity;for(let i=k;i<array.length;i+=3)m=Math.min(m,array[i]);return m;});acc.max=[0,1,2].map(k=>{let m=-Infinity;for(let i=k;i<array.length;i+=3)m=Math.max(m,array[i]);return m;});}
   return doc.accessors.push(acc)-1;
 }
 bones.forEach(([name,parent,translation],i)=>doc.nodes.push({name,translation,children:bones.map((b,j)=>b[1]===i?j+1:-1).filter(x=>x>0)}));
 const pos=[],normal=[],uv=[],color=[],joint=[],weights=[],indices=[];
 function add(geo,pigment,bone,xyz,scale=[1,1,1],rotation=[0,0,0],texture=false){
   const transform=new T.Matrix4().compose(new T.Vector3(...xyz),new T.Quaternion().setFromEuler(new T.Euler(...rotation)),new T.Vector3(...scale));
   geo.applyMatrix4(transform);const base=pos.length/3,c=new T.Color(palette[pigment]);
   pos.push(...geo.attributes.position.array);normal.push(...geo.attributes.normal.array);
   for(let i=0;i<geo.attributes.position.count;i++){
     uv.push(...(texture?[.55+geo.attributes.uv.getX(i)*.40,.92-geo.attributes.uv.getY(i)*.40]:[.05,.05]));
     color.push(c.r,c.g,c.b);joint.push(bone,0,0,0);weights.push(1,0,0,0);
   }
   indices.push(...(geo.index?Array.from(geo.index.array):Array.from({length:geo.attributes.position.count},(_,i)=>i)).map(i=>i+base));geo.dispose();
 }
 function ball(p,b,x,y,z,w,h,d,segments=16,rings=10){add(new T.SphereGeometry(.5,segments,rings),p,b,[x,y,z],[w,h,d]);}
 function box(p,b,x,y,z,w,h,d,rz=0){add(new T.BoxGeometry(),p,b,[x,y,z],[w,h,d],[0,0,rz]);}
 function limb(p,b,a,bp,r1,r2){const av=new T.Vector3(...a),bv=new T.Vector3(...bp),v=bv.clone().sub(av);const geo=new T.CylinderGeometry(r2,r1,v.length(),12,2);geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize()));add(geo,p,b,av.add(bv).multiplyScalar(.5).toArray());}
 // White rounded polo torso, shoulder panels, short sleeves and real collar pieces.
 const points=[[.218,.70],[.235,.75],[.226,.9],[.27,1.1],[.255,1.17],[.102,1.24]].map(([x,y])=>new T.Vector2(x,y));
 add(new T.LatheGeometry(points,24), 'white',2,[0,0,0],[1,1,.66]);
 ball('skin',3,0,1.265,0,.14,.19,.14);
 add(new T.CylinderGeometry(.104,.113,.055,24,1,true),'blue',2,[0,1.245,0],[1,1,.85]);
 add(new T.CylinderGeometry(.108,.11,.009,24,1,true),'white',2,[0,1.27,0],[1,1,.85]);
 for(const sign of [-1,1]){
   const upper=sign===1?5:8,lower=sign===1?6:9,hand=sign===1?7:10;
   const sh=globals[upper],el=globals[lower],ha=globals[hand];
   limb('white',upper,[sign*.25,1.15,0],[sign*.355,1.01,0],.103,.092);
   limb('skin',upper,[sign*.35,1.015,0],el,.067,.062);
   limb('skin',lower,el,ha,.063,.051);
   ball('skin',hand,...ha,.12,.15,.11,12,8);
   ball('skin',hand,ha[0]-sign*.044,ha[1]-.004,ha[2]+.035,.065,.09,.065,10,6);
   // Blue shoulder stripe continues down each outer sleeve; a thin white cuff.
   limb('blue',upper,[sign*.255,1.215,.0],[sign*.425,1.045,.0],.017,.019);
   box('blue',2,sign*.195,1.177,0,.18,.018,.035,sign*-.10);
   limb('white',upper,[sign*.349,1.035,0],[sign*.36,1.013,0],.096,.096);
   const collar=new T.BufferGeometry();
   collar.setAttribute('position',new T.Float32BufferAttribute([sign*.015,1.225,.08,sign*.13,1.24,.035,sign*.105,1.13,.155,sign*.015,1.225,.08,sign*.105,1.13,.155,sign*.045,1.166,.164],3));
   if(sign===-1){const arr=collar.attributes.position.array;for(let i=0;i<18;i+=9){for(let j=0;j<3;j++){const t=arr[i+3+j];arr[i+3+j]=arr[i+6+j];arr[i+6+j]=t;}}}
   collar.computeVertexNormals();add(collar,'blue',2,[0,0,0]);
   box('white',2,sign*.086,1.175,.162,.065,.008,.008,sign*.75);
   box('blue',2,sign*.067,1.203,.125,.083,.07,.018,-sign*.44);
   const leg=sign===1?11:14,knee=sign===1?12:15,foot=sign===1?13:16;
   limb('navy',leg,globals[leg],globals[knee],.096,.088);
   limb('navy',knee,globals[knee],[sign*.13,.10,.02],.087,.076);
   ball('white',foot,sign*.13,.075,.075,.195,.14,.32,16,8);
   ball('sole',foot,sign*.13,.029,.07,.198,.048,.32,16,6);
   box('blue',foot,sign*.13,.083,-.066,.14,.067,.02);
   box('blue',foot,sign*.215,.076,.045,.014,.07,.1,-.24);
   for(let j=0;j<3;j++)box('sole',foot,sign*.13,.132,.1+j*.024,.09,.006,.008);
 }
 box('blue',2,0,1.128,.166,.046,.175,.012);
 for(let i=0;i<3;i++)ball('white',2,0,1.175-i*.047,.178,.012,.012,.009,8,6);
 // Badge samples the real official UNETI image embedded in the 1024px atlas.
 add(new T.PlaneGeometry(.089,.089),'white',2,[.136,1.105,.156],[1,1,1],[0,.18,0],true);
 // Friendly chibi head with open silhouette, ears, eyes and rounded side-swept hair.
 ball('skin',4,0,1.535,.012,.56,.61,.50,24,18);
 for(const sign of [-1,1]){
   ball('skin',4,sign*.273,1.525,.015,.095,.13,.075,12,8);
   ball('pink',4,sign*.294,1.525,.043,.025,.069,.028,10,6);
   ball('white',4,sign*.108,1.565,.239,.115,.145,.043,16,12);
   ball('ink',4,sign*.105,1.558,.262,.076,.113,.028,16,12);
   ball('white',4,sign*.10-.012,1.591,.279,.026,.034,.012,10,8);
   ball('white',4,sign*.112+.014,1.535,.278,.01,.014,.008,8,6);
   ball('hair',4,sign*.115,1.661,.226,.118,.025,.02,12,6);
   ball('pink',4,sign*.16,1.482,.22,.072,.03,.012,10,6);
 }
 ball('skin',4,0,1.507,.265,.055,.065,.05,12,8);
 ball('pink',4,0,1.436,.239,.102,.035,.018,16,8);
 ball('white',4,0,1.444,.25,.065,.012,.008,10,6);
 // Hair cap is a hemisphere; it does not hide the face.
 add(new T.SphereGeometry(.5,24,12,0,Math.PI*2,0,Math.PI*.52),'hair',4,[0,1.56,-.02],[.61,.63,.55]);
 for(let i=0;i<7;i++){
   const x=(i-3)*.071,y=1.735-Math.abs(i-3)*.015;
   add(new T.SphereGeometry(.5,12,8),'hair',4,[x,y,.173],[.155,.22+(i%2)*.04,.11],[.1,0,-.5+i*.13]);
 }
 for(const sign of [-1,1])ball('hair',4,sign*.249,1.62,.068,.07,.20,.155,12,8);
 if(gender==='female'){
   ball('hair',4,.03,1.63,-.25,.32,.30,.23,18,12);
   add(new T.SphereGeometry(.5,18,14),'hair',4,[.06,1.37,-.31],[.28,.62,.24],[.18,0,-.12]);
   ball('blue',4,.04,1.59,-.31,.20,.055,.18,12,8);
 }
 const attributes={POSITION:buf(new Float32Array(pos),'VEC3',5126,34962),NORMAL:buf(new Float32Array(normal),'VEC3',5126,34962),TEXCOORD_0:buf(new Float32Array(uv),'VEC2',5126,34962),COLOR_0:buf(new Float32Array(color),'VEC3',5126,34962),JOINTS_0:buf(new Uint16Array(joint),'VEC4',5123,34962),WEIGHTS_0:buf(new Float32Array(weights),'VEC4',5126,34962)};
 doc.meshes.push({name:'Traveler-Skinned',primitives:[{attributes,indices:buf(new Uint16Array(indices),'SCALAR',5123,34963),material:0}]});
 doc.nodes.push({name:'TravelerMesh',mesh:0,skin:0});
 const inverse=bones.flatMap((_,i)=>new T.Matrix4().makeTranslation(...globals[i].map(x=>-x)).toArray());
 doc.skins.push({name:'SharedHumanoid17',joints:bones.map((_,i)=>i+1),skeleton:1,inverseBindMatrices:buf(new Float32Array(inverse),'MAT4')});
 for(const name of ['idle','walk','run','turn','interact','wave','talk']){
   const duration=name==='run'?.65:name==='walk'?1:name==='idle'?3:1.6,steps=32;
   const times=new Float32Array(Array.from({length:steps+1},(_,i)=>i/steps*duration));
   const time=buf(times,'SCALAR');const samplers=[],channels=[];
   const targetBones=name==='idle'?[2,4]:name==='turn'?[1,2,4]:[4,5,6,8,9,11,12,14,15];
   for(const b of targetBones){
     const quats=[];
     for(let i=0;i<=steps;i++){
       const phase=i/steps*Math.PI*2,w=Math.sin(phase),op=b===8||b===9||b===14||b===15?-1:1;
       let rx=0,ry=0,rz=0;
       if(name==='idle'){rx=b===4?.025*w:0;ry=b===4?.05*w:0;}
       else if(name==='walk'||name==='run'){
         const power=name==='run'?1.05:.58;
         if([11,14].includes(b))rx=w*op*power;
         if([12,15].includes(b))rx=Math.max(0,-w*op)*power*.8;
         if([5,8].includes(b))rx=-w*op*power*.8;
         if([6,9].includes(b))rx=-.12-(name==='run'?.5:0);
       } else if(name==='turn'){ry=b===4?w*.3:w*.1;}
       else{if(b===8){rz=1.65;rx=(name==='wave'?.4:.15)+w*.16;}if(b===9){rz=.4+w*.26;rx=-.25;}if(b===4){ry=w*.08;rx=w*.04;}}
       quats.push(...new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)).toArray());
     }
     const idx=samplers.push({input:time,output:buf(new Float32Array(quats),'VEC4'),interpolation:'LINEAR'})-1;
     channels.push({sampler:idx,target:{node:b+1,path:'rotation'}});
   }
   doc.animations.push({name,samplers,channels});
 }
 // Embed atlas in GLB as well as shipping the reusable source texture.
 const texture=fs.readFileSync(folder+'uniform-atlas.png'),view=doc.bufferViews.push({buffer:0,byteOffset:offset,byteLength:texture.length})-1;
 const pad=(4-texture.length%4)%4;chunks.push(texture,Buffer.alloc(pad));offset+=texture.length+pad;doc.images.push({bufferView:view,mimeType:'image/png',name:'Official UNETI badge + white textile'});
 doc.buffers.push({byteLength:offset});
 const json=Buffer.from(JSON.stringify(doc)),len=(json.length+3)&~3,head=Buffer.alloc(20),bh=Buffer.alloc(8);
 head.write('glTF');head.writeUInt32LE(2,4);head.writeUInt32LE(28+len+offset,8);head.writeUInt32LE(len,12);head.write('JSON',16);bh.writeUInt32LE(offset);bh.write('BIN',4);
 fs.writeFileSync(folder+gender+'.glb',Buffer.concat([head,json,Buffer.alloc(len-json.length,32),bh,...chunks]));
 return {gender,triangles:indices.length/3,vertices:pos.length/3,bones:bones.length,clips:doc.animations.map(a=>a.name),bytes:28+len+offset};
}
fs.writeFileSync(folder+'manifest.json',JSON.stringify({version:1,units:'metres',up:'Y',forward:'+Z',license:'CC0-1.0 for original mesh, UV, rig and animations; UNETI logo is a third-party trademark, official source recorded in LICENSE.md.',models:['male','female'].map(generate)},null,2));
console.log(fs.readFileSync(folder+'manifest.json','utf8'));
