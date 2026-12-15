import * as THREE from 'three';
import { ISLA, LIMITE_MAPA } from './constantes.js';
import { Constructor, dibujarCara } from './ciudad.js';
import { crearPersonaje } from './personaje.js';
import { crearEtiqueta, liberarAlSubir, cargarCabeza } from './texturas.js';
import { GEO_ARO, GEO_BOTON, GEO_HAZ, MAT_VERDE, MAT_ROJO, MAT_HAZ } from './tycoon.js';
import { ITEMS_ISLA, ingresoIsla } from '../data/isla.js';
import { aleatorio, formato, mat } from './util.js';
import { sfx } from './sfx.js';

// La isla volcánica ("Hawái"): en el mar, frente al barrio, bien lejos. Se llega en el helicóptero.
// Del lado que mira al barrio (el norte, −z) está el resort: el helipuerto, el bar de playa con su
// escenario de hula, el spa, las reposeras con sombrilla (te acostás, el mozo te trae un trago y te
// abanican) y el terreno de la cabaña, un mini tycoon con botones como el de la mansión
// (data/isla.js; lo comprado en estado.isla.compras). Atrás, el volcán con lava en el cráter.
// Todo se arma recién cuando te acercás (memoria del celu) y a escala de los personajes.
const C = { x: ISLA.x, z: ISLA.z };
const V = ISLA.volcan;
const suave = (t) => { const k = THREE.MathUtils.clamp(t, 0, 1); return k * k * (3 - 2 * k); };

// Radio de la costa según el ángulo (desde el centro): una forma irregular, no un círculo.
export const radioIsla = (a) => ISLA.r * (1 + 0.08 * Math.sin(3 * a + 2.6) + 0.05 * Math.sin(5 * a + 0.7) + 0.025 * Math.sin(11 * a));
// El resort (lx, lz respecto del centro): ahí el piso es casi plano.
const RESORT = { x0: -145, x1: 175, z0: -188, z1: -120 };

// Piso de la isla en (x, z): la playa baja hasta el agua, lomas con selva y el volcán con su cráter.
export function alturaIsla(x, z) {
  const lx = x - C.x;
  const lz = z - C.z;
  if (Math.abs(lx) > ISLA.r * 1.35 || Math.abs(lz) > ISLA.r * 1.35) return 0;
  const u = Math.hypot(lx, lz) / radioIsla(Math.atan2(lz, lx));
  if (u > 1.12) return 0;
  let h;
  if (u > 0.8) h = 2.2 - ((u - 0.8) / 0.3) * 3.2; // la playa, hasta el agua
  else {
    const lomas = 0.6 + 0.4 * Math.sin(lx * 0.031) * Math.cos(lz * 0.027);
    h = 2.2 + suave((0.8 - u) / 0.45) * 16 * lomas;
  }
  if (lx > RESORT.x0 && lx < RESORT.x1 && lz > RESORT.z0 && lz < RESORT.z1) h = Math.min(h, 2.4);
  const dv = Math.hypot(lx - V.dx, lz - V.dz);
  if (dv < V.r) {
    let hv = V.alto * (1 - dv / V.r) ** 1.5;
    const borde = V.alto * (1 - V.crater / V.r) ** 1.5;
    if (dv < V.crater) hv = borde - (1 - dv / V.crater) ** 0.7 * 20; // el cráter: un pozo
    h = Math.max(h, hv);
  }
  return Math.max(0, h);
}
const en = (lx, lz) => [C.x + lx, C.z + lz];
const piso = (lx, lz) => alturaIsla(C.x + lx, C.z + lz);

// ---------- Lugares del resort (lx, lz) ----------
const BAR = { x: -50, z: -158 }; // el centro del deck del bar (la barra mira al mar, −z)
const ESCENARIO = { x: -12, z: -162, r: 7 };
const SPA = { x: -112, z: -150 };
const HELI = { x: 55, z: -162 };
const REPOSERAS = [-80, -62, -44, -26, -8, 10].map((x) => ({ x, z: -196 }));
const KAI_ESPERA = { x: 22, z: -186 }; // donde espera Kai con la hoja de palmera
const P = { x: 132, z: -150 }; // el terreno de la cabaña
const DECK = { x0: -14, x1: 14, z0: -10, z1: 10, alto: 1.6 };
// Donde va el botón de cada compra (respecto del terreno) y si está arriba del deck.
const ESTACION = {
  is_deck: [0, -15], is_cabana: [-2, -4, true], is_hamaca: [23, -6], is_cama: [-6, -4, true], is_sillones: [6, -6, true],
  is_cocina: [2, -4, true], is_ducha: [-21, -2], is_fogon: [-8, -20], is_tablas: [16, -14], is_kayak: [10, -24],
  is_jacuzzi: [10, -1, true], is_antorchas: [-16, -14], is_bar: [-27, -12], is_bungalow: [40, -10],
};

// ---------- La gente ----------
const persona = (id, nombre, piel, pelo, remera, pantalon, extra = {}) => ({ id, nombre, sinFoto: true, sinCara: true, piel, pelo, remera, pantalon, peinado: 'liso', ...extra });
const KEONI = persona('isla_keoni', 'Keoni', '#8a5a3c', '#141010', '#1f8a70', '#e8e0cc', { peinado: 'rapado', gordura: 0.6 });
const LEILANI = persona('isla_leilani', 'Leilani', '#9c6644', '#1a1210', '#f2f2ee', '#f2f2ee', { peloLargo: true });
const MAKOA = persona('isla_makoa', 'Makoa', '#7a4a30', '#141010', '#f4f1ea', '#2b2f3a', { musculo: 0.4 });
const KAI = persona('isla_kai', 'Kai', '#a0704c', '#2a1a12', '#e86a3a', '#3a5a8a', { peinado: 'rulos' });
// Bailarinas de hula: piel morena, pollera corta de hojas de ti (como la tradicional), top y collar de flores.
const HULA = [
  persona('isla_malia', 'Malia', '#8f5c3d', '#120c0a', '#d6336c', '#8f5c3d', { peloLargo: true, pollera: true }),
  persona('isla_noelani', 'Noelani', '#a8714a', '#1c120c', '#f08c00', '#a8714a', { peloLargo: true, pollera: true, gordura: 0.7 }),
  persona('isla_kalani', 'Kalani', '#7d4f33', '#0f0b09', '#1c7ed6', '#7d4f33', { peloLargo: true, pollera: true }),
];
// Los que pasean por la playa: isleños y turistas de todo tipo.
const PASEANTES = [
  persona('isla_p1', 'Ikaika', '#8a5a3c', '#141010', '#2f9e44', '#e9ecef', { gordura: 0.9 }),
  persona('isla_p2', 'Hina', '#9c6644', '#1a1210', '#e64980', '#9c6644', { peloLargo: true, pollera: true }),
  persona('isla_p3', 'Turista', '#f1c9a5', '#a0522d', '#fab005', '#1864ab', { gordura: 0.5 }),
  persona('isla_p4', 'Pua', '#7d4f33', '#0f0b09', '#7048e8', '#7d4f33', { peloLargo: true, pollera: true, gordura: 0.4 }),
  persona('isla_p5', 'Turista', '#e0ac69', '#2b2b2b', '#15aabf', '#343a40', { peinado: 'rapado' }),
];
const TRAGOS = [
  { nombre: 'Piña colada', color: '#fff3bf' },
  { nombre: 'Mai Tai', color: '#ff922b' },
  { nombre: 'Agua de coco', color: '#e9fac8', coco: true },
];

// Textura de paja para los techos (una sola, chiquita, repetida).
let TEX_PAJA = null;
function texPaja() {
  if (TEX_PAJA) return TEX_PAJA;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#b8935a';
  g.fillRect(0, 0, 128, 128);
  const rnd = aleatorio(31);
  for (let i = 0; i < 420; i++) {
    const x = rnd() * 128;
    const y = rnd() * 128;
    g.strokeStyle = ['#8a6a3a', '#d2b27a', '#9c7a45', '#e0c48c', '#6e5230'][i % 5];
    g.lineWidth = 1 + rnd() * 1.6;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rnd() - 0.5) * 6, y + 14 + rnd() * 18); // las hebras caen hacia abajo
    g.stroke();
  }
  for (let y = 0; y < 128; y += 32) { g.fillStyle = 'rgba(60,40,20,0.35)'; g.fillRect(0, y, 128, 3); } // las hileras atadas
  TEX_PAJA = new THREE.CanvasTexture(c);
  TEX_PAJA.colorSpace = THREE.SRGBColorSpace;
  TEX_PAJA.wrapS = TEX_PAJA.wrapT = THREE.RepeatWrapping;
  TEX_PAJA.repeat.set(5, 3);
  return liberarAlSubir(TEX_PAJA);
}

// La pollera de paja y el collar de flores (personaje.js: detallar).
let MAT_POLLERA = null;
function detallarIsleno(p) {
  return ({ cuerpo, cabeza }) => {
    const flores = ['#ff6b6b', '#ffd43b', '#f783ac', '#ffffff'];
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.2, 0), mat(flores[k % 4]));
      f.position.set(Math.sin(a) * 0.72, cabeza.position.y - 1.05 + Math.cos(a) * 0.08, Math.cos(a) * 0.45 + 0.05);
      cuerpo.add(f);
    }
    if (!p.pollera) return;
    if (!MAT_POLLERA) {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 32;
      const g = c.getContext('2d');
      for (let x = 0; x < 64; x += 2) { g.fillStyle = ['#c9a45c', '#a88446', '#dcbc74', '#8f6e38'][(x / 2) % 4]; g.fillRect(x, 0, 2, 32); }
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      MAT_POLLERA = new THREE.MeshLambertMaterial({ map: liberarAlSubir(t), side: THREE.DoubleSide });
    }
    const pollera = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.5, 1.2, 14, 1, true), MAT_POLLERA); // corta: arriba de la rodilla
    pollera.position.y = -0.4;
    cuerpo.add(pollera);
  };
}

