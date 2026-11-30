const test = require('node:test');
const assert = require('node:assert/strict');

const { avisarCambioRecogida } = require('./avisos');

const event = {
  data: {
    payload: {
      variables: { id: 'pedido-1', estado: 'preparando' },
      data: { _execute: 1 },
    },
  },
};

test('avisa al alumno una vez si la hora cambia al iniciar preparación', async () => {
  const llamadas = [];
  const dataConnect = {
    async executeGraphql(query, options) {
      llamadas.push({ query, options });
      if (query.includes('query DestinoCambioRecogida')) {
        return {
          data: {
            pedido: {
              id: 'pedido-1',
              folio: 12,
              estado: 'preparando',
              recogerA: '2026-11-10T18:30:00.000Z',
              recogidaAjustada: true,
              cafeteria: {
                nombre: 'Central',
                zonaHoraria: 'America/Mexico_City',
              },
              usuario: { avisoPedidoListo: true },
            },
          },
        };
      }
      if (query.includes('mutation ReclamarAvisoCambioRecogida')) {
        return { data: { pedido_update: { id: 'pedido-1' } } };
      }
      if (query.includes('query Alumno')) {
        return {
          data: {
            pedido: {
              usuario: {
                id: 'alumno-1',
                dispositivoTokens_on_usuario: [{ token: 'token-1' }],
              },
            },
          },
        };
      }
      return { data: { notificacion_insert: { id: 'notificacion-1' } } };
    },
  };
  const mensajes = [];
  const messaging = {
    async sendEachForMulticast(message) {
      mensajes.push(message);
      return { successCount: 1, responses: [{ success: true }] };
    },
  };

  assert.equal(
    await avisarCambioRecogida(event, { dataConnect, messaging }),
    1,
  );
  assert.equal(mensajes[0].data.evento, 'hora_recogida_actualizada');
  assert.match(mensajes[0].notification.body, /12:30/);
  assert.equal(
    llamadas.some((x) =>
      x.query.includes('mutation ReclamarAvisoCambioRecogida'),
    ),
    true,
  );
});

test('no envía el aviso si la hora no cambió o el reclamo ya fue procesado',
    async () => {
  let enviar = false;
  const dataConnect = {
    async executeGraphql(query) {
      if (query.includes('query DestinoCambioRecogida')) {
        return {
          data: {
            pedido: {
              id: 'pedido-1',
              folio: 12,
              estado: 'preparando',
              recogerA: '2026-11-10T18:30:00.000Z',
              recogidaAjustada: true,
              cafeteria: { nombre: 'Central', zonaHoraria: 'UTC' },
              usuario: { avisoPedidoListo: true },
            },
          },
        };
      }
      if (query.includes('mutation ReclamarAvisoCambioRecogida')) {
        return { data: { pedido_update: null } };
      }
      return { data: {} };
    },
  };
  const messaging = {
    async sendEachForMulticast() {
      enviar = true;
      return { successCount: 1, responses: [{ success: true }] };
    },
  };

  assert.equal(
    await avisarCambioRecogida(event, { dataConnect, messaging }),
    0,
  );
  assert.equal(enviar, false);
});
