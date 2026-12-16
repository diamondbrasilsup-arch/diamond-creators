/*
 * DiamondProduct3D — WebGL 1, no dependencies.
 * A real surface-of-revolution mesh, textured by three calibrated photographs.
 * Geometry is approximate. Photographs remain the source of every visible label.
 * No back label is generated and no photograph is mirrored to fill missing views.
 */
(function exposeDiamondProduct3D(global) {
  'use strict';

  const TAU = Math.PI * 2;
  const RAD = Math.PI / 180;
  const MAX_PITCH = 18;
  const SEGMENTS = 112;
  const PROFILES = {
    // Each pair is [height fraction, radius fraction].
    jar: [[0,.94],[.018,.98],[.035,1],[.76,1],[.78,.985],[.79,.99],[.80,1.005],[.985,1.005],[1,.98]],
    bottle: [[0,.80],[.018,.92],[.045,1],[.64,1],[.68,.98],[.735,.90],[.77,.80],[.805,.80],[.82,.89],[.985,.89],[1,.85]],
    dropper: [[0,.74],[.018,.88],[.045,.94],[.53,.94],[.59,.88],[.65,.63],[.68,.49],[.70,.56],[.84,.56],[.855,.40],[.95,.35],[.99,.25],[1,.14]]
  };

  const VERTEX = `
    attribute vec3 aPosition;
    attribute vec3 aNormal;
    attribute float aPhotograph;
    uniform mat4 uMVP;
    uniform mat4 uModel;
    varying vec3 vPosition;
    varying vec3 vNormal;
    varying vec3 vWorldNormal;
    varying float vPhotograph;
    void main() {
      vPosition = aPosition;
      vNormal = aNormal;
      vWorldNormal = mat3(uModel) * aNormal;
      vPhotograph = aPhotograph;
      gl_Position = uMVP * vec4(aPosition, 1.0);
    }
  `;
  const FRAGMENT = `
    precision mediump float;
    uniform sampler2D uPhoto0;
    uniform sampler2D uPhoto1;
    uniform sampler2D uPhoto2;
    uniform vec3 uView0;
    uniform vec3 uView1;
    uniform vec3 uView2;
    uniform vec3 uCapColor;
    uniform float uHeight;
    varying vec3 vPosition;
    varying vec3 vNormal;
    varying vec3 vWorldNormal;
    varying float vPhotograph;
    vec2 projectedUV(vec3 viewDirection) {
      vec3 cameraRight = vec3(viewDirection.z, 0.0, -viewDirection.x);
      // Object maximum radius is 1. Cropped image spans the entire silhouette.
      return vec2(0.5 + dot(vPosition, cameraRight) * 0.5,
                  0.5 + vPosition.y / uHeight);
    }
    void main() {
      vec3 light = normalize(vec3(-0.25, 0.70, 1.0));
      float diffuse = max(dot(normalize(vWorldNormal), light), 0.0);
      if (vPhotograph < 0.5) {
        // The unobserved cap surface stays explicitly plain, never a fake label.
        gl_FragColor = vec4(uCapColor * (0.87 + diffuse * 0.13), 1.0);
        return;
      }
      vec3 sideNormal = normalize(vec3(vNormal.x, 0.0, vNormal.z));
      vec3 weights = pow(max(vec3(dot(sideNormal, uView0),
                                  dot(sideNormal, uView1),
                                  dot(sideNormal, uView2)), vec3(0.0)), vec3(8.0));
      weights /= max(dot(weights, vec3(1.0)), 0.00001);
      vec4 c0 = texture2D(uPhoto0, clamp(projectedUV(uView0), 0.0, 1.0));
      vec4 c1 = texture2D(uPhoto1, clamp(projectedUV(uView1), 0.0, 1.0));
      vec4 c2 = texture2D(uPhoto2, clamp(projectedUV(uView2), 0.0, 1.0));
      float alpha = dot(vec3(c0.a, c1.a, c2.a), weights);
      if (alpha < 0.02) discard;
      vec3 color = (c0.rgb * c0.a * weights.x + c1.rgb * c1.a * weights.y
                    + c2.rgb * c2.a * weights.z) / max(alpha, 0.00001);
      // The photographs already contain lighting. Keep this modulation subtle.
      gl_FragColor = vec4(color * (0.97 + diffuse * 0.03), alpha);
    }
  `;

  function failure(name, message) {
    const error = new Error(message);
    error.name = name;
    return error;
  }
  function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
  function azimuth(value) { return ((value % 360) + 360) % 360; }
  function identity() { return new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]); }
  function multiply(a, b) {
    const result = new Float32Array(16);
    for (let column = 0; column < 4; column++) {
      for (let row = 0; row < 4; row++) {
        for (let index = 0; index < 4; index++) result[column * 4 + row] += a[index * 4 + row] * b[column * 4 + index];
      }
    }
    return result;
  }
  function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2), range = 1 / (near - far);
    return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(near+far)*range,-1,0,0,2*near*far*range,0]);
  }
  function modelMatrix(yaw, pitch) {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cx = Math.cos(pitch), sx = Math.sin(pitch);
    const rotateY = new Float32Array([cy,0,-sy,0,0,1,0,0,sy,0,cy,0,0,0,0,1]);
    const rotateX = new Float32Array([1,0,0,0,0,cx,sx,0,0,-sx,cx,0,0,0,0,1]);
    return multiply(rotateX, rotateY);
  }

  function makeMesh(profile, height) {
    const vertices = [], indices = [], stride = SEGMENTS + 1;
    profile.forEach(([fraction, radius], ring) => {
      const previous = profile[Math.max(0, ring - 1)];
      const next = profile[Math.min(profile.length - 1, ring + 1)];
      const slope = (next[1] - previous[1]) / Math.max((next[0] - previous[0]) * height, .0001);
      const length = Math.sqrt(1 + slope * slope);
      for (let segment = 0; segment <= SEGMENTS; segment++) {
        const angle = segment / SEGMENTS * TAU;
        const x = Math.sin(angle), z = Math.cos(angle);
        vertices.push(x * radius, (fraction - .5) * height, z * radius, x / length, -slope / length, z / length, 1);
      }
    });
    for (let ring = 0; ring < profile.length - 1; ring++) {
      for (let segment = 0; segment < SEGMENTS; segment++) {
        const low = ring * stride + segment, high = low + stride;
        indices.push(low, low + 1, high, low + 1, high + 1, high);
      }
    }
    // Separate cap vertices keep cap normals and materials flat.
    for (const top of [false, true]) {
      const [fraction, radius] = profile[top ? profile.length - 1 : 0];
      const y = (fraction - .5) * height, normalY = top ? 1 : -1;
      const center = vertices.length / 7;
      vertices.push(0,y,0,0,normalY,0,0);
      for (let segment = 0; segment <= SEGMENTS; segment++) {
        const angle = segment / SEGMENTS * TAU;
        vertices.push(Math.sin(angle)*radius,y,Math.cos(angle)*radius,0,normalY,0,0);
      }
      for (let segment = 0; segment < SEGMENTS; segment++) {
        const a = center + 1 + segment, b = a + 1;
        indices.push(...(top ? [center, a, b] : [center, b, a]));
      }
    }
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
  }

  function validateViews(views) {
    if (!Array.isArray(views) || views.length !== 3 || new Set(views.map(v => v && v.src)).size !== 3) {
      throw failure('MissingViews', 'São necessárias três fotografias diferentes do produto: frente, +120° e -120°.');
    }
    const ordered = [0,120,240].map(expected => views.find(view => view && Number.isFinite(view.azimuth) && Math.abs(azimuth(view.azimuth) - expected) < .1));
    if (ordered.some(view => !view || typeof view.src !== 'string' || !view.src.trim() || !Array.isArray(view.crop) || view.crop.length !== 4 || view.crop.some(n => !Number.isFinite(n)))) {
      throw failure('MissingViews', 'Informe as vistas reais em 0°, +120° e -120°, cada uma com src e crop válidos.');
    }
    return ordered;
  }
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new global.Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => image.naturalWidth > 1 && image.naturalHeight > 1 ? resolve(image) : reject(failure('TextureLoadError', 'A fotografia não possui dimensões válidas.'));
      image.onerror = () => reject(failure('TextureLoadError', 'Não foi possível carregar uma das fotografias. Confira a URL e a permissão CORS.'));
      image.src = src;
    });
  }
  function preparePhotograph(image, crop, maxSize) {
    const normalized = crop.every(value => value >= 0 && value <= 1);
    let [x0,y0,x1,y1] = normalized ? crop.map((value, index) => value * (index % 2 ? image.naturalHeight : image.naturalWidth)) : crop;
    if (x0 < 0 || y0 < 0 || x1 > image.naturalWidth || y1 > image.naturalHeight || x1 <= x0 || y1 <= y0) {
      throw failure('InvalidCrop', 'O crop deve conter o frasco inteiro e ficar dentro da fotografia.');
    }
    const width = x1 - x0, height = y1 - y0, scale = Math.min(1, maxSize / Math.max(width, height));
    const canvas = global.document.createElement('canvas');
    canvas.width = Math.max(2, Math.round(width * scale));
    canvas.height = Math.max(2, Math.round(height * scale));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw failure('TextureLoadError', 'Não foi possível preparar a textura da fotografia.');
    context.drawImage(image, x0,y0,width,height,0,0,canvas.width,canvas.height);
    // A tiny central sample of the visible cap supplies a plain approximation.
    let capColor;
    try {
      const pixels = context.getImageData(Math.floor(canvas.width*.43), Math.floor(canvas.height*.055), Math.max(1,Math.floor(canvas.width*.14)), Math.max(1,Math.floor(canvas.height*.045))).data;
      const samples = [[],[],[]];
      for (let index = 0; index < pixels.length; index += 4) {
        if (pixels[index+3] < 200) continue;
        for (let channel = 0; channel < 3; channel++) samples[channel].push(pixels[index+channel]);
      }
      capColor = samples.map(channel => {
        channel.sort((a,b) => a-b);
        return channel.length ? channel[Math.floor(channel.length/2)] / 255 : .08;
      });
    } catch (_) {
      throw failure('TextureLoadError', 'A origem da fotografia impede o uso como textura. Mantenha a galeria original e confira o CORS.');
    }
    return { canvas, aspect: height / width, capColor };
  }

  class DiamondProduct3D {
    constructor() {
      this.canvas = null;
      this.gl = null;
      this._generation = 0;
      this._frame = 0;
      this._yaw = 0;
      this._pitch = 0;
      this._destroyed = true;
      this._onPointerDown = this._pointerDown.bind(this);
      this._onPointerMove = this._pointerMove.bind(this);
      this._onPointerUp = this._pointerUp.bind(this);
      this._onKeyDown = this._keyDown.bind(this);
      this._onResize = () => this._requestRender();
      this._onContextLost = event => { event.preventDefault(); this._lost = true; if (this._frame) global.cancelAnimationFrame(this._frame); this._frame = 0; };
      this._onContextRestored = () => {
        if (this._destroyed) return;
        this._lost = false;
        try { this._initializeGL(); this._requestRender(); }
        catch (error) { this._report(error); }
      };
    }

    static async mount(canvas, options) {
      const viewer = new DiamondProduct3D();
      await viewer.mount(canvas, options);
      return viewer;
    }

    async mount(canvas, options = {}) {
      const views = validateViews(options.views);
      if (!canvas || typeof canvas.getContext !== 'function' || typeof canvas.addEventListener !== 'function') throw failure('InvalidCanvas', 'Informe um elemento canvas.');
      if (!PROFILES[options.shape || 'jar']) throw failure('InvalidShape', 'A forma deve ser jar, bottle ou dropper.');
      this.destroy();
      const generation = ++this._generation;
      this.canvas = canvas;
      this.options = options;
      this.views = views;
      this._destroyed = false;
      this._lost = false;
      this._yaw = 0;
      this._pitch = 0;
      this._textures = [];
      this._originalStyle = { touchAction: canvas.style.touchAction, cursor: canvas.style.cursor };
      this._originalTabIndex = canvas.getAttribute('tabindex');
      this._originalLabel = canvas.getAttribute('aria-label');
      try {
        this.gl = canvas.getContext('webgl', {alpha:true, antialias:true, premultipliedAlpha:true, preserveDrawingBuffer:false});
      } catch (_) {
        this.gl = null;
      }
      if (!this.gl) {
        const error = failure('WebGLUnavailable', 'A visualização 3D não está disponível neste dispositivo. As fotografias originais continuam na galeria.');
        this._report(error); this.destroy(); throw error;
      }
      try {
        const images = await Promise.all(views.map(view => loadImage(view.src)));
        if (generation !== this._generation || this._destroyed) throw failure('AbortError', 'A montagem desta visualização foi cancelada.');
        const maxSize = Math.min(2048, Math.max(256, options.maxTextureSize || 1536), this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));
        this._photographs = images.map((image, index) => preparePhotograph(image, views[index].crop, maxSize));
        this._height = clamp(this._photographs[0].aspect * 2, 1.2, 7);
        this._mesh = makeMesh(PROFILES[options.shape || 'jar'], this._height);
        this._initializeGL();
        this._attach();
        this._requestRender();
        return this;
      } catch (error) {
        if (generation === this._generation) { this._report(error); this.destroy(); }
        throw error;
      }
    }

    rotate(yawDeltaDegrees, pitchDeltaDegrees = 0) {
      if (!Number.isFinite(yawDeltaDegrees) || !Number.isFinite(pitchDeltaDegrees)) throw new TypeError('rotate recebe incrementos de rotação em graus.');
      this._yaw = azimuth(this._yaw + yawDeltaDegrees);
      this._pitch = clamp(this._pitch + pitchDeltaDegrees, -MAX_PITCH, MAX_PITCH);
      this._requestRender();
      return this;
    }

    reset() { this._yaw = 0; this._pitch = 0; this._requestRender(); return this; }
    getState() { return { yaw: this._yaw, pitch: this._pitch, mounted: !this._destroyed && !!this._program, approximateGeometry: true, viewCount: this.views ? this.views.length : 0 }; }

    destroy() {
      this._generation++;
      this._destroyed = true;
      if (this._frame) global.cancelAnimationFrame(this._frame);
      this._frame = 0;
      if (this._resizeObserver) this._resizeObserver.disconnect();
      this._resizeObserver = null;
      if (this.canvas) {
        const canvas = this.canvas;
        canvas.removeEventListener('pointerdown', this._onPointerDown);
        canvas.removeEventListener('pointermove', this._onPointerMove);
        canvas.removeEventListener('pointerup', this._onPointerUp);
        canvas.removeEventListener('pointercancel', this._onPointerUp);
        canvas.removeEventListener('lostpointercapture', this._onPointerUp);
        canvas.removeEventListener('keydown', this._onKeyDown);
        canvas.removeEventListener('webglcontextlost', this._onContextLost);
        canvas.removeEventListener('webglcontextrestored', this._onContextRestored);
        if (this._originalStyle) Object.assign(canvas.style, this._originalStyle);
        if (this._originalTabIndex === null) canvas.removeAttribute('tabindex'); else if (this._originalTabIndex !== undefined) canvas.setAttribute('tabindex', this._originalTabIndex);
        if (this._originalLabel === null) canvas.removeAttribute('aria-label'); else if (this._originalLabel !== undefined) canvas.setAttribute('aria-label', this._originalLabel);
      }
      global.removeEventListener('resize', this._onResize);
      if (this.gl && !this._lost) {
        for (const texture of this._textures || []) this.gl.deleteTexture(texture);
        if (this._vertexBuffer) this.gl.deleteBuffer(this._vertexBuffer);
        if (this._indexBuffer) this.gl.deleteBuffer(this._indexBuffer);
        if (this._program) this.gl.deleteProgram(this._program);
        this.gl.clearColor(0,0,0,0); this.gl.clear(this.gl.COLOR_BUFFER_BIT | this.gl.DEPTH_BUFFER_BIT);
      }
      this._textures = [];
      this._program = null;
      this._vertexBuffer = null;
      this._indexBuffer = null;
      this._drag = null;
      this._photographs = null;
      this._mesh = null;
      this.canvas = null;
      this.gl = null;
    }

    _report(error) {
      // A consumer callback must not stop resource cleanup or hide the original error.
      if (this.options && typeof this.options.onError === 'function') {
        try { this.options.onError(error); } catch (_) {}
      }
      if (this.canvas && typeof global.CustomEvent === 'function') {
        this.canvas.dispatchEvent(new global.CustomEvent('diamond3derror', {detail:{name:error.name, message:error.message}}));
      }
    }

    _initializeGL() {
      const gl = this.gl;
      const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source); gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          const message = gl.getShaderInfoLog(shader); gl.deleteShader(shader);
          throw failure('WebGLUnavailable', 'Não foi possível preparar o renderizador 3D: ' + message);
        }
        return shader;
      };
      const vertex = compile(gl.VERTEX_SHADER, VERTEX), fragment = compile(gl.FRAGMENT_SHADER, FRAGMENT);
      const program = gl.createProgram(); gl.attachShader(program, vertex); gl.attachShader(program, fragment); gl.linkProgram(program);
      gl.deleteShader(vertex); gl.deleteShader(fragment);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { gl.deleteProgram(program); throw failure('WebGLUnavailable', 'Não foi possível iniciar o renderizador 3D.'); }
      this._program = program;
      this._locations = {};
      ['uMVP','uModel','uHeight','uCapColor','uView0','uView1','uView2','uPhoto0','uPhoto1','uPhoto2'].forEach(name => this._locations[name] = gl.getUniformLocation(program, name));
      this._attributes = ['aPosition','aNormal','aPhotograph'].map(name => gl.getAttribLocation(program, name));
      this._vertexBuffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, this._vertexBuffer); gl.bufferData(gl.ARRAY_BUFFER, this._mesh.vertices, gl.STATIC_DRAW);
      this._indexBuffer = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._indexBuffer); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, this._mesh.indices, gl.STATIC_DRAW);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      this._textures = this._photographs.map((photograph, index) => {
        const texture = gl.createTexture();
        gl.activeTexture(gl.TEXTURE0 + index); gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, photograph.canvas);
        return texture;
      });
      gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.enable(gl.BLEND);
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    _attach() {
      const canvas = this.canvas;
      canvas.style.touchAction = 'pan-y'; canvas.style.cursor = 'grab';
      if (this._originalTabIndex === null) canvas.setAttribute('tabindex', '0');
      if (this._originalLabel === null) canvas.setAttribute('aria-label', 'Representação 3D aproximada do produto com três fotografias reais. Arraste para girar, use as setas do teclado ou Home para voltar à frente.');
      canvas.addEventListener('pointerdown', this._onPointerDown);
      canvas.addEventListener('pointermove', this._onPointerMove);
      canvas.addEventListener('pointerup', this._onPointerUp);
      canvas.addEventListener('pointercancel', this._onPointerUp);
      canvas.addEventListener('lostpointercapture', this._onPointerUp);
      canvas.addEventListener('keydown', this._onKeyDown);
      canvas.addEventListener('webglcontextlost', this._onContextLost);
      canvas.addEventListener('webglcontextrestored', this._onContextRestored);
      if (global.ResizeObserver) { this._resizeObserver = new global.ResizeObserver(this._onResize); this._resizeObserver.observe(canvas); }
      else global.addEventListener('resize', this._onResize);
    }

    _pointerDown(event) {
      if (event.isPrimary === false || (event.button !== undefined && event.button > 0)) return;
      this._drag = { id:event.pointerId, x:event.clientX, y:event.clientY, yaw:this._yaw, pitch:this._pitch, pending:event.pointerType === 'touch' };
      if (!this._drag.pending) { try { this.canvas.setPointerCapture(event.pointerId); } catch (_) {} this.canvas.style.cursor = 'grabbing'; }
    }
    _pointerMove(event) {
      const drag = this._drag;
      if (!drag || drag.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (drag.pending) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.1) { this._drag = null; return; }
        drag.pending = false;
        try { this.canvas.setPointerCapture(event.pointerId); } catch (_) {}
      }
      const rect = this.canvas.getBoundingClientRect();
      this._yaw = azimuth(drag.yaw + dx / Math.max(rect.width,1) * 240);
      this._pitch = clamp(drag.pitch + dy / Math.max(rect.height,1) * 70, -MAX_PITCH, MAX_PITCH);
      this._requestRender();
    }
    _pointerUp(event) {
      if (!this._drag || this._drag.id !== event.pointerId) return;
      this._drag = null;
      if (this.canvas) { this.canvas.style.cursor = 'grab'; try { if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId); } catch (_) {} }
    }
    _keyDown(event) {
      const actions = {ArrowLeft:[-15,0], ArrowRight:[15,0], ArrowUp:[0,-3], ArrowDown:[0,3]};
      if (actions[event.key]) { event.preventDefault(); this.rotate(...actions[event.key]); }
      else if (event.key === 'Home') { event.preventDefault(); this.reset(); }
    }
    _requestRender() {
      if (this._destroyed || this._lost || !this._program || this._frame) return;
      this._frame = global.requestAnimationFrame(() => { this._frame = 0; if (!this._destroyed && !this._lost) this._render(); });
    }
    _render() {
      const gl = this.gl, canvas = this.canvas, rect = canvas.getBoundingClientRect();
      const ratio = clamp(this.options.pixelRatio || global.devicePixelRatio || 1, 1, 2);
      const width = Math.max(1, Math.round(rect.width * ratio)), height = Math.max(1, Math.round(rect.height * ratio));
      if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
      gl.viewport(0,0,width,height); gl.clearColor(0,0,0,0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this._program);
      gl.bindBuffer(gl.ARRAY_BUFFER, this._vertexBuffer); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this._indexBuffer);
      const [position, normal, photograph] = this._attributes;
      gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position,3,gl.FLOAT,false,28,0);
      gl.enableVertexAttribArray(normal); gl.vertexAttribPointer(normal,3,gl.FLOAT,false,28,12);
      gl.enableVertexAttribArray(photograph); gl.vertexAttribPointer(photograph,1,gl.FLOAT,false,28,24);
      const aspect = width / height, fov = 40 * RAD;
      const distance = Math.max((this._height * .5 + .20) / Math.tan(fov/2), 1.25 / (Math.tan(fov/2) * aspect)) * 1.15;
      const view = identity(); view[14] = -distance;
      const model = modelMatrix(this._yaw * RAD, this._pitch * RAD);
      gl.uniformMatrix4fv(this._locations.uModel,false,model);
      gl.uniformMatrix4fv(this._locations.uMVP,false,multiply(perspective(fov,aspect,.05,distance+20),multiply(view,model)));
      gl.uniform1f(this._locations.uHeight,this._height);
      gl.uniform3fv(this._locations.uCapColor,this._photographs[0].capColor);
      this.views.forEach((photo,index) => {
        const angle = photo.azimuth * RAD;
        gl.uniform3f(this._locations['uView'+index],Math.sin(angle),0,Math.cos(angle));
        gl.activeTexture(gl.TEXTURE0+index); gl.bindTexture(gl.TEXTURE_2D,this._textures[index]);
        gl.uniform1i(this._locations['uPhoto'+index],index);
      });
      gl.drawElements(gl.TRIANGLES,this._mesh.indices.length,gl.UNSIGNED_SHORT,0);
    }
  }

  global.DiamondProduct3D = DiamondProduct3D;
})(window);
