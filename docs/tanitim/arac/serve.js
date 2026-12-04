const http=require('http'),fs=require('fs'),path=require('path');
const roots=process.argv.slice(3);const port=+process.argv[2];
const types={'.html':'text/html','.js':'application/javascript','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.ttf':'font/ttf','.json':'application/json','.svg':'image/svg+xml','.woff2':'font/woff2'};
http.createServer((q,r)=>{let p=decodeURIComponent(q.url.split('?')[0]);
for(const root of roots){const f=path.join(root,p);if(fs.existsSync(f)&&fs.statSync(f).isFile()){r.writeHead(200,{'content-type':types[path.extname(f)]||'application/octet-stream'});return fs.createReadStream(f).pipe(r);}}
r.writeHead(200,{'content-type':'text/html'});fs.createReadStream(path.join(roots[0],'index.html')).pipe(r);}).listen(port);
