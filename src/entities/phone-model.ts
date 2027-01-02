import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

let asset:Promise<T.Group|null>|undefined;
export function phoneModel(){
 return asset??=new GLTFLoader().loadAsync('/phone/game_phone.glb').then(gltf=>gltf.scene).catch(()=>null)
}

// Render the supplied model once. The live phone apps sit on its screen as HTML.
export async function phoneShell(root:HTMLElement){
 const source=await phoneModel();
 if(!source)return;
 let renderer:T.WebGLRenderer|undefined;
 try{
  const model=source.clone(true),scene=new T.Scene();
  model.traverse(node=>{if(node.name.startsWith('App_'))node.visible=false});
  scene.add(model,new T.HemisphereLight(0xffffff,0xc6d5c7,2));
  const camera=new T.OrthographicCamera(-.04,.04,.08,-.08,.01,1);
  camera.position.z=.25;
  renderer=new T.WebGLRenderer({alpha:true,antialias:true});
  renderer.setSize(360,720,false);renderer.render(scene,camera);
  root.style.backgroundImage='url("'+renderer.domElement.toDataURL('image/png')+'")';
  root.classList.add('ph-model')
 }catch{/* The HTML phone remains usable if a second WebGL context is unavailable. */}
 finally{renderer?.dispose();renderer?.forceContextLoss()}
}