async function crearIsleno(p) {
  const cab = await cargarCabeza(p);
  if (!cab.dibujada) { dibujarCara(cab.frente, p.piel, p.pelo); cab.dibujada = true; }
  const m = crearPersonaje({ ...p, detallar: detallarIsleno(p) }, cab);
  if (p.nombre !== 'Turista') {
    const e = crearEtiqueta([{ texto: p.nombre, tam: 58, color: '#ffffff' }], 3.6);
    e.sprite.position.y = 6.5;
    m.grupo.add(e.sprite);
  }
  if (!m.cara) m.cara = cab.frente.toDataURL?.() || '';
  return m;
}

export class Isla {
  constructor({ escena, estado, ui, guardar, jugador, controles, colisiones, ingreso, pausar }) {
    Object.assign(this, { escena, estado, ui, guardar, jugador, controles, colisiones, ingreso, pausar });
    this.grupo = null;
    this.piezas = {};
    this.botones = [];
    this.fuegos = [];
    this.humo = [];
    this.reloj = 0;
    this.acostado = null; // índice de la reposera
    this.masaje = 0; // segundos de masaje que quedan
    this.trago = null; // { malla, t }: el vaso en la mano
    this.alLlegar = null; // main.js: la foto del mapa
  }

  get datos() { return (this.estado.isla ??= { visitada: false, compras: [] }); }
  tiene(id) { return !!this.estado.isla?.compras.includes(id); }
  get ingresoPorSegundo() { return this.estado.isla ? ingresoIsla(this.estado.isla.compras) : 0; }
  // Lo que cuesta un trago o un masaje: crece con lo que ganás (como El Humano).
  precio(veces) { return Math.max(5e6, Math.round(this.ingreso() * veces)); }
  enIsla(p) {
    const lx = p.x - C.x;
    const lz = p.z - C.z;
    return Math.hypot(lx, lz) < radioIsla(Math.atan2(lz, lx)) * 1.02;
  }

