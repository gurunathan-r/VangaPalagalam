import {build} from 'vite';
import {execFileSync} from 'node:child_process';
import {copyFileSync,existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
const output=process.argv[2];
if(!output)throw new Error('Pass the path to the Vercel output directory');
const outDir=join(output,'static');
let radio=readFileSync('club-radio.ts','utf8');
radio=radio.replace(/^import \{ConcertYouTube\}[^\n]+\n/m,'').replace(/^ private yt[^\n]+\n/gm,'');
radio=radio.replace('this.ytActive?this.yt.playing:','').replace('this.ytActive?this.yt.playhead:','');
radio=radio.replace(/  if\(this\.ytActive\)\{\n[\s\S]*?\n  \}\n  this\.mix\.update/,'  this.mix.update');
radio=radio.replace('this.ytActive||','').replace(/^   this\.ytActive=false;this\.yt\.setPlaying\(false\);\n/m,'');
radio=radio.replace(/  const concertDefault=.*\n[\s\S]*?\n  const tracks=/,'  const tracks=');
if(/this\.yt|ConcertYouTube/.test(radio))throw new Error('Hosted radio still contains an external player');
await build({publicDir:false,plugins:[{name:'use-city-soundtrack',enforce:'pre',load(id){if(id.endsWith('/club-radio.ts'))return radio}}],build:{outDir,emptyOutDir:true}});
const assets=new Set(execFileSync('git',['ls-files','-z','public']).toString().split('\0').filter(Boolean));
assets.add('public/phone/game_phone.glb');
for(const file of assets){
 if(!existsSync(file)||/^public\/(music|movies)\//.test(file))continue;
 const target=join(outDir,file.slice('public/'.length));
 mkdirSync(dirname(target),{recursive:true});
 copyFileSync(file,target);
}
const index=join(outDir,'index.html');
writeFileSync(index,readFileSync(index,'utf8').replace('<head>',`<head>
<script>if(location.hostname.startsWith('vangapalagalam-')&&location.hostname.endsWith('-gurunathan-rs-projects.vercel.app'))location.replace('https://vangapalagalam.vercel.app/')</script>`));
writeFileSync(join(output,'config.json'),JSON.stringify({version:3,routes:[{handle:'filesystem'}]}));
