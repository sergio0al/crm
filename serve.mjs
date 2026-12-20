import {createServer} from 'node:http'
import {readFile} from 'node:fs/promises'
createServer(async(req,res)=>{
  if(!['/','/index.html'].includes(req.url)){res.writeHead(404);res.end();return}
  res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'})
  res.end(await readFile('index.html'))
}).listen(5173,'127.0.0.1',()=>console.log('http://127.0.0.1:5173/'))