  // ---------- Armar ----------
  armar() {
    this.grupo = new THREE.Group();
    this.escena.add(this.grupo);
    this.mats = {
      liso: new THREE.MeshLambertMaterial({ vertexColors: true }),
      doble: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }),
      luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
      lava: new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), // brilla aunque haya niebla
      paja: new THREE.MeshLambertMaterial({ vertexColors: true, map: texPaja(), side: THREE.DoubleSide }),
      tul: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }),
      agua: new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.75 }),
    };
    this.terreno();
    this.lagoon();
    const c = new Constructor();
    this.vegetacion(c);
    this.volcan(c);
    this.helipuerto(c);
    this.bar(c);
    this.spa(c);
    this.reposeras(c);
    this.grupo.add(c.armar(this.mats));
    this.ptoY = piso(P.x, P.z);
    for (const id of this.datos.compras) this.construir(id);
    this.refrescar();
    this.gente();
  }

  solido(x0, y0, z0, x1, y1, z1) {
    const b = new THREE.Box3(new THREE.Vector3(C.x + x0, y0, C.z + z0), new THREE.Vector3(C.x + x1, y1, C.z + z1));
    this.colisiones.push(b);
    return b;
  }

  // El suelo: una malla en anillos (del centro a pasando la orilla), con colores según la altura y la
  // pendiente: arena, pasto, selva, roca volcánica y la ceniza negra de arriba.
  terreno() {
    const ANILLOS = 46;
    const SEG = 120;
    const pos = [];
    const col = [];
    const idx = [];
    const c = new THREE.Color();
    const arena = new THREE.Color('#ead7a4');
    const mojada = new THREE.Color('#c7ad78');
    const pasto = new THREE.Color('#5aa83c');
    const selva = new THREE.Color('#2f7a2c');
    const roca = new THREE.Color('#5b4a42');
    const ceniza = new THREE.Color('#2a2422');
    for (let i = 0; i <= ANILLOS; i++) {
      const u = (i / ANILLOS) * 1.12;
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * Math.PI * 2;
        const r = radioIsla(a) * u;
        const lx = Math.cos(a) * r;
        const lz = Math.sin(a) * r;
        const h = piso(lx, lz);
        pos.push(C.x + lx, h + 0.05, C.z + lz);
        const dv = Math.hypot(lx - V.dx, lz - V.dz);
        const ruido = Math.sin(lx * 0.21) * Math.cos(lz * 0.17) * 0.5 + 0.5;
        if (u > 0.93) c.copy(mojada);
        else if (u > 0.8) c.copy(arena);
        else if (dv < V.r * 0.55) c.copy(roca).lerp(ceniza, suave((V.r * 0.55 - dv) / (V.r * 0.35)));
        else if (dv < V.r * 0.75) c.copy(selva).lerp(roca, suave((V.r * 0.75 - dv) / (V.r * 0.2)));
        else c.copy(pasto).lerp(selva, suave((0.78 - u) / 0.25) * (0.6 + 0.4 * ruido));
        if (u > 0.76 && u <= 0.8) c.lerp(arena, 0.5);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < ANILLOS; i++) {
      for (let j = 0; j < SEG; j++) {
        const a = i * SEG + j;
        const b = i * SEG + ((j + 1) % SEG);
        idx.push(a, b, a + SEG, b, b + SEG, a + SEG);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    for (const at of [...Object.values(geo.attributes), geo.index]) at.onUpload(function () { this.array = null; });
    this.grupo.add(new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true })));
  }

  // El agua turquesa de la laguna alrededor y la espuma de la orilla.
  lagoon() {
    const anillo = (u0, u1, c0, c1, y, op) => {
      const SEG = 120;
      const pos = [];
      const col = [];
      const idx = [];
      const a0 = new THREE.Color(c0);
      const a1 = new THREE.Color(c1);
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * Math.PI * 2;
        const r = radioIsla(a);
        pos.push(C.x + Math.cos(a) * r * u0, y, C.z + Math.sin(a) * r * u0, C.x + Math.cos(a) * r * u1, y, C.z + Math.sin(a) * r * u1);
        col.push(a0.r, a0.g, a0.b, a1.r, a1.g, a1.b);
        const k = j * 2;
        const n = ((j + 1) % SEG) * 2;
        idx.push(k, n, k + 1, k + 1, n, n + 1);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: op, depthWrite: false, side: THREE.DoubleSide }));
      m.renderOrder = 3;
      this.grupo.add(m);
      return m;
    };
    anillo(0.95, 1.5, '#3ee0d0', '#1aa0c8', 0.36, 0.55);
    this.espuma = anillo(0.965, 0.99, '#ffffff', '#ffffff', 0.4, 0.6);
  }

  // Palmeras, arbustos con flores y piedras de lava, por toda la isla menos el resort y el volcán.
  vegetacion(c) {
    const rnd = aleatorio(77);
    const libre = (lx, lz) => {
      if (lx > RESORT.x0 - 6 && lx < RESORT.x1 + 6 && lz > RESORT.z0 - 30 && lz < RESORT.z1 + 4) return false;
      return Math.hypot(lx - V.dx, lz - V.dz) > V.r * 0.62;
    };
    let n = 0;
    for (let k = 0; k < 600 && n < 95; k++) {
      const a = rnd() * Math.PI * 2;
      const u = 0.35 + rnd() * 0.55;
      const lx = Math.cos(a) * radioIsla(a) * u;
      const lz = Math.sin(a) * radioIsla(a) * u;
      if (!libre(lx, lz)) continue;
      palmera(c, lx, piso(lx, lz), lz, 11 + rnd() * 7, rnd);
      n++;
    }
    // Las del resort, a mano (entre las cosas).
    for (const [lx, lz] of [[-140, -178], [-90, -175], [-68, -182], [-30, -178], [8, -180], [30, -172], [80, -178], [96, -140], [-150, -130], [165, -128], [170, -175], [-130, -196]]) palmera(c, lx, piso(lx, lz), lz, 13 + rnd() * 5, rnd);
    for (let k = 0; k < 500 && n < 230; k++) {
      const a = rnd() * Math.PI * 2;
      const u = 0.3 + rnd() * 0.5;
      const lx = Math.cos(a) * radioIsla(a) * u;
      const lz = Math.sin(a) * radioIsla(a) * u;
      if (!libre(lx, lz)) continue;
      const y = piso(lx, lz);
      const s = 1.2 + rnd() * 1.6;
      c.forma('liso', new THREE.IcosahedronGeometry(s, 0).scale(1.3, 0.8, 1.2).translate(C.x + lx, y + s * 0.5, C.z + lz), rnd() < 0.5 ? '#2d7a34' : '#3f9140');
      for (let f = 0; f < 3; f++) c.forma('liso', new THREE.IcosahedronGeometry(0.32, 0).translate(C.x + lx + (rnd() - 0.5) * s * 2, y + s * 0.9, C.z + lz + (rnd() - 0.5) * s * 2), ['#ff4d6d', '#ffd43b', '#f06595', '#ff922b'][f % 4]);
      n++;
    }
    // Piedras negras de lava (en la playa y al pie del volcán).
    for (let k = 0; k < 70; k++) {
      const a = rnd() * Math.PI * 2;
      const u = rnd() < 0.5 ? 0.86 + rnd() * 0.12 : 0.2 + rnd() * 0.3;
      const lx = Math.cos(a) * radioIsla(a) * u;
      const lz = Math.sin(a) * radioIsla(a) * u;
      if (lx > RESORT.x0 - 6 && lx < RESORT.x1 + 6 && lz > RESORT.z0 - 50 && lz < RESORT.z1 + 4) continue;
      const s = 0.8 + rnd() * 2.5;
      c.forma('liso', new THREE.DodecahedronGeometry(s, 0).scale(1, 0.6, 1.2).rotateY(rnd() * 3).translate(C.x + lx, piso(lx, lz) + s * 0.25, C.z + lz), rnd() < 0.5 ? '#2f2826' : '#463a35');
    }
  }

  // Lava en el cráter (brilla y late), dos ríos de lava bajando y el humo que sale.
  volcan(c) {
    const [vx, vz] = en(V.dx, V.dz);
    const fondo = piso(V.dx, V.dz);
    this.lava = new THREE.Mesh(new THREE.CircleGeometry(V.crater * 0.62, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ff5a1a', fog: false }));
    this.lava.position.set(vx, fondo + 2.2, vz);
    this.grupo.add(this.lava);
    // Los ríos: tiras que siguen la ladera desde el borde del cráter.
    for (const ang of [-1.25, -2.3, 0.6]) {
      let ant = null;
      for (let d = V.crater + 1; d < V.r * 0.9; d += 4) {
        const w = 1.6 + (d / V.r) * 2.5;
        const ox = Math.cos(ang) * d + Math.sin(d * 0.08) * 4;
        const oz = Math.sin(ang) * d;
        const px = -Math.sin(ang) * w;
        const pz = Math.cos(ang) * w;
        const y1 = piso(V.dx + ox + px, V.dz + oz + pz) + 0.25;
        const y2 = piso(V.dx + ox - px, V.dz + oz - pz) + 0.25;
        const par = [[vx + ox + px, y1, vz + oz + pz], [vx + ox - px, y2, vz + oz - pz]];
        const color = d < V.r * 0.5 ? '#ff6a1e' : '#c4321a';
        if (ant) c.cara('lava', [ant[1], ant[0], par[0], par[1]], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], color);
        ant = par;
      }
    }
    this.humo = Array.from({ length: 10 }, (_, i) => {
      const n = new THREE.Mesh(new THREE.IcosahedronGeometry(4, 0), new THREE.MeshBasicMaterial({ color: '#8a8582', transparent: true, opacity: 0.4, depthWrite: false }));
      n.userData.t = i / 10;
      this.grupo.add(n);
      return n;
    });
    this.humoBase = [vx, fondo + 8, vz];
  }

  // El helipuerto: un círculo de cemento con la H, la manga de viento.
  helipuerto(c) {
    const [x, z] = en(HELI.x, HELI.z);
    const y = piso(HELI.x, HELI.z);
    c.cil(11, 11.4, 0.4, '#9aa0a6', x, y, z, 28);
    c.cil(10, 10, 0.06, '#f2c94c', x, y + 0.4, z, 28);
    c.cil(9.2, 9.2, 0.08, '#9aa0a6', x, y + 0.41, z, 28);
    c.caja(x - 3.2, y + 0.4, z - 4, x - 2, y + 0.52, z + 4, '#ffffff');
    c.caja(x + 2, y + 0.4, z - 4, x + 3.2, y + 0.52, z + 4, '#ffffff');
    c.caja(x - 2, y + 0.4, z - 0.6, x + 2, y + 0.52, z + 0.6, '#ffffff');
    c.cil(0.15, 0.15, 7, '#d9d9d9', x + 13, y, z - 6, 6);
    c.forma('liso', new THREE.CylinderGeometry(0.5, 0.25, 2.6, 8).rotateZ(Math.PI / 2).translate(x + 14.4, y + 6.6, z - 6), '#ff6b1a');
    this.solidoSuelo = y;
  }

  // El bar de playa "Aloha": un deck sobre pilotes, la barra con frente de bambú, banquetas, la
  // estantería de botellas, techo de paja en dos capas, tikis tallados y el escenario de hula.
  bar(c) {
    const [x, z] = en(BAR.x, BAR.z);
    const y = piso(BAR.x, BAR.z);
    const yd = y + 1;
    const [w, d] = [12, 8];
    c.caja(x - w, y - 1, z - d, x + w, yd, z + d, '#9a6b43');
    for (let k = -w + 1; k < w; k += 1.5) c.caja(x + k, yd, z - d, x + k + 1.3, yd + 0.05, z + d, k % 3 ? '#a87648' : '#94643c');
    this.solido(BAR.x - w, y - 1, BAR.z - d, BAR.x + w, yd, BAR.z + d);
    // La barra (en U, mirando al mar).
    const bz = z - 2;
    const tramoBarra = (x0, z0, x1, z1) => {
      c.caja(x0, yd, z0, x1, yd + 3, z1, '#6b4a2e');
      c.caja(x0 - 0.3, yd + 3, z0 - 0.3, x1 + 0.3, yd + 3.3, z1 + 0.3, '#3d2a1a');
    };
    tramoBarra(x - 8, bz - 1, x + 8, bz);
    tramoBarra(x - 8, bz, x - 7, bz + 5);
    tramoBarra(x + 7, bz, x + 8, bz + 5);
    for (let k = -7.8; k < 8; k += 0.55) c.cil(0.22, 0.22, 3, k % 1.1 < 0.5 ? '#c9b26a' : '#b39a52', x + k, yd, bz - 1.2, 6);
    this.solido(BAR.x - 8.3, yd, BAR.z - 3.3, BAR.x + 8.3, yd + 3.3, BAR.z - 1.7);
    // Banquetas.
    this.banquetas = [-6, -2, 2, 6].map((k) => {
      c.cil(0.12, 0.18, 2.2, '#3d2a1a', x + k, yd, bz - 3);
      c.cil(0.9, 0.9, 0.35, '#c0392b', x + k, yd + 2.2, bz - 3, 12);
      return { x: BAR.x + k, z: BAR.z - 5 };
    });
    // Atrás: la estantería con botellas de colores y la heladera.
    c.caja(x - 7, yd, z + 5, x + 7, yd + 6, z + 6, '#5a3d24');
    for (const yy of [2, 3.8]) {
      c.caja(x - 6.8, yd + yy, z + 4.2, x + 6.8, yd + yy + 0.15, z + 5, '#7a5634');
      for (let k = -6.2; k < 6.5; k += 0.9) c.cil(0.22, 0.25, 1.1, ['#2ecc71', '#e67e22', '#f1c40f', '#c0392b', '#8e44ad', '#ecf0f1'][Math.round(k * 3 + 30) % 6], x + k, yd + yy + 0.15, z + 4.6, 8, 'luz');
    }
    // Los postes (troncos) y el techo de paja en dos capas.
    for (const [px, pz] of [[-11, -7], [11, -7], [-11, 7], [11, 7]]) {
      c.cil(0.5, 0.6, 9, '#7a5634', x + px, yd, z + pz, 8);
      this.solido(BAR.x + px - 0.6, yd, BAR.z + pz - 0.6, BAR.x + px + 0.6, yd + 9, BAR.z + pz + 0.6);
    }
    techoPaja(c, x, yd + 9, z, 27, 19, 5.5);
    // Tikis tallados a los costados de la entrada (del lado del mar).
    for (const s of [-1, 1]) tiki(c, x + s * 13.5, y, z - d - 1.5);
    const e = crearEtiqueta([{ texto: 'ALOHA BAR', tam: 70, color: '#ffd43b' }, { texto: 'tragos · hula · sunset', tam: 34, color: '#ffffff' }], 9);
    e.sprite.position.set(x, yd + 15, z);
    this.grupo.add(e.sprite);
    // El escenario de hula: redondo, de madera, con antorchas alrededor.
    const [ex, ez] = en(ESCENARIO.x, ESCENARIO.z);
    const ey = piso(ESCENARIO.x, ESCENARIO.z);
    c.cil(ESCENARIO.r, ESCENARIO.r + 0.4, 1.2, '#8c5e38', ex, ey, ez, 24);
    c.cil(ESCENARIO.r - 0.6, ESCENARIO.r - 0.6, 0.05, '#a3703f', ex, ey + 1.2, ez, 24);
    this.escY = ey + 1.25;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      this.antorcha(c, ex + Math.cos(a) * (ESCENARIO.r + 1.6), ey, ez + Math.sin(a) * (ESCENARIO.r + 1.6));
    }
  }

  // Antorcha tiki: caña de bambú con el cuenco y la llama (que titila).
  antorcha(c, x, y, z) {
    c.cil(0.16, 0.2, 6.5, '#b39a52', x, y, z, 6);
    c.cil(0.45, 0.3, 0.7, '#5a3d24', x, y + 6.5, z, 8);
    const llama = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.4, 6), new THREE.MeshBasicMaterial({ color: '#ffb02e' }));
    llama.position.set(x, y + 7.9, z);
    this.grupo.add(llama);
    this.fuegos.push(llama);
  }

  // El spa: choza abierta con dos camillas, cortinas de tela, plantas y piedras calientes.
  spa(c) {
    const [x, z] = en(SPA.x, SPA.z);
    const y = piso(SPA.x, SPA.z);
    const yd = y + 0.8;
    c.caja(x - 11, y - 1, z - 8, x + 11, yd, z + 8, '#c9b48a');
    for (let k = -10.5; k < 11; k += 1.5) c.caja(x + k, yd, z - 8, x + k + 1.3, yd + 0.05, z + 8, '#d8c49a');
    this.solido(SPA.x - 11, y - 1, SPA.z - 8, SPA.x + 11, yd, SPA.z + 8);
    for (const [px, pz] of [[-10, -7], [10, -7], [-10, 7], [10, 7]]) {
      c.cil(0.45, 0.5, 8.5, '#7a5634', x + px, yd, z + pz, 8);
      this.solido(SPA.x + px - 0.5, yd, SPA.z + pz - 0.5, SPA.x + px + 0.5, yd + 8.5, SPA.z + pz + 0.5);
    }
    techoPaja(c, x, yd + 8.5, z, 25, 19, 5);
    // Cortinas a los costados y atrás.
    for (const s of [-1, 1]) c.caja(x + s * 10 - 0.05, yd + 0.5, z - 6, x + s * 10 + 0.05, yd + 8, z + 6, '#fff8f0', { lados: 'tul' });
    c.caja(x - 9, yd + 0.5, z + 6.95, x + 9, yd + 8, z + 7.05, '#fff8f0', { lados: 'tul' });
    // Camillas.
    this.camillas = [-4.5, 4.5].map((k) => {
      for (const sx of [-0.9, 0.9]) for (const sz of [-3, 3]) c.cil(0.15, 0.15, 2.4, '#5a3d24', x + k + sx, yd, z + sz, 6);
      c.caja(x + k - 1.4, yd + 2.4, z - 3.6, x + k + 1.4, yd + 2.9, z + 3.6, '#f2ede4');
      c.caja(x + k - 1.45, yd + 2.9, z - 1, x + k + 1.45, yd + 2.95, z + 1, '#4dabf7'); // la toalla
      c.cil(0.5, 0.5, 0.06, '#f8f9fa', x + k, yd + 2.9, z + 3.1, 10); // el apoyacabeza (con agujero)
      const caja = this.solido(SPA.x + k - 1.4, yd, SPA.z - 3.6, SPA.x + k + 1.4, yd + 2.9, SPA.z + 3.6);
      return { x: SPA.x + k, z: SPA.z, y: yd, caja };
    });
    // Mesita con piedras volcánicas calientes, velas y un bowl de flores.
    c.caja(x - 1.2, yd, z + 4.5, x + 1.2, yd + 2, z + 6, '#7a5634');
    for (let k = 0; k < 4; k++) c.forma('liso', new THREE.SphereGeometry(0.28, 8, 6).scale(1, 0.6, 1).translate(x - 0.7 + k * 0.45, yd + 2.1, z + 5.2), '#2b2b2b');
    for (const s of [-1, 1]) c.cil(0.15, 0.15, 0.5, '#fff3bf', x + s * 0.9, yd + 2, z + 4.9, 8, 'luz');
    for (const s of [-1, 1]) {
      c.cil(0.9, 0.7, 1.4, '#c56a3a', x + s * 8.5, yd, z - 6, 10);
      c.forma('liso', new THREE.IcosahedronGeometry(1.4, 0).translate(x + s * 8.5, yd + 2.4, z - 6), '#2f9e44');
    }
    const e = crearEtiqueta([{ texto: 'SPA LAVA STONE', tam: 58, color: '#ffffff' }, { texto: 'masajes', tam: 38, color: '#ffd8a8' }], 8);
    e.sprite.position.set(x, yd + 14, z);
    this.grupo.add(e.sprite);
  }

  // Las reposeras de madera con almohadón, cada una con su sombrilla y su mesita.
  reposeras(c) {
    const colores = ['#e03131', '#1971c2', '#f08c00', '#2f9e44', '#ae3ec9', '#0c8599'];
    REPOSERAS.forEach((r, i) => {
      const [x, z] = en(r.x, r.z);
      const y = piso(r.x, r.z);
      r.y = y;
      // Patas y bastidor.
      for (const sx of [-1.1, 1.1]) {
        c.caja(x + sx - 0.12, y, z - 3.2, x + sx + 0.12, y + 1.1, z - 2.9, '#e9dcc0');
        c.caja(x + sx - 0.12, y, z + 2.9, x + sx + 0.12, y + 1.1, z + 3.2, '#e9dcc0');
        c.caja(x + sx - 0.12, y + 1.1, z - 3.4, x + sx + 0.12, y + 1.35, z + 1.2, '#e9dcc0');
      }
      // Tablillas del asiento y el respaldo inclinado.
      for (let k = -3.2; k < 1.2; k += 0.55) c.caja(x - 1.2, y + 1.35, z + k, x + 1.2, y + 1.5, z + k + 0.42, '#f3e9d2');
      const resp = new THREE.BoxGeometry(2.4, 0.18, 3.4).rotateX(-0.95).translate(x, y + 2.7, z + 2.35);
      c.forma('liso', resp, '#f3e9d2');
      c.forma('liso', new THREE.BoxGeometry(2.2, 0.3, 3.2).rotateX(-0.95).translate(x, y + 2.85, z + 2.2), colores[i]);
      c.caja(x - 1.1, y + 1.5, z - 3.2, x + 1.1, y + 1.8, z + 1.1, colores[i]);
      r.caja = this.solido(r.x - 1.3, y, r.z - 3.4, r.x + 1.3, y + 1.5, r.z + 3.2);
      // La sombrilla (de gajos, con el palo inclinado un poco).
      const sx = x + 2.4;
      c.cil(0.12, 0.12, 8.5, '#f8f9fa', sx, y, z + 1.5, 6);
      c.forma('doble', new THREE.ConeGeometry(4.6, 1.8, 8, 1, true).translate(sx, y + 9, z + 1.5), colores[i]);
      c.forma('doble', new THREE.ConeGeometry(4.65, 1.82, 8, 1, true, Math.PI / 8, Math.PI / 4).translate(sx, y + 9.01, z + 1.5), '#ffffff');
      c.forma('doble', new THREE.ConeGeometry(4.65, 1.82, 8, 1, true, Math.PI / 8 + Math.PI, Math.PI / 4).translate(sx, y + 9.01, z + 1.5), '#ffffff');
      // Mesita al lado.
      c.cil(0.8, 0.8, 0.12, '#e9dcc0', x - 2.4, y + 1.6, z - 0.5, 12);
      c.cil(0.12, 0.12, 1.6, '#e9dcc0', x - 2.4, y, z - 0.5, 6);
    });
  }

  // ---------- La cabaña (mini tycoon) ----------
  construir(id) {
    if (this.piezas[id] || !ITEMS_ISLA.some((i) => i.id === id)) return;
    const c = new Constructor();
    const Y = this.ptoY;
    const YD = Y + DECK.alto;
    const at = (lx, lz) => en(P.x + lx, P.z + lz);
    const caja = (x0, y0, z0, x1, y1, z1, color, o) => { const [a, b] = at(x0, z0); c.caja(a, y0, b, a + (x1 - x0), y1, b + (z1 - z0), color, o); };
    const solido = (x0, y0, z0, x1, y1, z1) => this.solido(P.x + x0, y0, P.z + z0, P.x + x1, y1, P.z + z1);
    const cil = (r0, r1, h, color, lx, y, lz, seg = 10, nombre) => { const [a, b] = at(lx, lz); c.cil(r0, r1, h, color, a, y, b, seg, nombre); };
    const forma = (geo, color, lx, y, lz, nombre = 'liso') => { const [a, b] = at(lx, lz); c.forma(nombre, geo.translate(a, y, b), color); };
    if (id === 'is_deck') {
      for (let x = DECK.x0; x <= DECK.x1; x += 7) for (const z of [DECK.z0, 0, DECK.z1]) cil(0.35, 0.4, DECK.alto + 0.2, '#6b4a2e', x, Y - 0.2, z, 8);
      caja(DECK.x0, YD - 0.35, DECK.z0, DECK.x1, YD - 0.1, DECK.z1, '#7a5634');
      for (let x = DECK.x0; x < DECK.x1; x += 1.4) caja(x, YD - 0.1, DECK.z0, x + 1.25, YD, DECK.z1, Math.round(x) % 3 ? '#b07d4f' : '#a37045');
      for (let k = 0; k < 3; k++) caja(-3, Y + (k * DECK.alto) / 3, DECK.z0 - 3 + k, 3, Y + ((k + 1) * DECK.alto) / 3, DECK.z0 - 2 + k, '#9a6b43');
      // Baranda de soga en los costados.
      for (const x of [DECK.x0, DECK.x1]) for (let z = DECK.z0; z <= DECK.z1; z += 5) cil(0.15, 0.15, 3, '#6b4a2e', x, YD, z, 6);
      solido(DECK.x0, Y - 1, DECK.z0, DECK.x1, YD, DECK.z1);
      for (let k = 0; k < 3; k++) solido(-3, Y - 1, DECK.z0 - 3 + k, 3, Y + ((k + 1) * DECK.alto) / 3, DECK.z0 - 2 + k);
    }
    if (id === 'is_cabana') {
      // Paredes de tablas verticales (dos tonos), con la puerta adelante y ventanas con postigos.
      const [x0, x1, z0, z1] = [-11, 7, -2, 9];
      const H = 8;
      const tabla = (a0, a1, fijo, eje, hueco) => {
        for (let a = a0; a < a1; a += 0.9) {
          const enHueco = hueco && hueco.some(([h0, h1, y0, y1]) => a + 0.9 > h0 && a < h1 && [y0, y1]);
          const col = Math.round(a / 0.9) % 2 ? '#8b5e3c' : '#7a5032';
          const tramos = enHueco ? hueco.filter(([h0, h1]) => a + 0.9 > h0 && a < h1).flatMap(([, , y0, y1]) => [[0, y0], [y1, H]]) : [[0, H]];
          for (const [ya, yb] of tramos) {
            if (yb - ya < 0.05) continue;
            if (eje === 'x') caja(a, YD + ya, fijo - 0.2, a + 0.9, YD + yb, fijo + 0.2, col);
            else caja(fijo - 0.2, YD + ya, a, fijo + 0.2, YD + yb, a + 0.9, col);
          }
        }
      };
      tabla(x0, x1, z0, 'x', [[-5, -2, 0, 6.2], [1, 4, 2.6, 5.6], [-10, -7, 2.6, 5.6]]);
      tabla(x0, x1, z1, 'x', [[-4, 0, 2.6, 5.6]]);
      tabla(z0, z1, x0, 'z', [[2, 5, 2.6, 5.6]]);
      tabla(z0, z1, x1, 'z', [[2, 5, 2.6, 5.6]]);
      // Postigos abiertos al costado de las ventanas del frente.
      for (const [a, b] of [[1, 4], [-10, -7]]) {
        caja(a - 1.5, YD + 2.6, z0 - 0.5, a - 0.1, YD + 5.6, z0 - 0.35, '#2f9e44');
        caja(b + 0.1, YD + 2.6, z0 - 0.5, b + 1.5, YD + 5.6, z0 - 0.35, '#2f9e44');
      }
      caja(-5.2, YD + 6.2, z0 - 0.3, -1.8, YD + 6.6, z0 + 0.3, '#5a3d24'); // dintel
      techoPaja(c, ...at(-2, 3.5).slice(0, 1), YD + H, at(-2, 3.5)[1], 23, 16, 6);
      // Paredes sólidas (con el hueco de la puerta).
      solido(x0, YD, z0 - 0.2, -5, YD + H, z0 + 0.2);
      solido(-2, YD, z0 - 0.2, x1, YD + H, z0 + 0.2);
      solido(x0, YD, z1 - 0.2, x1, YD + H, z1 + 0.2);
      solido(x0 - 0.2, YD, z0, x0 + 0.2, YD + H, z1);
      solido(x1 - 0.2, YD, z0, x1 + 0.2, YD + H, z1);
      // Cartelito tallado.
      const e = crearEtiqueta([{ texto: 'MI CABAÑA', tam: 60, color: '#ffe8cc' }], 5);
      const [ax, az] = at(-3.5, -2.6);
      e.sprite.position.set(ax, YD + 7.4, az);
      this.grupo.add(e.sprite);
    }
    if (id === 'is_cama') {
      caja(-10, YD, 4, -5, YD + 1.2, 8.6, '#6b4a2e');
      caja(-9.8, YD + 1.2, 4.2, -5.2, YD + 1.9, 8.4, '#f8f9fa');
      caja(-9.8, YD + 1.9, 4.2, -5.2, YD + 2, 6.5, '#74c0fc'); // la manta
      for (const s of [-8.8, -6.2]) forma(new THREE.CapsuleGeometry(0.4, 1, 4, 8).rotateZ(Math.PI / 2), '#ffffff', s, YD + 2.2, 7.8);
      caja(-10.2, YD, 8.5, -4.8, YD + 3.2, 8.8, '#5a3d24'); // respaldo
      forma(new THREE.ConeGeometry(4.2, 6.4, 12, 1, true), '#ffffff', -7.5, YD + 4.4, 6.3, 'tul'); // mosquitero
      solido(-10, YD, 4, -5, YD + 1.9, 8.6);
    }
    if (id === 'is_cocina') {
      caja(0.5, YD, 7.2, 6.5, YD + 2.8, 8.6, '#d9c7a7');
      caja(0.4, YD + 2.8, 7.1, 6.6, YD + 3, 8.7, '#5a3d24');
      cil(0.5, 0.4, 0.3, '#ced4da', 2, YD + 2.75, 7.9, 12); // la pileta
      for (const k of [4.2, 5.4]) cil(0.35, 0.35, 0.08, '#343a40', k, YD + 3, 7.9, 10);
      caja(5, YD, 2, 6.6, YD + 5.2, 3.8, '#f1f3f5'); // heladera
      caja(4.9, YD + 2.6, 2.3, 5, YD + 4.4, 2.5, '#adb5bd');
      for (let k = 0; k < 3; k++) cil(0.25, 0.2, 0.6, ['#f08c00', '#40c057', '#fa5252'][k], 1.2 + k * 0.7, YD + 3, 8.3, 8);
      solido(0.5, YD, 7.2, 6.5, YD + 3, 8.6);
      solido(5, YD, 2, 6.6, YD + 5.2, 3.8);
    }
    if (id === 'is_sillones') {
      for (const s of [-1, 1]) sillonMimbre(c, ...at(6 + s * 3.4, -6.5).slice(0, 1), YD, at(0, -6.5)[1], s);
      cil(1.3, 1.3, 0.15, '#c9a66b', 6, YD + 1.6, -6.2, 16);
      cil(0.2, 0.3, 1.6, '#8b5e3c', 6, YD, -6.2, 8);
      forma(new THREE.SphereGeometry(0.55, 10, 8), '#6b4423', 5.6, YD + 2.2, -6.1); // un coco
      solido(1.5, YD, -8.5, 10.5, YD + 1.4, -4.5);
    }
    if (id === 'is_hamaca') {
      for (const x of [18, 29]) { palmera(c, P.x + x, Y, P.z - 6, 12, aleatorio(x)); solido(x - 0.6, Y, -6.6, x + 0.6, Y + 10, -5.4); }
      // La tela: una curva colgada (rayas de colores).
      const N = 16;
      const cols = ['#e03131', '#f8f9fa', '#1971c2', '#fcc419'];
      for (let i = 0; i < N; i++) {
        const t0 = i / N;
        const t1 = (i + 1) / N;
        const xa = 18.6 + t0 * 9.8;
        const xb = 18.6 + t1 * 9.8;
        const ya = Y + 5.2 - Math.sin(t0 * Math.PI) * 2.6;
        const yb = Y + 5.2 - Math.sin(t1 * Math.PI) * 2.6;
        const [ax, az] = at(xa, -6);
        const [bx] = at(xb, -6);
        c.cara('doble', [[ax, ya, az - 1.3], [bx, yb, az - 1.3], [bx, yb, az + 1.3], [ax, ya, az + 1.3]], [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], cols[Math.floor(i / 2) % 4]);
      }
    }
    if (id === 'is_ducha') {
      cil(0.25, 0.25, 9, '#b39a52', -21, Y, 4, 8);
      forma(new THREE.CylinderGeometry(0.1, 0.1, 2.4, 6).rotateZ(Math.PI / 2), '#adb5bd', -20, Y + 8.8, 4);
      cil(0.6, 0.3, 0.4, '#adb5bd', -18.9, Y + 8.4, 4, 10);
      for (let k = -1.5; k < 1.6; k += 0.6) caja(-20.6, Y, 4 + k, -17.2, Y + 0.3, 4 + k + 0.45, '#8b5e3c');
      solido(-21.4, Y, 3.6, -20.6, Y + 9, 4.4);
    }
    if (id === 'is_fogon') {
      const [fx, fz] = at(-8, -24);
      const fy = piso(P.x - 8, P.z - 24);
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        c.forma('liso', new THREE.DodecahedronGeometry(0.6, 0).translate(fx + Math.cos(a) * 2, fy + 0.3, fz + Math.sin(a) * 2), '#495057');
      }
      for (const a of [0.3, 1.9, 3.4]) c.forma('liso', new THREE.CylinderGeometry(0.25, 0.25, 2.6, 7).rotateZ(Math.PI / 2).rotateY(a).translate(fx, fy + 0.5, fz), '#6b4423');
      for (let k = 0; k < 3; k++) {
        const ll = new THREE.Mesh(new THREE.ConeGeometry(0.7 - k * 0.15, 2.2 - k * 0.3, 7), new THREE.MeshBasicMaterial({ color: ['#ff6b1a', '#ffa94d', '#ffe066'][k] }));
        ll.position.set(fx + (k - 1) * 0.35, fy + 1.4, fz);
        this.grupo.add(ll);
        this.fuegos.push(ll);
      }
      // Troncos para sentarse alrededor.
      for (const a of [0.8, 2.4, 4, 5.6]) c.forma('liso', new THREE.CylinderGeometry(0.6, 0.6, 3.2, 9).rotateZ(Math.PI / 2).rotateY(a + Math.PI / 2).translate(fx + Math.cos(a) * 5, fy + 0.6, fz + Math.sin(a) * 5), '#8b5e3c');
    }
    if (id === 'is_tablas') {
      // Tres tablas de surf paradas contra un caballete.
      caja(14, Y, -18.4, 22, Y + 3.2, -18, '#6b4a2e');
      ['#ff6b6b', '#4dabf7', '#ffd43b'].forEach((col, k) => {
        forma(new THREE.SphereGeometry(1, 14, 8).scale(1.2, 4.2, 0.22).rotateX(-0.25), col, 15.5 + k * 3, Y + 3.9, -17.2);
        forma(new THREE.BoxGeometry(0.15, 7, 0.08).rotateX(-0.25), '#ffffff', 15.5 + k * 3, Y + 3.9, -17.05);
      });
      solido(14, Y, -18.6, 22, Y + 6, -16.5);
    }
    if (id === 'is_kayak') {
      // Muellecito de tablas que entra al agua, con el kayak atado.
      const [x0, x1] = [8, 12];
      for (let z = -22; z > -78; z -= 1.3) caja(x0, 1.15, z - 1.15, x1, 1.4, z, Math.round(z) % 2 ? '#a37045' : '#b07d4f');
      for (let z = -24; z > -78; z -= 7) for (const x of [x0, x1]) cil(0.3, 0.3, 4, '#5a3d24', x, -2.5, z, 6);
      solido(x0, -1, -78, x1, 1.4, -22);
      forma(new THREE.SphereGeometry(1, 14, 8).scale(1, 0.5, 6), '#fd7e14', 14.2, 0.55, -55);
      forma(new THREE.CylinderGeometry(0.08, 0.08, 7, 6).rotateZ(1.3), '#212529', 14.2, 1.1, -54);
    }
    if (id === 'is_jacuzzi') {
      cil(3, 3.1, 1.6, '#e9ecef', 10.5, YD, 4.2, 20);
      cil(2.6, 2.6, 0.05, '#4dd4e8', 10.5, YD + 1.4, 4.2, 20, 'luz');
      solido(7.5, YD, 1.2, 13.5, YD + 1.6, 7.2);
      this.burbujas = Array.from({ length: 8 }, () => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 4), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
        this.grupo.add(b);
        return { b, t: Math.random(), a: Math.random() * 6, r: Math.random() * 2.2, base: [...at(10.5, 4.2), YD + 1.45] };
      });
    }
    if (id === 'is_antorchas') {
      for (const [lx, lz] of [[-17, -12], [17, -12], [-17, 12], [17, 12], [-5, -16], [5, -16], [-26, -2], [32, -2]]) {
        const [a, b] = at(lx, lz);
        this.antorcha(c, a, piso(P.x + lx, P.z + lz), b);
      }
    }
    if (id === 'is_bar') {
      caja(-31, Y, -9, -23, Y + 3, -7.8, '#6b4a2e');
      caja(-31.3, Y + 3, -9.3, -22.7, Y + 3.3, -7.5, '#3d2a1a');
      for (let k = -30.8; k < -23; k += 0.55) cil(0.2, 0.2, 3, k % 1.1 < 0.5 ? '#c9b26a' : '#b39a52', k, Y, -9.4, 6);
      for (const k of [-29.5, -27, -24.5]) { cil(0.12, 0.18, 2.2, '#3d2a1a', k, Y, -11.3); cil(0.8, 0.8, 0.3, '#f76707', k, Y + 2.2, -11.3, 12); }
      for (const [px, pz] of [[-31, -9], [-23, -9], [-31, -3], [-23, -3]]) cil(0.35, 0.4, 7, '#7a5634', px, Y, pz, 8);
      techoPaja(c, ...at(-27, -6).slice(0, 1), Y + 7, at(-27, -6)[1], 11, 9, 3.5);
      for (let k = 0; k < 5; k++) cil(0.2, 0.22, 0.9, ['#2ecc71', '#e67e22', '#f1c40f', '#c0392b', '#ecf0f1'][k], -30 + k * 1.6, Y + 3.3, -8.4, 8, 'luz');
      solido(-31.3, Y, -9.4, -22.7, Y + 3.3, -7.5);
    }
    if (id === 'is_bungalow') {
      const BY = Y + 2.2;
      for (const x of [33, 41, 49]) for (const z of [-5, 3, 10]) cil(0.35, 0.4, 2.4, '#6b4a2e', x, Y - 0.2, z, 8);
      caja(32, BY - 0.3, -6, 50, BY, 11, '#a37045');
      for (let k = 0; k < 3; k++) caja(39, Y + (k * 2.2) / 3, -9 + k, 43, Y + ((k + 1) * 2.2) / 3, -8 + k, '#9a6b43');
      for (const [a0, a1, z0, z1] of [[32, 39, -6, -5.6], [43, 50, -6, -5.6], [32, 50, 10.6, 11], [32, 32.4, -6, 11], [49.6, 50, -6, 11]]) {
        caja(a0, BY, z0, a1, BY + 7.5, z1, '#c4955f');
        solido(a0, BY, z0, a1, BY + 7.5, z1);
      }
      caja(39, BY + 6, -6, 43, BY + 7.5, -5.6, '#c4955f');
      for (const x of [34, 46]) caja(x, BY + 2.8, -6.1, x + 2.6, BY + 5.4, -5.9, '#4dabf7', { lados: 'tul' });
      techoPaja(c, ...at(41, 2.5).slice(0, 1), BY + 7.5, at(41, 2.5)[1], 22, 21, 6);
      solido(32, Y - 1, -6, 50, BY, 11);
      for (let k = 0; k < 3; k++) solido(39, Y - 1, -9 + k, 43, Y + ((k + 1) * 2.2) / 3, -8 + k);
      const e = crearEtiqueta([{ texto: 'SE ALQUILA', tam: 56, color: '#ffffff' }, { texto: 'a turistas', tam: 36, color: '#b2f2bb' }], 5);
      const [ex, ez] = at(41, -7);
      e.sprite.position.set(ex, BY + 9, ez);
      this.grupo.add(e.sprite);
    }
    const g = c.armar(this.mats);
    this.grupo.add(g);
    this.piezas[id] = g;
  }

  // ---------- Botones ----------
  refrescar(avisar = false) {
    const faltan = ITEMS_ISLA.filter((i) => !this.tiene(i.id)).slice(0, this.tiene('is_deck') ? 2 : 1);
    for (const b of [...this.botones]) if (!faltan.includes(b.item)) this.quitar(b);
    for (const it of faltan) {
      if (this.botones.some((b) => b.item === it)) continue;
      const [lx, lz, arriba] = ESTACION[it.id];
      const [x, z] = en(P.x + lx, P.z + lz);
      const y = arriba ? this.ptoY + DECK.alto : piso(P.x + lx, P.z + lz);
      const grupo = new THREE.Group();
      grupo.position.set(x, y, z);
      const aro = new THREE.Mesh(GEO_ARO, mat('#2a2a2a'));
      aro.position.y = 0.08;
      const disco = new THREE.Mesh(GEO_BOTON, MAT_ROJO);
      disco.position.y = 0.2;
      const haz = new THREE.Mesh(GEO_HAZ, MAT_HAZ);
      haz.position.y = 20;
      haz.visible = false;
      const etiqueta = crearEtiqueta([{ texto: it.nombre, tam: 56, color: '#ffe8a3' }, { texto: formato(it.precio), tam: 60, color: '#8dff6a', moneda: true }], 6);
      etiqueta.sprite.position.y = 3.6;
      grupo.add(aro, disco, haz, etiqueta.sprite);
      this.grupo.add(grupo);
      this.botones.push({ item: it, grupo, disco, haz, etiqueta, x, y, z, armado: false, pisado: false, alcanza: null });
      if (avisar) this.ui.toast(`Nuevo botón: ${it.nombre}`, 'info');
    }
  }

  quitar(b) {
    this.grupo.remove(b.grupo);
    b.etiqueta.sprite.material.map.dispose();
    b.etiqueta.sprite.material.dispose();
    this.botones.splice(this.botones.indexOf(b), 1);
  }

  comprar(b) {
    const it = b.item;
    if (this.estado.plata < it.precio) return false;
    this.estado.plata -= it.precio;
    this.datos.compras.push(it.id);
    this.quitar(b);
    this.construir(it.id);
    this.refrescar(true);
    sfx.comprar();
    this.ui.toast(`¡${it.nombre}! Los turistas pagan +${formato(it.ingreso)}/s`, 'ok', 4000);
    this.guardar();
    return true;
  }

  // ---------- La gente ----------
  async gente() {
    const [keoni, leilani, makoa, kai, ...resto] = await Promise.all([KEONI, LEILANI, MAKOA, KAI, ...HULA, ...PASEANTES].map(crearIsleno));
    const pone = (m, lx, lz, y, ang = 0) => { m.grupo.position.set(C.x + lx, y, C.z + lz); m.grupo.rotation.y = ang; this.grupo.add(m.grupo); return m; };
    const yb = piso(BAR.x, BAR.z) + 1;
    this.keoni = pone(keoni, BAR.x, BAR.z, yb, Math.PI);
    this.keoni.cara = keoni.cara;
    this.leilani = pone(leilani, SPA.x - 4.5 + 2.4, SPA.z, piso(SPA.x, SPA.z) + 0.8, -Math.PI / 2);
    this.makoa = pone(makoa, BAR.x + 10, BAR.z - 10, piso(BAR.x + 10, BAR.z - 10), Math.PI);
    this.makoa.casa = { x: BAR.x + 10, z: BAR.z - 10 };
    this.kai = pone(kai, KAI_ESPERA.x, KAI_ESPERA.z, piso(KAI_ESPERA.x, KAI_ESPERA.z), Math.PI);
    // La hoja de palmera grande con la que abanica (en la mano derecha).
    const hoja = new THREE.Mesh(new THREE.ConeGeometry(1.4, 3.6, 7, 1).scale(1, 1, 0.12), mat('#3f9140'));
    hoja.position.set(0, -2.2, 0.4);
    hoja.rotation.x = -0.4;
    this.kai.manoD.add(hoja);
    this.hula = resto.slice(0, 3).map((m, k) => pone(m, ESCENARIO.x + (k - 1) * 3.6, ESCENARIO.z + (k === 1 ? -1.2 : 0), this.escY, Math.PI));
    this.paseantes = resto.slice(3).map((m, k) => {
      const playa = k < 2;
      const p = { m, playa, a: -Math.PI / 2 + 1.2 + k * 0.9, dir: k % 2 ? 1 : -1, x: -140 + k * 50 };
      this.grupo.add(m.grupo);
      return p;
    });
  }

  caminar(m, lx, lz, dt, vel = 9) {
    const g = m.grupo;
    const dx = C.x + lx - g.position.x;
    const dz = C.z + lz - g.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.4) { m.animar(dt, 0, true); return true; }
    const paso = Math.min(d, vel * dt);
    g.position.x += (dx / d) * paso;
    g.position.z += (dz / d) * paso;
    g.position.y = alturaIsla(g.position.x, g.position.z);
    g.rotation.y = Math.atan2(dx, dz);
    m.animar(dt, vel, true);
    return false;
  }

  // ---------- Acciones (E) ----------
  reposeraCerca(p) {
    return REPOSERAS.findIndex((r) => Math.hypot(p.x - C.x - r.x, p.z - C.z - r.z) < 3.6 && Math.abs(p.y - r.y) < 3);
  }
  cerca(p, lx, lz, r = 5) { return Math.hypot(p.x - C.x - lx, p.z - C.z - lz) < r; }

  accion(jugador) {
    if (!this.grupo || jugador.conduciendo) return '';
    if (this.masaje > 0) return '';
    if (this.acostado !== null) return 'Levantarte (E)';
    const p = jugador.pos;
    if (!this.enIsla(p)) return '';
    if (this.reposeraCerca(p) >= 0) return 'Acostarte en la reposera (E)';
    if (this.keoni && this.cerca(p, BAR.x, BAR.z - 5, 6)) return `Pedirle un trago a Keoni · ${formato(this.precio(20))} (E)`;
    if (this.leilani && this.cerca(p, SPA.x, SPA.z, 9)) return `Masaje con Leilani · ${formato(this.precio(60))} (E)`;
    return '';
  }

  hacer(jugador) {
    if (this.acostado !== null) { this.levantarse(); return true; }
    const p = jugador.pos;
    const i = this.reposeraCerca(p);
    if (i >= 0) { this.acostarse(i); return true; }
    if (this.keoni && this.cerca(p, BAR.x, BAR.z - 5, 6)) { this.pedirTrago(); return true; }
    if (this.leilani && this.cerca(p, SPA.x, SPA.z, 9)) { this.masajear(); return true; }
    return false;
  }

  pagar(monto) {
    if (this.estado.plata < monto) {
      sfx.error();
      this.ui.toast(`Te faltan ${formato(monto - this.estado.plata)}`, 'error');
      return false;
    }
    this.estado.plata -= monto;
    sfx.cobrar();
    return true;
  }

  pedirTrago(alMozo = false) {
    return new Promise((res) => {
      this.pausar(true);
      const precio = this.precio(20);
      this.ui.dialogo({
        nombre: alMozo ? 'Makoa' : 'Keoni', cara: '', remera: alMozo ? MAKOA.remera : KEONI.remera,
        lineas: [alMozo ? '¡Aloha! ¿Te traigo algo para tomar?' : '¡Aloha, braddah! ¿Qué te sirvo?'],
        opciones: [...TRAGOS.map((t) => `${t.nombre} · ${formato(precio)}`), 'Nada, gracias'],
        alElegir: (k) => {
          this.pausar(false);
          if (k >= 0 && k < TRAGOS.length && this.pagar(precio)) {
            this.darTrago(TRAGOS[k]);
            this.ui.toast(`${TRAGOS[k].nombre}. Mahalo!`, 'plata');
          }
          res();
        },
        alTerminar: () => { this.pausar(false); res(); },
      });
    });
  }

  // El vaso (o el coco con pajita) en la mano derecha, un rato.
  darTrago(t) {
    this.sacarTrago();
    const g = new THREE.Group();
    if (t.coco) {
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), mat('#6b4423')));
    } else {
      g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.22, 0.8, 10), new THREE.MeshLambertMaterial({ color: t.color, transparent: true, opacity: 0.9 })));
      const fruta = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 8).rotateX(Math.PI / 2), mat('#fcc419'));
      fruta.position.set(0.28, 0.4, 0);
      g.add(fruta);
    }
    const pajita = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.9, 5), mat('#e64980'));
    pajita.position.set(0.1, 0.5, 0);
    pajita.rotation.z = -0.3;
    g.add(pajita);
    g.position.set(0, -1.95, 0.35);
    this.jugador.modelo?.manoD.add(g);
    this.trago = { g, t: 40 };
  }

  sacarTrago() {
    if (!this.trago) return;
    this.trago.g.parent?.remove(this.trago.g);
    this.trago = null;
  }

  // Acostado en la reposera, mirando al mar. Al rato viene Makoa a ofrecerte un trago y Kai se
  // pone al lado a abanicarte con la hoja de palmera.
  acostarse(i) {
    const r = REPOSERAS[i];
    const j = this.jugador;
    this.acostado = i;
    r.caja.soloAutos = true; // mientras estás acostado, la reposera no te empuja (jugador.js)
    j.pos.set(C.x + r.x, r.y, C.z + r.z - 2.9);
    j.vel.set(0, 0, 0);
    j.angulo = Math.PI; // mirando al mar (−z): la cabeza queda en el respaldo
    j.montura = {
      vel: 0,
      quieto: true,
      alto: 1.3,
      mover: () => {
        const pa = j.modelo?.partes;
        if (!pa) return;
        j.modelo.grupo.rotation.x = -1.15;
        for (const pi of [pa.piernaI, pa.piernaD]) { pi.muslo.rotation.set(-0.4, 0, 0); pi.rodilla.rotation.x = 0.1; }
        pa.brazoI.rotation.set(0.1, 0, 0.15);
        pa.brazoD.rotation.set(this.trago ? -1.2 : 0.1, 0, -0.15);
        pa.cuerpo.rotation.x = 0;
      },
    };
    this.controles.yaw = -0.6; // los controles siguen activos (la E te levanta); sin moverte ni saltar
    this.controles.pitch = 0.35;
    this.servicio = { t: 0, mozo: 'ir', kai: 'ir' };
    this.ui.toast('Aloha. Relajate…', 'info');
  }

  levantarse() {
    const j = this.jugador;
    j.montura = null;
    if (j.modelo) {
      j.modelo.grupo.rotation.x = 0;
      const pa = j.modelo.partes;
      for (const pi of [pa.piernaI, pa.piernaD]) pi.muslo.rotation.z = 0;
    }
    j.pos.x += 2.8;
    REPOSERAS[this.acostado].caja.soloAutos = false;
    this.acostado = null;
    this.servicio = null;
  }

  // Masaje: boca abajo en la camilla; Leilani te masajea la espalda. 8 segundos.
  masajear() {
    if (!this.pagar(this.precio(60))) return;
    const k = this.camillas[0];
    const j = this.jugador;
    this.masaje = 8;
    k.caja.soloAutos = true;
    j.pos.set(C.x + k.x, k.y, C.z + k.z - 3);
    j.vel.set(0, 0, 0);
    j.angulo = 0;
    j.montura = {
      vel: 0,
      alto: 3.4, // arriba de la camilla (2,9) más medio cuerpo
      mover: () => {
        const pa = j.modelo?.partes;
        if (!pa) return;
        j.modelo.grupo.rotation.x = Math.PI / 2;
        for (const pi of [pa.piernaI, pa.piernaD]) { pi.muslo.rotation.set(0, 0, 0); pi.rodilla.rotation.x = 0; }
        pa.brazoI.rotation.set(-2.9, 0, 0.3);
        pa.brazoD.rotation.set(-2.9, 0, -0.3);
        pa.cuerpo.rotation.x = 0;
      },
    };
    // El cuerpo acostado va de los pies (en la punta de la camilla) hacia la cabeza (+z).
    this.controles.activo = false;
    this.controles.yaw = Math.PI / 2;
    this.controles.pitch = 0.2; // bajo: con más, la cámara queda en el techo de paja
    this.ui.toast('Leilani: "Respirá hondo… soltá los hombros."', 'info', 4000);
  }

  terminarMasaje() {
    const j = this.jugador;
    j.montura = null;
    if (j.modelo) j.modelo.grupo.rotation.x = 0;
    this.camillas[0].caja.soloAutos = false;
    j.pos.x += 3;
    this.masaje = 0;
    this.controles.activo = true;
    sfx.brillo();
    this.ui.toast('Quedaste como nuevo. Mahalo!', 'ok');
  }

  // ---------- Cada cuadro ----------
  actualizar(dt, jugador, conduciendo) {
    const p = jugador.pos;
    const d = Math.hypot(p.x - C.x, p.z - C.z);
    // Frente a la isla se puede volar hasta pasarla (en el resto del mapa, el límite de siempre).
    LIMITE_MAPA.z1 = Math.abs(p.x - C.x) < 700 ? C.z + ISLA.r * 1.4 : 1000;
    if (this.estado.isla) this.estado.plata += this.ingresoPorSegundo * dt;
    if (!this.grupo && d < 900) this.armar();
    if (!this.grupo) return;
    const cerca = d < 1100;
    this.grupo.visible = cerca;
    if (!cerca) return;
    this.reloj += dt;
    const t = this.reloj;
    // A pie no se va al mar abierto: la orilla de la isla frena (como la del barrio).
    if (!conduciendo && d < ISLA.r * 1.6) {
      const a = Math.atan2(p.z - C.z, p.x - C.x);
      const max = radioIsla(a) * 1.04;
      if (d > max) { p.x = C.x + Math.cos(a) * max; p.z = C.z + Math.sin(a) * max; }
    }
    if (!conduciendo && this.enIsla(p) && !this.datos.visitada) {
      this.datos.visitada = true;
      this.guardar();
      sfx.brillo();
      this.ui.toast('¡Aloha! Llegaste a Hawái', 'ok', 5000);
      this.alLlegar?.();
    }
    // Fuego, lava y humo.
    for (const [k, f] of this.fuegos.entries()) f.scale.set(1, 0.8 + Math.sin(t * 11 + k * 1.7) * 0.2 + Math.sin(t * 7 + k) * 0.1, 1);
    this.lava.material.color.setHSL(0.04 + Math.sin(t * 1.5) * 0.015, 1, 0.5 + Math.sin(t * 2.3) * 0.06);
    for (const n of this.humo) {
      const u = (n.userData.t = (n.userData.t + dt * 0.05) % 1);
      n.position.set(this.humoBase[0] + Math.sin(u * 5) * 6 + u * 20, this.humoBase[1] + u * 70, this.humoBase[2] + Math.cos(u * 4) * 5);
      n.scale.setScalar(1 + u * 3.5);
      n.material.opacity = 0.45 * (1 - u);
    }
    this.espuma.material.opacity = 0.45 + Math.sin(t * 1.3) * 0.2;
    for (const b of this.burbujas || []) {
      b.t = (b.t + dt * 0.7) % 1;
      b.b.position.set(b.base[0] + Math.cos(b.a) * b.r, b.base[2] + b.t * 0.5, b.base[1] + Math.sin(b.a) * b.r);
      b.b.scale.setScalar(1 - b.t);
    }
    // El vaso se termina.
    if (this.trago && (this.trago.t -= dt) <= 0) this.sacarTrago();
    this.animarGente(dt, t);
    // El masaje.
    if (this.masaje > 0) {
      this.masaje -= dt;
      if (this.leilani) {
        const pa = this.leilani.partes;
        pa.brazoI.rotation.set(-1.2 + Math.sin(t * 5) * 0.25, 0, 0.2);
        pa.brazoD.rotation.set(-1.2 + Math.sin(t * 5 + 1.6) * 0.25, 0, -0.2);
      }
      if (this.masaje <= 0) this.terminarMasaje();
    }
    // Botones de la cabaña.
    for (const b of [...this.botones]) {
      const alcanza = this.estado.plata >= b.item.precio;
      if (alcanza !== b.alcanza) {
        b.alcanza = alcanza;
        b.disco.material = alcanza ? MAT_VERDE : MAT_ROJO;
        b.haz.visible = alcanza;
      }
      const encima = !conduciendo && (p.x - b.x) ** 2 + (p.z - b.z) ** 2 < 1.7 * 1.7 && Math.abs(p.y - b.y) < 1;
      if (!encima) b.armado = true;
      if (encima && b.armado && !this.comprar(b) && !b.pisado) {
        sfx.error();
        this.ui.toast(`Te faltan ${formato(b.item.precio - this.estado.plata)}`, 'error');
      }
      b.pisado = encima;
    }
  }

  animarGente(dt, t) {
    // Hula: la cadera se mece de lado a lado, las manos cuentan la historia (ondas a los costados).
    for (const [k, m] of (this.hula || []).entries()) {
      const f = t * 3 + k * 0.7;
      m.animar(dt, 0, true);
      const pa = m.partes;
      for (const pi of [pa.piernaI, pa.piernaD]) { pi.muslo.rotation.x = -0.25; pi.rodilla.rotation.x = 0.45; } // rodillas un poco dobladas
      pa.cuerpo.rotation.x = 0.05;
      pa.cuerpo.position.x = Math.sin(f) * 0.25;
      pa.brazoI.rotation.set(Math.sin(f * 0.5) * 0.3, 0, 1.2 + Math.sin(f) * 0.25);
      pa.brazoD.rotation.set(Math.sin(f * 0.5 + 1) * 0.3, 0, -1.2 + Math.sin(f + Math.PI) * 0.25);
      pa.brazoI.codo.rotation.x = -0.4 + Math.sin(f) * 0.3;
      pa.brazoD.codo.rotation.x = -0.4 - Math.sin(f) * 0.3;
    }
    if (this.keoni) {
      this.keoni.animar(dt, 0, true);
      this.keoni.partes.brazoD.rotation.x = -0.9 + Math.sin(t * 6) * 0.3; // agita la coctelera
    }
    if (this.leilani && this.masaje <= 0) this.leilani.animar(dt, 0, true);
    // Los que pasean: por la playa del resort o dando la vuelta por la costa.
    for (const q of this.paseantes || []) {
      const g = q.m.grupo;
      let lx;
      let lz;
      if (q.playa) {
        q.x += q.dir * 4 * dt;
        if (q.x > 110 || q.x < -150) q.dir *= -1;
        [lx, lz] = [q.x, -212 + Math.sin(q.x * 0.05) * 3];
      } else {
        q.a += q.dir * 0.012 * dt;
        const lim = [-Math.PI / 2 + 0.9, -Math.PI / 2 + 2 * Math.PI - 0.9];
        if (q.a > lim[1] || q.a < lim[0]) q.dir *= -1;
        lx = Math.cos(q.a) * radioIsla(q.a) * 0.88;
        lz = Math.sin(q.a) * radioIsla(q.a) * 0.88;
      }
      const nx = C.x + lx;
      const nz = C.z + lz;
      g.rotation.y = Math.atan2(nx - g.position.x, nz - g.position.z);
      g.position.set(nx, alturaIsla(nx, nz), nz);
      q.m.animar(dt, 4, true);
    }
    // El servicio en la reposera: Makoa viene, te ofrece un trago y vuelve; Kai abanica.
    const s = this.servicio;
    const r = this.acostado !== null ? REPOSERAS[this.acostado] : null;
    if (this.makoa) {
      if (s && r && s.mozo === 'ir') {
        if (this.caminar(this.makoa, r.x - 2.6, r.z - 3.5, dt)) {
          s.mozo = 'pedir';
          this.makoa.grupo.rotation.y = Math.PI / 2;
          this.pedirTrago(true).then(() => { if (this.servicio === s) s.mozo = 'volver'; });
        }
      } else if (!s || s.mozo === 'volver') {
        this.caminar(this.makoa, this.makoa.casa.x, this.makoa.casa.z, dt);
      } else this.makoa.animar(dt, 0, true);
      this.makoa.llevar = !!s && s.mozo === 'ir';
    }
    if (this.kai) {
      if (s && r) {
        if (this.caminar(this.kai, r.x + 2.8, r.z, dt)) {
          this.kai.grupo.rotation.y = -Math.PI / 2;
          this.kai.partes.brazoD.rotation.set(-1.9 + Math.sin(t * 7) * 0.5, 0, 0);
        }
      } else if (this.caminar(this.kai, KAI_ESPERA.x, KAI_ESPERA.z, dt)) this.kai.grupo.rotation.y = Math.PI;
    }
  }
}

