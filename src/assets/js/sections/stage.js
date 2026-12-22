// The first screen as a paper theatre: the illustration cut into sheets that stand one behind another. At the back
// is the light "window", a row of frames; in front of it the ground, one sheet; on the ground stand paper figures.
// On the first visit they rise like in a pop-up book; then only the figures move a little.
//
// It is drawn with WebGL on a canvas over the picture (<img> in index.html), and at rest looks the same as it. Where
// that isn't possible, or the visitor asked for less motion, the picture simply stays.
//
// All the measures are in pixels of the illustration, 1920 × 1340.

import { siteUrl } from '../lib/paths.js';

const FOLDER = 'assets/img/hero/stage/';
/** The part of the illustration on the pictures of the ground and of the sky: left, top, width, height. */
const WHOLE = { ground: [-60, -60, 2040, 1460], sky: [-60, -60, 2040, 920] };
const PHONE = { ground: [660, 340, 760, 920], sky: [660, 340, 760, 520] };

/**
 * The figures, from the back: where the picture is, where its foot stands (it rises and sways around it), how it
 * moves (deg = degrees to each side, hop and slide = px, time = seconds there and back) and when it rises.
 */
const FIGURES = [
  { id: 'kite', box: [1638.67, 331.33, 130, 363.33], foot: [1656, 690], deg: 3.2, time: 5.2 },
  { id: 'flag', box: [627.33, 528.67, 84, 128], foot: [640, 645], deg: 2.2, time: 2.6, wave: 1 },
  { id: 'boulder', box: [445.33, 562, 135.33, 137.33], foot: [540, 680], deg: 1.6, time: 3.4, turn: [512, 630] },
  { id: 'pusher', box: [428, 642.67, 94, 141.33], foot: [456, 772], deg: 1.6, time: 3.4 },
  { id: 'flowers', box: [1219.33, 593.33, 75.33, 119.33], foot: [1247, 700], deg: 2.6, time: 3.8 },
  { id: 'girl', box: [1112.67, 555.33, 108.67, 136.67], foot: [1140, 681], deg: 2, time: 4.4 },
  { id: 'walker', box: [796, 616.67, 216, 139.33], foot: [908, 746], deg: 3.4, time: 3.1 },
  { id: 'boy', box: [231.33, 740, 113.33, 118], foot: [285, 846], deg: 1.2, time: 2.9 },
  { id: 'robot', box: [332, 742, 84.67, 114], foot: [376, 844], deg: 2.6, time: 2.2, hop: 3 },
  { id: 'pink', box: [1586.67, 666.67, 82, 142], foot: [1627, 796], deg: 1.6, time: 5.2 },
  { id: 'map', box: [1700, 654, 94.67, 136.67], foot: [1740, 778], deg: 1.8, time: 1.9, hop: 2.5 },
  { id: 'climber', box: [80, -9.33, 107.33, 458.67], foot: [92, -40], deg: .9, time: 4.6, hangs: true },
];

// ---------- Shaders ----------------------------------------------------------------------------------------------

const COMMON = `#version 300 es
precision highp float;
uniform vec4 view;      // the part of the illustration on the screen: left, top, width, height
uniform vec2 size;      // of the canvas
uniform float depth;    // 0 = everything lies on one sheet (as in the picture), 1 = apart
const vec3 INK = vec3(.05, .15, .21);
`;

const SCREEN = `#version 300 es
in vec2 corner; void main() { gl_Position = vec4(corner * 2. - 1., 0, 1); }`;

