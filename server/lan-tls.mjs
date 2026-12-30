import {execFileSync} from 'node:child_process';
import {networkInterfaces} from 'node:os';
import {existsSync,mkdirSync,readFileSync,renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {X509Certificate} from 'node:crypto';

export function lanAddresses(){
 return [...new Set(Object.values(networkInterfaces()).flat().filter(i=>i?.family==='IPv4'&&!i.internal).map(i=>i.address))];
}

export function lanTls(){
 const dir=fileURLToPath(new URL('./.lan-tls/',import.meta.url));
 mkdirSync(dir,{recursive:true,mode:0o700});
 const openssl=(...args)=>execFileSync('openssl',args,{cwd:dir,stdio:['ignore','pipe','pipe']});
 const addresses=lanAddresses();
 const ca=join(dir,'Linden-CA.crt');
 if(!existsSync(ca)){
  openssl('req','-x509','-newkey','rsa:3072','-nodes','-days','1825','-sha256','-subj','/CN=Linden City Local CA','-addext','basicConstraints=critical,CA:TRUE,pathlen:0','-addext','keyUsage=critical,keyCertSign,cRLSign','-keyout','ca.key','-out','ca.next');
  renameSync(join(dir,'ca.next'),ca);
 }
 const certPath=join(dir,'city.crt'),keyPath=join(dir,'city.key');
 const cert=existsSync(certPath)?new X509Certificate(readFileSync(certPath)):null;
 if(!cert||!existsSync(keyPath)||Date.parse(cert.validTo)<Date.now()+86400000||addresses.some(ip=>!cert.checkIP(ip))){
  const san=['DNS:localhost','IP:127.0.0.1','IP:::1',...addresses.map(ip=>'IP:'+ip)].join(',');
  openssl('req','-new','-newkey','rsa:2048','-nodes','-subj','/CN=Linden City','-addext','subjectAltName='+san,'-addext','extendedKeyUsage=serverAuth','-addext','basicConstraints=critical,CA:FALSE','-keyout','city.next.key','-out','city.csr');
  openssl('x509','-req','-in','city.csr','-CA',ca,'-CAkey','ca.key','-CAcreateserial','-days','180','-sha256','-copy_extensions','copy','-out','city.next.crt');
  renameSync(join(dir,'city.next.key'),keyPath);renameSync(join(dir,'city.next.crt'),certPath);
 }
 return {key:readFileSync(keyPath),cert:readFileSync(certPath)};
}
