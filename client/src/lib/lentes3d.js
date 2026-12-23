// Monturas en 3D generadas por código (ilustrativas) y la escena del carrusel de la portada.
import * as T from "../vendor/three-lite.js";

const N = 160;
// Formas con punta o gota: puntos de control (+x es la sien), unidos con una curva cerrada.
const TRAZOS = {
  gato: [[-0.98, 0.34], [-0.66, 0.86], [0, 0.93], [0.62, 1.0], [1.12, 1.2], [1.11, 0.56], [0.9, -0.34], [0.34, -0.88], [-0.4, -0.87], [-0.88, -0.42]],
  aviador: [[-0.96, 0.42], [-0.6, 0.86], [0.2, 0.96], [0.88, 0.8], [1.06, 0.2], [0.86, -0.66], [0.3, -1.16], [-0.3, -1.1], [-0.72, -0.66], [-0.96, -0.06]],
};

// Reparte N puntos a la misma distancia sobre un contorno cerrado.
function repartir(denso) {
  const largo = [0];
  for (let k = 1; k <= denso.length; k++) largo.push(largo[k - 1] + denso[k % denso.length].distanceTo(denso[k - 1]));
  const total = largo[denso.length];
  const pts = [];
  for (let k = 0, j = 0; k < N; k++) {
    const d = (k / N) * total;
    while (largo[j + 1] < d) j++;
    const f = (d - largo[j]) / (largo[j + 1] - largo[j] || 1);
    pts.push(denso[j].clone().lerp(denso[(j + 1) % denso.length], f));
  }
  return pts;
}

// Contorno del aro. a, b = semiejes; lado = +1 derecha, -1 izquierda (espejo). menos = cuánto entra hacia el centro.
function contorno({ forma, a, b }, lado, menos = 0) {
  let denso;
  if (TRAZOS[forma]) {
    const curva = new T.CatmullRomCurve3(TRAZOS[forma].map(([x, y]) => new T.Vector3(x * a, y * b, 0)), true, "centripetal");
    denso = curva.getPoints(1200).slice(0, -1).map((p) => new T.Vector2(p.x, p.y));
  } else {
    const n = forma === "recta" ? 4.2 : 2.1;
    denso = Array.from({ length: 2400 }, (_, k) => {
      const t = (k / 2400) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      return new T.Vector2(a * Math.sign(c) * Math.abs(c) ** (2 / n), b * Math.sign(s) * Math.abs(s) ** (2 / n));
    });
  }
  const borde = repartir(denso);
  // Sentido antihorario en los dos lados, para que las normales miren hacia afuera.
  let area = 0;
  borde.forEach((p, k) => { const q = borde[(k + 1) % N]; area += p.x * q.y - q.x * p.y; });
  const signo = Math.sign(area);
  let pts = borde.map((p, k) => {
    const q = borde[(k + 1) % N], o = borde[(k + N - 1) % N];
    const tx = q.x - o.x, ty = q.y - o.y, l = Math.hypot(tx, ty) || 1;
    return new T.Vector2((p.x - (signo * ty * menos) / l) * lado, p.y + (signo * tx * menos) / l);
  });
  if (signo * lado < 0) pts = [pts[0], ...pts.slice(1).reverse()];
  return pts;
}

const curvar = (x) => -0.055 * x * x; // la cara frontal abraza el rostro

function malla(vertices, uv, indices) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// Aro: una sección redondeada que recorre el contorno, para que los reflejos salgan lisos.
function aroGeo(m, lado, dx, fondo) {
  const afuera = contorno(m, lado), adentro = contorno(m, lado, m.grosor);
  const S = 40, v = [], uv = [], idx = [];
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < S; j++) {
      const t = (j / S) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
      const u = 0.5 + 0.5 * Math.sign(c) * Math.abs(c) ** 0.7;
      const x = adentro[i].x + (afuera[i].x - adentro[i].x) * u + dx;
      const y = adentro[i].y + (afuera[i].y - adentro[i].y) * u;
      v.push(x, y, (fondo / 2) * Math.sign(s) * Math.abs(s) ** 0.7 + curvar(x));
      uv.push(x, y);
      const a = i * S + j, b = ((i + 1) % N) * S + j, c2 = ((i + 1) % N) * S + ((j + 1) % S), d = i * S + ((j + 1) % S);
      idx.push(a, b, d, b, c2, d);
    }
  }
  return malla(v, uv, idx);
}

