import * as T from 'three'

/**
 * One depth-aware finishing pass. Reuses the scene's own depth for contact shadows, never renders
 * the room from a second camera. Devices without renderable half floats use the analytic gradients.
 */
export function lens(renderer: T.WebGLRenderer, small: boolean) {
  const gl = renderer.getContext()
  if (!gl.getExtension('EXT_color_buffer_float') || renderer.capabilities.maxSamples < 2) return
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    format: T.RGBAFormat,
    samples: small ? 0 : Math.min(renderer.capabilities.maxSamples, 4),
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
    depthBuffer: true,
  })
  const mask = new T.WebGLRenderTarget(1, 1, { depthBuffer: false, format: T.RedFormat })
  const quad = new T.PlaneGeometry(2, 2)
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 10)
  const scene = new T.Scene()
  const focus = new T.Vector2()
  const px = new T.Vector2()
  const gather = new T.ShaderMaterial({
    toneMapped: false,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      photo: { value: target.texture },
      depthPhoto: { value: target.depthTexture },
      lens: { value: focus },
      pixel: { value: px },
      level: { value: 0.3 },
    },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 vUv;
      uniform sampler2D photo;
      uniform highp sampler2D depthPhoto;
      uniform vec2 lens;
      uniform vec2 pixel;
      uniform float level;
      vec3 positionFromDepth(vec2 uv){
        float raw=texture2D(depthPhoto,uv).r;
        float z=(0.028*105.0)/(105.0-104.972*raw);
        return vec3((uv*2.-1.)*lens,-1.)*z;
      }
      void main(){
        float occlusion=1.;
        vec3 p=positionFromDepth(vUv);
        vec3 surface=normalize(cross(dFdx(p),dFdy(p)));
        if(p.z> -24.0 && dot(surface,surface)>.1){
          float ao=0.;
          vec2 radius=clamp(.264/(-p.z*lens),pixel*2.,vec2(.22));
          float rnd=fract(52.982*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
          vec2 ray=vec2(cos(rnd*6.283),sin(rnd*6.283));
          const int steps=${small ? 12 : 20};
          for(int j=0;j<steps;j++){
            float t=(float(j)+.55)/float(steps);
            vec2 uv=vUv+ray*(radius*t*t+pixel*1.2);
            vec3 d=positionFromDepth(uv)-p;
            float len=max(.0001,length(d));
            float n=max(0.,dot(surface,d)/len-.076);
            ao+= n*(1.-smoothstep(.075,.72,len));
            ray=mat2(-.73737,-.67549,.67549,-.73737)*ray;
          }
          occlusion=1.-min(.62,ao*3.84/float(steps));

        }
        gl_FragColor=vec4(occlusion,0.,0.,1.);
      }`,
  })
  const shader = new T.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    uniforms: {
      photo: { value: target.texture },
      mask: { value: mask.texture },
      pixel: { value: new T.Vector2() },
      level: { value: 0.3 },
    },
    vertexShader: gather.vertexShader,
    fragmentShader: `varying vec2 vUv;
    uniform sampler2D photo;uniform sampler2D mask; uniform vec2 pixel; uniform float level;
    void main(){
        vec3 linear=texture2D(photo,vUv).rgb;
        float sum=0.;float total=0.;
        for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
          vec2 offset=vec2(float(i),float(j));
          float weight=1./(1.+dot(offset,offset));
          total+=weight; sum+=texture2D(mask,vUv+offset*pixel).r*weight;
        }
        linear*=sum/total;
        vec2 centered=vUv-.5;
        float vignette=1.-level*dot(centered,centered);
        gl_FragColor=vec4(linear*vignette,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const panel = new T.Mesh(quad, shader)
  panel.frustumCulled = false
  scene.add(panel)
  return {
    render(room: T.Scene, eye: T.PerspectiveCamera, inside: boolean) {
      const canvas = renderer.domElement
      const w = canvas.width,
        h = canvas.height
      if (w <= 1 || h <= 1) return
      if (target.width !== w || target.height !== h) {
        target.setSize(w, h)
        mask.setSize(w, h)
        px.set(1 / mask.width, 1 / mask.height)
        shader.uniforms.pixel!.value.set(1.53 / mask.width, 1.53 / mask.height)
      }
      const slope = Math.tan((eye.fov * Math.PI) / 360)
      focus.set(slope * eye.aspect, slope)
      shader.uniforms.level!.value = inside ? 0.52 : 0.087
      renderer.setRenderTarget(target)
      renderer.render(room, eye)
      renderer.setRenderTarget(mask)
      panel.material = gather
      renderer.render(scene, camera)
      panel.material = shader
      renderer.setRenderTarget(null)
      renderer.render(scene, camera)
    },
    dispose() {
      mask.dispose()
      gather.dispose()
      shader.dispose()
      quad.dispose()
      target.dispose()
    },
  }
}