/** The window and the ground, which turns around its lower edge while it rises. */
const SCENE = `${COMMON}
uniform sampler2D sky, ground;
uniform vec4 skyAt, groundAt;
uniform float lean;                                     // how far the ground still has to rise, in radians
out vec4 color;
const float FAR = 2600., FLOOR = 1400.; const vec2 MIDDLE = vec2(960., 560.);
const vec3 PAPER[9] = vec3[9](vec3(243, 248, 242), vec3(235, 245, 239), vec3(227, 240, 236), vec3(217, 236, 232), vec3(207, 231, 229), vec3(197, 226, 225), vec3(186, 221, 220), vec3(173, 215, 216), vec3(158, 207, 208));

vec2 onGround(vec2 p) {
  if (abs(lean) < .0005) return p;
  float up = FAR * (FLOOR - p.y) / max((p.y - MIDDLE.y) * sin(lean) + FAR * cos(lean), 1.);
  return vec2(MIDDLE.x + (p.x - MIDDLE.x) * (FAR + up * sin(lean)) / FAR, FLOOR - up);
}
float paper(vec2 q, vec2 e) {                           // nothing outside the sheet
  vec2 a = smoothstep(vec2(0), e, q) * smoothstep(vec2(0), e, 1. - q); return a.x * a.y;
}
float shadow(vec2 p) {                                  // the ground out of focus
  vec2 q = (p - groundAt.xy) / groundAt.zw, r = 7. / groundAt.zw;
  float blur = log2(11. * float(textureSize(ground, 0).x) / groundAt.z);
  return .25 * paper(q, vec2(.02)) * (textureLod(ground, q - r, blur).a + textureLod(ground, q + r, blur).a
    + textureLod(ground, q + r * vec2(1, -1), blur).a + textureLod(ground, q + r * vec2(-1, 1), blur).a);
}
void main() {
  vec2 p = view.xy + vec2(gl_FragCoord.x, size.y - gl_FragCoord.y) / size * view.zw;
  // the frames of the window, from the front one; through its opening the next one is seen
  vec3 c = PAPER[0]; float shade = 0.;
  for (int j = 8; j > 0; j--) {
    float n = float(j - 1);
    float inside = min(min(p.x - (470. - 60. * n), 1450. + 60. * n - p.x), 510. + 62.5 * n - p.y);
    if (inside < 0.) { c = PAPER[j]; break; }
    shade += depth * .1 * exp(-inside / 9.);
  }
  c /= 255.;
  c += texture(sky, (p - skyAt.xy) / skyAt.zw).r * (1. - c);              // the pencil
  c = mix(c, vec3(.16, .42, .47), min(shade, .25));
  vec2 g = onGround(p), q = (g - groundAt.xy) / groundAt.zw;
  c = mix(c, INK, .2 * depth * shadow(g + vec2(0., 10.)));
  vec4 one = texture(ground, q) * paper(q, 1. / groundAt.zw);
  color = vec4(c * (1. - one.a) + one.rgb, 1);
}`;

const FIGURE_VERTEX = `${COMMON}
in vec2 corner; out vec2 at;
uniform vec4 box; uniform vec2 foot, turn, shift; uniform float angle, rise;
void main() {
  at = corner;
  vec2 p = box.xy + corner * box.zw - turn; float s = sin(angle), c = cos(angle);
  p = turn + vec2(c * p.x - s * p.y, s * p.x + c * p.y) - foot;
  float w = 1. - p.y * sin(rise) / 700.;                              // lies on its back, then stands up
  p = foot + vec2(p.x, p.y * cos(rise)) / w + shift;
  vec2 q = (p - view.xy) / view.zw;
  gl_Position = vec4((q.x * 2. - 1.) * w, (1. - q.y * 2.) * w, 0, w);
}`;

const FIGURE = `${COMMON}
in vec2 at; out vec4 color;
uniform sampler2D picture; uniform float shadow, wave, time; uniform vec4 box;
void main() {
  vec2 q = at;
  if (wave > 0.) q.y += sin(at.x * 7. - time * 4.) * .02 * at.x * step(at.y, .55);
  if (shadow > 0.) {
    vec2 r = 5. / box.zw; float a = .25 * (textureLod(picture, q + r * vec2(-.7, -.7), 3.).a + textureLod(picture, q + r * vec2(.7, -.7), 3.).a + textureLod(picture, q + r * vec2(-.7, .7), 3.).a + textureLod(picture, q + r * .7, 3.).a);
    color = vec4(INK, 1) * a * shadow;
  } else color = texture(picture, q);
}`;

