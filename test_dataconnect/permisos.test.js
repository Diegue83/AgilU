import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { after, before, describe, test } from 'node:test';

import { deleteApp, initializeApp } from 'firebase/app';
import {
  connectAuthEmulator,
  createUserWithEmailAndPassword,
  getAuth,
  signOut,
} from 'firebase/auth';
import {
  connectDataConnectEmulator,
  executeMutation,
  executeQuery,
  getDataConnect,
  mutationRef,
  queryRef,
} from 'firebase/data-connect';

const CONECTOR = {
  connector: 'agilu',
  service: 'agilu-a232a-service',
  location: 'us-east4',
};
// SQL Connect regresa los UUID sin guiones; así se comparan directo.
const CAFETERIA = 'c0000000000040008000000000000001';
const BARRA = 'c0000000000040008000000000000002';
const MOLLETES = 'b0000000000040008000000000000002';
const HORCHATA = 'b0000000000040008000000000000004';
// Misma estación que Molletes (Guisados): un pedido es de una sola estación.
const QUESADILLA = 'b0000000000040008000000000000007';
const TIENDITA_ID = 'a0000000000040008000000000000003';
const CAFE_NO_DISPONIBLE = 'b0000000000040008000000000000005';
const CAPUCHINO = 'b0000000000040008000000000000006';

const sinGuiones = (uuid) => uuid.replaceAll('-', '');
// Las pruebas configuran la cafetería en UTC, abierta todo el día, sin
// anticipación y con franjas de 1 minuto; "pronto" es el siguiente minuto exacto.
const pronto = (minutos = 5) => {
  const t = new Date(Date.now() + minutos * 60 * 1000);
  t.setUTCSeconds(0, 0);
  return t.toISOString();
};
const enUnaHora = () => pronto(5);

async function alumno(nombre) {
  const app = initializeApp({ projectId: 'demo-agilu', apiKey: 'demo' }, nombre);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const dc = getDataConnect(app, CONECTOR);
  connectDataConnectEmulator(dc, '127.0.0.1', 9399);
  await createUserWithEmailAndPassword(auth, `${nombre}@utng.edu.mx`, '123456');
  return {
    app,
    auth,
    query: (op, vars) => executeQuery(queryRef(dc, op, vars)),
    mutation: (op, vars) => executeMutation(mutationRef(dc, op, vars)),
  };
}

const pedido = (cambios = {}) => ({
  id: randomUUID(),
  cafeteriaId: CAFETERIA,
  recogerA: enUnaHora(),
  notas: 'Sin cebolla',
  items: [
    { productoId: MOLLETES, cantidad: 2 },
    { productoId: QUESADILLA, cantidad: 1 },
  ],
  ...cambios,
});

let ana;
let beto;
let pedidoDeAna;

const ADMIN_URL =
  'http://127.0.0.1:9399/v1/projects/demo-agilu/locations/us-east4/' +
  'services/agilu-a232a-service:executeGraphql';

async function comoAdmin(archivo, operationName, variables = {}) {
  const res = await fetch(ADMIN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: readFileSync(new URL(archivo, import.meta.url), 'utf8'),
      operationName,
      variables,
    }),
  });
  const cuerpo = await res.json();
  assert.ok(res.ok && !cuerpo.errors?.length, JSON.stringify(cuerpo));
  return cuerpo.data;
}

// Equivalente mínimo de getDataConnect() del Admin SDK para el emulador.
const adminDataConnect = {
  executeGraphql: async (query, { variables } = {}) => {
    const res = await fetch(ADMIN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
    });
    const cuerpo = await res.json();
    assert.ok(res.ok && !cuerpo.errors?.length, JSON.stringify(cuerpo));
    return cuerpo;
  },
};

const actualizarPreparacionProducto = (id, preparacionInmediata, tiempoPreparacionMinutos) =>
  adminDataConnect.executeGraphql(
    `mutation P($id: UUID!, $inmediata: Boolean!, $minutos: Int!) {
       producto_update(id: $id, data: {
         preparacionInmediata: $inmediata,
         tiempoPreparacionMinutos: $minutos
       })
     }`,
    { variables: { id, inmediata: preparacionInmediata, minutos: tiempoPreparacionMinutos } },
  );

// HU-08: deja un pedido pagado (comprobante en revisión y aprobado por el
// encargado) para las pruebas que necesitan pedidos ya en cocina.
async function pagado(vars) {
  await adminDataConnect.executeGraphql(
    'mutation R($id: UUID!) { pedido_update(id: $id, data: { estado: "pago_en_revision" }) }',
    { variables: { id: vars.id } },
  );
  const r = await beto.mutation('ValidarPago', { id: vars.id, aprobado: true });
  assert.equal(r.data._execute, 1);
}

const sembrarCatalogo = () =>
  comoAdmin('../dataconnect/seed_data.gql', 'SembrarCatalogo');

const CONFIG_PRUEBAS = `
  mutation ConfigurarPruebas($id: UUID!) {
    cafeteria_update(id: $id, data: {
      zonaHoraria: "UTC", aperturaMinutos: 0, cierreMinutos: 1439,
      anticipacionMinutos: 0, intervaloMinutos: 1, capacidadPorFranja: 100
    })
  }
`;

before(async () => {
  await sembrarCatalogo();
  await comoAdmin('../dataconnect/permisos.gql', 'SembrarPermisos');
  await adminDataConnect.executeGraphql(CONFIG_PRUEBAS, { variables: { id: 'c0000000-0000-4000-8000-000000000001' } });
  for (const id of [
    'b0000000-0000-4000-8000-000000000001',
    'b0000000-0000-4000-8000-000000000002',
    'b0000000-0000-4000-8000-000000000003',
    'b0000000-0000-4000-8000-000000000004',
    'b0000000-0000-4000-8000-000000000005',
    'b0000000-0000-4000-8000-000000000006',
    'b0000000-0000-4000-8000-000000000007',
  ]) {
    await actualizarPreparacionProducto(id, false, 1);
  }
  ana = await alumno('ana');
  beto = await alumno('beto');
  await ana.mutation('CrearPerfil', { nombre: 'Ana' });
  await beto.mutation('CrearPerfil', { nombre: 'Beto' });
});

after(async () => {
  for (const a of [ana, beto]) {
    await signOut(a.auth);
    await deleteApp(a.app);
  }
});

describe('perfil', () => {
  test('cada alumno ve solo su propio perfil', async () => {
    const { data } = await ana.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.nombre, 'Ana');
    assert.equal(data.autenticacion.correoElectronico, 'ana@utng.edu.mx');
  });

  test('no se puede crear un segundo perfil para la misma cuenta', async () => {
    await assert.rejects(ana.mutation('CrearPerfil', { nombre: 'Otra Ana' }));
  });
});

describe('menú', () => {
  test('un alumno con sesión ve el menú completo', async () => {
    const { data } = await ana.query('ListarMenu');
    assert.equal(data.productos.length, 7);
    const cafe = data.productos.find((p) => p.id === CAFE_NO_DISPONIBLE);
    assert.equal(cafe.disponible, false);
  });

  test('sin sesión no se puede ver el menú', async () => {
    const anonimo = initializeApp({ projectId: 'demo-agilu', apiKey: 'demo' }, 'anonimo');
    const dc = getDataConnect(anonimo, CONECTOR);
    connectDataConnectEmulator(dc, '127.0.0.1', 9399);
    await assert.rejects(executeQuery(queryRef(dc, 'ListarMenu')));
    await deleteApp(anonimo);
  });
});

describe('crear pedido', () => {
  test('un alumno crea su pedido y el servidor calcula total y folio', async () => {
    const vars = pedido();
    const { data } = await ana.mutation('CrearPedido', vars);
    assert.equal(data._execute, 2);

    const res = await ana.query('MiPedido', { id: vars.id });
    const [p] = res.data.pedidos;
    assert.equal(p.montoTotal, 2 * 40 + 20);
    assert.equal(p.estado, 'por_pagar');
    assert.ok(Number.isInteger(p.folio) && p.folio > 0);
    assert.equal(p.id, sinGuiones(vars.id));
    pedidoDeAna = { id: p.id, folio: p.folio };
  });

  test('el folio avanza de uno en uno', async () => {
    const vars = pedido();
    await beto.mutation('CrearPedido', vars);
    const res = await beto.query('MiPedido', { id: vars.id });
    assert.equal(res.data.pedidos[0].folio, pedidoDeAna.folio + 1);
  });

  test('no se acepta un producto no disponible', async () => {
    const { data } = await ana.mutation(
      'CrearPedido',
      pedido({ items: [{ productoId: CAFE_NO_DISPONIBLE, cantidad: 1 }] }),
    );
    assert.equal(data._execute, 0);
  });

  test('no se mezclan productos de otra cafetería', async () => {
    const { data } = await ana.mutation(
      'CrearPedido',
      pedido({ items: [{ productoId: MOLLETES, cantidad: 1 }, { productoId: CAPUCHINO, cantidad: 1 }] }),
    );
    assert.equal(data._execute, 0);
  });

  test('no se aceptan pedidos vacíos ni cantidades inválidas', async () => {
    const vacio = await ana.mutation('CrearPedido', pedido({ items: [] }));
    assert.equal(vacio.data._execute, 0);
    const cero = await ana.mutation(
      'CrearPedido',
      pedido({ items: [{ productoId: MOLLETES, cantidad: 0 }] }),
    );
    assert.equal(cero.data._execute, 0);
  });

  test('no se acepta una hora de recogida en el pasado', async () => {
    const { data } = await ana.mutation(
      'CrearPedido',
      pedido({ recogerA: new Date(Date.now() - 60000).toISOString() }),
    );
    assert.equal(data._execute, 0);
  });

  test('un pedido rechazado no consume folio', async () => {
    const vars = pedido();
    await ana.mutation('CrearPedido', vars);
    const res = await ana.query('MiPedido', { id: vars.id });
    assert.equal(res.data.pedidos[0].folio, pedidoDeAna.folio + 2);
  });

  test('sin perfil no se puede crear pedido', async () => {
    const carla = await alumno('carla');
    const { data } = await carla.mutation('CrearPedido', pedido());
    assert.equal(data._execute, 0);
    await signOut(carla.auth);
    await deleteApp(carla.app);
  });

  test('el precio enviado por el cliente se ignora', async () => {
    const vars = pedido({ items: [{ productoId: MOLLETES, cantidad: 1, precio: 0.01 }] });
    await ana.mutation('CrearPedido', vars);
    const res = await ana.query('MiPedido', { id: vars.id });
    assert.equal(res.data.pedidos[0].montoTotal, 40);
  });
});

describe('leer pedidos', () => {
  test('otro alumno no puede leer el pedido ajeno', async () => {
    const res = await beto.query('MiPedido', { id: pedidoDeAna.id });
    assert.equal(res.data.pedidos.length, 0);
  });

  test('MisPedidos solo regresa los del alumno', async () => {
    const res = await beto.query('MisPedidos');
    assert.equal(res.data.pedidos.length, 1);
    assert.ok(res.data.pedidos.every((p) => p.id !== pedidoDeAna.id));
  });

  test('el detalle guarda el precio del momento', async () => {
    const res = await ana.query('MisPedidos');
    const p = res.data.pedidos.find((x) => x.id === pedidoDeAna.id);
    const molletes = p.detallePedidos_on_pedido.find((d) => d.producto.nombre === 'Molletes');
    assert.equal(molletes.cantidad, 2);
    assert.equal(molletes.precioEnElMomento, 40);
  });
});

describe('roles', () => {
  test('toda cuenta nueva queda como alumno', async () => {
    const { data } = await beto.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.rol.nombre, 'alumno');
  });

  test('el registro guarda el teléfono y el servidor valida los datos', async () => {
    const fer = await alumno('fer');
    await assert.rejects(fer.mutation('CrearPerfil', { nombre: 'F' }));
    await assert.rejects(fer.mutation('CrearPerfil', { nombre: 'Fer Ruiz', telefono: '12-34' }));
    await fer.mutation('CrearPerfil', { nombre: 'Fer Ruiz', telefono: '4181234567' });
    const { data } = await fer.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.numeroDeTelefono, '4181234567');
    assert.equal(data.autenticacion.usuario.rol.nombre, 'alumno');
    await signOut(fer.auth);
    await deleteApp(fer.app);
  });

  test('el administrador asigna el rol de encargado con su cafetería', async () => {
    await comoAdmin('../dataconnect/agilu/mutations.gql', 'AsignarRol', {
      correo: 'beto@utng.edu.mx', rol: 'encargado', cafeteriaId: CAFETERIA,
    });
    const { data } = await beto.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.rol.nombre, 'encargado');
    assert.equal(data.autenticacion.usuario.cafeteria.id, CAFETERIA);
  });

  test('un alumno no puede asignarse un rol', async () => {
    await assert.rejects(
      ana.mutation('AsignarRol', { correo: 'ana@utng.edu.mx', rol: 'encargado' }),
    );
  });
});