// ---------- Piezas ----------
// Palmera: tronco curvo de anillos (se va afinando), penacho de hojas que caen y cocos.
function palmera(c, lx, y, lz, alto, rnd) {
  const x = C.x + lx;
  const z = C.z + lz;
  const inc = 0.15 + rnd() * 0.3;
  const dir = rnd() * Math.PI * 2;
  const N = 7;
  let px = x;
  let pz = z;
  let py = y - 0.3;
  for (let k = 0; k < N; k++) {
    const t = k / N;
    const lean = inc * (0.3 + t);
    const h = alto / N;
    const dx = Math.cos(dir) * Math.sin(lean) * h;
    const dz = Math.sin(dir) * Math.sin(lean) * h;
    const dy = Math.cos(lean) * h;
    const geo = new THREE.CylinderGeometry(0.42 - t * 0.17, 0.48 - t * 0.17, h + 0.1, 7);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
    geo.applyQuaternion(q).translate(px + dx / 2, py + dy / 2, pz + dz / 2);
    c.forma('liso', geo, k % 2 ? '#8a6a4a' : '#7a5c3e');
    px += dx;
    py += dy;
    pz += dz;
  }
  // Hojas: tiras que salen de arriba y se curvan hacia abajo.
  const HOJAS = 8;
  for (let h = 0; h < HOJAS; h++) {
    const a = (h / HOJAS) * Math.PI * 2 + rnd() * 0.3;
    const L = 5.5 + rnd() * 1.5;
    const pts = [0, 0.35, 0.7, 1].map((u) => [Math.cos(a) * L * u, 0.6 * u * L * 0.35 - u * u * L * 0.55, Math.sin(a) * L * u]);
    const w = [0.3, 1.1, 0.8, 0.05];
    const nx = -Math.sin(a);
    const nz = Math.cos(a);
    for (let k = 0; k < 3; k++) {
      const [a0, a1] = [pts[k], pts[k + 1]];
      const v = [
        [px + a0[0] - nx * w[k], py + a0[1], pz + a0[2] - nz * w[k]],
        [px + a1[0] - nx * w[k + 1], py + a1[1], pz + a1[2] - nz * w[k + 1]],
        [px + a1[0] + nx * w[k + 1], py + a1[1] + 0.25, pz + a1[2] + nz * w[k + 1]],
        [px + a0[0] + nx * w[k], py + a0[1] + 0.25, pz + a0[2] + nz * w[k]],
      ];
      c.cara('doble', v, [0, 1, 0], [[0, 0], [0, 0], [0, 0], [0, 0]], h % 2 ? '#2f8a3a' : '#3fa046');
    }
  }
  for (let k = 0; k < 3; k++) c.forma('liso', new THREE.SphereGeometry(0.38, 7, 5).translate(px + Math.cos(k * 2.1) * 0.5, py - 0.5, pz + Math.sin(k * 2.1) * 0.5), '#5c3d1e');
}

