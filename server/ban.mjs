import {appendFileSync} from 'node:fs';
const id=process.argv[2];if(!/^[0-9a-f]{64}$/.test(id||''))throw Error('Supply the target hash from reports.jsonl');
appendFileSync(new URL('bans.txt',import.meta.url),id+'\n');