describe('estaciones (HU-18)', () => {
  let nueva;

  test('el encargado ve las estaciones de su cafetería en orden', async () => {
    const { data } = await beto.query('MisEstaciones');
    assert.deepEqual(data.puestos.map((p) => p.nombre), ['Guisados', 'Tiendita']);
  });

  test('un alumno no ve estaciones para administrar', async () => {
    const { data } = await ana.query('MisEstaciones');
    assert.equal(data.puestos.length, 0);
  });

  test('el encargado crea una estación en su cafetería', async () => {
    const { data } = await beto.mutation('CrearEstacion', { nombre: 'Tacos', orden: 0 });
    nueva = data.puesto_insert.id;
    const res = await beto.query('MisEstaciones');
    assert.equal(res.data.puestos[0].nombre, 'Tacos');
  });

  test('un alumno no puede crear estaciones', async () => {
    await assert.rejects(ana.mutation('CrearEstacion', { nombre: 'Falsa', orden: 1 }));
  });

  test('el encargado renombra y desactiva una estación', async () => {
    await beto.mutation('EditarEstacion', {
      id: nueva, nombre: 'Tacos al pastor', orden: 3, activo: false,
    });
    const { data } = await beto.query('MisEstaciones');
    const t = data.puestos.find((p) => p.id === nueva);
    assert.equal(t.nombre, 'Tacos al pastor');
    assert.equal(t.activo, false);
  });

  test('no se puede editar la estación de otra cafetería', async () => {
    await assert.rejects(beto.mutation('EditarEstacion', {
      id: 'a0000000000040008000000000000002', nombre: 'X', orden: 1, activo: false,
    }));
  });

  test('una estación con productos no se puede eliminar', async () => {
    await assert.rejects(beto.mutation('EliminarEstacion', {
      id: 'a0000000000040008000000000000001',
    }));
  });

  test('una estación vacía sí se elimina', async () => {
    await beto.mutation('EliminarEstacion', { id: nueva });
    const { data } = await beto.query('MisEstaciones');
    assert.ok(data.puestos.every((p) => p.id !== nueva));
  });

  test('los productos de una estación desactivada salen del menú', async () => {
    await beto.mutation('EditarEstacion', {
      id: 'a0000000000040008000000000000003', nombre: 'Tiendita', orden: 2, activo: false,
    });
    const { data } = await ana.query('ListarMenu');
    assert.ok(data.productos.every((p) => p.nombre !== 'Agua de horchata'));
    await beto.mutation('EditarEstacion', {
      id: 'a0000000000040008000000000000003', nombre: 'Tiendita', orden: 2, activo: true,
    });
  });
});

describe('lista de productos del encargado (HU-14)', () => {
  test('el encargado ve solo los productos de su cafetería', async () => {
    const { data } = await beto.query('MisProductos');
    const nombres = data.productos.map((p) => p.nombre);
    assert.ok(nombres.length >= 5);
    assert.ok(!nombres.includes('Capuchino'));
    assert.ok(data.productos.every((p) => p.puesto.cafeteria.id === CAFETERIA));
  });

  test('incluye los no disponibles para poder reactivarlos', async () => {
    const { data } = await beto.query('MisProductos');
    const cafe = data.productos.find((p) => p.nombre === 'Café americano');
    assert.equal(cafe.disponible, false);
  });

  test('un alumno no ve la lista de administración', async () => {
    const { data } = await ana.query('MisProductos');
    assert.equal(data.productos.length, 0);
  });
});

describe('crear producto (HU-13)', () => {
  const GUISADOS = 'a0000000000040008000000000000001';
  const nuevo = (cambios = {}) => ({
    nombre: 'Enchiladas', descripcion: 'Rojas', precio: 45,
    puestoId: GUISADOS, disponible: true, preparacionInmediata: true,
    tiempoPreparacionMinutos: 0, ...cambios,
  });

  test('el encargado crea un producto y aparece en el menú', async () => {
    await beto.mutation('CrearMiProducto', nuevo());
    const { data } = await ana.query('ListarMenu');
    const p = data.productos.find((x) => x.nombre === 'Enchiladas');
    assert.equal(p.precio, 45);
    assert.equal(p.puesto.cafeteria.id, CAFETERIA);
  });

  test('el servidor rechaza nombre vacío y precio no positivo', async () => {
    await assert.rejects(beto.mutation('CrearMiProducto', nuevo({ nombre: '   ' })), /nombre es obligatorio/);
    await assert.rejects(beto.mutation('CrearMiProducto', nuevo({ precio: 0 })), /mayor a 0/);
    await assert.rejects(beto.mutation('CrearMiProducto', nuevo({ precio: -5 })), /mayor a 0/);
  });

  test('no se puede crear en la estación de otra cafetería', async () => {
    await assert.rejects(
      beto.mutation('CrearMiProducto', nuevo({ puestoId: 'a0000000000040008000000000000002' })),
      /no es de tu cafetería/,
    );
  });

  test('un alumno no puede crear productos', async () => {
    await assert.rejects(ana.mutation('CrearMiProducto', nuevo()), /no es de tu cafetería/);
  });
});

describe('editar producto (HU-15)', () => {
  const MOLLETES_ID = MOLLETES;
  const TIENDITA = 'a0000000000040008000000000000003';
  const cambio = (c = {}) => ({
    id: MOLLETES_ID, nombre: 'Molletes', descripcion: 'Con frijoles',
    precio: 42, puestoId: 'a0000000000040008000000000000001', disponible: true,
    preparacionInmediata: false, tiempoPreparacionMinutos: 1, ...c,
  });

  // Molletes regresa a Guisados con su precio: los pedidos de las demás
  // pruebas son de una sola estación (Molletes y Quesadilla).
  after(async () => {
    await beto.mutation('EditarMiProducto', cambio({ precio: 40, descripcion: 'Con pico de gallo' }));
  });

  test('el encargado cambia precio, descripción y sección', async () => {
    await beto.mutation('EditarMiProducto', cambio({ puestoId: TIENDITA }));
    const { data } = await beto.query('MisProductos');
    const m = data.productos.find((p) => p.id === MOLLETES_ID);
    assert.equal(m.precio, 42);
    assert.equal(m.descripcion, 'Con frijoles');
    assert.equal(m.puesto.id, TIENDITA);
  });

  test('los pedidos anteriores conservan el precio con que se compraron', async () => {
    const res = await ana.query('MisPedidos');
    const p = res.data.pedidos.find((x) => x.id === pedidoDeAna.id);
    const d = p.detallePedidos_on_pedido.find((x) => x.producto.nombre === 'Molletes');
    assert.equal(d.precioEnElMomento, 40);
  });

  test('no se puede mover el producto a otra cafetería', async () => {
    await assert.rejects(
      beto.mutation('EditarMiProducto', cambio({ puestoId: 'a0000000000040008000000000000002' })),
      /no es de tu cafetería/,
    );
  });

  test('no se puede editar un producto de otra cafetería', async () => {
    await assert.rejects(
      beto.mutation('EditarMiProducto', cambio({ id: CAPUCHINO })),
      /no es de tu cafetería/,
    );
  });

  test('un alumno no puede editar productos', async () => {
    await assert.rejects(ana.mutation('EditarMiProducto', cambio()), /no es de tu cafetería/);
  });

  test('el servidor valida precio al editar', async () => {
    await assert.rejects(beto.mutation('EditarMiProducto', cambio({ precio: 0 })), /mayor a 0/);
  });
});

describe('disponibilidad (HU-16)', () => {
  const TORTA = 'b0000000000040008000000000000003';
  const CHILAQUILES = 'b0000000000040008000000000000001';

  test('el encargado marca un producto agotado y sale gris del carrito', async () => {
    await beto.mutation('EstablecerDisponibilidad', { id: TORTA, disponible: false });
    const { data } = await ana.query('ListarMenu');
    assert.equal(data.productos.find((p) => p.id === TORTA).disponible, false);
    const r = await ana.mutation('CrearPedido', pedido({ items: [{ productoId: TORTA, cantidad: 1 }] }));
    assert.equal(r.data._execute, 0);
    await beto.mutation('EstablecerDisponibilidad', { id: TORTA, disponible: true });
  });

  test('no se puede cambiar la disponibilidad de otra cafetería', async () => {
    await assert.rejects(
      beto.mutation('EstablecerDisponibilidad', { id: CAPUCHINO, disponible: false }),
      /no es de tu cafetería/,
    );
  });

  test('un alumno no puede cambiar la disponibilidad', async () => {
    await assert.rejects(
      ana.mutation('EstablecerDisponibilidad', { id: TORTA, disponible: false }),
      /no es de tu cafetería/,
    );
  });

  // El emulador de Functions aún no ejecuta disparadores de SQL Connect, así
  // que se llama al manejador con el mismo evento que enviaría el servicio.
  test('al agotarse, la función cancela solo los pedidos pendientes que lo incluyen', async () => {
    const { cancelarSiQuedoAgotado } = createRequire(import.meta.url)('../functions/cancelaciones.js');
    const conProducto = pedido({ items: [{ productoId: CHILAQUILES, cantidad: 1 }] });
    const sinProducto = pedido({ items: [{ productoId: HORCHATA, cantidad: 1 }] });
    await ana.mutation('CrearPedido', conProducto);
    await ana.mutation('CrearPedido', sinProducto);

    const variables = { id: CHILAQUILES, disponible: false };
    await beto.mutation('EstablecerDisponibilidad', variables);
    const evento = { data: { payload: { variables, data: {}, errors: [] } } };
    const cancelados = await cancelarSiQuedoAgotado(evento, adminDataConnect);
    assert.ok(cancelados >= 1);

    const res = await ana.query('MiPedido', { id: conProducto.id });
    assert.equal(res.data.pedidos[0].estado, 'cancelado');
    const otro = await ana.query('MiPedido', { id: sinProducto.id });
    assert.equal(otro.data.pedidos[0].estado, 'por_pagar');
    await beto.mutation('EstablecerDisponibilidad', { id: CHILAQUILES, disponible: true });
  });

  test('volver a marcarlo disponible no cancela nada', async () => {
    const { cancelarSiQuedoAgotado } = createRequire(import.meta.url)('../functions/cancelaciones.js');
    const evento = {
      data: { payload: { variables: { id: CHILAQUILES, disponible: true }, errors: [] } },
    };
    assert.equal(await cancelarSiQuedoAgotado(evento, adminDataConnect), 0);
  });
});

describe('eliminar producto (HU-17)', () => {
  const ENCHILADAS = async () => {
    const { data } = await beto.query('MisProductos');
    return data.productos.find((p) => p.nombre === 'Enchiladas').id;
  };

  test('el producto eliminado sale del menú y de la lista del encargado', async () => {
    const id = await ENCHILADAS();
    const vars = pedido({ items: [{ productoId: id, cantidad: 1 }] });
    await ana.mutation('CrearPedido', vars);

    await beto.mutation('EliminarMiProducto', { id });
    const menu = await ana.query('ListarMenu');
    assert.ok(menu.data.productos.every((p) => p.id !== id));
    const lista = await beto.query('MisProductos');
    assert.ok(lista.data.productos.every((p) => p.id !== id));

    const r = await ana.mutation('CrearPedido', pedido({ items: [{ productoId: id, cantidad: 1 }] }));
    assert.equal(r.data._execute, 0);

    const mios = await ana.query('MisPedidos');
    const anterior = mios.data.pedidos.find((p) => p.id === vars.id.replaceAll('-', ''));
    const d = anterior.detallePedidos_on_pedido[0];
    assert.equal(d.producto.nombre, 'Enchiladas');
    assert.equal(d.precioEnElMomento, 45);
  });

  test('no se puede eliminar un producto de otra cafetería', async () => {
    await assert.rejects(beto.mutation('EliminarMiProducto', { id: CAPUCHINO }), /no es de tu cafetería/);
  });

  test('un alumno no puede eliminar productos', async () => {
    await assert.rejects(ana.mutation('EliminarMiProducto', { id: MOLLETES }), /no es de tu cafetería/);
  });

  test('una estación cuyos productos se eliminaron ya se puede eliminar', async () => {
    const { data } = await beto.mutation('CrearEstacion', { nombre: 'Temporal', orden: 9 });
    const estacion = data.puesto_insert.id;
    await beto.mutation('CrearMiProducto', {
      nombre: 'Elote', precio: 25, puestoId: estacion, disponible: true,
      tiempoPreparacionMinutos: 10,
    });
    await assert.rejects(beto.mutation('EliminarEstacion', { id: estacion }));
    const lista = await beto.query('MisProductos');
    const elote = lista.data.productos.find((p) => p.nombre === 'Elote').id;
    await beto.mutation('EliminarMiProducto', { id: elote });
    await beto.mutation('EliminarEstacion', { id: estacion });
  });
});

describe('foto del producto (HU-20)', () => {
  const { subirFoto } = createRequire(import.meta.url)('../functions/fotos.js');
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');
  const archivos = new Map();
  const bucket = {
    name: 'demo-agilu.appspot.com',
    file: (ruta) => ({ save: async (datos, opciones) => archivos.set(ruta, { datos, opciones }) }),
  };
  const deps = { dataConnect: adminDataConnect, bucket };
  const uidDe = (alumno) => alumno.auth.currentUser.uid;

  test('el encargado sube la foto y el menú muestra su URL', async () => {
    const { url } = await subirFoto(
      { uid: uidDe(beto), productoId: MOLLETES, imagenBase64: JPG, tipo: 'image/jpeg' }, deps,
    );
    const ruta = `productos/${CAFETERIA}/${MOLLETES}.jpg`;
    assert.ok(archivos.has(ruta));
    assert.equal(archivos.get(ruta).opciones.contentType, 'image/jpeg');
    assert.match(url, /^https:\/\/firebasestorage\.googleapis\.com\/.+token=/);
    const { data } = await ana.query('ListarMenu');
    assert.equal(data.productos.find((p) => p.id === MOLLETES).urlDeImagen, url);
  });

  test('un alumno no puede cambiar la foto', async () => {
    await assert.rejects(
      subirFoto({ uid: uidDe(ana), productoId: MOLLETES, imagenBase64: JPG, tipo: 'image/jpeg' }, deps),
      /no es de tu cafetería/,
    );
  });

  test('no se puede cambiar la foto de un producto de otra cafetería', async () => {
    await assert.rejects(
      subirFoto({ uid: uidDe(beto), productoId: CAPUCHINO, imagenBase64: JPG, tipo: 'image/jpeg' }, deps),
      /no es de tu cafetería/,
    );
  });

  test('sin sesión se rechaza', async () => {
    await assert.rejects(
      subirFoto({ uid: undefined, productoId: MOLLETES, imagenBase64: JPG, tipo: 'image/jpeg' }, deps),
      /Inicia sesión/,
    );
  });

  test('se rechazan archivos que no son imagen, tipos no permitidos y fotos grandes', async () => {
    const base = { uid: uidDe(beto), productoId: MOLLETES };
    const texto = Buffer.from('<script>alert(1)</script>').toString('base64');
    await assert.rejects(subirFoto({ ...base, imagenBase64: texto, tipo: 'image/jpeg' }, deps), /no es una imagen válida/);
    await assert.rejects(subirFoto({ ...base, imagenBase64: JPG, tipo: 'image/gif' }, deps), /JPG o PNG/);
    const grande = Buffer.alloc(1024 * 1024 + 1, 0xff).toString('base64');
    await assert.rejects(subirFoto({ ...base, imagenBase64: grande, tipo: 'image/jpeg' }, deps), /más de 1 MB/);
    await assert.rejects(subirFoto({ ...base, productoId: "1' OR 1=1", imagenBase64: JPG, tipo: 'image/jpeg' }, deps), /Producto inválido/);
  });
});