// Techo de paja: pirámide de cuatro aguas (con textura) más una segunda capa arriba y el flequillo.
function techoPaja(c, x, y, z, ancho, fondo, alto) {
  const capa = (w, f, h, yy) => {
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).scale(w, h, f).translate(x, yy + h / 2, z);
    c.forma('paja', g, '#ffffff', true);
  };
  capa(ancho, fondo, alto, y);
  capa(ancho * 0.45, fondo * 0.45, alto * 0.55, y + alto * 0.6);
  // El flequillo: una franja colgando todo alrededor.
  const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).scale(ancho, 0.9, fondo).translate(x, y - 0.1, z);
  c.forma('paja', g, '#d9c7a0', true);
}

// Tiki tallado: tronco con cara (ojos, boca grande) y un penacho.
function tiki(c, x, y, z) {
  c.cil(0.9, 1, 6, '#6b4423', x, y, z, 10);
  c.caja(x - 0.7, y + 4.3, z - 1, x - 0.2, y + 4.8, z - 0.85, '#f1e3c2');
  c.caja(x + 0.2, y + 4.3, z - 1, x + 0.7, y + 4.8, z - 0.85, '#f1e3c2');
  c.caja(x - 0.6, y + 2.8, z - 1, x + 0.6, y + 3.5, z - 0.85, '#2b1a0f');
  c.caja(x - 1.1, y + 5.4, z - 0.4, x + 1.1, y + 6.4, z + 0.4, '#8c5a2b');
  c.forma('liso', new THREE.ConeGeometry(1.2, 1.6, 6).translate(x, y + 7.2, z), '#2f9e44');
}

// Sillón de mimbre: asiento redondo, respaldo curvo y brazos (en el mundo; s: hacia qué lado mira).
function sillonMimbre(c, x, y, z, s) {
  c.cil(1.3, 1.1, 1.2, '#c9a66b', x, y, z, 14);
  c.cil(1.25, 1.25, 0.3, '#f8f0e3', x, y + 1.2, z, 14);
  const resp = new THREE.CylinderGeometry(1.4, 1.4, 2.4, 14, 1, true, Math.PI / 2 + (s > 0 ? 0 : Math.PI) - 1.3, 2.6).translate(x, y + 2.3, z);
  c.forma('doble', resp, '#b8925a');
}
