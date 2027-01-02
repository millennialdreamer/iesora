import * as T from 'three'
import {
  dimensions,
  elevation,
  inRect,
  isLamp,
  type Apartment,
  type StudioState,
  type Wall,
} from '@iesora/shared'
import { kelvin } from './day'
import type { Shapes } from './shapes'

/** A single pass for the window. The lamp reflection is tied to the actual lamp and viewing angle. */
export function paneMaterial(kit: Shapes, w: Wall, a: Apartment) {
  const vars = {
    normalToGlass: { value: w.axis === 'x' ? new T.Vector3(0, 0, 1) : new T.Vector3(1, 0, 0) },
    paneSize: { value: new T.Vector2(w.opening!.span, w.opening!.top - w.opening!.sill) },
    bulb: { value: new T.Vector3() },
    glow: { value: new T.Color() },
    clock: { value: 0 },
    rain: { value: 0 },
  }
  const mat = kit.mat(
    'window-' + w.id,
    () =>
      new T.ShaderMaterial({
        uniforms: vars,
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        vertexShader: `varying vec3 point;varying vec2 loc;
    void main(){
      point=(modelMatrix * vec4(position,1.)).xyz;
      loc=uv;gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
    }`,
        fragmentShader: `
    varying vec3 point;
    varying vec2 loc;
    uniform vec3 normalToGlass,bulb,glow;
    uniform vec2 paneSize;
    uniform float clock,rain;
    float rnd(vec2 p){
      vec3 q=fract(vec3(p.xyx)*vec3(.1071,.1076,.1033));
      q+=dot(q,q.yzx+31.32);
      return fract((q.x+q.y)*q.z);
    }
    vec2 water(vec2 p,float t){
      vec2 id=floor(p);
      float n=rnd(id);
      float age=t*(.12+.08*n)+rnd(id+5.7)*13.0;
      float progress=fract(age);
      float stream=smoothstep(.68,.96,progress);
      vec2 center=vec2(.16+.65*n+.034*stream*sin(t*2.+n),.58+.26*rnd(id+8.22)-.56*stream);
      vec2 d=fract(p)-center;
      float r=mix(.019,.099,rnd(id+13.1));
      d.y/=(1.22+stream*2.7);
      vec2 q=d/r;
      float bevel=max(.045,fwidth(length(q)));
      float body=(1.-smoothstep(1.-bevel,1.+bevel,length(q)))*smoothstep(.03,.32,progress)*(1.-smoothstep(.84,1.,progress));
      float edge=1.-smoothstep(.18,.7+bevel,length(q+vec2(.26,.4)));
      return vec2(body,edge*body);
    }
    void main(){
      vec3 view=normalize(point-cameraPosition);
      vec3 bounce=reflect(view,normalToGlass);
      vec3 source=bulb-point;
      float dist=max(.001,length(source));
      float face=max(dot(bounce,source/dist),0.);
      float glare=.56*pow(face,720.)+.119*pow(face,64.);
      float reflectivity=.039+.34*pow(1.-abs(dot(view,normalToGlass)),3.);
      vec2 drop=vec2(0.);
      if(rain>.5){
        drop=water(loc*paneSize*vec2(12.,8.),clock)+.58*water(loc*paneSize*vec2(29.,17.)+7.,clock+.8);
      }
      vec3 tint=mix(vec3(.22,.34,.41),vec3(.055,.105,.178),rain);
      vec3 light=glow*glare/(.45+.28*dist);
      float spot=clamp(dot(light,vec3(1.)),0.,.54);
      vec3 color=tint+glow*drop.x*.018+vec3(.51,.61,.74)*drop.y+light*2.1;
      float alpha=reflectivity+.05*rain+spot+drop.x*.145+drop.y*.32;
      gl_FragColor=vec4(color,clamp(alpha,.0,.86));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
      }),
  )
  mat.forceSinglePass = true
  return {
    mat,
    update(state: StudioState) {
      vars.rain.value = state.weather === 'rain' ? 1 : 0
      const room = a.rooms[w.a]!
      const lamp = state.items.find((v) => isLamp(v.kind) && v.light !== false && inRect(room, v))
      if (lamp) {
        vars.bulb.value.set(lamp.x, elevation(lamp, state.items) + dimensions(lamp).h * 0.81, lamp.z)
        vars.glow.value.set(kelvin(lamp.kelvin ?? 3000)).multiplyScalar(lamp.power ?? 0.85)
      } else if (state.ceiling) {
        vars.bulb.value.set(room.x + room.w / 2, a.height - 0.11, room.z + room.d / 2)
        vars.glow.value.set(kelvin(state.kelvin)).multiplyScalar(state.power)
      } else vars.glow.value.setScalar(0)
    },
    tick(time: number) {
      vars.clock.value = time
    },
  }
}
