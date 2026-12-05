// 着色器转场 5 种（2026-11-29 第四批，学 OpenMontage 的 HyperFrames 着色器转场清单；GLSL 自己写）
// 两段实拍 / 两张图之间用 GPU 做的转场：画面本身在扭、在烧、在弯，比 CSS 转场“有劲”得多。卡点片的重拍、揭晓、换段用；
// 普通段落别用（原规则：一条 5–7 段的片子最多 1–2 个着色器转场，给揭晓和结尾，用多了反而平）。
//   warp  流体扭曲：两段画面像液体一样互相扭过去，交界处一道强调色闪光                     0.5–0.8s
//   burn  带火花烧穿：一张起伏的“烧痕”从暗到亮推进，边缘一圈火光 + 火星                     0.5–0.8s
//   lens  引力透镜：画面往中心吸进去再放开，红蓝通道分开                                    0.6–1.0s
//   swirl 漩涡：逆时针卷进去，新画面卷出来                                                  0.5–0.8s
//   heat  热浪：横向波纹 + 噪声扰动，像隔着热空气，扰动最大时换画面                           0.5–0.8s
// 用法：时间线 kind "shader"（om_fx4.tsx 分发），或在别的 Remotion 工程里直接 <ShaderTr a b kind dur />（放在一个从转场开始的 Sequence 里）。
//
// 实现（11.30 踩坑后改的）：不用 @remotion/three——它只在换帧那一刻画一次，视频贴图晚到就没重画，结果每个渲染页面第一次碰到转场那帧全黑、
// 之后也慢一帧。这里自己开一个 WebGL 画布，两段视频各放一个看不见的 <OffthreadVideo>，它的 onVideoFrame 在“放行截图”之前同步回调，
// 回调里拿到当帧画面立刻重画，所以截下来的一定是这一帧的两张画面。画布开 preserveDrawingBuffer，截图才拿得到内容。
import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, OffthreadVideo, continueRender, delayRender, useCurrentFrame, useVideoConfig } from "remotion";

export type TrSrc = { video?: string; img?: string; from?: number }; // video / img 传已经 staticFile 过的地址；from = 转场开始时这段视频播到第几秒
export type TrKind = "warp" | "burn" | "lens" | "swirl" | "heat";

const KIND: Record<TrKind, number> = { warp: 0, burn: 1, lens: 2, swirl: 3, heat: 4 };

const VS = `attribute vec2 pos; varying vec2 vUv; void main(){ vUv = pos * 0.5 + 0.5; gl_Position = vec4(pos, 0.0, 1.0); }`;
const FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D tA; uniform sampler2D tB;
uniform float p; uniform float kind; uniform float aspect; uniform float aA; uniform float aB; uniform vec3 accent; uniform float seed;
float h(vec2 q){ return fract(sin(dot(q, vec2(127.1, 311.7)) + seed) * 43758.5453); }
float vn(vec2 q){ vec2 i = floor(q), f = fract(q); vec2 u = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), u.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), u.x), u.y); }
float fbm(vec2 q){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ s += a*vn(q); q *= 2.03; a *= 0.5; } return s; }
float ridged(vec2 q){ float s = 0.0, a = 0.5; for(int i=0;i<5;i++){ float n = 1.0 - abs(vn(q)*2.0-1.0); s += a*n*n; q *= 2.1; a *= 0.5; } return s; }
vec2 cover(vec2 uv, float ta){ // 按贴图比例铺满（cover）
  if (ta > aspect) uv.x = (uv.x - 0.5) * aspect / ta + 0.5; else uv.y = (uv.y - 0.5) * ta / aspect + 0.5; return uv; }