// ---------- WebGL ------------------------------------------------------------------------------------------------

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
  }
  gl.bindAttribLocation(made, 0, 'corner');
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || [...gl.getAttachedShaders(made)].map((shader) => gl.getShaderInfoLog(shader)).join('\n'));
  const places = {};
  return { use: () => gl.useProgram(made), at: (name) => (places[name] ??= gl.getUniformLocation(made, name)) };
}

async function texture(gl, name) {
  const image = new Image();
  image.src = siteUrl(`${FOLDER}${name}.webp`);
  await image.decode();
  const made = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, made);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, side, name.endsWith('sky') ? gl.MIRRORED_REPEAT : gl.CLAMP_TO_EDGE);
  return made;
}

// ---------- The show ---------------------------------------------------------------------------------------------

const clamp = (value) => Math.min(Math.max(value, 0), 1);
/** From 0 to 1, a little over it and back, like paper that springs up. */
const spring = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6.5 * t) * Math.cos(8.2 * t) * (1 - t * t));

const isPhone = (image) => getComputedStyle(image).objectFit === 'cover';

/** Which part of the illustration the picture under the canvas shows. */
function viewOf(image, canvas) {
  const [frame, box] = [canvas.getBoundingClientRect(), image.getBoundingClientRect()];
  if (!isPhone(image)) {
    const unit = box.width / 1920;
    return [(frame.left - box.left) / unit, (frame.top - box.top) / unit, frame.width / unit, frame.height / unit];
  }
  const unit = Math.max(box.width / 620, box.height / 780);              // 620 × 780 px from the middle
  return [730 + 310 - frame.width / unit / 2, 410, frame.width / unit, frame.height / unit];
}

