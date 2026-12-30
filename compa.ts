import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import * as T from 'three';
const path='/models/market/compa.glb';
const {scene}=await new GLTFLoader().loadAsync(window.LINDEN?.files[path]||path);
export function compaBottle(){
 const bottle=scene.clone(true);
 bottle.traverse(o=>{if(o instanceof T.Mesh)o.userData.sharedBottle=true});
 return bottle
}