describe('menú del día (HU-19)', () => {
  test('el alumno ve las cafeterías activas con su horario', async () => {
    const { data } = await ana.query('ListarCafeterias');
    const central = data.cafeterias.find((c) => c.id === CAFETERIA);
    for (const campo of ['aperturaMinutos', 'cierreMinutos', 'anticipacionMinutos',
      'intervaloMinutos', 'capacidadPorFranja']) {
      assert.equal(typeof central[campo], 'number', campo);
    }
    assert.equal(central.nombre, 'Cafetería central');
  });

  test('sin sesión no se ven las cafeterías', async () => {
    const anonimo = initializeApp({ projectId: 'demo-agilu', apiKey: 'demo' }, 'anonimo-hu19');
    const dc = getDataConnect(anonimo, CONECTOR);
    connectDataConnectEmulator(dc, '127.0.0.1', 9399);
    await assert.rejects(executeQuery(queryRef(dc, 'ListarCafeterias')));
    await deleteApp(anonimo);
  });
});

describe('ofertas (HU-21)', () => {
  const TORTA = 'b0000000000040008000000000000003';
  const manana = () => new Date(Date.now() + 24 * 3600 * 1000).toISOString();

  test('el encargado publica una oferta y el pedido cobra el precio promocional', async () => {
    await beto.mutation('PublicarOferta', {
      id: TORTA, precioOferta: 35, hasta: manana(), esEspecialidad: true,
    });
    const { data } = await ana.query('ListarMenu');
    const torta = data.productos.find((p) => p.id === TORTA);
    assert.equal(torta.precioOferta, 35);
    assert.equal(torta.esEspecialidad, true);

    const vars = pedido({ items: [{ productoId: TORTA, cantidad: 2 }] });
    await ana.mutation('CrearPedido', vars);
    const res = await ana.query('MiPedido', { id: vars.id });
    assert.equal(res.data.pedidos[0].montoTotal, 70);
  });

  test('una oferta vencida ya no se cobra', async () => {
    await comoAdmin('../dataconnect/agilu/mutations.gql', 'QuitarOferta', { id: TORTA }).catch(() => {});
    await adminDataConnect.executeGraphql(
      'mutation V($id: UUID!, $h: Timestamp!) { producto_update(id: $id, data: { precioOferta: 10, ofertaHasta: $h }) }',
      { variables: { id: TORTA, h: new Date(Date.now() - 60000).toISOString() } },
    );
    const vars = pedido({ items: [{ productoId: TORTA, cantidad: 1 }] });
    await ana.mutation('CrearPedido', vars);
    const res = await ana.query('MiPedido', { id: vars.id });
    assert.equal(res.data.pedidos[0].montoTotal, 50);
  });

  test('el servidor valida precio y fecha de la oferta', async () => {
    await assert.rejects(beto.mutation('PublicarOferta', {
      id: TORTA, precioOferta: 60, hasta: manana(), esEspecialidad: false,
    }), /menos que el precio normal/);
    await assert.rejects(beto.mutation('PublicarOferta', {
      id: TORTA, precioOferta: 30, hasta: new Date(Date.now() - 1000).toISOString(), esEspecialidad: false,
    }), /ya pasó/);
    await assert.rejects(beto.mutation('PublicarOferta', {
      id: TORTA, precioOferta: 0, hasta: manana(), esEspecialidad: false,
    }), /mayor a 0/);
  });

  test('solo el encargado de esa cafetería publica o quita ofertas', async () => {
    await assert.rejects(ana.mutation('PublicarOferta', {
      id: TORTA, precioOferta: 30, hasta: manana(), esEspecialidad: false,
    }), /no es de tu cafetería/);
    await assert.rejects(beto.mutation('PublicarOferta', {
      id: CAPUCHINO, precioOferta: 30, hasta: manana(), esEspecialidad: false,
    }), /no es de tu cafetería/);
    await assert.rejects(ana.mutation('QuitarOferta', { id: TORTA }), /no es de tu cafetería/);
    await beto.mutation('QuitarOferta', { id: TORTA });
    const { data } = await ana.query('ListarMenu');
    assert.equal(data.productos.find((p) => p.id === TORTA).precioOferta, null);
  });
});

describe('pedido programado (HU-10)', () => {
  const minutoUTC = (iso) => { const d = new Date(iso); return d.getUTCHours() * 60 + d.getUTCMinutes(); };
  const configurar = (c) => adminDataConnect.executeGraphql(
    `mutation C($id: UUID!, $a: Int!, $ci: Int!, $an: Int!, $i: Int!, $cap: Int!) {
       cafeteria_update(id: $id, data: { aperturaMinutos: $a, cierreMinutos: $ci,
         anticipacionMinutos: $an, intervaloMinutos: $i, capacidadPorFranja: $cap })
     }`,
    { variables: { id: CAFETERIA, a: 0, ci: 1439, an: 0, i: 1, cap: 100, ...c } },
  );
  const restaurar = () => configurar({});
  const intentar = async (vars) => {
    const r = await ana.mutation('CrearPedido', vars);
    if (r.data._execute > 0) return null;
    const d = await ana.query('DiagnosticarPedido', {
      cafeteriaId: vars.cafeteriaId, recogerA: vars.recogerA, items: vars.items,
    });
    return d.data.diagnostico.motivo;
  };

  test('respeta la anticipación mínima configurada', async () => {
    await configurar({ an: 60 });
    try {
      assert.equal(await intentar(pedido({ recogerA: pronto(10) })),
        'La hora elegida debe permitir al menos 60 minutos de anticipación y preparación.');
    } finally {
      await restaurar();
    }
  });

  test('suma el tiempo de preparación por unidad y cantidad', async () => {
    await configurar({ an: 0 });
    await actualizarPreparacionProducto(MOLLETES, false, 4);
    await actualizarPreparacionProducto(QUESADILLA, false, 7);
    const items = [
      { productoId: MOLLETES, cantidad: 2 },
      { productoId: QUESADILLA, cantidad: 1 },
    ];

    try {
      assert.equal(
        await intentar(pedido({ recogerA: pronto(10), items })),
        'La hora elegida debe permitir al menos 15 minutos de anticipación y preparación.',
      );
      const vars = pedido({ recogerA: pronto(30), items });
      assert.equal((await ana.mutation('CrearPedido', vars)).data._execute, 2);
      const { data } = await ana.query('MiPedido', { id: vars.id });
      assert.equal(data.pedidos[0].tiempoPreparacionMinutos, 15);
    } finally {
      await actualizarPreparacionProducto(MOLLETES, false, 1);
      await actualizarPreparacionProducto(QUESADILLA, false, 1);
      await restaurar();
    }
  });

  test('rechaza horas fuera del horario de la cafetería', async () => {
    const m = minutoUTC(pronto(30));
    await configurar({ a: 0, ci: Math.max(m - 20, 1) });
    assert.equal(await intentar(pedido({ recogerA: pronto(30) })),
      'La hora elegida está fuera del horario de la cafetería.');
    await restaurar();
  });

  test('solo acepta horas alineadas a las franjas', async () => {
    await configurar({ i: 15 });
    const t = new Date(pronto(10));
    const m = t.getUTCHours() * 60 + t.getUTCMinutes();
    if (m % 15 === 0) t.setUTCMinutes(t.getUTCMinutes() + 1);
    assert.notEqual(await intentar(pedido({ recogerA: t.toISOString() })), null);
    await restaurar();
  });

  test('una franja llena ya no acepta pedidos y la ocupación lo refleja', async () => {
    await configurar({ cap: 1 });
    const hora = pronto(20);
    assert.equal(await intentar(pedido({ recogerA: hora })), null);
    assert.equal(await intentar(pedido({ recogerA: hora })), 'Esa hora ya se llenó. Elige otra.');
    const { data } = await beto.query('OcupacionFranjas', { cafeteriaId: CAFETERIA });
    const f = data.franjas.find((x) => new Date(x.recogerA).getTime() === new Date(hora).getTime());
    assert.equal(f.pedidos, 1);
    assert.ok(Object.keys(f).every((k) => ['recogerA', 'pedidos'].includes(k)));
    await restaurar();
  });

  test('el diagnóstico explica productos no disponibles', async () => {
    const vars = pedido({ items: [{ productoId: CAFE_NO_DISPONIBLE, cantidad: 1 }] });
    assert.equal(await intentar(vars), 'Algún producto ya no está disponible. Revisa tu carrito.');
  });

  test('el encargado ajusta su cafetería y el servidor valida los valores', async () => {
    await beto.mutation('EditarMiCafeteria', {
      aperturaMinutos: 420, cierreMinutos: 1260, anticipacionMinutos: 30,
      intervaloMinutos: 10, capacidadPorFranja: 15, permitirInmediatos: false,
    });
    const { data } = await beto.query('MiCafeteria');
    assert.equal(data.autenticacion.usuario.cafeteria.capacidadPorFranja, 15);
    await assert.rejects(beto.mutation('EditarMiCafeteria', {
      aperturaMinutos: 900, cierreMinutos: 600, anticipacionMinutos: 30,
      intervaloMinutos: 10, capacidadPorFranja: 15, permitirInmediatos: false,
    }), /horario no es válido/);
    await assert.rejects(beto.mutation('EditarMiCafeteria', {
      aperturaMinutos: 420, cierreMinutos: 1260, anticipacionMinutos: 30,
      intervaloMinutos: 10, capacidadPorFranja: 0, permitirInmediatos: false,
    }), /capacidad/);
    await assert.rejects(ana.mutation('EditarMiCafeteria', {
      aperturaMinutos: 420, cierreMinutos: 1260, anticipacionMinutos: 0,
      intervaloMinutos: 10, capacidadPorFranja: 15, permitirInmediatos: false,
    }), /No tienes permiso/);
    await restaurar();
  });
});

describe('anticipación mínima (HU-07)', () => {
  const HORCHATA_ID = HORCHATA;
  const configurar = (an, inmediatos) => adminDataConnect.executeGraphql(
    `mutation C($id: UUID!, $an: Int!, $inm: Boolean!) {
       cafeteria_update(id: $id, data: { anticipacionMinutos: $an, permitirInmediatos: $inm })
     }`,
    { variables: { id: CAFETERIA, an, inm: inmediatos } },
  );
  const marcarInmediato = (id, valor) => adminDataConnect.executeGraphql(
    'mutation M($id: UUID!, $v: Boolean!) { producto_update(id: $id, data: { preparacionInmediata: $v }) }',
    { variables: { id, v: valor } },
  );

  test('sin la opción habilitada, ni las bebidas se aceptan antes de la anticipación', async () => {
    await configurar(60, false);
    await marcarInmediato(HORCHATA_ID, true);
    const r = await ana.mutation('CrearPedido', pedido({ recogerA: pronto(10), items: [{ productoId: HORCHATA_ID, cantidad: 1 }] }));
    assert.equal(r.data._execute, 0);
  });

  test('con la opción habilitada, un pedido solo de inmediatos se acepta sin anticipación', async () => {
    await configurar(60, true);
    const r = await ana.mutation('CrearPedido', pedido({ recogerA: pronto(10), items: [{ productoId: HORCHATA_ID, cantidad: 1 }] }));
    assert.equal(r.data._execute, 1);
  });

  test('si el pedido mezcla un platillo, vuelve a pedir la anticipación', async () => {
    await configurar(60, false);
    const items = [
      { productoId: HORCHATA_ID, cantidad: 1 },
      { productoId: MOLLETES, cantidad: 1 },
    ];
    try {
      const recogerA = pronto(10);
      const r = await ana.mutation('CrearPedido', pedido({ recogerA, items }));
      assert.equal(r.data._execute, 0);
      const d = await ana.query('DiagnosticarPedido', {
        cafeteriaId: CAFETERIA, recogerA, items,
      });
      assert.equal(
        d.data.diagnostico.motivo,
        'La hora elegida debe permitir al menos 60 minutos de anticipación y preparación.',
      );
    } finally {
      await configurar(0, false);
      await marcarInmediato(HORCHATA_ID, false);
    }
  });
});

