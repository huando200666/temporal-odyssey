const {chromium}=require(process.env.TEMPORAL_PLAYWRIGHT||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const b=await chromium.launch({executablePath:process.env.TEMPORAL_CHROMIUM,args:['--enable-unsafe-swiftshader']});
 try{
  const p=await b.newPage({viewport:{width:900,height:800}}),errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://127.0.0.1:8093/static/js/adventure/laclong.json');
  const result=await p.evaluate(async()=>{
    const root='/static/js/adventure/';const T=await import(root+'vendor/three.js'),{loadTraveler}=await import(root+'travelers.js');
    document.body.innerHTML='<canvas style="width:900px;height:800px;display:block"></canvas>';document.body.style.margin='0';
    const canvas=document.querySelector('canvas'),renderer=new T.WebGLRenderer({canvas,antialias:true});renderer.setSize(900,800);renderer.setClearColor(0xecf4e8);renderer.outputColorSpace=T.SRGBColorSpace;
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(33,900/800,.05,20);camera.position.set(0,1.05,3.6);camera.lookAt(0,.95,0);
    scene.add(new T.HemisphereLight(0xffffff,0xc6b08c,2));const sun=new T.DirectionalLight(0xfff3de,2.7);sun.position.set(2,4,3);scene.add(sun);
    const entries={};const report=[];
    for(const gender of ['male','female']){
      const start=performance.now(),a=await loadTraveler(gender);entries[gender]=a;scene.add(a.root);a.root.visible=false;
      const weights=a.mesh.geometry.attributes.skinWeight.array,uv=a.mesh.geometry.attributes.uv.array;
      if(Array.from(weights).some((w,i)=>i%4===0&&w!==1))throw Error('Unexpected skin weights');
      if(Array.from(uv).some(v=>v<0||v>1))throw Error('UV out of range');
      const bounds=new T.Box3().setFromObject(a.root);
      report.push({gender,...a.stats,loadMs:performance.now()-start,bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}});
    }
    const gl=canvas.getContext('webgl2');const intervals=[];
    for(let i=0;i<32;i++){
      await new Promise(requestAnimationFrame);const s=performance.now();entries.male.root.visible=true;entries.male.animate(i/60,1/60,3.3);renderer.render(scene,camera);gl.readPixels(1,1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4));if(i>5)intervals.push(performance.now()-s);
    }
    window.travelerRender=(gender,angle,clip='idle')=>{
      Object.values(entries).forEach(a=>{a.root.visible=a.gender===gender;if(a.gender!==gender)return;a.mixer.stopAllAction();a.play(clip);a.mixer.update(.2);a.root.rotation.y=angle;});renderer.render(scene,camera);
    };
    window.travelerDispose=()=>{Object.values(entries).forEach(a=>a.dispose());renderer.dispose();return renderer.info.memory;};
    return {models:report,render: {environment:gl.getParameter(gl.VERSION),renderer:gl.getParameter(gl.RENDERER),adapter:gl.getExtension('WEBGL_debug_renderer_info')?gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL):null,meanFrameMs:intervals.reduce((a,b)=>a+b,0)/intervals.length,frames:intervals.length,viewport:'900×800',drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles},note:'Isolated avatar render; not a full-world FPS claim or a physical mobile test.'};
  });
  for(const gender of ['male','female'])for(const [angle,name] of [[0,'front'],[Math.PI,'back'],[Math.PI/2,'side'],[Math.PI/4,'three-quarter']]){
    await p.evaluate(({gender,angle})=>window.travelerRender(gender,angle),{gender,angle});await p.screenshot({path:`_shots_timeline/${gender}-${name}.png`});
  }
  for(const m of result.models){assert.ok(m.triangles>=5000&&m.triangles<=12000);assert.equal(m.bones,17);assert.equal(m.clips.length,7);assert.ok(m.bounds.min[1]>-.05);}
  result.memoryAfterDispose=await p.evaluate(()=>window.travelerDispose());assert.equal(result.memoryAfterDispose.geometries,0);assert.deepEqual(errors,[]);
  fs.writeFileSync('_shots_timeline/traveler-report.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
