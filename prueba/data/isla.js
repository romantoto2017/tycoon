// Mini tycoon de la cabaña en la isla (js/isla.js). Cada compra se alquila a los turistas y suma
// plata por segundo (ingreso). Se llega en el helicóptero, así que arranca cerca del final de la
// mansión. Los ids no se renombran ni se borran (son las compras guardadas en estado.isla.compras).
const B = 1e9;
const T = 1e12;

export const ITEMS_ISLA = [
  { id: 'is_deck', nombre: 'Deck de madera', precio: 20 * B, ingreso: 0.05 * B },
  { id: 'is_cabana', nombre: 'Cabaña de paja', precio: 60 * B, ingreso: 0.2 * B },
  { id: 'is_hamaca', nombre: 'Hamaca', precio: 40 * B, ingreso: 0.12 * B },
  { id: 'is_cama', nombre: 'Cama con mosquitero', precio: 90 * B, ingreso: 0.3 * B },
  { id: 'is_sillones', nombre: 'Sillones de mimbre', precio: 140 * B, ingreso: 0.45 * B },
  { id: 'is_cocina', nombre: 'Cocinita', precio: 220 * B, ingreso: 0.7 * B },
  { id: 'is_ducha', nombre: 'Ducha de afuera', precio: 330 * B, ingreso: 1 * B },
  { id: 'is_fogon', nombre: 'Fogón', precio: 500 * B, ingreso: 1.5 * B },
  { id: 'is_tablas', nombre: 'Tablas de surf', precio: 750 * B, ingreso: 2.2 * B },
  { id: 'is_kayak', nombre: 'Muellecito y kayak', precio: 1.1 * T, ingreso: 3.2 * B },
  { id: 'is_jacuzzi', nombre: 'Jacuzzi', precio: 1.7 * T, ingreso: 5 * B },
  { id: 'is_antorchas', nombre: 'Antorchas tiki', precio: 2.6 * T, ingreso: 7.5 * B },
  { id: 'is_bar', nombre: 'Barcito propio', precio: 4 * T, ingreso: 11 * B },
  { id: 'is_bungalow', nombre: 'Bungalow para alquilar', precio: 7 * T, ingreso: 20 * B },
];

export function ingresoIsla(compras) {
  const tiene = new Set(compras);
  return ITEMS_ISLA.reduce((s, i) => s + (tiene.has(i.id) ? i.ingreso : 0), 0);
}