describe('panel operativo (HU-06)', () => {
  const hoy = () => {
    const d = new Date();
    const desde = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
    return { desde: desde.toISOString(), hasta: new Date(desde.getTime() + 864e5).toISOString() };
  };
  let id;

  test('el encargado ve los pedidos de hoy de su cafetería en orden de recogida', async () => {
    const vars = pedido({ recogerA: pronto(10) });
    await ana.mutation('CrearPedido', vars);
    await pagado(vars);
    id = sinGuiones(vars.id);
    const { data } = await beto.query('PanelPedidos', hoy());
    assert.ok(data.pedidos.length > 0);
    assert.ok(data.pedidos.some((p) => p.id === id));
    assert.ok(data.pedidos.every((p) => ['pendiente', 'preparando', 'listo'].includes(p.estado)));
    const horas = data.pedidos.map((p) => new Date(p.recogerA).getTime());
    assert.deepEqual(horas, [...horas].sort((a, b) => a - b));
    const p = data.pedidos.find((x) => x.id === id);
    assert.equal(p.usuario.nombre, 'Ana');
  });

  test('un alumno no ve el panel', async () => {
    const { data } = await ana.query('PanelPedidos', hoy());
    assert.equal(data.pedidos.length, 0);
  });

  test('el pedido avanza un paso a la vez', async () => {
    const saltar = await beto.mutation('AvanzarPedido', { id, estado: 'listo' });
    assert.equal(saltar.data._execute, 0);
    const a = await beto.mutation('AvanzarPedido', { id, estado: 'preparando' });
    assert.equal(a.data._execute, 1);
    const repetir = await beto.mutation('AvanzarPedido', { id, estado: 'preparando' });
    assert.equal(repetir.data._execute, 0);
    const b = await beto.mutation('AvanzarPedido', { id, estado: 'listo' });
    assert.equal(b.data._execute, 1);
    const res = await ana.query('MiPedido', { id });
    assert.equal(res.data.pedidos[0].estado, 'listo');
  });

  test('no se aceptan otros estados ni pedidos ajenos', async () => {
    await assert.rejects(beto.mutation('AvanzarPedido', { id, estado: 'entregado' }));
    await assert.rejects(beto.mutation('AvanzarPedido', { id, estado: 'cancelado' }));
    const otro = pedido({ recogerA: pronto(10) });
    await ana.mutation('CrearPedido', otro);
    const r = await ana.mutation('AvanzarPedido', { id: otro.id, estado: 'preparando' });
    assert.equal(r.data._execute, 0);
  });
});

describe('pago anticipado (HU-08)', () => {
  const { subirComprobante } = createRequire(import.meta.url)('../functions/comprobantes.js');
  const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9]).toString('base64');
  const guardados = new Map();
  const bucket = {
    name: 'demo-agilu.appspot.com',
    file: (ruta) => ({ save: async (d) => guardados.set(ruta, d) }),
  };
  const deps = { dataConnect: adminDataConnect, bucket };
  const uidDe = (a) => a.auth.currentUser.uid;
  let vars;

  test('el pedido nace por pagar con su referencia y no entra al panel', async () => {
    vars = pedido({ recogerA: pronto(6) });
    await ana.mutation('CrearPedido', vars);
    const { data } = await ana.query('MiPedido', { id: vars.id });
    const p = data.pedidos[0];
    assert.equal(p.estado, 'por_pagar');
    assert.equal(p.referenciaPago, `AGU-${String(p.folio).padStart(5, '0')}`);
    assert.equal(p.cafeteria.clabe, '000000000000000000');
    const hoy = new Date(); hoy.setUTCHours(0, 0, 0, 0);
    const panel = await beto.query('PanelPedidos', {
      desde: hoy.toISOString(), hasta: new Date(hoy.getTime() + 864e5).toISOString(),
    });
    assert.ok(panel.data.pedidos.every((x) => x.id !== sinGuiones(vars.id)));
  });

  test('otro alumno no puede subir el comprobante de un pedido ajeno', async () => {
    await assert.rejects(
      subirComprobante({ uid: uidDe(beto), pedidoId: vars.id, imagenBase64: JPG, tipo: 'image/jpeg' }, deps),
      /no es tuyo/,
    );
  });

  test('el alumno puede reemplazar su comprobante en revisión', async () => {
    await subirComprobante({ uid: uidDe(ana), pedidoId: vars.id, imagenBase64: JPG, tipo: 'image/jpeg' }, deps);
    assert.ok([...guardados.keys()].some((k) => k.startsWith(`comprobantes/${CAFETERIA}/`)));
    const primero = (await ana.query('MiPedido', { id: vars.id })).data.pedidos[0];
    assert.equal(primero.estado, 'pago_en_revision');
    await subirComprobante({ uid: uidDe(ana), pedidoId: vars.id, imagenBase64: JPG, tipo: 'image/jpeg' }, deps);
    const reemplazado = (await ana.query('MiPedido', { id: vars.id })).data.pedidos[0];
    assert.equal(reemplazado.estado, 'pago_en_revision');
    assert.notEqual(reemplazado.comprobanteUrl, primero.comprobanteUrl);
  });

  test('el encargado ve los pagos por validar; un alumno no', async () => {
    const enc = await beto.query('PagosPorValidar');
    assert.ok(enc.data.pagos === undefined);
    assert.ok(enc.data.pedidos.some((p) => p.id === sinGuiones(vars.id)));
    const alu = await ana.query('PagosPorValidar');
    assert.equal(alu.data.pedidos.length, 0);
  });

  test('rechazar pide motivo y regresa el pedido a por pagar', async () => {
    await assert.rejects(beto.mutation('ValidarPago', { id: vars.id, aprobado: false }));
    await assert.rejects(beto.mutation('ValidarPago', { id: vars.id, aprobado: false, motivo: '   ' }));
    const r = await beto.mutation('ValidarPago', {
      id: vars.id, aprobado: false, motivo: 'La referencia no coincide',
    });
    assert.equal(r.data._execute, 1);
    const { data } = await ana.query('MiPedido', { id: vars.id });
    assert.equal(data.pedidos[0].estado, 'por_pagar');
    assert.equal(data.pedidos[0].motivoRechazoPago, 'La referencia no coincide');
  });

  test('un alumno no puede aprobar pagos', async () => {
    await subirComprobante({ uid: uidDe(ana), pedidoId: vars.id, imagenBase64: JPG, tipo: 'image/jpeg' }, deps);
    const r = await ana.mutation('ValidarPago', { id: vars.id, aprobado: true });
    assert.equal(r.data._execute, 0);
  });

  test('al aprobar, el pedido queda pagado y entra a cocina', async () => {
    const r = await beto.mutation('ValidarPago', { id: vars.id, aprobado: true });
    assert.equal(r.data._execute, 1);
    const { data } = await ana.query('MiPedido', { id: vars.id });
    assert.equal(data.pedidos[0].estado, 'pendiente');
    assert.ok(data.pedidos[0].pagadoEn);
    assert.equal(data.pedidos[0].motivoRechazoPago, null);
    const otra = await beto.mutation('ValidarPago', { id: vars.id, aprobado: true });
    assert.equal(otra.data._execute, 0);
  });
});

describe('entrega con código (HU-09)', () => {
  let vars;
  let codigo;

  test('al aprobar el pago se genera un PIN de 4 dígitos que solo ve el alumno', async () => {
    vars = pedido({ recogerA: pronto(7) });
    await ana.mutation('CrearPedido', vars);
    await pagado(vars);
    const { data } = await ana.query('MiPedido', { id: vars.id });
    codigo = data.pedidos[0].codigoEntrega;
    assert.match(codigo, /^\d{4}$/);
    const hoy = new Date(); hoy.setUTCHours(0, 0, 0, 0);
    const panel = await beto.query('PanelPedidos', {
      desde: hoy.toISOString(), hasta: new Date(hoy.getTime() + 864e5).toISOString(),
    });
    const enPanel = panel.data.pedidos.find((p) => p.id === sinGuiones(vars.id));
    assert.equal(enPanel.codigoEntrega, undefined);
  });

  test('no se entrega un pedido que todavía no está listo', async () => {
    const { data } = await beto.mutation('EntregarPedido', { id: vars.id, codigo });
    assert.equal(data.resultado, null);
  });

  test('un código equivocado suma intento y no entrega', async () => {
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'listo' });
    const malo = codigo === '0000' ? '1111' : '0000';
    const { data } = await beto.mutation('EntregarPedido', { id: vars.id, codigo: malo });
    assert.equal(data.resultado.estado, 'listo');
    assert.equal(data.resultado.intentos, 1);
  });

  test('un alumno no puede entregar pedidos aunque sepa el código', async () => {
    const { data } = await ana.mutation('EntregarPedido', { id: vars.id, codigo });
    assert.equal(data.resultado, null);
  });

  test('con el código correcto queda entregado y no se puede volver a usar', async () => {
    const { data } = await beto.mutation('EntregarPedido', { id: vars.id, codigo });
    assert.equal(data.resultado.estado, 'entregado');
    const otra = await beto.mutation('EntregarPedido', { id: vars.id, codigo });
    assert.equal(otra.data.resultado, null);
    const mio = await ana.query('MiPedido', { id: vars.id });
    assert.equal(mio.data.pedidos[0].estado, 'entregado');
    assert.ok(mio.data.pedidos[0].entregadoEn);
  });

  test('tras 5 códigos equivocados el pedido se bloquea', async () => {
    const otro = pedido({ recogerA: pronto(8) });
    await ana.mutation('CrearPedido', otro);
    await pagado(otro);
    await beto.mutation('AvanzarPedido', { id: otro.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: otro.id, estado: 'listo' });
    const bueno = (await ana.query('MiPedido', { id: otro.id })).data.pedidos[0].codigoEntrega;
    const malo = bueno === '0000' ? '1111' : '0000';
    for (let i = 0; i < 5; i++) {
      await beto.mutation('EntregarPedido', { id: otro.id, codigo: malo });
    }
    const { data } = await beto.mutation('EntregarPedido', { id: otro.id, codigo: bueno });
    assert.equal(data.resultado, null);
  });
});

describe('sistema de confianza (HU-23)', () => {
  const { cerrarDia } = createRequire(import.meta.url)('../functions/cierre.js');
  let dani;

  const listoYVencido = async (alumno) => {
    const vars = pedido({ recogerA: pronto(10) });
    await alumno.mutation('CrearPedido', vars);
    await pagado(vars);
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'listo' });
    await adminDataConnect.executeGraphql(
      'mutation V($id: UUID!, $t: Timestamp!) { pedido_update(id: $id, data: { recogerA: $t }) }',
      { variables: { id: vars.id, t: new Date(Date.now() - 3600e3).toISOString() } },
    );
    return vars;
  };

  before(async () => {
    dani = await alumno('dani');
    await dani.mutation('CrearPerfil', { nombre: 'Dani' });
  });

  after(async () => {
    await signOut(dani.auth);
    await deleteApp(dani.app);
  });

  test('el encargado marca un pedido listo y vencido como no recogido', async () => {
    const vars = await listoYVencido(dani);
    const r = await beto.mutation('MarcarNoRecogido', { id: vars.id });
    assert.equal(r.data._execute, 1);
    const { data } = await dani.query('MiConfianza');
    assert.equal(data.confianza.noRecogidos, 1);
  });

  test('no se puede marcar un pedido que todavía no llega a su hora', async () => {
    const vars = pedido({ recogerA: pronto(30) });
    await dani.mutation('CrearPedido', vars);
    await pagado(vars);
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'listo' });
    const r = await beto.mutation('MarcarNoRecogido', { id: vars.id });
    assert.equal(r.data._execute, 0);
  });

  test('un alumno no puede marcar pedidos', async () => {
    const vars = await listoYVencido(dani);
    const r = await dani.mutation('MarcarNoRecogido', { id: vars.id });
    assert.equal(r.data._execute, 0);
  });

  test('el cierre del día marca lo no recogido y cancela lo que nunca se pagó', async () => {
    const sinPagar = pedido({ recogerA: pronto(10) });
    await dani.mutation('CrearPedido', sinPagar);
    await adminDataConnect.executeGraphql(
      'mutation V($id: UUID!, $t: Timestamp!) { pedido_update(id: $id, data: { recogerA: $t }) }',
      { variables: { id: sinPagar.id, t: new Date(Date.now() - 3600e3).toISOString() } },
    );
    const r = await cerrarDia(adminDataConnect);
    assert.ok(r.noRecogidos >= 1);
    assert.ok(r.sinPagar >= 1);
    const { data } = await dani.query('MiPedido', { id: sinPagar.id });
    assert.equal(data.pedidos[0].estado, 'cancelado');
    const c = await dani.query('MiConfianza');
    assert.equal(c.data.confianza.noRecogidos, 2);
  });

  test('con 3 pedidos sin recoger ya no puede pedir y el diagnóstico lo explica', async () => {
    const vars = await listoYVencido(dani);
    await beto.mutation('MarcarNoRecogido', { id: vars.id });
    const nuevo = pedido({ recogerA: pronto(5) });
    const r = await dani.mutation('CrearPedido', nuevo);
    assert.equal(r.data._execute, 0);
    const d = await dani.query('DiagnosticarPedido', {
      cafeteriaId: CAFETERIA, recogerA: nuevo.recogerA, items: nuevo.items,
    });
    assert.match(d.data.diagnostico.motivo, /3 pedidos sin recoger/);
  });

  test('a los demás alumnos no les afecta', async () => {
    const r = await ana.mutation('CrearPedido', pedido({ recogerA: pronto(5) }));
    assert.equal(r.data._execute, 2);
  });
});

