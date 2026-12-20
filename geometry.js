import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

export const paint = new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide})
paint.shadowSide=T.DoubleSide
export const flat = new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide})
const palette=new Map()
function color(value){
  if(value.isColor) return value
  if(!palette.has(value)) palette.set(value,new T.Color(value))
  return palette.get(value)
}

// Bake the small primitives into a single draw call per object.
export class Batch {
  shapes=[]
  add(g,tint,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    if(g.index) g=g.toNonIndexed()
    g.deleteAttribute('uv')
    const pos=g.attributes.position
    if(!g.attributes.color) {
      const shades=[]
      for(let i=0;i<pos.count;i++){
        const c=color(typeof tint==='function'?tint(pos.getX(i),pos.getY(i),pos.getZ(i)):tint)
        shades.push(c.r,c.g,c.b)
      }
      g.setAttribute('color',new T.Float32BufferAttribute(shades,3))
    }
    if(!g.attributes.normal) g.computeVertexNormals()
    if(rx)g.rotateX(rx)
    if(rz)g.rotateZ(rz)
    if(ry)g.rotateY(ry)
    this.shapes.push(g.translate(x,y,z))
  }
  box(x,y,z,w,h,d,c,round=0,ry=0,rz=0){
    this.add(round?new RoundedBoxGeometry(w,h,d,1,round):new T.BoxGeometry(w,h,d),c,x,y,z,0,ry,rz)
  }
  cyl(x,y,z,rt,rb,h,n,c,rz=0){
    this.add(new T.CylinderGeometry(rt,rb,h,n),c,x,y,z,0,0,rz)
  }
  mesh(parent,mat=paint,cast=true){
    const geometry=mergeGeometries(this.shapes)
    const m=new T.Mesh(geometry,mat)
    m.castShadow=cast; m.receiveShadow=true
    parent?.add(m)
    this.shapes=[]
    return m
  }
}

// A strip can have independent colours along its two edges.
export class Surface {
  positions=[];colors=[]
  tri(a,b,c,ca,cb=ca,cc=ca){
    this.positions.push(...a,...b,...c)
    for(const v of [ca,cb,cc]){
      const col=color(v)
      this.colors.push(col.r,col.g,col.b)
    }
  }
  quad(a,b,c,d,ca,cb=ca,cc=cb,cd=ca){
    this.tri(a,b,d,ca,cb,cd); this.tri(b,c,d,cb,cc,cd)
  }
  geometry(){
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.positions,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.colors,3))
    g.computeVertexNormals()
    return g
  }
  mesh(parent,mat=paint,cast=true){
    const m=new T.Mesh(this.geometry(),mat)
    m.castShadow=cast; m.receiveShadow=true; parent.add(m)
    return m
  }
}
export function dispose(group){
  group.traverse(o=>{o.geometry?.dispose(); if(o.isInstancedMesh)o.dispose()})
  group.removeFromParent()
}
export function shadow(parent,w,d,x,z,alpha=.6) {
  const g=new T.PlaneGeometry(w,d)
  const mat=new T.ShaderMaterial({
    depthWrite:false,transparent:true,
    uniforms:{alpha:{value:alpha}},
    vertexShader:`varying vec2 v;
      void main(){v=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 v;uniform float alpha;
      void main(){float t=dot(v,v);gl_FragColor=vec4(.055,.055,.095,alpha*pow(max(0.,1.-t),2.));}`
  })
  const mesh=new T.Mesh(g,mat)
  mesh.rotation.x=-Math.PI*.5; mesh.position.set(x,.058,z)
  parent.add(mesh)
  return mesh
}

// Preserve sight of the player as it drives underneath the arch or behind a pine.
export const carView=new T.Vector3()
export const scenery=paint.clone()
scenery.onBeforeCompile=shader=>{
  shader.uniforms.carView={value:carView}
  shader.fragmentShader='uniform vec3 carView;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
    #include <clipping_planes_fragment>
    if(-vViewPosition.z>carView.z+1.6){
      vec2 diff = vViewPosition.xy / vViewPosition.z * carView.z - carView.xy;
      float hide = 1.0-smoothstep(1.48,2.24,length(diff));
      if(hide*.91>fract(dot(floor(gl_FragCoord.xy),vec2(.75487766,.56984029)))) discard;
    }
  `)
}
export const meadow=paint.clone()
meadow.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
    outgoingLight *= mix(vec3(.12,.89,.68),vec3(1.),smoothstep(.01,.08,reflectedLight.directDiffuse.g));
    #include <opaque_fragment>
  `)
}

// Project elevated fragments onto the road along the fixed camera angle.
// Only clear the area above the player's route. Shadow casting stays intact.
export const coverFocus=new T.Vector3()
function cutaway(material){
  const m=material.clone()
  m.onBeforeCompile=shader=>{
    shader.uniforms.coverFocus={value:coverFocus}
    shader.vertexShader='varying vec3 coverPoint;\n'+shader.vertexShader.replace(
      '#include <project_vertex>',
      '#include <project_vertex>\ncoverPoint=(modelMatrix*vec4(transformed,1.)).xyz;')
    shader.fragmentShader='varying vec3 coverPoint;uniform vec3 coverFocus;\n'+shader.fragmentShader.replace(
      '#include <clipping_planes_fragment>',`
      #include <clipping_planes_fragment>
      float dy=coverPoint.y-coverFocus.y;
      if(dy>1.55){
        vec2 delta=coverPoint.xz-coverFocus.xz-vec2(dy*1.089);
        float fade=smoothstep(11.0,13.4,length(delta));
        if(fade<=fract(dot(floor(gl_FragCoord.xy),vec2(.75487766,.56984029))))discard;
      }`)
  }
  return m
}
export const covered=cutaway(paint),coveredFlat=cutaway(flat)