vec4 A(vec2 uv){ return texture2D(tA, clamp(cover(uv, aA), 0.001, 0.999)); }
vec4 B(vec2 uv){ return texture2D(tB, clamp(cover(uv, aB), 0.001, 0.999)); }
void main(){
  vec2 uv = vUv; vec4 col; float pk = sin(3.14159 * p); // 中间最猛
  vec2 asp = vec2(aspect, 1.0);
  if (kind < 0.5) { // warp 流体扭曲
    vec2 q = vec2(fbm(uv*3.0 + p*1.5), fbm(uv*3.0 + 7.3 - p));
    vec2 off = (vec2(fbm(uv*3.0 + q*2.0), fbm(uv*3.0 + q*2.0 + 3.1)) - 0.5) * 0.35 * pk;
    float m = smoothstep(p - 0.12, p + 0.12, fbm(uv*2.2 + q));
    col = mix(B(uv - off*(1.0-p)), A(uv + off*p), m);
    float edge = 1.0 - smoothstep(0.0, 0.08, abs(fbm(uv*2.2 + q) - p));
    col.rgb += accent * edge * pk * 0.9 + vec3(1.0) * exp(-pow((p-0.5)/0.07, 2.0)) * 0.18;
  } else if (kind < 1.5) { // burn 带火花烧穿
    float n = ridged(uv*asp*2.2) * 0.8 + fbm(uv*asp*5.0) * 0.35;
    float th = p * 1.35 - 0.12;
    float m = smoothstep(th, th + 0.035, n);       // 1 = 还没烧到（旧画面）
    col = mix(B(uv), A(uv), m);
    float band = smoothstep(th - 0.05, th, n) * (1.0 - smoothstep(th, th + 0.04, n));
    col.rgb = mix(col.rgb, vec3(0.07, 0.025, 0.01), smoothstep(th, th + 0.05, n) * (1.0 - smoothstep(th + 0.05, th + 0.11, n)) * 0.9); // 焦黑
    col.rgb += mix(accent, vec3(1.0, 0.35, 0.05), 0.45) * band * 1.5; // 火线（偏橙红，别冲成白）
    vec2 g = floor(uv*asp*90.0); float sp = step(0.985, h(g + floor(p*24.0))) * band * 3.0; col.rgb += vec3(1.0, 0.75, 0.3) * sp; // 火星
  } else if (kind < 2.5) { // lens 引力透镜
    vec2 d = (uv - 0.5) * asp; float r = length(d);
    float s = pk * 0.75;
    vec2 w = d * (1.0 - s * exp(-r * 3.0)) ; vec2 uv2 = w / asp + 0.5;
    vec2 dir = normalize(d + 1e-5) / asp * 0.02 * pk;
    float k = smoothstep(0.42, 0.58, p);
    vec4 ca = vec4(A(uv2 + dir).r, A(uv2).g, A(uv2 - dir).b, 1.0);
    vec4 cb = vec4(B(uv2 + dir).r, B(uv2).g, B(uv2 - dir).b, 1.0);
    col = mix(ca, cb, k);
  } else if (kind < 3.5) { // swirl 漩涡（逆时针）
    vec2 d = (uv - 0.5) * asp; float r = length(d);
    float ang = pk * 7.0 * pow(max(0.0, 1.0 - r / 0.9), 2.0) + (fbm(uv*4.0 + p) - 0.5) * pk * 0.8;
    float cs = cos(ang), sn = sin(ang); vec2 d2 = vec2(cs*d.x - sn*d.y, sn*d.x + cs*d.y);
    vec2 uv2 = d2 / asp + 0.5;
    col = mix(A(uv2), B(uv2), smoothstep(0.4, 0.6, p));
  } else { // heat 热浪
    float s = pk;
    vec2 uv2 = uv + vec2(sin(uv.y*42.0 + p*20.0) * 0.010 * s + (fbm(uv*vec2(3.0, 12.0) + p*3.0) - 0.5) * 0.035 * s, (fbm(uv*vec2(8.0, 2.0) - p*2.0) - 0.5) * 0.015 * s);
    float m = smoothstep(p - 0.15, p + 0.15, fbm(uv*vec2(2.0, 6.0) + 1.7));
    col = mix(B(uv2), A(uv2), m);
    col.rgb += vec3(1.0, 0.85, 0.6) * s * 0.08;
  }
  gl_FragColor = vec4(col.rgb, 1.0);
}`;

type GLState = { gl: WebGLRenderingContext; prog: WebGLProgram; tex: [WebGLTexture, WebGLTexture]; u: Record<string, WebGLUniformLocation | null> };

const initGL = (c: HTMLCanvasElement): GLState | null => {
  const gl = c.getContext("webgl", { preserveDrawingBuffer: true, antialias: false, premultipliedAlpha: false });
  if (!gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error("shader_tr: " + gl.getShaderInfoLog(s));
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "pos");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  const mk = () => {
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const u: Record<string, WebGLUniformLocation | null> = {};
  for (const n of ["tA", "tB", "p", "kind", "aspect", "aA", "aB", "accent", "seed"]) u[n] = gl.getUniformLocation(prog, n);
  return { gl, prog, tex: [mk(), mk()], u };
};

const hexRGB = (hex: string) => {
  const m = hex.replace("#", "");
  const v = parseInt(m.length === 3 ? m.split("").map((c) => c + c).join("") : m, 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
const sizeOf = (im: any) => [im?.naturalWidth || im?.videoWidth || im?.width || 0, im?.naturalHeight || im?.videoHeight || im?.height || 0];

/** 静态图片：自己加载（delayRender 等它） */
const useStaticImg = (src?: string) => {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const h = delayRender(`shader_tr img ${src}`);
    const im = new Image();
    im.onload = () => { setImg(im); continueRender(h); };
    im.onerror = () => continueRender(h);
    im.src = src;
  }, [src]);
  return img;
};

export const ShaderTr: React.FC<{ a: TrSrc; b: TrSrc; kind: TrKind; dur: number; accent?: string; seed?: number }> = ({ a, b, kind, dur, accent = "#FFC83C", seed = 1.7 }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const p = Math.min(1, Math.max(0, frame / Math.max(1, dur * fps)));
  const ease = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; // inOut：开头结尾慢、中间最快
  const canvas = useRef<HTMLCanvasElement>(null);
  const st = useRef<GLState | null>(null);
  const src = useRef<[any, any]>([null, null]);
  const pref = useRef({ ease, kind, accent, seed });
  pref.current = { ease, kind, accent, seed };
  const imgA = useStaticImg(a.img), imgB = useStaticImg(b.img);
  if (imgA) src.current[0] = imgA;
  if (imgB) src.current[1] = imgB;

  const draw = useCallback(() => {
    const c = canvas.current;
    if (!c) return;
    if (!st.current) st.current = initGL(c);
    const s = st.current;
    if (!s) return;
    const { gl, u, tex } = s;
    gl.viewport(0, 0, c.width, c.height);
    const [ia, ib] = src.current;
    const ok = [false, false];
    [ia, ib].forEach((im, i) => {
      gl.activeTexture(i === 0 ? gl.TEXTURE0 : gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, tex[i]);
      if (im && sizeOf(im)[0] > 0) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        ok[i] = true;
      }
    });
    if (!ok[0] && !ok[1]) return;
    const q = pref.current;
    const [r, g, bl] = hexRGB(q.accent);
    gl.uniform1i(u.tA, ok[0] ? 0 : 1);
    gl.uniform1i(u.tB, ok[1] ? 1 : 0);
    gl.uniform1f(u.p, q.ease);
    gl.uniform1f(u.kind, KIND[q.kind]);
    gl.uniform1f(u.aspect, c.width / c.height);
    const sa = sizeOf(ok[0] ? ia : ib), sb = sizeOf(ok[1] ? ib : ia);
    gl.uniform1f(u.aA, sa[0] / sa[1]);
    gl.uniform1f(u.aB, sb[0] / sb[1]);
    gl.uniform3f(u.accent, r, g, bl);
    gl.uniform1f(u.seed, q.seed);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }, []);

  // 每次渲染（p 变了 / 静态图到了）都重画一次；视频的新一帧到了由 onVideoFrame 再画（在截图放行之前）
  useLayoutEffect(() => { draw(); });
  const onA = useCallback((im: CanvasImageSource) => { src.current[0] = im; draw(); }, [draw]);
  const onB = useCallback((im: CanvasImageSource) => { src.current[1] = im; draw(); }, [draw]);
  const hidden: React.CSSProperties = { position: "absolute", left: 0, top: 0, width: 4, height: 4, opacity: 0, pointerEvents: "none" };
  return (
    <AbsoluteFill>
      {a.video && <OffthreadVideo src={a.video} trimBefore={Math.round((a.from || 0) * fps)} muted onVideoFrame={onA} style={hidden} />}
      {b.video && <OffthreadVideo src={b.video} trimBefore={Math.round((b.from || 0) * fps)} muted onVideoFrame={onB} style={hidden} />}
      <canvas ref={canvas} width={width} height={height} style={{ position: "absolute", left: 0, top: 0, width, height }} />
    </AbsoluteFill>
  );
};