describe('aviso de pedido listo (HU-05)', () => {
  const { avisarPedidoListo } = createRequire(import.meta.url)('../functions/avisos.js');
  const TOKEN_ANA = 'token-de-prueba-ana-'.padEnd(40, 'x');
  const enviados = [];
  const messaging = {
    sendEachForMulticast: async (m) => {
      enviados.push(m);
      return {
        successCount: m.tokens.filter((t) => !t.startsWith('viejo')).length,
        responses: m.tokens.map((t) => (t.startsWith('viejo')
          ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
          : { success: true })),
      };
    },
  };

  test('el alumno registra su dispositivo; tokens o plataformas raros se rechazan', async () => {
    await ana.mutation('RegistrarDispositivo', { token: TOKEN_ANA, plataforma: 'android' });
    await assert.rejects(ana.mutation('RegistrarDispositivo', { token: 'corto', plataforma: 'android' }), /Token inválido/);
    await assert.rejects(ana.mutation('RegistrarDispositivo', { token: TOKEN_ANA, plataforma: 'nevera' }));
  });

  test('al marcar listo se avisa al dueño del pedido y se guarda la notificación', async () => {
    const vars = pedido({ recogerA: pronto(9) });
    await ana.mutation('CrearPedido', vars);
    await pagado(vars);
    await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'preparando' });
    const r = await beto.mutation('AvanzarPedido', { id: vars.id, estado: 'listo' });

    await adminDataConnect.executeGraphql(
      'mutation T($u: UUID!) { dispositivoToken_upsert(data: { token: "viejo-token-invalido-000000000000", plataforma: "android", usuario: { id: $u } }) }',
      { variables: { u: (await ana.query('MiPerfil')).data.autenticacion.usuario.id } },
    );
    const evento = { data: { payload: { variables: { id: vars.id, estado: 'listo' }, data: r.data, errors: [] } } };
    const n = await avisarPedidoListo(evento, { dataConnect: adminDataConnect, messaging });
    assert.equal(n, 1);
    const ultimo = enviados.at(-1);
    assert.ok(ultimo.tokens.includes(TOKEN_ANA));
    assert.match(ultimo.notification.body, /AGU-\d{5}/);

    const { data } = await ana.query('MisNotificaciones');
    assert.equal(data.notificacions[0].titulo, 'Tu pedido está listo');
    const otros = await beto.query('MisNotificaciones');
    assert.equal(otros.data.notificacions.length, 0);
  });

  test('los tokens inválidos se borran después del envío', async () => {
    const res = await adminDataConnect.executeGraphql(
      'query { dispositivoTokens(where: { token: { startsWith: "viejo" } }) { token } }',
    );
    assert.equal(res.data.dispositivoTokens.length, 0);
  });

  test('pasar a preparando no avisa', async () => {
    const antes = enviados.length;
    const evento = { data: { payload: { variables: { id: CAFETERIA, estado: 'preparando' }, data: { _execute: 1 }, errors: [] } } };
    assert.equal(await avisarPedidoListo(evento, { dataConnect: adminDataConnect, messaging }), 0);
    assert.equal(enviados.length, antes);
  });

  test('al cerrar sesión se olvida el dispositivo', async () => {
    await ana.mutation('OlvidarDispositivo', { token: TOKEN_ANA });
    const res = await adminDataConnect.executeGraphql(
      'query T($t: String!) { dispositivoToken(key: { token: $t }) { token } }', { variables: { t: TOKEN_ANA } },
    );
    assert.equal(res.data.dispositivoToken, null);
  });
});

describe('reporte de la cafetería (HU-11)', () => {
  const periodo = () => ({
    desde: new Date(Date.now() - 2 * 864e5).toISOString(),
    hasta: new Date(Date.now() + 864e5).toISOString(),
  });

  test('el encargado ve pedidos, ingresos y no recogidos de su cafetería', async () => {
    const { data } = await beto.query('ReporteCafeteria', periodo());
    assert.equal(data.filas.length, 1);
    const central = data.filas[0];
    assert.equal(sinGuiones(central.cafeteriaId), CAFETERIA);
    assert.ok(central.pedidos > 0);
    assert.ok(central.entregados >= 1);
    assert.ok(central.noRecogidos >= 2);
    assert.ok(central.cancelados >= 1);
    assert.ok(central.ingresos > 0);
    assert.ok(central.montoNoRecogido > 0);
    assert.ok(data.filas.every((f) => Object.keys(f).every((k) => !/usuario|correo|nombre$/i.test(k))));
  });

  test('un periodo sin pedidos regresa ceros', async () => {
    const { data } = await beto.query('ReporteCafeteria', {
      desde: '2020-01-01T00:00:00Z', hasta: '2020-01-02T00:00:00Z',
    });
    assert.ok(data.filas.every((f) => f.pedidos === 0 && f.ingresos === 0));
  });

  test('sin el permiso reporte.ver no se ve el reporte', async () => {
    assert.equal((await ana.query('ReporteCafeteria', periodo())).data.filas.length, 0);
  });
});

describe('catálogo', () => {
  test('un alumno no puede crear productos ni puestos', async () => {
    await assert.rejects(
      ana.mutation('CrearPuesto', { nombre: 'Falso', cafeteriaId: CAFETERIA }),
    );
    await assert.rejects(
      ana.mutation('CrearProducto', {
        nombre: 'Gratis', precio: 0, cantidadEnStock: 1, categoria: 'X',
        puestoId: 'a0000000000040008000000000000002',
      }),
    );
  });
});

describe('administrador y personal', () => {
  let admin;
  let luis;
  let eva;
  let pedidoListo;

  before(async () => {
    admin = await alumno('admin');
    luis = await alumno('luis');
    eva = await alumno('eva');
    await admin.mutation('CrearPerfil', { nombre: 'Admin' });
    await luis.mutation('CrearPerfil', { nombre: 'Luis' });
    await eva.mutation('CrearPerfil', { nombre: 'Eva' });
    // El primer administrador se nombra desde la consola.
    await comoAdmin('../dataconnect/agilu/mutations.gql', 'AsignarRol', {
      correo: 'admin@utng.edu.mx', rol: 'admin',
    });
    pedidoListo = pedido();
    await ana.mutation('CrearPedido', pedidoListo);
    await pagado(pedidoListo);
  });

  after(async () => {
    for (const a of [admin, luis, eva]) {
      await signOut(a.auth);
      await deleteApp(a.app);
    }
  });

  test('solo el administrador ve cafeterías y personal', async () => {
    const a = await admin.query('CafeteriasAdmin');
    assert.ok(a.data.cafeterias.some((c) => sinGuiones(c.id) === CAFETERIA));
    const p = await admin.query('PersonalAdmin');
    assert.ok(p.data.personal.some((m) => m.correo === 'beto@utng.edu.mx' && m.rol === 'encargado'));
    for (const u of [ana, beto]) {
      assert.equal((await u.query('CafeteriasAdmin')).data.cafeterias.length, 0);
      assert.equal((await u.query('PersonalAdmin')).data.personal.length, 0);
    }
  });

  test('el administrador crea y desactiva una cafetería; nadie más puede', async () => {
    const r = await admin.mutation('CrearCafeteriaAdmin', { nombre: 'Kiosco', ubicacion: 'Gimnasio' });
    const id = r.data.cafeteria_insert.id;
    await admin.mutation('EditarCafeteriaAdmin', { id, nombre: 'Kiosco', ubicacion: 'Gimnasio', activa: false });
    const { data } = await admin.query('CafeteriasAdmin');
    assert.equal(data.cafeterias.find((c) => sinGuiones(c.id) === sinGuiones(id)).activa, false);
    await assert.rejects(admin.mutation('CrearCafeteriaAdmin', { nombre: '   ' }));
    await assert.rejects(ana.mutation('CrearCafeteriaAdmin', { nombre: 'Pirata' }));
    await assert.rejects(beto.mutation('EditarCafeteriaAdmin', { id, nombre: 'X', activa: true }));
  });

  test('el administrador asigna roles; encargado y empleado exigen cafetería activa', async () => {
    const sinCafeteria = await admin.mutation('AsignarRolAdmin', { correo: 'luis@utng.edu.mx', rol: 'empleado' });
    assert.equal(sinCafeteria.data.resultado, null);
    const ok = await admin.mutation('AsignarRolAdmin', {
      correo: 'LUIS@utng.edu.mx', rol: 'empleado', cafeteriaId: CAFETERIA,
    });
    assert.ok(ok.data.resultado);
    const { data } = await luis.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.rol.nombre, 'empleado');
    assert.equal(data.autenticacion.usuario.cafeteria.id, CAFETERIA);
    const inexistente = await admin.mutation('AsignarRolAdmin', { correo: 'luis@utng.edu.mx', rol: 'superusuario' });
    assert.equal(inexistente.data.resultado, null);
  });

  test('el administrador no puede cambiar su propio rol y los demás no asignan roles', async () => {
    const r = await admin.mutation('AsignarRolAdmin', { correo: 'admin@utng.edu.mx', rol: 'alumno' });
    assert.equal(r.data.resultado, null);
    const a = await ana.mutation('AsignarRolAdmin', { correo: 'ana@utng.edu.mx', rol: 'admin' });
    assert.equal(a.data.resultado, null);
    const b = await beto.mutation('AsignarRolAdmin', { correo: 'eva@utng.edu.mx', rol: 'encargado', cafeteriaId: CAFETERIA });
    assert.equal(b.data.resultado, null);
    assert.equal((await eva.query('MiPerfil')).data.autenticacion.usuario.rol.nombre, 'alumno');
  });

  test('el empleado atiende pedidos pero no pagos, menú ni ajustes', async () => {
    const { data } = await luis.query('PanelPedidos', {
      desde: new Date(Date.now() - 864e5).toISOString(),
      hasta: new Date(Date.now() + 864e5).toISOString(),
    });
    assert.ok(data.pedidos.some((p) => p.id === sinGuiones(pedidoListo.id)));
    const r = await luis.mutation('AvanzarPedido', { id: pedidoListo.id, estado: 'preparando' });
    assert.equal(r.data._execute, 1);

    assert.equal((await luis.query('PagosPorValidar')).data.pedidos.length, 0);
    await assert.rejects(luis.mutation('CrearEstacion', { nombre: 'Falsa', orden: 9 }));
    await assert.rejects(luis.mutation('EditarMiCafeteria', {
      aperturaMinutos: 0, cierreMinutos: 1439, anticipacionMinutos: 0,
      intervaloMinutos: 15, capacidadPorFranja: 10, permitirInmediatos: false,
    }));
    assert.equal((await luis.query('MiPersonal')).data.personal.length, 0);
  });

  test('el encargado da de alta y quita empleados de su cafetería', async () => {
    const alta = await beto.mutation('AgregarEmpleado', { correo: 'eva@utng.edu.mx' });
    assert.ok(alta.data.resultado);
    const { data } = await beto.query('MiPersonal');
    const correos = data.personal.map((m) => m.correo);
    assert.deepEqual(correos.sort(), ['beto@utng.edu.mx', 'eva@utng.edu.mx', 'luis@utng.edu.mx']);

    const baja = await beto.mutation('QuitarEmpleado', { usuarioId: alta.data.resultado.usuarioId });
    assert.ok(baja.data.resultado);
    assert.equal((await eva.query('MiPerfil')).data.autenticacion.usuario.rol.nombre, 'alumno');
  });

  test('el encargado no puede ascender a otros roles ni tocar cuentas con rol', async () => {
    for (const correo of ['admin@utng.edu.mx', 'beto@utng.edu.mx', 'nadie@utng.edu.mx']) {
      const r = await beto.mutation('AgregarEmpleado', { correo });
      assert.equal(r.data.resultado, null, correo);
    }
    const yo = (await beto.query('MiPersonal')).data.personal.find((m) => m.rol === 'encargado');
    const r = await beto.mutation('QuitarEmpleado', { usuarioId: yo.usuarioId });
    assert.equal(r.data.resultado, null);
  });

  test('un alumno o un empleado no dan de alta personal', async () => {
    assert.equal((await ana.mutation('AgregarEmpleado', { correo: 'eva@utng.edu.mx' })).data.resultado, null);
    assert.equal((await luis.mutation('AgregarEmpleado', { correo: 'eva@utng.edu.mx' })).data.resultado, null);
    const luisId = (await admin.query('PersonalAdmin')).data.personal
      .find((m) => m.correo === 'luis@utng.edu.mx').usuarioId;
    assert.equal((await ana.mutation('QuitarEmpleado', { usuarioId: luisId })).data.resultado, null);
  });
});

describe('mi cuenta', () => {
  test('el alumno edita su nombre y teléfono; el servidor los valida', async () => {
    await ana.mutation('EditarMiPerfil', { nombre: 'Ana López', telefono: '4181112233' });
    const { data } = await ana.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.nombre, 'Ana López');
    assert.equal(data.autenticacion.usuario.numeroDeTelefono, '4181112233');
    await assert.rejects(ana.mutation('EditarMiPerfil', { nombre: 'A' }));
    await assert.rejects(ana.mutation('EditarMiPerfil', { nombre: 'Ana', telefono: 'abc' }));
  });

  test('un alumno sin pedidos en curso elimina su cuenta y sus datos', async () => {
    const gil = await alumno('gil');
    await gil.mutation('CrearPerfil', { nombre: 'Gil Soto', telefono: '4189998877' });
    const antes = await gil.query('MiPerfil');
    const usuarioId = antes.data.autenticacion.usuario.id;
    await gil.mutation('EliminarMiCuenta');
    const { data } = await gil.query('MiPerfil');
    assert.equal(data.autenticacion, null);
    const anonimo = await adminDataConnect.executeGraphql(
      'query U($id: UUID!) { usuario(id: $id) { nombre numeroDeTelefono } }',
      { variables: { id: usuarioId } },
    );
    assert.equal(anonimo.data.usuario.nombre, 'Cuenta eliminada');
    assert.equal(anonimo.data.usuario.numeroDeTelefono, null);
    await signOut(gil.auth);
    await deleteApp(gil.app);
  });

  test('no se elimina con pedidos en curso ni si la cuenta es del personal', async () => {
    const hugo = await alumno('hugo');
    await hugo.mutation('CrearPerfil', { nombre: 'Hugo Paz' });
    await hugo.mutation('CrearPedido', pedido());
    await assert.rejects(hugo.mutation('EliminarMiCuenta'), /pedidos en curso/);
    assert.ok((await hugo.query('MiPerfil')).data.autenticacion);
    await assert.rejects(beto.mutation('EliminarMiCuenta'), /personal/);
    assert.ok((await beto.query('MiPerfil')).data.autenticacion);
    await signOut(hugo.auth);
    await deleteApp(hugo.app);
  });
});

