// The painted world. Each scene is a painting plus a depth map; the shader walks through the depth,
// so near things slide over far things, fog sits between them, and embers pass behind the robot.
export function createStage(canvas, plates, opts) {
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, powerPreference: "high-performance", preserveDrawingBuffer: !!opts.keep });
  if (!gl) return null;
  const VS = `#version 300 es
in vec2 p;out vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}`;
  const FS = `#version 300 es
precision highp float;precision highp int;in vec2 v;out vec4 o;
uniform sampler2D A,Ad,B,Bd;uniform vec4 fitA,fitB;uniform float down[6];uniform vec2 look,focA,focB,res;
uniform vec4 fxA,fxB;uniform float snowA,snowB;
uniform float t,mixv,zA,zB,dA,dB,warp,power,flash,heat,sqA,sqB,lit,litx,litw,fogA,fogB,rays,calm,warm,shake;
float h1(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float ns(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 q){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*ns(q);q=q*2.03+17.;a*=.5;}return s;}
vec4 hexg(vec2 p){vec2 z=vec2(1.,1.732);vec4 c=floor(vec4(p,p-vec2(.5,.866))/z.xyxy)+.5;vec4 d=vec4(p-c.xy*z,p-vec2(.5,.866)-c.zw*z);return dot(d.xy,d.xy)<dot(d.zw,d.zw)?vec4(d.xy,c.xy):vec4(d.zw,c.zw+.5);}
// screen point -> point on the painting, for a layer at depth h
vec2 at(vec2 s,float h,vec2 foc,float z,float d){return foc+(s-foc)/(z*(1.+d*h))+look*(h-.42);}
vec3 walk(sampler2D D,vec2 s,vec2 foc,float z,float d){
  float h=1.;vec2 u=at(s,h,foc,z,d);float pd=0.,ph=1.;
  const float N=14.;
  for(float i=0.;i<=N;i++){h=1.-i/N;u=at(s,h,foc,z,d);float k=texture(D,u).r;if(k>=h){float a=(k-h),b=max(0.,ph-pd);h=mix(h,ph,clamp(a/(a+b+1e-4),0.,1.));u=at(s,h,foc,z,d);break;}pd=k;ph=h;}
  return vec3(u,h);}
vec3 scene(sampler2D C,sampler2D D,vec4 fit,vec2 foc,float z,float d,float fog,float isA,float sq,vec4 fx,float snow){
  vec2 s=fit.xy+v*fit.zw;vec3 w=walk(D,s,foc,z,d);vec2 u=clamp(w.xy,.0015,.9985);float h=w.z;
  vec3 c=texture(C,u).rgb;
  if(warp>.01){vec2 dir=(u-foc)*warp*.16;float j=h1(gl_FragCoord.xy+t)*.12;c=vec3(0.);float W=0.;for(int i=0;i<9;i++){float k=float(i)/9.+j;float wt=1.-k*.6;vec3 q=vec3(texture(C,u-dir*(k-.012)).r,texture(C,u-dir*k).g,texture(C,u-dir*(k+.012)).b);c+=q*wt;W+=wt;}c/=W;}
  // light that glows: the painting's own bright parts bleed and breathe
  vec3 g=textureLod(C,u,4.6).rgb*.6+textureLod(C,u,6.).rgb*.6;float hot=smoothstep(.12,.55,g.r-g.b*.75);
  float fl=.9+.1*sin(t*2.1+u.x*31.)*sin(t*3.7+u.y*17.);
  // the town: windows go on and off, and the whole place burns brighter when there is traffic
  if(fx.w>.001){vec2 wc=floor(u*vec2(64.,40.));float r=h1(wc);float on=step(.13,fract(r*7.+floor(t*.12+r*8.)*.37));c*=mix(1.,mix(.42,1.,on),smoothstep(.3,.6,c.r-c.b));}
  c+=g*g*hot*.62*fl*(1.+heat*(.55+.45*sin(t*2.6))+fx.w*1.5);
  // the gate: its lock goes red when something is open
  if(fx.y>.001){float m=smoothstep(.04,.34,c.r-c.b);float L=dot(c,vec3(.3,.59,.11));c=mix(c,vec3(1.75,.3,.17)*L*(1.+.35*sin(t*3.4)),m*fx.y);}
  // a robot that was told to stand down: lights out, colour gone
  if(fx.x>.001){float m=fx.x*smoothstep(.1,.24,u.y)*smoothstep(.44,.52,u.x);c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(.26,.32,.36),m);}
  // drifting fog that sits behind near things
  float far=1.-h;float f=fbm(vec2(u.x*3.2-t*.028,u.y*4.6+t*.012)+look*(h-.4)*6.);
  float fa=fog*smoothstep(.36,.86,f)*(.2+.8*far)*(.35+.65*smoothstep(.1,1.,u.y));
  vec3 fc=mix(vec3(.30,.47,.49),vec3(.62,.42,.25),smoothstep(.0,.4,g.r-g.b));c=mix(c,fc,fa*.42);
  // shafts from the roof
  if(rays>.01){vec2 r=u-vec2(.69,-.12);float a=atan(r.x,r.y);float sh=ns(vec2(a*17.,t*.16))*ns(vec2(a*41.+9.,t*.23));c+=vec3(.42,.66,.64)*sh*rays*smoothstep(.34,.0,abs(a-.03))*smoothstep(1.05,.05,length(r))*(.35+.65*far)*.55;}
  // embers in three layers, each hidden by whatever stands in front of it
  for(int i=0;i<3;i++){float l=.28+float(i)*.27;if(h>l+.06)continue;vec2 q=(at(s,l,foc,z,d))*vec2(16.,9.)*(1.7-float(i)*.42);q.y+=t*(.2+.13*float(i));q.x+=sin(q.y*.9+float(i)*3.)*.35;vec2 ci=floor(q);float r=h1(ci+float(i)*51.);if(r>.86){vec2 cp=vec2(h1(ci+3.),h1(ci+9.))*.7+.15;float dd=length(fract(q)-cp);float tw=.5+.5*sin(t*(2.+r*5.)+r*90.);c+=vec3(1.,.62,.26)*smoothstep(.05+.012*float(i),.0,dd)*tw*1.15*warm;}}
  // the shield: a wall of light in front of the robot, with a flash wherever something is stopped
  if(fx.z>.001){vec2 sp=at(s,.95,foc,z,d);vec2 e=(sp-vec2(.7,.62))/vec2(.33,.55);float R=length(e);vec4 hx=hexg(sp*vec2(16.,9.)*2.1);vec2 a=abs(hx.xy);float ed=max(a.x,a.x*.5+a.y*.866);
    float line=smoothstep(.445,.492,ed);float rim=smoothstep(.72,.98,R)*smoothstep(1.04,.99,R);float in_=step(R,1.01);float r=h1(hx.zw),k=floor(t*.9+r*13.),f0=fract(t*.9+r*13.);float hit=step(.965,h1(hx.zw+k*3.1))*exp(-f0*4.5);
    float wave=.35+.65*pow(.5+.5*sin(R*9.-t*1.7),3.);c+=fx.z*in_*(vec3(.32,1.,.72)*(line*(.055+.16*wave*smoothstep(.15,1.,R))+rim*.42)+vec3(1.,.78,.36)*hit*(.5*smoothstep(.5,.1,ed)+.9*line));}
  // snow, in layers, each hidden by whatever stands in front of it
  if(snow>.001)for(int i=0;i<4;i++){float fi=float(i),l=.12+fi*.27;if(h>l+.07)continue;vec2 q=at(s,l,foc,z,d)*vec2(16.,9.)*(2.7-fi*.55);q.y-=t*(.5+.2*fi);q.x+=sin(t*.35+q.y*.55+fi*2.3)*.45+fi*7.;vec2 ci=floor(q);float r=h1(ci+fi*37.);if(r>.42){vec2 cp=vec2(h1(ci+5.),h1(ci+11.))*.66+.17;float dd=length(fract(q)-cp);c+=vec3(.82,.92,1.)*smoothstep(.045+.02*fi,.006,dd)*(.35+.4*r)*snow;}}
  // spotlight on one bay
  if(lit>.001){float k=smoothstep(litw,litw*.72,abs(u.x-litx));c*=mix(1.,mix(.26,1.24,k),lit);}
  // a service that stopped: its robot goes dark and grey
  if(sq>.5)for(int i=0;i<6;i++){float c0=i==0?.081:i==1?.247:i==2?.416:i==3?.5875:i==4?.753:.916;float k=down[i]*smoothstep(.09,.07,abs(u.x-c0))*smoothstep(.28,.36,u.y);c=mix(c,vec3(dot(c,vec3(.3,.59,.11)))*vec3(.2,.24,.28),k);}
  // lamps come on bank by bank
  if(isA>.5&&power<5.){float bx=clamp(u.x,0.,.999)*5.-.5;float b0=floor(bx);float k=0.;for(int i=0;i<2;i++){float bk=clamp(b0+float(i),0.,4.);float on=smoothstep(bk,bk+.12,power);if(on<1.)on*=step(.5,h1(vec2(bk,floor(t*28.))));float e=smoothstep(.12,.88,bx-b0);k+=on*(i==0?1.-e:e);}
    c=mix(c*vec3(.05,.075,.09)+g*g*vec3(.1,.02,0.)*step(.55,g.r),c,k);}
  return c;}
void main(){
  vec3 c;if(mixv<=.001)c=scene(A,Ad,fitA,focA,zA,dA,fogA,1.,sqA,fxA,snowA);else if(mixv>=.999)c=scene(B,Bd,fitB,focB,zB,dB,fogB,0.,sqB,fxB,snowB);
  else{vec3 a=scene(A,Ad,fitA,focA,zA,dA,fogA,1.,sqA,fxA,snowA),b=scene(B,Bd,fitB,focB,zB,dB,fogB,0.,sqB,fxB,snowB);
    // the next place opens out of the thing you flew into
    vec2 s=(v-.5)*vec2(res.x/res.y,1.);float an=atan(s.y,s.x);float r=length(s)+(.05*ns(vec2(an*7.,t*3.))+.03*ns(vec2(an*23.,t*5.)));float R=mixv*1.35;float m=smoothstep(R,R-.16,r);
    c=mix(a,b,m);c+=vec3(1.,.72,.4)*smoothstep(.16,0.,abs(r-R+.06))*(1.-mixv)*1.1;}
  if(warp>.01){vec2 s=(v-.5)*vec2(res.x/res.y,1.);float an=atan(s.y,s.x);float r=length(s);float ln=step(.8,ns(vec2(an*46.,floor(t*24.)*7.)))*smoothstep(.26,.95,r);c+=vec3(1.,.93,.82)*ln*warp*.5;}
  vec2 q=v-.5;c*=1.-dot(q,q)*.62;c=c/(1.+max(c-.92,0.)*.7);
  c+=(h1(gl_FragCoord.xy+fract(t)*61.*(1.-calm))-.5)*.026;c=mix(c,vec3(1.,.95,.86),flash);
  o=vec4(c,1.);}`;
  const sh = (k, s) => { const x = gl.createShader(k); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x)); return x; };
  const P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(P);
  if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return null;
  gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(P, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const U = {}; const n = gl.getProgramParameter(P, gl.ACTIVE_UNIFORMS); for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(P, i).name; U[a] = gl.getUniformLocation(P, a); }
  ["A", "Ad", "B", "Bd"].forEach((k, i) => gl.uniform1i(U[k], i));
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
  const tex = (im, mip) => { const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im); if (mip) gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return x; };
  const T = {}, used = [];
  // Paintings stay on the graphics card until eight newer ones have been visited.
  const trim = (k) => { const i = used.indexOf(k); if (i >= 0) used.splice(i, 1); used.push(k); while (used.length > 8) { const old = used.find((x) => x !== S.a && x !== S.b && T[x]?.v); if (!old) break; used.splice(used.indexOf(old), 1); gl.deleteTexture(T[old].v.c); gl.deleteTexture(T[old].v.d); delete T[old]; } };
  const need = (k) => { trim(k); return T[k] ??= (async () => { const [a, d] = await Promise.all([load(plates[k].src), load(plates[k].depth)]); await Promise.all([a.decode?.(), d.decode?.()]).catch(() => {}); const c = document.createElement("canvas"); c.width = 256; c.height = 144; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(d, 0, 0, 256, 144); const v = { c: tex(a, true), d: tex(d, false), px: x.getImageData(0, 0, 256, 144).data }; if (T[k]) T[k].v = v; return v; })().catch((e) => { delete T[k]; throw e; }); };
  const S = { a: null, b: null, mix: 0, zA: 1, zB: 1, dA: 0, dB: 0, fA: [.5, .5], fB: [.5, .5], warp: 0, power: 9, flash: 0, heat: 0, lit: 0, litx: .5, litw: .1, shake: 0, panA: 0, panB: 0, lx: 0, ly: 0, time: 0, down: [0, 0, 0, 0, 0, 0], sleep: 0, alert: 0, glow: 0, snow: 0 };
  // what the live numbers do to each painting: [robot asleep, gate alarm, shield, town lights]
  const fx = (k) => [k === "shield" ? S.sleep : 0, k === "gate" ? S.alert : 0, k === "shield" ? 1 - S.sleep : 0, k === "town" ? .06 + S.glow : 0];
  let W = 1, H = 1, q = 1;
  const size = () => { const dpr = Math.min(devicePixelRatio || 1, 2) * q; W = Math.max(2, Math.round(innerWidth * dpr)); H = Math.max(2, Math.round(innerHeight * dpr)); canvas.width = W; canvas.height = H; };
  // which part of the painting fills this window (cover), centred on the scene's subject
  const fit = (k, pan) => { const p = plates[k], ar = innerWidth / innerHeight, pr = 16 / 9, m = 1.045; let w = 1, h = 1; if (ar > pr) h = pr / ar; else w = ar / pr; w /= m; h /= m; if (innerWidth <= 832 && ar < 1) { const g = p.pk ?? .66; w = Math.min(1 / m, w / g); h = h / g; } const fx = ar < 1 ? p.px ?? .5 : p.fx ?? .5, fy = ar < 1 ? p.py ?? .5 : p.fy ?? .5; const x = Math.min(1 - w, Math.max(0, fx + pan - w / 2)), y = h > 1 ? .02 : Math.min(1 - h, Math.max(0, fy - h / 2)); return [x, y, w, h]; };
  const depthAt = (k, u, v) => { const r = T[k]?.v; if (!r) return .5; const x = Math.min(255, Math.max(0, u * 256 | 0)), y = Math.min(143, Math.max(0, v * 144 | 0)); return r.px[(y * 256 + x) * 4] / 255; };
  // painting point -> window pixel, following the same camera as the shader
  const project = (k, u, v, h) => { const isB = k === S.b && S.mix > .5; const f = isB ? S.fB : S.fA, z = isB ? S.zB : S.zA, d = isB ? S.dB : S.dA, F = fit(k, isB ? S.panB : S.panA); h ??= depthAt(k, u, v); const s = z * (1 + d * h); const X = f[0] + (u - S.lx * (h - .42) - f[0]) * s, Y = f[1] + (v - S.ly * (h - .42) - f[1]) * s; return [(X - F[0]) / F[2] * innerWidth, (Y - F[1]) / F[3] * innerHeight, s / F[2] * innerWidth]; };
  const f1 = (k, x) => U[k] && gl.uniform1f(U[k], x), f2 = (k, x) => U[k] && gl.uniform2f(U[k], x[0], x[1]);
  function draw() {
    const a = T[S.a]?.v; if (!a) return; const b = T[S.b]?.v; const kb = b ? S.b : S.a, tb = b || a; gl.viewport(0, 0, W, H);
    [a.c, a.d, tb.c, tb.d].forEach((x, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, x); });
    const FA = fit(S.a, S.panA), FB = fit(kb, S.panB); if (S.shake > .001) { const k = S.shake * .012; for (const F of [FA, FB]) { F[0] += (Math.random() - .5) * k; F[1] += (Math.random() - .5) * k; } }
    gl.uniform4f(U.fitA, ...FA); gl.uniform4f(U.fitB, ...FB); f2("look", [S.lx, S.ly]); f2("focA", S.fA); f2("focB", S.fB); f2("res", [W, H]);
    f1("t", S.time); f1("mixv", b ? S.mix : 0); f1("zA", S.zA); f1("zB", S.zB); f1("dA", S.dA); f1("dB", S.dB); f1("warp", S.warp); f1("power", S.power); f1("flash", S.flash); f1("heat", S.heat); f1("lit", S.lit); f1("litx", S.litx); f1("litw", S.litw);
    f1("fogA", plates[S.a].fog ?? .8); f1("fogB", plates[kb].fog ?? .8); f1("rays", (S.mix > .5 ? plates[kb].rays : plates[S.a].rays) || 0); f1("warm", (S.mix > .5 ? plates[kb].warm : plates[S.a].warm) ?? 1); f1("sqA", S.a === "squad" ? 1 : 0); f1("sqB", kb === "squad" ? 1 : 0); gl.uniform1fv(U["down[0]"], S.down); f1("calm", opts.calm() ? 1 : 0); gl.uniform4f(U.fxA, ...fx(S.a)); gl.uniform4f(U.fxB, ...fx(kb)); f1("snowA", S.snow * (plates[S.a].snow ?? 0)); f1("snowB", S.snow * (plates[kb].snow ?? 0));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  // slow machine: lower the drawing resolution instead of dropping frames
  let acc = 0, cnt = 0; const pace = dt => { acc += dt; if (++cnt < 90) return; const fps = cnt / acc; acc = cnt = 0; if (fps < 48 && q > .5) { q = Math.max(.5, q * .82); size(); } };
  addEventListener("resize", size, { signal: opts.signal }); size();
  const free = () => gl.getExtension("WEBGL_lose_context")?.loseContext();
  return { S, need, free, draw, project, depthAt, pace, size, fit, get quality() { return q; } };
}