function lunaGeo(m, lado, dx) {
  const borde = contorno(m, lado, m.grosor - 0.01);
  const R = 14, v = [], uv = [], idx = [];
  for (let r = 0; r <= R; r++) {
    for (let i = 0; i < N; i++) {
      const x = (borde[i].x * r) / R + dx, y = (borde[i].y * r) / R;
      v.push(x, y, curvar(x) + 0.03 * (1 - (r / R) ** 2));
      uv.push(x, y);
      if (r < R) {
        const a = r * N + i, b = r * N + ((i + 1) % N), c = a + N, d = b + N;
        idx.push(a, c, b, b, c, d);
      }
    }
  }
  return malla(v, uv, idx);
}

function carey() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#7a3d10";
  g.fillRect(0, 0, 512, 512);
  let semilla = 7;
  const azar = () => (semilla = (semilla * 16807) % 2147483647) / 2147483647;
  const tonos = ["#1d0b03", "#2b1205", "#c9822b", "#e6a94a", "#4a2008"];
  for (let i = 0; i < 420; i++) {
    const x = azar() * 512, y = azar() * 512, r = 8 + azar() * 34;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    const col = tonos[Math.floor(azar() * tonos.length)];
    gr.addColorStop(0, col);
    gr.addColorStop(1, col + "00");
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tx = new T.CanvasTexture(c);
  tx.colorSpace = T.SRGBColorSpace;
  tx.wrapS = tx.wrapT = T.RepeatWrapping;
  tx.repeat.set(0.55, 0.55);
  return tx;
}

function montura(m) {
  const grupo = new T.Group();
  const metal = m.material === "metal";
  const cuerpo = new T.MeshPhysicalMaterial(metal
    ? { color: m.color, metalness: 1, roughness: 0.18 }
    : { color: m.material === "carey" ? "#ffffff" : m.color, map: m.material === "carey" ? carey() : null, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08 });
  const cristal = new T.MeshPhysicalMaterial({ color: m.lente, transparent: true, opacity: m.opacidad, roughness: 0.02, clearcoat: 1, envMapIntensity: 2.4, side: T.DoubleSide, depthWrite: false });
  const dx = m.a + m.puente / 2;
  const fondo = metal ? 0.075 : 0.22;

  for (const lado of [1, -1]) {
    grupo.add(new T.Mesh(aroGeo(m, lado, dx * lado, fondo), cuerpo));
    grupo.add(new T.Mesh(lunaGeo(m, lado, dx * lado), cristal));

    // Patilla: sale de la esquina superior, va hacia atrás y baja tras la oreja.
    const ex = (dx + m.a * (m.forma === "gato" ? 1.08 : 0.97)) * lado;
    const ey = m.b * (m.forma === "gato" ? 0.92 : 0.55);
    const ez = curvar(ex);
    const curva = new T.CatmullRomCurve3([
      new T.Vector3(ex, ey, ez),
      new T.Vector3(ex + 0.16 * lado, ey + 0.01, ez - 0.22),
      new T.Vector3(ex + 0.2 * lado, ey, ez - 1.5),
      new T.Vector3(ex + 0.12 * lado, ey - 0.06, ez - 2.6),
      new T.Vector3(ex + 0.02 * lado, ey - 0.42, ez - 3.1),
      new T.Vector3(ex - 0.06 * lado, ey - 0.78, ez - 3.3),
    ]);
    const radio = metal ? 0.033 : 0.07;
    grupo.add(new T.Mesh(new T.TubeGeometry(curva, 120, radio, 16), cuerpo));
    const punta = new T.Mesh(new T.SphereGeometry(metal ? 0.075 : radio, 16, 16), cuerpo);
    punta.position.copy(curva.getPoint(1));
    if (metal) punta.scale.set(0.8, 1.6, 0.8);
    grupo.add(punta);

    if (metal) {
      const plaqueta = new T.Mesh(new T.SphereGeometry(0.09, 20, 20), new T.MeshPhysicalMaterial({ color: "#ffffff", transparent: true, opacity: 0.55, roughness: 0.1 }));
      plaqueta.scale.set(0.45, 1.5, 0.6);
      plaqueta.position.set((m.puente / 2 + 0.1) * lado, -0.18, -0.24);
      plaqueta.rotation.z = -0.3 * lado;
      grupo.add(plaqueta);
    }
  }

  const arco = (y, alto, radio) => {
    const x = m.puente / 2 + m.grosor * 0.4;
    const curva = new T.CatmullRomCurve3([new T.Vector3(-x, y, curvar(x)), new T.Vector3(0, y + alto, 0.08), new T.Vector3(x, y, curvar(x))]);
    grupo.add(new T.Mesh(new T.TubeGeometry(curva, 48, radio, 16), cuerpo));
  };
  arco(m.b * 0.34, 0.16, metal ? 0.032 : 0.075);
  if (m.forma === "aviador") arco(m.b * 0.86, 0.05, 0.028);
  return grupo;
}

const vaivenIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2); // movimiento en pantalla
const salida = (t) => t * t * t; // cae: arranca lento y acelera, como algo que se suelta
const llegada = (t) => 1 - (1 - t) ** 4; // entra rápido y se asienta
const mezclar = (a, b, t) => {
  const r = {};
  for (const k in a) r[k] = a[k] + (b[k] - a[k]) * t;
  return r;
};

// Escena del carrusel: las monturas hacen fila. La del centro es grande, la siguiente espera a la derecha
// y la otra más atrás. Al avanzar, la del centro cae detrás de la ola y la siguiente pasa al frente creciendo.
export function crearEscena(canvas, modelos, { quieto = false } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const escena = new T.Scene();
  const pmrem = new T.PMREMGenerator(renderer);
  const entorno = pmrem.fromScene(new T.RoomEnvironment(), 0.02);
  escena.environment = entorno.texture;
  const sol = new T.DirectionalLight("#ffffff", 1.5);
  sol.position.set(3, 5, 6);
  escena.add(sol);
  const camara = new T.PerspectiveCamera(30, 1, 0.1, 100);
  camara.position.set(0, 0, 14);

  const n = modelos.length;
  const piezas = modelos.map((m) => {
    const eje = new T.Group();
    const g = montura(m);
    g.position.z = 0.8; // gira alrededor de su centro, no del frente
    eje.add(g);
    escena.add(eje);
    return eje;
  });

  let W = 8, H = 6, horizontal = true;
  // Lugar de cada montura según su puesto en la fila (0 = al frente).
  function puesto(r) {
    const base = horizontal ? Math.min(W * 0.42, H * 0.98) / 5.4 : (W * 0.74) / 5.4;
    const cx = horizontal ? W * 0.13 : -W * 0.03;
    const cy = horizontal ? H * 0.02 : H * 0.19;
    const fila = horizontal
      ? [{ x: W * 0.38, y: H * 0.13, z: -2, s: base * 0.42, rx: 0.2, ry: -0.8, rz: 0.1 }, { x: W * 0.5, y: H * 0.22, z: -4, s: base * 0.25, rx: 0.25, ry: -0.95, rz: 0.18 }]
      : [{ x: W * 0.44, y: H * 0.37, z: -2, s: base * 0.42, rx: 0.2, ry: -0.8, rz: 0.1 }, { x: W * 0.62, y: H * 0.44, z: -4, s: base * 0.24, rx: 0.25, ry: -0.95, rz: 0.18 }];
    if (r === 0) return { x: cx, y: cy, z: 0, s: base, rx: 0.14, ry: -0.42, rz: 0 };
    return fila[r - 1] ?? { x: W * 0.72, y: H * 0.36, z: -6, s: base * 0.1, rx: 0.3, ry: -1, rz: 0.25 }; // fuera de cuadro, esperando
  }
  // Cae casi en vertical, girando, hasta perderse detrás de la ola.
  const caida = () => { const p = puesto(0); return { x: p.x + W * 0.05, y: p.y - H * 0.95, z: 1.2, s: p.s * 0.92, rx: 1.4, ry: -1.2, rz: -0.7 }; };

  let actual = 0, anim = null, giroX = 0, giroY = 0, arrastre = null, miraX = 0, miraY = 0, visible = true, cuadro = 0;
  const rel = (k, a) => (k - a + n) % n;

  function medir() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camara.updateProjectionMatrix();
    H = 2 * camara.position.z * Math.tan((camara.fov * Math.PI) / 360);
    W = H * camara.aspect;
    horizontal = w / h > 1.05;
  }

  function colocar(eje, p) {
    eje.position.set(p.x, p.y, p.z);
    eje.rotation.set(p.rx, p.ry, p.rz);
    eje.scale.setScalar(p.s);
  }

  function pintar(ms) {
    cuadro = requestAnimationFrame(pintar);
    if (!visible) return;
    const t = ms / 1000;
    let p = 1;
    if (anim) {
      p = Math.min(1, (ms - anim.desde) / (quieto ? 1 : 1250));
      if (p === 1) anim = null;
    }
    if (!arrastre) { giroY *= 0.94; giroX *= 0.94; }
    piezas.forEach((eje, k) => {
      const ahora = rel(k, actual);
      let pose;
      if (anim) {
        const antes = rel(k, anim.de);
        if (anim.dir > 0 && antes === 0) pose = mezclar(puesto(0), caida(), salida(p)); // la del frente cae
        else if (anim.dir < 0 && ahora === 0) pose = mezclar(caida(), puesto(0), llegada(p)); // vuelve desde abajo
        else if (anim.dir > 0 && ahora === 2) pose = mezclar(puesto(3), puesto(2), llegada(Math.max(0, p * 1.25 - 0.25))); // llega una nueva al fondo
        else if (anim.dir < 0 && antes === 2) pose = mezclar(puesto(2), puesto(3), vaivenIO(p));
        else pose = mezclar(puesto(antes), puesto(ahora), vaivenIO(Math.max(0, Math.min(1, p * 1.12 - 0.06))));
      } else pose = puesto(ahora);
      // Respiración: todas flotan un poco, desfasadas; la del frente además gira despacio y sigue al cursor.
      const fase = k * 1.7;
      if (!quieto) {
        pose.y += Math.sin(t * 1.2 + fase) * 0.06 * (pose.s / puesto(0).s + 0.4);
        pose.ry += Math.sin(t * 0.5 + fase) * 0.12;
      }
      if (ahora === 0 && !(anim && anim.dir > 0 && rel(k, anim.de) === 0)) {
        const peso = anim ? p : 1;
        pose.ry += (giroY + miraX * 0.35) * peso;
        pose.rx += (giroX + miraY * 0.15) * peso;
      }
      eje.visible = ahora < 3 || !!anim;
      colocar(eje, pose);
    });
    renderer.render(escena, camara);
  }

  const abajo = (e) => { arrastre = { x: e.clientX, y: e.clientY, gx: giroX, gy: giroY }; canvas.setPointerCapture(e.pointerId); };
  const mueve = (e) => {
    if (arrastre) {
      giroY = arrastre.gy + (e.clientX - arrastre.x) * 0.012;
      giroX = Math.max(-0.7, Math.min(0.7, arrastre.gx + (e.clientY - arrastre.y) * 0.006));
    } else if (e.pointerType === "mouse" && !quieto) {
      const r = canvas.getBoundingClientRect();
      miraX = (e.clientX - r.left) / r.width - 0.5;
      miraY = (e.clientY - r.top) / r.height - 0.5;
    }
  };
  const arriba = () => { arrastre = null; };
  const fuera = () => { miraX = miraY = 0; };
  canvas.addEventListener("pointerdown", abajo);
  canvas.addEventListener("pointermove", mueve);
  canvas.addEventListener("pointerup", arriba);
  canvas.addEventListener("pointercancel", arriba);
  canvas.addEventListener("pointerleave", fuera);
  const ro = new ResizeObserver(medir);
  ro.observe(canvas);
  const io = new IntersectionObserver(([x]) => { visible = x.isIntersecting; });
  io.observe(canvas);
  medir();
  cuadro = requestAnimationFrame(pintar);

  return {
    ir(k, dir) {
      if (k === actual) return;
      // Un salto de varios puestos se muestra como un solo paso, sin cruzar monturas por el medio.
      anim = { de: actual, dir, desde: performance.now() };
      actual = k;
      giroX = giroY = 0;
    },
    destruir() {
      cancelAnimationFrame(cuadro);
      ro.disconnect();
      io.disconnect();
      canvas.removeEventListener("pointerdown", abajo);
      canvas.removeEventListener("pointermove", mueve);
      canvas.removeEventListener("pointerup", arriba);
      canvas.removeEventListener("pointercancel", arriba);
      canvas.removeEventListener("pointerleave", fuera);
      escena.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); });
      entorno.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}
