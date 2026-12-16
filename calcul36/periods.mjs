import http from 'node:http';
import {pathToFileURL} from 'node:url';
const day=86400000;
function number(d) {
  if(typeof d!=='string'||!/^20\d\d-\d\d-\d\d$/.test(d)) throw Error('date');
  const ms=Date.parse(d+'T00:00:00Z');
  if(!Number.isFinite(ms)||new Date(ms).toISOString().slice(0,10)!==d) throw Error('format');
  return ms/day;
}
export function periods(input) {
  if(!input||Object.keys(input).sort().join(',')!=='dates,id'||typeof input.id!=='string'||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(input.id)||
    !Array.isArray(input.dates)||input.dates.length!==4) throw Error('input');
  const [a,b,c,d]=input.dates.map(number);
  if(b-a!==27||d-c!==27) throw Error('interval');
  const shared=Math.max(0,Math.min(b,d)-Math.max(a,c)+1);
  return {id:input.id,shared,days:56-shared,combine:false,
    decision:shared?'OVERLAP':'CHECK_COMPATIBILITY'};
}
export function server(commit){
  if(!/^[a-f0-9]{40}$/.test(commit))throw Error('version');
  const s=http.createServer({maxHeaderSize:4096,requestTimeout:5000,headersTimeout:4000},async(req,res)=>{
    const send=(code,payload='')=>{
      res.writeHead(code,{'Content-Type':'application/json','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",'X-Robots-Tag':'noindex','Connection':'close'});
      res.end(payload);
    };
    if(req.url==='/healthz'&&req.method==='GET')return send(200,'{"ok":true}');
    if(req.url!=='/v1/periods'||req.method!=='POST')return send(404);
    const n=Number(req.headers['content-length']);
    if(!Number.isInteger(n)||n<1||n>256||req.headers['transfer-encoding']||req.headers['content-encoding']||
        req.headers['content-type']!=='application/json')return send(400);
    try{
      const data=[];let total=0;
      for await(const part of req){total+=part.length;if(total>256)return send(413);data.push(part)}
      const input=JSON.parse(Buffer.concat(data).toString('utf8'));
      return send(200,JSON.stringify({...periods(input),commit}));
    }catch{return send(400)}
  });
  s.setTimeout(8000,socket=>socket.destroy());
  s.maxConnections=64;
  return s;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  server(process.env.RENDER_GIT_COMMIT).listen(Number(process.env.PORT)||10000,'0.0.0.0');