async function start(image, opens) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hero__stage';
  canvas.setAttribute('aria-hidden', 'true');
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, failIfMajorPerformanceCaveat: true });
  if (!gl) return;
  const [scene, figure] = [program(gl, SCREEN, SCENE), program(gl, FIGURE_VERTEX, FIGURE)];

  /** The ground and the sky, in the size for this screen. */
  const sheetsFor = async (set) => {
    const [ground, sky] = await Promise.all(['ground', 'sky'].map((name) => texture(gl, `${set}/${name}`)));
    return { set, ground, sky, at: set === 'phone' ? PHONE : WHOLE };
  };
  const setNow = () => (isPhone(image) ? 'phone' : image.getBoundingClientRect().width * devicePixelRatio > 2300 ? 'large' : 'small');
  let [sheets, ...figures] = await Promise.all([
    sheetsFor(setNow()),
    ...FIGURES.map(async (one) => ({ ...one, picture: await texture(gl, `figures/${one.id}`) })),
  ]);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  image.closest('picture').after(canvas);

  let view;
  let quality = 1;                                                       // less on a slow computer (see isFast)
  let wanted = sheets.set;
  const resize = () => {
    if (!canvas.clientWidth) return;
    const ratio = Math.min(devicePixelRatio, 2, 2880 / canvas.clientWidth) * quality;
    canvas.width = Math.round(canvas.clientWidth * ratio);
    canvas.height = Math.round(canvas.clientHeight * ratio);
    view = viewOf(image, canvas);
    draw(last);                                                          // a new size empties the canvas
    const set = setNow();
    if (set === wanted) return;
    wanted = set;
    sheetsFor(set).then((made) => {
      const old = wanted === set ? sheets : made;
      if (old !== made) sheets = made;
      gl.deleteTexture(old.ground);
      gl.deleteTexture(old.sky);
    }).catch(() => { wanted = sheets.set; });
  };

  const set = ({ use, at }, depth) => {
    use();
    gl.uniform4f(at('view'), ...view);
    gl.uniform1f(at('depth'), depth);
  };
  const bind = ({ at }, pictures) => Object.entries(pictures).forEach(([name, picture], i) => {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, picture);
    gl.uniform1i(at(name), i);
  });

  const isOpening = opens();
  const begin = performance.now();
  let last = begin;
  function draw(now) {
    const seconds = (now - begin) / 1000;
    const depth = clamp(seconds / 1.2);

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.BLEND);
    set(scene, depth);
    gl.uniform2f(scene.at('size'), canvas.width, canvas.height);
    gl.uniform4f(scene.at('skyAt'), ...sheets.at.sky);
    gl.uniform4f(scene.at('groundAt'), ...sheets.at.ground);
    gl.uniform1f(scene.at('lean'), isOpening ? (1 - spring((seconds - .15) / 1.6)) * 1.5 : 0);
    bind(scene, { sky: sheets.sky, ground: sheets.ground });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    gl.enable(gl.BLEND);
    set(figure, depth);
    for (const { box, foot, turn = foot, deg, time, hop = 0, wave = 0, hangs, picture } of figures) {
      const up = isOpening ? spring((seconds - .75 - foot[0] / 1920 * .7) / 1.3) : 1;      // from left to right
      if (up <= 0) continue;
      const beat = now / 1000 / time * Math.PI * 2 + (time * 7) % 6;
      bind(figure, { picture });
      gl.uniform4f(figure.at('box'), ...box);
      gl.uniform2f(figure.at('foot'), ...foot);
      gl.uniform2f(figure.at('turn'), ...turn);
      gl.uniform1f(figure.at('angle'), Math.sin(beat) * deg * Math.PI / 180 * depth);
      gl.uniform1f(figure.at('rise'), hangs ? 0 : (1 - up) * 1.5);
      gl.uniform1f(figure.at('wave'), wave);
      gl.uniform1f(figure.at('time'), now / 1000);
      const jump = -Math.abs(Math.sin(beat)) * hop * depth - (hangs ? (1 - up) * 480 : 0);
      for (const shadow of [.3 * depth, 0]) {
        gl.uniform1f(figure.at('shadow'), shadow);
        gl.uniform2f(figure.at('shift'), shadow ? 5 : 0, jump + (shadow ? 4 : 0));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      }
    }
  }

  // It is drawn only while it can be seen
  let isSeen = true;
  let frame = 0;
  const seen = new IntersectionObserver(([entry]) => {
    isSeen = entry.isIntersecting;
    if (isSeen && !frame) frame = requestAnimationFrame(loop);
  });
  const sized = new ResizeObserver(resize);
  const stop = () => {
    seen.disconnect();
    sized.disconnect();
    cancelAnimationFrame(frame);
    canvas.remove();
  };

  // Too slow: first fewer pixels, and if that doesn't help, the picture without movement
  let slow = 0;
  const isFast = (now) => {
    const took = now - last;
    last = now;
    slow = took > 45 && took < 400 ? slow + 1 : Math.max(slow - 1, 0);
    if (slow < 30) return true;
    slow = 0;
    quality *= .7;
    if (quality > .3) resize(); else stop();
    return quality > .3;
  };
  function loop(now) {
    draw(now);
    frame = isFast(now) && isSeen ? requestAnimationFrame(loop) : 0;
  }

  canvas.addEventListener('webglcontextlost', stop);
  resize();
  seen.observe(canvas);
  sized.observe(canvas);
  frame = requestAnimationFrame(loop);
}

// ---------- On the page ------------------------------------------------------------------------------------------

const image = matchMedia('(prefers-reduced-motion: reduce)').matches ? null : document.querySelector('.hero__art img');

/** The pop-up opens once per visit. Until it is ready there is only the sky, so that the picture doesn't jump. */
let isOpening = false;
if (image) {
  try {
    isOpening = !sessionStorage.getItem('steamfanzin:otvoreno') && !scrollY && !location.hash;
    sessionStorage.setItem('steamfanzin:otvoreno', '1');
  } catch { /* storage blocked: without the opening */ }
  image.classList.toggle('is-waiting', isOpening);
}

export function initStage() {
  if (!image) return;
  const show = () => image.classList.remove('is-waiting');
  const late = setTimeout(() => { isOpening = false; show(); }, 2500);                      // a slow connection
  start(image, () => isOpening)                                                             // nothing on the page waits for it
    .catch((error) => console.error('The picture stays still:', error))
    .finally(() => { clearTimeout(late); setTimeout(show, 600); });
}
