/* Small glTF 2 reader for our documented, uncompressed skinned asset subset.
   Supports real skin matrices, normals, UV, vertex colours, embedded PNG, PBR,
   quaternion animation channels and crossfades. Rejects unsupported assets. */
import * as T from './vendor/three.js';
export async function loadTraveler(gender, signal) {
  const url=new URL('../../assets/avatars/'+gender+'.glb',import.meta.url);
  const response=await fetch(url,{signal});
  if(!response.ok)throw Error('Không tải được nhân vật '+gender+'. Em vẫn có thể học qua video.');
  const bytes=await response.arrayBuffer(),v=new DataView(bytes),size=v.getUint32(12,true);
  if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes.byteLength)throw Error('Tệp nhân vật chưa tải đủ.');
  const d=JSON.parse(new TextDecoder().decode(new Uint8Array(bytes,20,size))),bin=28+size;
  if(d.extensionsRequired?.length||d.meshes.length!==1||!d.skins?.length)throw Error('Định dạng nhân vật chưa được hỗ trợ.');
  const stride={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT4:16};
  function accessor(i){const a=d.accessors[i],b=d.bufferViews[a.bufferView],Arr=({5123:Uint16Array,5126:Float32Array})[a.componentType];if(!Arr||b.byteStride||a.sparse)throw Error('Accessor không hỗ trợ.');return new T.BufferAttribute(new Arr(bytes,bin+b.byteOffset+(a.byteOffset||0),a.count*stride[a.type]).slice(),stride[a.type],!!a.normalized);}
  const geo=new T.BufferGeometry(),prim=d.meshes[0].primitives[0];
  const names={POSITION:'position',NORMAL:'normal',TEXCOORD_0:'uv',COLOR_0:'color',JOINTS_0:'skinIndex',WEIGHTS_0:'skinWeight'};
  Object.entries(prim.attributes).forEach(([k,i])=>geo.setAttribute(names[k],accessor(i)));geo.setIndex(accessor(prim.indices));
  const img=d.images[0],iv=d.bufferViews[img.bufferView];
  const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes,bin+iv.byteOffset,iv.byteLength)],{type:img.mimeType}));
  const texture=new T.Texture(bitmap);texture.flipY=false;texture.colorSpace=T.SRGBColorSpace;texture.needsUpdate=true;texture.anisotropy=2;
  const p=d.materials[0].pbrMetallicRoughness;
  const material=new T.MeshStandardMaterial({color:0xffffff,map:texture,vertexColors:true,metalness:p.metallicFactor,roughness:p.roughnessFactor});
  const spec=d.skins[0],boneIds=new Set(spec.joints),nodes=d.nodes.map((n,i)=>{
    const o=boneIds.has(i)?new T.Bone():i===d.nodes.findIndex(n=>n.mesh===0)?new T.SkinnedMesh(geo,material):new T.Group();
    o.name=n.name;o.position.fromArray(n.translation||[0,0,0]);if(n.rotation)o.quaternion.fromArray(n.rotation);if(n.scale)o.scale.fromArray(n.scale);return o;
  });
  d.nodes.forEach((n,i)=>n.children?.forEach(j=>nodes[i].add(nodes[j])));
  const root=nodes[d.scenes[d.scene||0].nodes[0]],mesh=nodes.find(o=>o.isSkinnedMesh);
  root.updateMatrixWorld(true);
  const inv=accessor(spec.inverseBindMatrices).array;
  const skeleton=new T.Skeleton(spec.joints.map(i=>nodes[i]),spec.joints.map((_,i)=>new T.Matrix4().fromArray(inv,i*16)));
  mesh.bind(skeleton,new T.Matrix4());mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
  const clips=d.animations.map(a=>new T.AnimationClip(a.name,-1,a.channels.map(ch=>{
    const sample=a.samplers[ch.sampler];if(ch.target.path!=='rotation')throw Error('Animation path không hỗ trợ.');
    return new T.QuaternionKeyframeTrack(nodes[ch.target.node].uuid+'.quaternion',accessor(sample.input).array,accessor(sample.output).array);
  })));
  const mixer=new T.AnimationMixer(root),actions=Object.fromEntries(clips.map(c=>[c.name,mixer.clipAction(c)]));
  let active,disposed=false;
  function play(name){if(name===active)return;const old=actions[active],next=actions[name]||actions.idle;next.reset().fadeIn(.2).play();old?.fadeOut(.2);active=name;}
  function animate(t,dt,speed=0,interact=false,pose=null){
    const next=pose||(interact?'interact':speed>4?'run':speed>.15?'walk':'idle');
    play(next);mixer.update(Math.min(.1,dt));
    mesh.skeleton.update();
  }
  function dispose(){if(disposed)return;disposed=true;mixer.stopAllAction();mixer.uncacheRoot(root);geo.dispose();material.dispose();texture.dispose();bitmap.close();skeleton.dispose();root.removeFromParent();}
  play('idle');
  return {root,animate,play,mixer,clips,mesh,skeleton,dispose,stats:{triangles:geo.index.count/3,bones:spec.joints.length,clips:clips.map(c=>c.name)},get gender(){return gender;}};
}

export async function preview(canvas,gender,signal){
  const renderer=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(32,1,.1,30);
  scene.add(new T.HemisphereLight(0xf3fcff,0xd6bb8d,2.4));
  const light=new T.DirectionalLight(0xffedcf,3);light.position.set(3,4,4);scene.add(light);
  let actor;
  try {actor=await loadTraveler(gender,signal);}
  catch(error){renderer.dispose();renderer.forceContextLoss();throw error;}
  if(signal.aborted){actor.dispose();renderer.dispose();renderer.forceContextLoss();return;}
  scene.add(actor.root);camera.position.set(0,1.05,3.65);camera.lookAt(0,.95,0);
  let raf,last=performance.now(),rotation=0,pointer=null;
  function down(e){pointer=e.clientX;canvas.setPointerCapture(e.pointerId);}
  function move(e){if(pointer!==null){rotation+=(e.clientX-pointer)*.012;pointer=e.clientX;}}
  canvas.addEventListener('pointerdown',down,{signal});canvas.addEventListener('pointermove',move,{signal});canvas.addEventListener('pointerup',()=>pointer=null,{signal});canvas.addEventListener('lostpointercapture',()=>pointer=null,{signal});
  const resize=new ResizeObserver(()=>{const w=canvas.clientWidth,h=canvas.clientHeight;if(w&&h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();}});resize.observe(canvas);
  function draw(now){if(signal.aborted)return;raf=requestAnimationFrame(draw);const dt=(now-last)/1000;last=now;if(document.hidden)return;actor.root.rotation.y=rotation;actor.animate(now/1000,dt);renderer.render(scene,camera);}
  signal.addEventListener('abort',()=>{cancelAnimationFrame(raf);resize.disconnect();actor.dispose();renderer.dispose();renderer.forceContextLoss();},{once:true});
  draw(last);return actor;
}