describe('bandeja de avisos', () => {
  async function avisoPara(quien, titulo) {
    const { data } = await quien.query('MiPerfil');
    await adminDataConnect.executeGraphql(
      'mutation A($u: UUID!, $t: String!) { notificacion_insert(data: { titulo: $t, mensaje: "Pasa por tu pedido", usuario: { id: $u } }) }',
      { variables: { u: data.autenticacion.usuario.id, t: titulo } },
    );
  }

  test('cada usuario ve solo sus avisos y los marca como leídos', async () => {
    await avisoPara(ana, 'Tu pedido está listo');
    await avisoPara(beto, 'Aviso de Beto');

    const deAna = (await ana.query('MisNotificaciones')).data.notificacions;
    assert.ok(deAna.some((n) => n.titulo === 'Tu pedido está listo' && n.leido === false));
    assert.ok(deAna.every((n) => n.titulo !== 'Aviso de Beto'));

    await ana.mutation('MarcarAvisosLeidos');
    const despues = (await ana.query('MisNotificaciones')).data.notificacions;
    assert.ok(despues.every((n) => n.leido));

    const deBeto = (await beto.query('MisNotificaciones')).data.notificacions;
    assert.ok(deBeto.some((n) => n.titulo === 'Aviso de Beto' && n.leido === false));
  });
});

describe('cancelar pedido', () => {
  const estadoDe = async (quien, id) =>
    (await quien.query('MiPedido', { id })).data.pedidos[0].estado;

  test('el alumno cancela su pedido por pagar', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    const r = await ana.mutation('CancelarMiPedido', { id: p.id });
    assert.equal(r.data.resultado.pagado, false);
    assert.equal(await estadoDe(ana, p.id), 'cancelado');
  });

  test('un pedido pagado que espera cocina se cancela e indica reembolso', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await pagado(p);
    const r = await ana.mutation('CancelarMiPedido', { id: p.id });
    assert.equal(r.data.resultado.pagado, true);
    const { data } = await ana.query('MiPedido', { id: p.id });
    assert.equal(data.pedidos[0].estado, 'cancelado');
    assert.equal(data.pedidos[0].codigoEntrega, null);
  });

  test('en preparación ya no se cancela', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await pagado(p);
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'preparando' });
    const r = await ana.mutation('CancelarMiPedido', { id: p.id });
    assert.equal(r.data.resultado, null);
    assert.equal(await estadoDe(ana, p.id), 'preparando');
  });

  test('nadie cancela un pedido ajeno', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    assert.equal((await beto.mutation('CancelarMiPedido', { id: p.id })).data.resultado, null);
    assert.equal(await estadoDe(ana, p.id), 'por_pagar');
  });
});

describe('historial del encargado', () => {
  const rango = () => ({
    desde: new Date(Date.now() - 2 * 864e5).toISOString(),
    hasta: new Date(Date.now() + 864e5).toISOString(),
  });

  test('el encargado ve los pedidos terminados de su cafetería', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await ana.mutation('CancelarMiPedido', { id: p.id });
    const { data } = await beto.query('HistorialPedidos', rango());
    assert.ok(data.pedidos.some((x) => x.id === sinGuiones(p.id) && x.estado === 'cancelado'));
    assert.ok(data.pedidos.every((x) => ['entregado', 'cancelado', 'no_recogido'].includes(x.estado)));
  });

  test('un alumno no ve el historial de la cafetería', async () => {
    const { data } = await ana.query('HistorialPedidos', rango());
    assert.equal(data.pedidos.length, 0);
  });
});

describe('almacenamiento en Supabase: ligar archivos', () => {
  const uidDe = (quien) => quien.auth.currentUser.uid;

  test('el alumno liga y puede reemplazar el comprobante de su carpeta', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    const ruta = `${uidDe(ana)}/${p.id}-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.jpg`;
    const r = await ana.mutation('EnviarComprobante', { pedidoId: p.id, ruta });
    assert.equal(r.data.resultado.estado, 'pago_en_revision');
    const { data } = await ana.query('MiPedido', { id: p.id });
    assert.equal(data.pedidos[0].comprobanteUrl, ruta);
    const nuevaRuta = `${uidDe(ana)}/${p.id}-bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb.jpg`;
    const reemplazado = await ana.mutation('EnviarComprobante', { pedidoId: p.id, ruta: nuevaRuta });
    assert.equal(reemplazado.data.resultado.estado, 'pago_en_revision');
    const actualizado = await ana.query('MiPedido', { id: p.id });
    assert.equal(actualizado.data.pedidos[0].comprobanteUrl, nuevaRuta);
  });

  test('no se acepta una ruta fuera de la carpeta propia ni con ..', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await assert.rejects(ana.mutation('EnviarComprobante', { pedidoId: p.id, ruta: `${uidDe(beto)}/x.jpg` }));
    await assert.rejects(ana.mutation('EnviarComprobante', { pedidoId: p.id, ruta: `${uidDe(ana)}/../x.jpg` }));
  });

  test('nadie liga un comprobante a un pedido ajeno', async () => {
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    const r = await beto.mutation('EnviarComprobante', { pedidoId: p.id, ruta: `${uidDe(beto)}/x.jpg` });
    assert.equal(r.data.resultado, null);
  });

  test('solo el encargado de la cafetería liga una foto de su carpeta a un producto', async () => {
    const url = (uid) => `https://abc.supabase.co/storage/v1/object/public/productos/${uid}/f.jpg`;
    await beto.mutation('GuardarFotoProducto', { id: MOLLETES, url: url(uidDe(beto)) });
    const { data } = await ana.query('ListarMenu');
    const molletes = JSON.stringify(data).includes(url(uidDe(beto)));
    assert.ok(molletes);
    await assert.rejects(ana.mutation('GuardarFotoProducto', { id: MOLLETES, url: url(uidDe(ana)) }));
    await assert.rejects(beto.mutation('GuardarFotoProducto', { id: MOLLETES, url: url(uidDe(ana)) }));
    await assert.rejects(beto.mutation('GuardarFotoProducto', { id: MOLLETES, url: 'https://otro.sitio/f.jpg' }));
    await assert.rejects(beto.mutation('GuardarFotoProducto', { id: CAPUCHINO, url: url(uidDe(beto)) }));
  });
});

describe('registro como empleado', () => {
  let rosa;
  let nico;

  before(async () => {
    rosa = await alumno('rosa');
    nico = await alumno('nico');
  });

  after(async () => {
    for (const a of [rosa, nico]) {
      await signOut(a.auth);
      await deleteApp(a.app);
    }
  });

  test('sin sesión se ven solo nombres de cafeterías activas', async () => {
    const app = initializeApp({ projectId: 'demo-agilu', apiKey: 'demo' }, 'sin-sesion');
    const dc = getDataConnect(app, CONECTOR);
    connectDataConnectEmulator(dc, '127.0.0.1', 9399);
    const { data } = await executeQuery(queryRef(dc, 'CafeteriasParaRegistro'));
    assert.ok(data.cafeterias.some((c) => c.id === CAFETERIA));
    assert.ok(data.cafeterias.every((c) => Object.keys(c).sort().join() === 'id,nombre,ubicacion'));
    await deleteApp(app);
  });

  test('quien solicita trabajo no queda como alumno y espera aprobación', async () => {
    await assert.rejects(rosa.mutation('CrearPerfilEmpleado', { nombre: 'R', cafeteriaId: CAFETERIA }));
    await rosa.mutation('CrearPerfilEmpleado', { nombre: 'Rosa Medina', telefono: '4181231234', cafeteriaId: CAFETERIA });
    const { data } = await rosa.query('MiPerfil');
    assert.equal(data.autenticacion.usuario.rol, null);
    assert.equal(data.autenticacion.usuario.solicitudEmpleo_on_usuario.cafeteria.nombre, 'Cafetería central');
  });

  test('mientras espera no puede hacer pedidos', async () => {
    const { data } = await rosa.mutation('CrearPedido', pedido());
    assert.equal(data._execute, 0);
    const d = await rosa.query('DiagnosticarPedido', {
      cafeteriaId: CAFETERIA, recogerA: enUnaHora(), items: pedido().items,
    });
    assert.equal(d.data.diagnostico.motivo, 'Tu cuenta de empleado está en espera de aprobación.');
  });

  test('solo el encargado de esa cafetería ve y resuelve la solicitud', async () => {
    const { data } = await beto.query('SolicitudesPendientes');
    const deRosa = data.solicitudEmpleos.find((s) => s.usuario.nombre === 'Rosa Medina');
    assert.ok(deRosa);
    assert.equal(deRosa.usuario.numeroDeTelefono, '4181231234');
    assert.equal((await ana.query('SolicitudesPendientes')).data.solicitudEmpleos.length, 0);
    assert.equal((await ana.mutation('RechazarSolicitud', { usuarioId: deRosa.usuario.id })).data.solicitudEmpleo_deleteMany, 0);
    await assert.rejects(ana.mutation('AprobarSolicitud', { usuarioId: deRosa.usuario.id }));

    await beto.mutation('AprobarSolicitud', { usuarioId: deRosa.usuario.id });
    const perfil = (await rosa.query('MiPerfil')).data.autenticacion.usuario;
    assert.equal(perfil.rol.nombre, 'empleado');
    assert.equal(perfil.cafeteria.id, CAFETERIA);
    assert.equal(perfil.solicitudEmpleo_on_usuario, null);
    await assert.rejects(beto.mutation('AprobarSolicitud', { usuarioId: deRosa.usuario.id }), /ya no existe/);
  });

  test('una cafetería inactiva no recibe solicitudes; rechazar borra la solicitud', async () => {
    await adminDataConnect.executeGraphql(
      'mutation I($id: UUID!) { cafeteria_update(id: $id, data: { activa: false }) }',
      { variables: { id: BARRA } },
    );
    await assert.rejects(nico.mutation('CrearPerfilEmpleado', { nombre: 'Nico Ruiz', cafeteriaId: BARRA }), /no está disponible/);
    await adminDataConnect.executeGraphql(
      'mutation A($id: UUID!) { cafeteria_update(id: $id, data: { activa: true }) }',
      { variables: { id: BARRA } },
    );
    await nico.mutation('CrearPerfilEmpleado', { nombre: 'Nico Ruiz', cafeteriaId: CAFETERIA });
    const nicoId = (await nico.query('MiPerfil')).data.autenticacion.usuario.id;
    assert.equal((await beto.mutation('RechazarSolicitud', { usuarioId: nicoId })).data.solicitudEmpleo_deleteMany, 1);
    const u = (await nico.query('MiPerfil')).data.autenticacion.usuario;
    assert.equal(u.rol, null);
    assert.equal(u.solicitudEmpleo_on_usuario, null);
  });
});

describe('puntos rojos (MisPendientes)', () => {
  const pendientes = async (quien) => (await quien.query('MisPendientes')).data.pendientes;

  test('el encargado ve los pagos por validar de su cafetería y el alumno no', async () => {
    const antes = await pendientes(beto);
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await adminDataConnect.executeGraphql(
      'mutation R($id: UUID!) { pedido_update(id: $id, data: { estado: "pago_en_revision" }) }',
      { variables: { id: p.id } },
    );
    const despues = await pendientes(beto);
    assert.equal(despues.rol, 'encargado');
    assert.equal(despues.pagos, antes.pagos + 1);
    const deAna = await pendientes(ana);
    assert.equal(deAna.pagos, 0);
    assert.equal(deAna.enEspera, 0);
    assert.equal(deAna.solicitudes, 0);
  });

  test('el alumno ve sus pedidos listos y sus avisos sin leer', async () => {
    const antes = await pendientes(ana);
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await pagado(p);
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'listo' });
    const { data } = await ana.query('MiPerfil');
    await adminDataConnect.executeGraphql(
      'mutation N($u: UUID!) { notificacion_insert(data: { titulo: "Listo", mensaje: "x", usuario: { id: $u } }) }',
      { variables: { u: data.autenticacion.usuario.id } },
    );
    const despues = await pendientes(ana);
    assert.equal(despues.listos, antes.listos + 1);
    assert.equal(despues.avisos, antes.avisos + 1);
  });
});

