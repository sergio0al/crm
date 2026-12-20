import {build} from 'esbuild'
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises'
const result=await build({entryPoints:['game.js'],bundle:true,format:'iife',minify:true,write:false,legalComments:'inline',target:'es2020'})
const html=await readFile('shell.html','utf8')
const license=(await Promise.all(['three','peerjs'].map(pkg=>readFile('node_modules/'+pkg+'/LICENSE','utf8')))).join('\n')
const menu=await readFile('menu.html','utf8')
await writeFile('index.html',html.replace('<!--menu-->',()=>menu).replace('/*BUNDLE*/',()=> '/* '+license+' */\n'+result.outputFiles[0].text))
await mkdir('dist',{recursive:true})
await copyFile('index.html','dist/index.html')
