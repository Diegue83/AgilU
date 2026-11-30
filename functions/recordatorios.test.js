const test = require('node:test');
const assert = require('node:assert/strict');

const { avisarPreparacionPendiente } = require('./recordatorios');

const personal = [
  {
    id: 'u1',
    puestoId: 'estacion-1',
    avisoPedidoListo: true,
    rol: { rolPermisos_on_rol: [{ permiso: { codigoAccion: 'pedidos.atender' } }] },
    dispositivoTokens_on_usuario: [{ token: 't1' }],
  },
  {
    id: 'u2',
    puestoId: null,
    avisoPedidoListo: true,
    rol: { rolPermisos_on_rol: [{ permiso: { codigoAccion: 'pedidos.atender' } }] },
    dispositivoTokens_on_usuario: [{ token: 't2' }],
  },
  {
    id: 'u3',
    puestoId: 'estacion-2',
    avisoPedidoListo: true,
    rol: { rolPermisos_on_rol: [{ permiso: { codigoAccion: 'pedidos.atender' } }] },
    dispositivoTokens_on_usuario: [{ token: 't3' }],
  },
];

const pedido = {
  id: 'pedido-1',
  folio: 12,
  recogerA: '2026-11-10T12:00:00.000Z',
  tiempoPreparacionMinutos: 30,
  puestoId: 'estacion-1',
  cafeteria: { nombre: 'Central', usuarios_on_cafeteria: personal },
};

test('notifica una sola vez al personal autorizado cuando vence el inicio', async () => {
  const llamadas = [];
  const dataConnect = {
    async executeGraphql(query, options) {
      llamadas.push({ query, options });
      if (query.includes('query PedidosPendientes')) {
        return { data: { pedidos: [pedido] } };
      }
      if (query.includes('mutation ReclamarRecordatorio')) {
        return { data: { pedido_update: { id: pedido.id } } };
      }
      return { data: { notificacion_insertMany: 2 } };
    },
  };
  const mensajes = [];
  const messaging = {
    async sendEachForMulticast(message) {
      mensajes.push(message);
      return {
        successCount: 2,
        responses: [{ success: true }, { success: true }],
      };
    },
  };

  const enviados = await avisarPreparacionPendiente(
    dataConnect,
    messaging,
    new Date('2026-11-10T11:30:00.000Z'),
  );

  assert.equal(enviados, 2);
  assert.deepEqual(mensajes[0].tokens, ['t1', 't2']);
  assert.equal(mensajes[0].data.evento, 'recordatorio_preparacion');
  assert.equal(
    llamadas.find((x) => x.query.includes('mutation GuardarAvisosPreparacion'))
      .options.variables.avisos.length,
    2,
  );
});

test('omite pedidos cuyo inicio estimado aún no llega y los ya reclamados', async () => {
  const dataConnect = {
    async executeGraphql(query) {
      if (query.includes('query PedidosPendientes')) {
        return {
          data: {
            pedidos: [
              { ...pedido, recogerA: '2026-11-10T12:31:00.000Z' },
              pedido,
            ],
          },
        };
      }
      return { data: { pedido_update: null } };
    },
  };
  const messaging = {
    async sendEachForMulticast() {
      assert.fail('No debe enviar avisos para pedidos no reclamados.');
    },
  };

  assert.equal(
    await avisarPreparacionPendiente(
      dataConnect,
      messaging,
      new Date('2026-11-10T11:30:00.000Z'),
    ),
    0,
  );
});