describe('pago al recoger y adeudos', () => {
  let paco;
  const confianza = async () => (await paco.query('MiConfianza')).data.confianza;
  const alRecoger = (c = {}) => pedido({ pagoAlRecoger: true, ...c });
  const marcarNoRecogido = async (p) => {
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'listo' });
    await adminDataConnect.executeGraphql(
      'mutation R($id: UUID!, $t: Timestamp!) { pedido_update(id: $id, data: { recogerA: $t }) }',
      { variables: { id: p.id, t: new Date(Date.now() - 36e5).toISOString() } },
    );
    const r = await beto.mutation('MarcarNoRecogido', { id: p.id });
    assert.equal(r.data._execute, 1);
  };
  const pagadoHace = (id, dias) => adminDataConnect.executeGraphql(
    'mutation P($id: UUID!, $t: Timestamp!) { pedido_update(id: $id, data: { pagadoEn: $t }) }',
    { variables: { id, t: new Date(Date.now() - dias * 864e5 - 6e4).toISOString() } },
  );

  before(async () => {
    paco = await alumno('paco');
    await paco.mutation('CrearPerfil', { nombre: 'Paco' });
  });

  after(async () => {
    await signOut(paco.auth);
    await deleteApp(paco.app);
  });

  test('con 100 de confianza paga al recoger: entra a cocina y cuenta como adeudo', async () => {
    assert.equal((await confianza()).puntos, 100);
    const p = alRecoger();
    const r = await paco.mutation('CrearPedido', p);
    assert.equal(r.data._execute, 2);
    const { data } = await paco.query('MiPedido', { id: p.id });
    const mio = data.pedidos[0];
    assert.equal(mio.estado, 'pendiente');
    assert.equal(mio.esCredito, true);
    assert.match(mio.codigoEntrega, /^[0-9]{4}$/);
    assert.equal(mio.pagadoEn, null);
    const c = await confianza();
    assert.equal(c.adeudo, mio.montoTotal);
    assert.equal(c.creditosAbiertos, 1);
    assert.equal(c.puntos, 80);

    // Solo uno a la vez.
    const otro = alRecoger();
    assert.equal((await paco.mutation('CrearPedido', otro)).data._execute, 0);
    const d = await paco.query('DiagnosticarPedido', {
      cafeteriaId: otro.cafeteriaId, recogerA: otro.recogerA, items: otro.items, pagoAlRecoger: true,
    });
    assert.match(d.data.diagnostico.motivo, /Ya tienes un pedido para pagar al recoger/);

    // Entregar con el código es cobrarlo.
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'preparando' });
    await beto.mutation('AvanzarPedido', { id: p.id, estado: 'listo' });
    const e = await beto.mutation('EntregarPedido', { id: p.id, codigo: mio.codigoEntrega });
    assert.equal(e.data.resultado.estado, 'entregado');
    const pagado = (await paco.query('MiPedido', { id: p.id })).data.pedidos[0];
    assert.ok(pagado.pagadoEn);
    const despues = await confianza();
    assert.equal(despues.adeudo, 0);
    assert.equal(despues.creditosAbiertos, 0);
    assert.equal(despues.puntos, 100);
  });

  test('si no lo recoge baja la confianza y el adeudo sigue hasta cobrarlo', async () => {
    const p = alRecoger();
    await paco.mutation('CrearPedido', p);
    await marcarNoRecogido(p);
    let c = await confianza();
    assert.equal(c.puntos, 80);
    assert.equal(c.noRecogidos, 1);
    assert.ok(c.adeudo > 0);

    // Ya no puede pagar al recoger, pero sí pagar por transferencia.
    assert.equal((await paco.mutation('CrearPedido', alRecoger())).data._execute, 0);
    assert.equal((await paco.mutation('CrearPedido', pedido())).data._execute, 2);

    // Un adeudo sin pagar no se recupera con el tiempo.
    await adminDataConnect.executeGraphql(
      'mutation R($id: UUID!, $t: Timestamp!) { pedido_update(id: $id, data: { recogerA: $t }) }',
      { variables: { id: p.id, t: new Date(Date.now() - 10 * 864e5).toISOString() } },
    );
    assert.equal((await confianza()).puntos, 80);

    // Solo el encargado de la cafetería ve y cobra el adeudo.
    const lista = (await beto.query('AdeudosPorCobrar')).data.pedidos;
    assert.ok(lista.some((x) => x.id === sinGuiones(p.id) && x.usuario.nombre === 'Paco'));
    assert.equal((await paco.query('AdeudosPorCobrar')).data.pedidos.length, 0);
    await assert.rejects(paco.mutation('CobrarAdeudo', { id: p.id }));
    await beto.mutation('CobrarAdeudo', { id: p.id });
    await assert.rejects(beto.mutation('CobrarAdeudo', { id: p.id }));

    c = await confianza();
    assert.equal(c.adeudo, 0);
    assert.equal(c.puntos, 80);

    // Ya pagado, se recupera 5 puntos por día.
    await pagadoHace(p.id, 2);
    assert.equal((await confianza()).puntos, 90);
    await pagadoHace(p.id, 4);
    assert.equal((await confianza()).puntos, 100);
    assert.equal((await paco.mutation('CrearPedido', alRecoger())).data._execute, 2);
  });

  test('con menos de 100 no puede pagar al recoger y se le dice por qué', async () => {
    const quique = await alumno('quique');
    await quique.mutation('CrearPerfil', { nombre: 'Quique' });
    const p = pedido();
    await quique.mutation('CrearPedido', p);
    await pagado(p);
    await marcarNoRecogido(p);
    const c = (await quique.query('MiConfianza')).data.confianza;
    assert.equal(c.puntos, 80);
    assert.equal(c.adeudo, 0);
    const otro = alRecoger();
    assert.equal((await quique.mutation('CrearPedido', otro)).data._execute, 0);
    const d = await quique.query('DiagnosticarPedido', {
      cafeteriaId: otro.cafeteriaId, recogerA: otro.recogerA, items: otro.items, pagoAlRecoger: true,
    });
    assert.match(d.data.diagnostico.motivo, /100 de confianza/);
    await signOut(quique.auth);
    await deleteApp(quique.app);
  });
});

describe('estación del empleado', () => {
  let memo;
  let jugos;
  let crepas;
  let memoId;
  let nuevo;
  const OTRA_CAFETERIA = 'a0000000000040008000000000000002';

  before(async () => {
    memo = await alumno('memo');
    await memo.mutation('CrearPerfil', { nombre: 'Memo' });
    const alta = await beto.mutation('AgregarEmpleado', { correo: 'memo@utng.edu.mx' });
    memoId = alta.data.resultado.usuarioId;
    jugos = (await beto.mutation('CrearEstacion', { nombre: 'Jugos', orden: 20 })).data.puesto_insert.id;
    crepas = (await beto.mutation('CrearEstacion', { nombre: 'Crepas', orden: 21 })).data.puesto_insert.id;
  });

  after(async () => {
    await signOut(memo.auth);
    await deleteApp(memo.app);
  });

  test('sin estación asignada el empleado no ve ni cambia estaciones o productos', async () => {
    assert.equal((await memo.query('MisEstaciones')).data.puestos.length, 0);
    assert.equal((await memo.query('MisProductos')).data.productos.length, 0);
    await assert.rejects(memo.mutation('ActivarEstacion', { id: jugos, activo: false }));
  });

  test('el encargado asigna una estación de su cafetería solo a sus empleados', async () => {
    const r = await beto.mutation('AsignarEstacion', { usuarioId: memoId, estacionId: jugos });
    assert.ok(r.data.resultado);
    const yo = (await memo.query('MiPerfil')).data.autenticacion.usuario;
    assert.equal(yo.puesto.id, jugos);
    const fila = (await beto.query('MiPersonal')).data.personal.find((m) => m.correo === 'memo@utng.edu.mx');
    assert.equal(fila.estacion, 'Jugos');

    const otra = await beto.mutation('AsignarEstacion', { usuarioId: memoId, estacionId: OTRA_CAFETERIA });
    assert.equal(otra.data.resultado, null);
    const anaId = (await ana.query('MiPerfil')).data.autenticacion.usuario.id;
    const aAlumno = await beto.mutation('AsignarEstacion', { usuarioId: anaId, estacionId: jugos });
    assert.equal(aAlumno.data.resultado, null);
    const solo = await memo.mutation('AsignarEstacion', { usuarioId: memoId, estacionId: crepas });
    assert.equal(solo.data.resultado, null);
    assert.equal((await memo.query('MiPerfil')).data.autenticacion.usuario.puesto.id, jugos);
  });

  test('el empleado activa y desactiva su estación, pero no otras ni la renombra', async () => {
    await memo.mutation('ActivarEstacion', { id: jugos, activo: false });
    const { data } = await memo.query('MisEstaciones');
    assert.deepEqual(data.puestos.map((p) => [p.id, p.activo]), [[jugos, false]]);
    await memo.mutation('ActivarEstacion', { id: jugos, activo: true });

    await assert.rejects(memo.mutation('ActivarEstacion', { id: crepas, activo: false }));
    await assert.rejects(memo.mutation('EditarEstacion', { id: jugos, nombre: 'Otra', orden: 1, activo: true }));
    await assert.rejects(memo.mutation('EliminarEstacion', { id: crepas }));
    await assert.rejects(ana.mutation('ActivarEstacion', { id: jugos, activo: false }));

    await beto.mutation('ActivarEstacion', { id: crepas, activo: false });
    const b = await beto.query('MisEstaciones');
    assert.equal(b.data.puestos.find((p) => p.id === crepas).activo, false);
    await beto.mutation('ActivarEstacion', { id: crepas, activo: true });
  });

  test('el empleado da de alta productos solo en su estación', async () => {
    const datos = { nombre: 'Jugo verde', precio: 30, disponible: true, tiempoPreparacionMinutos: 10 };
    const r = await memo.mutation('CrearMiProducto', { ...datos, puestoId: jugos });
    nuevo = r.data.producto_insert.id;
    await assert.rejects(memo.mutation('CrearMiProducto', { ...datos, puestoId: crepas }));
    await assert.rejects(memo.mutation('CrearMiProducto', { ...datos, puestoId: OTRA_CAFETERIA }));

    const { data } = await memo.query('MisProductos');
    assert.ok(data.productos.length >= 1);
    assert.ok(data.productos.every((p) => p.puesto.id === jugos));
    assert.ok(data.productos.some((p) => p.id === nuevo));
    assert.ok((await beto.query('MisProductos')).data.productos.some((p) => p.id === nuevo));
  });

  test('el empleado cambia la disponibilidad, edita y pone foto solo en su estación', async () => {
    await memo.mutation('EstablecerDisponibilidad', { id: nuevo, disponible: false });
    const p = (await memo.query('MisProductos')).data.productos.find((x) => x.id === nuevo);
    assert.equal(p.disponible, false);
    await assert.rejects(memo.mutation('EstablecerDisponibilidad', { id: MOLLETES, disponible: false }));

    const cambio = { id: nuevo, nombre: 'Jugo verde grande', precio: 35, disponible: true };
    await memo.mutation('EditarMiProducto', { ...cambio, puestoId: jugos });
    await assert.rejects(memo.mutation('EditarMiProducto', { ...cambio, puestoId: crepas }));
    await assert.rejects(memo.mutation('EditarMiProducto', { ...cambio, id: MOLLETES, puestoId: jugos }));

    const uid = memo.auth.currentUser.uid;
    const url = `https://x.supabase.co/storage/v1/object/public/productos/${uid}/jugo.jpg`;
    await memo.mutation('GuardarFotoProducto', { id: nuevo, url });
    const conFoto = (await memo.query('MisProductos')).data.productos.find((x) => x.id === nuevo);
    assert.equal(conFoto.urlDeImagen, url);
    await assert.rejects(memo.mutation('GuardarFotoProducto', {
      id: MOLLETES, url: `https://x.supabase.co/storage/v1/object/public/productos/${uid}/m.jpg`,
    }));

    await assert.rejects(memo.mutation('EliminarMiProducto', { id: nuevo }));
    await assert.rejects(memo.mutation('PublicarOferta', {
      id: nuevo, precioOferta: 10, hasta: new Date(Date.now() + 864e5).toISOString(), esEspecialidad: false,
    }));
  });

  test('al dejar de ser empleado pierde la estación', async () => {
    await beto.mutation('QuitarEmpleado', { usuarioId: memoId });
    assert.equal((await memo.query('MiPerfil')).data.autenticacion.usuario.puesto, null);
    assert.equal((await memo.query('MisEstaciones')).data.puestos.length, 0);
    await assert.rejects(memo.mutation('ActivarEstacion', { id: jugos, activo: false }));
  });
});

describe('roles y permisos', () => {
  let jefa;
  let caja;
  let cajero;

  const roles = async (quien) => (await quien.query('RolesAdmin')).data.roles;
  const rolDe = async (nombre) => (await roles(jefa)).find((r) => r.nombre === nombre);
  const cambiar = async (rolId, codigo, activo, quien = jefa) => {
    const op = activo ? 'DarPermisoAdmin' : 'QuitarPermisoAdmin';
    return (await quien.mutation(op, { rolId, codigo })).data._execute;
  };
  const panel = (quien) => quien.query('PanelPedidos', {
    desde: new Date(Date.now() - 864e5).toISOString(),
    hasta: new Date(Date.now() + 864e5).toISOString(),
  });

  before(async () => {
    jefa = await alumno('jefa');
    caja = await alumno('caja');
    await jefa.mutation('CrearPerfil', { nombre: 'Jefa' });
    await caja.mutation('CrearPerfil', { nombre: 'Caja' });
    await comoAdmin('../dataconnect/agilu/mutations.gql', 'AsignarRol', {
      correo: 'jefa@utng.edu.mx', rol: 'admin',
    });
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    await pagado(p);
  });

  after(async () => {
    for (const a of [jefa, caja]) {
      await signOut(a.auth);
      await deleteApp(a.app);
    }
  });

  test('el catálogo tiene los permisos y los roles de sistema los suyos', async () => {
    const { data } = await ana.query('PermisosDisponibles');
    assert.deepEqual(data.permisos.map((p) => p.codigoAccion), [
      'admin.gestionar', 'cafeteria.configurar', 'catalogo.gestionar', 'estacion.propia',
      'pagos.validar', 'pedidos.atender', 'personal.gestionar', 'reporte.ver',
    ]);
    assert.deepEqual((await rolDe('empleado')).permisos, ['estacion.propia', 'pedidos.atender']);
    assert.deepEqual((await rolDe('admin')).permisos, ['admin.gestionar']);
    assert.deepEqual((await rolDe('alumno')).permisos, []);
    assert.ok((await rolDe('encargado')).permisos.includes('reporte.ver'));
    assert.equal(await rolDe('beneficiaria'), undefined);
    const { data: perfil } = await beto.query('MiPerfil');
    assert.ok(perfil.autenticacion.usuario.rol.rolPermisos_on_rol
      .some((x) => x.permiso.codigoAccion === 'pagos.validar'));
  });

  test('solo el administrador ve y cambia roles', async () => {
    assert.equal((await roles(ana)).length, 0);
    assert.equal((await roles(beto)).length, 0);
    assert.equal((await beto.mutation('CrearRolAdmin', { nombre: 'pirata' })).data.resultado, null);
    const enc = await rolDe('encargado');
    assert.equal(await cambiar(enc.id, 'admin.gestionar', true, beto), 0);
    assert.ok(!(await rolDe('encargado')).permisos.includes('admin.gestionar'));
  });

  test('el administrador crea un rol y sus permisos deciden lo que puede hacer', async () => {
    await assert.rejects(jefa.mutation('CrearRolAdmin', { nombre: 'Con Espacios' }));
    const r = await jefa.mutation('CrearRolAdmin', { nombre: 'cajero', descripcion: 'Cobra en caja' });
    cajero = r.data.resultado.rolId;
    assert.equal((await jefa.mutation('CrearRolAdmin', { nombre: 'cajero' })).data.resultado, null);
    assert.equal(await cambiar(cajero, 'pedidos.atender', true), 1);
    assert.equal(await cambiar(cajero, 'pagos.validar', true), 1);
    assert.equal(await cambiar(cajero, 'pagos.validar', true), 0);
    assert.deepEqual((await rolDe('cajero')).permisos, ['pagos.validar', 'pedidos.atender']);

    // Con permisos de cafetería el rol exige cafetería.
    const sin = await jefa.mutation('AsignarRolAdmin', { correo: 'caja@utng.edu.mx', rol: 'cajero' });
    assert.equal(sin.data.resultado, null);
    const ok = await jefa.mutation('AsignarRolAdmin', {
      correo: 'caja@utng.edu.mx', rol: 'cajero', cafeteriaId: CAFETERIA,
    });
    assert.ok(ok.data.resultado);

    assert.ok((await panel(caja)).data.pedidos.length > 0);
    assert.equal((await caja.query('MisPendientes')).data.pendientes.rol, 'cajero');
    await assert.rejects(caja.mutation('CrearEstacion', { nombre: 'Falsa', orden: 9 }));
    assert.equal((await caja.query('MiPersonal')).data.personal.length, 0);

    assert.equal(await cambiar(cajero, 'pedidos.atender', false), 1);
    assert.equal((await panel(caja)).data.pedidos.length, 0);
    assert.deepEqual((await rolDe('cajero')).permisos, ['pagos.validar']);
  });

  test('el alumno no lleva permisos y el admin no pierde el suyo', async () => {
    const alumnoRol = await rolDe('alumno');
    assert.equal(await cambiar(alumnoRol.id, 'pedidos.atender', true), 0);
    const adminRol = await rolDe('admin');
    assert.equal(await cambiar(adminRol.id, 'admin.gestionar', false), 0);
    assert.ok((await rolDe('admin')).permisos.includes('admin.gestionar'));
    assert.equal(await cambiar(cajero, 'no.existe', true), 0);
  });

  test('los roles de sistema y los roles con cuentas no se borran', async () => {
    for (const nombre of ['alumno', 'empleado', 'encargado', 'admin']) {
      const r = await jefa.mutation('EliminarRolAdmin', { rolId: (await rolDe(nombre)).id });
      assert.equal(r.data.resultado, null, nombre);
    }
    assert.equal((await jefa.mutation('EliminarRolAdmin', { rolId: cajero })).data.resultado, null);
    await jefa.mutation('EditarRolAdmin', { rolId: cajero, descripcion: 'Solo caja' });
    assert.equal((await rolDe('cajero')).descripcion, 'Solo caja');

    await jefa.mutation('AsignarRolAdmin', { correo: 'caja@utng.edu.mx', rol: 'alumno' });
    assert.ok((await jefa.mutation('EliminarRolAdmin', { rolId: cajero })).data.resultado);
    assert.equal(await rolDe('cajero'), undefined);
  });
});

describe('cobro por estación', () => {
  let tere;
  let rita;
  const enRevision = (id) => adminDataConnect.executeGraphql(
    'mutation R($id: UUID!) { pedido_update(id: $id, data: { estado: "pago_en_revision" }) }',
    { variables: { id } },
  );
  const deGuisados = (c = {}) => pedido({ items: [{ productoId: MOLLETES, cantidad: 1 }], ...c });
  const deTiendita = (c = {}) => pedido({ items: [{ productoId: HORCHATA, cantidad: 1 }], ...c });

  before(async () => {
    tere = await alumno('tere');
    rita = await alumno('rita');
    await tere.mutation('CrearPerfil', { nombre: 'Tere' });
    await rita.mutation('CrearPerfil', { nombre: 'Rita' });
    // Rol propio que solo cobra, asignado a la estación Tiendita.
    const { data } = await adminDataConnect.executeGraphql(
      'query P { permisos(where: { codigoAccion: { eq: "pagos.validar" } }) { id } }',
    );
    const rol = await adminDataConnect.executeGraphql(
      'mutation R { rol_insert(data: { nombre: "caja_estacion" }) }',
    );
    await adminDataConnect.executeGraphql(
      'mutation L($r: UUID!, $p: UUID!) { rolPermiso_insert(data: { rolId: $r, permisoId: $p }) }',
      { variables: { r: rol.data.rol_insert.id, p: data.permisos[0].id } },
    );
    await comoAdmin('../dataconnect/agilu/mutations.gql', 'AsignarRol', {
      correo: 'tere@utng.edu.mx', rol: 'caja_estacion', cafeteriaId: CAFETERIA,
    });
    const teresa = (await tere.query('MiPerfil')).data.autenticacion.usuario.id;
    const r = await beto.mutation('AsignarEstacion', { usuarioId: teresa, estacionId: TIENDITA_ID });
    assert.ok(r.data.resultado);
  });

  after(async () => {
    for (const a of [tere, rita]) {
      await signOut(a.auth);
      await deleteApp(a.app);
    }
  });

  test('un pedido es de una sola estación y el carrito se agrupa', async () => {
    const mezclado = pedido({ items: [{ productoId: MOLLETES, cantidad: 1 }, { productoId: HORCHATA, cantidad: 1 }] });
    assert.equal((await ana.mutation('CrearPedido', mezclado)).data._execute, 0);

    const grupo = randomUUID();
    const a = deGuisados({ grupo });
    const b = deTiendita({ grupo });
    assert.equal((await ana.mutation('CrearPedido', a)).data._execute, 1);
    assert.equal((await ana.mutation('CrearPedido', b)).data._execute, 1);
    const pa = (await ana.query('MiPedido', { id: a.id })).data.pedidos[0];
    const pb = (await ana.query('MiPedido', { id: b.id })).data.pedidos[0];
    assert.equal(pa.puesto.nombre, 'Guisados');
    assert.equal(pb.puesto.nombre, 'Tiendita');
    assert.equal(pa.grupoCompra, pb.grupoCompra);
    assert.notEqual(pa.referenciaPago, pb.referenciaPago);
  });

  test('cada estación puede tener su propia cuenta de cobro', async () => {
    await beto.mutation('EditarCobroEstacion', {
      id: TIENDITA_ID, banco: 'Banco Tiendita', clabe: '012345678901234567', titular: 'Tiendita UTNG',
    });
    const p = deTiendita();
    await ana.mutation('CrearPedido', p);
    const t = (await ana.query('MiPedido', { id: p.id })).data.pedidos[0];
    assert.equal(t.puesto.banco, 'Banco Tiendita');
    assert.equal(t.puesto.clabe, '012345678901234567');
    await assert.rejects(beto.mutation('EditarCobroEstacion', { id: TIENDITA_ID, clabe: '123' }));
    await assert.rejects(tere.mutation('EditarCobroEstacion', { id: TIENDITA_ID, banco: 'Otro' }));
    const e = (await beto.query('MisEstaciones')).data.puestos.find((x) => x.id === TIENDITA_ID);
    assert.equal(e.titular, 'Tiendita UTNG');
  });

  test('la caja de una estación valida solo sus pagos y el encargado todos', async () => {
    const a = deGuisados();
    const b = deTiendita();
    await ana.mutation('CrearPedido', a);
    await ana.mutation('CrearPedido', b);
    await enRevision(a.id);
    await enRevision(b.id);

    const deTere = (await tere.query('PagosPorValidar')).data.pedidos.map((x) => x.id);
    assert.ok(deTere.includes(sinGuiones(b.id)));
    assert.ok(!deTere.includes(sinGuiones(a.id)));
    assert.equal((await tere.mutation('ValidarPago', { id: a.id, aprobado: true })).data._execute, 0);
    assert.equal((await tere.mutation('ValidarPago', { id: b.id, aprobado: true })).data._execute, 1);

    const deBeto = (await beto.query('PagosPorValidar')).data.pedidos;
    assert.ok(deBeto.some((x) => x.id === sinGuiones(a.id) && x.puesto.nombre === 'Guisados'));
    assert.equal((await beto.mutation('ValidarPago', { id: a.id, aprobado: true })).data._execute, 1);
  });

  test('pagar al recoger vale para todo el carrito, no para otra compra', async () => {
    const grupo = randomUUID();
    const r1 = await rita.mutation('CrearPedido', deGuisados({ grupo, pagoAlRecoger: true }));
    const r2 = await rita.mutation('CrearPedido', deTiendita({ grupo, pagoAlRecoger: true }));
    assert.equal(r1.data._execute, 1);
    assert.equal(r2.data._execute, 1);
    const c = (await rita.query('MiConfianza')).data.confianza;
    assert.equal(c.creditosAbiertos, 2);
    const otra = await rita.mutation('CrearPedido', deGuisados({ grupo: randomUUID(), pagoAlRecoger: true }));
    assert.equal(otra.data._execute, 0);
  });
});

describe('existencias', () => {
  let gelatina;
  const existencias = async (id) =>
    (await beto.query('MisProductos')).data.productos.find((p) => p.id === id).cantidadEnStock;
  const pide = (cantidad) => pedido({ items: [{ productoId: gelatina, cantidad }] });

  before(async () => {
    const r = await beto.mutation('CrearMiProducto', {
      nombre: 'Gelatina', precio: 12, puestoId: 'a0000000000040008000000000000001',
      disponible: true, preparacionInmediata: true, controlarStock: true,
      cantidadEnStock: 3, tiempoPreparacionMinutos: 0,
    });
    gelatina = r.data.producto_insert.id;
  });

  test('el menú muestra las existencias de los productos que las controlan', async () => {
    const { data } = await ana.query('ListarMenu');
    const g = data.productos.find((p) => p.id === gelatina);
    assert.equal(g.controlarStock, true);
    assert.equal(g.cantidadEnStock, 3);
    const molletes = data.productos.find((p) => p.id === MOLLETES);
    assert.equal(molletes.controlarStock, false);
  });

  test('al pedir se descuentan y no se vende más de lo que hay', async () => {
    const primero = pide(2);
    assert.equal((await ana.mutation('CrearPedido', primero)).data._execute, 1);
    assert.equal(await existencias(gelatina), 1);

    const demasiado = pide(2);
    assert.equal((await ana.mutation('CrearPedido', demasiado)).data._execute, 0);
    const d = await ana.query('DiagnosticarPedido', {
      cafeteriaId: CAFETERIA, recogerA: demasiado.recogerA, items: demasiado.items,
    });
    assert.equal(d.data.diagnostico.motivo, 'Solo quedan 1 de Gelatina.');
    assert.equal(await existencias(gelatina), 1);

    // Cancelar regresa las existencias.
    assert.equal((await ana.mutation('CancelarPedido', { id: primero.id })).data._execute, 1);
    assert.equal(await existencias(gelatina), 3);
    assert.equal((await ana.mutation('CancelarPedido', { id: primero.id })).data._execute, 0);
    assert.equal(await existencias(gelatina), 3);
  });

  test('sin existencias se explica que se agotó', async () => {
    await beto.mutation('EditarMiProducto', {
      id: gelatina, nombre: 'Gelatina', precio: 12, puestoId: 'a0000000000040008000000000000001',
      disponible: true, preparacionInmediata: true, controlarStock: true,
      cantidadEnStock: 0, tiempoPreparacionMinutos: 0,
    });
    const p = pide(1);
    assert.equal((await ana.mutation('CrearPedido', p)).data._execute, 0);
    const d = await ana.query('DiagnosticarPedido', {
      cafeteriaId: CAFETERIA, recogerA: p.recogerA, items: p.items,
    });
    assert.equal(d.data.diagnostico.motivo, 'Se agotó Gelatina. Quítalo de tu carrito.');
  });

  test('los productos sin control no cambian sus existencias y nadie ajeno cancela', async () => {
    const antes = await existencias(MOLLETES);
    const p = pedido();
    await ana.mutation('CrearPedido', p);
    assert.equal(await existencias(MOLLETES), antes);
    assert.equal((await beto.mutation('CancelarPedido', { id: p.id })).data._execute, 0);
    await assert.rejects(beto.mutation('EditarMiProducto', {
      id: gelatina, nombre: 'Gelatina', precio: 12, puestoId: 'a0000000000040008000000000000001',
      disponible: true, preparacionInmediata: true, cantidadEnStock: -1,
      tiempoPreparacionMinutos: 0,
    }));
  });
});

describe('preferencias de avisos', () => {
  test('cada quien elige sus avisos y empiezan encendidos', async () => {
    const antes = (await ana.query('MiPerfil')).data.autenticacion.usuario;
    assert.equal(antes.avisoPedidoListo, true);
    assert.equal(antes.avisoPagos, true);
    await ana.mutation('EditarMisAvisos', { pedidoListo: false, pagos: true, personal: true });
    const despues = (await ana.query('MiPerfil')).data.autenticacion.usuario;
    assert.equal(despues.avisoPedidoListo, false);
    // Solo cambia a quien tiene la sesión.
    assert.equal((await beto.query('MiPerfil')).data.autenticacion.usuario.avisoPedidoListo, true);
    await ana.mutation('EditarMisAvisos', { pedidoListo: true, pagos: true, personal: true });
  });
});
