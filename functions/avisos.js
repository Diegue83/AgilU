// HU-05: cuando el encargado marca un pedido como listo, se avisa al alumno
// en todos sus dispositivos y se guarda el aviso en Notificacion.
const DESTINO = `
  query DestinoAviso($id: UUID!) {
    pedido(id: $id) {
      folio
      estado
      recogerA
      recogidaAjustada
      cafeteria {
        nombre
        zonaHoraria
      }
      usuario {
        id
        dispositivoTokens_on_usuario {
          token
        }
      }
    }
  }
`;

const GUARDAR = `
  mutation GuardarAviso($usuario: UUID!, $pedido: UUID!, $titulo: String!, $mensaje: String!) {
    notificacion_insert(data: {
      usuarioId: $usuario, pedidoId: $pedido, titulo: $titulo, mensaje: $mensaje
    })
  }
`;

const BORRAR_TOKENS = `
  mutation BorrarTokens($tokens: [String!]!) {
    dispositivoToken_deleteMany(where: { token: { in: $tokens } })
  }
`;

const TOKEN_INVALIDO = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
]);

const DESTINO_CAMBIO_RECOGIDA = `
  query DestinoCambioRecogida($id: UUID!) {
    pedido(id: $id) {
      id
      folio
      estado
      recogerA
      recogidaAjustada
      cafeteria { nombre zonaHoraria }
      usuario {
        avisoPedidoListo
        dispositivoTokens_on_usuario { token }
      }
    }
  }
`;

const RECLAMAR_CAMBIO_RECOGIDA = `
  mutation ReclamarAvisoCambioRecogida($id: UUID!) {
    pedido_update(first: {
      where: {
        id: { eq: $id }
        estado: { eq: "preparando" }
        recogidaAjustada: { eq: true }
        avisoCambioRecogidaEnviado: { eq: false }
      }
    }, data: { avisoCambioRecogidaEnviado: true }) {
      id
    }
  }
`;

/**
 * Devuelve cuántos dispositivos recibieron el aviso. Los tokens que FCM
 * reporta como inválidos se borran para no volver a usarlos.
 */
async function avisarPedidoListo(event, { dataConnect, messaging }) {
  const { variables, data, errors } = event.data.payload;
  if (errors && errors.length) return 0;
  if (!variables || variables.estado !== 'listo') return 0;
  if (!data || !data._execute) return 0;

  const res = await dataConnect.executeGraphql(DESTINO, { variables: { id: variables.id } });
  const pedido = res.data.pedido;
  if (!pedido || pedido.estado !== 'listo') return 0;

  const folio = `AGU-${String(pedido.folio).padStart(5, '0')}`;
  const titulo = 'Tu pedido está listo';
  const mensaje = `Pasa por ${folio} a ${pedido.cafeteria.nombre}. Ten a la mano tu código de entrega.`;
  await dataConnect.executeGraphql(GUARDAR, {
    variables: { usuario: pedido.usuario.id, pedido: variables.id, titulo, mensaje },
  });

  const tokens = pedido.usuario.dispositivoTokens_on_usuario.map((d) => d.token);
  if (tokens.length === 0) return 0;
  const envio = await messaging.sendEachForMulticast({
    tokens,
    notification: { title: titulo, body: mensaje },
    data: { pedidoId: variables.id, tipo: 'pedido_listo' },
    android: { priority: 'high' },
  });

  const invalidos = envio.responses
    .map((r, i) => (!r.success && TOKEN_INVALIDO.has(r.error?.code) ? tokens[i] : null))
    .filter(Boolean);
  if (invalidos.length) {
    await dataConnect.executeGraphql(BORRAR_TOKENS, { variables: { tokens: invalidos } });
  }
  return envio.successCount;
}

async function avisarCambioRecogida(event, { dataConnect, messaging }) {
  const { variables, data, errors } = event.data.payload;
  if (errors && errors.length) return 0;
  if (!variables || variables.estado !== 'preparando' || !data?._execute) {
    return 0;
  }

  const res = await dataConnect.executeGraphql(DESTINO_CAMBIO_RECOGIDA, {
    variables: { id: variables.id },
  });
  const pedido = res.data.pedido;
  if (
    !pedido ||
    pedido.estado !== 'preparando' ||
    pedido.recogidaAjustada !== true
  ) {
    return 0;
  }

  const reclamo = await dataConnect.executeGraphql(
    RECLAMAR_CAMBIO_RECOGIDA,
    { variables: { id: pedido.id } },
  );
  if (!reclamo.data.pedido_update) return 0;

  const hora = new Intl.DateTimeFormat('es-MX', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: pedido.cafeteria.zonaHoraria || 'America/Mexico_City',
  }).format(new Date(pedido.recogerA));
  const folio = `AGU-${String(pedido.folio).padStart(5, '0')}`;
  const titulo = 'Hora de recogida actualizada';
  const mensaje = `La hora estimada de ${folio} cambió a las ${hora}.`;
  const usuario = await dataConnect.executeGraphql(
    `query Alumno($id: UUID!) {
      pedido(id: $id) {
        usuario {
          id
          dispositivoTokens_on_usuario { token }
        }
      }
    }`,
    { variables: { id: pedido.id } },
  );
  const alumno = usuario.data.pedido.usuario;
  await dataConnect.executeGraphql(GUARDAR, {
    variables: { usuario: alumno.id, pedido: pedido.id, titulo, mensaje },
  });

  if (pedido.usuario.avisoPedidoListo === false) return 0;
  const tokens = [
    ...new Set(alumno.dispositivoTokens_on_usuario.map((d) => d.token)),
  ];
  if (tokens.length === 0) return 0;

  const envio = await messaging.sendEachForMulticast({
    tokens,
    notification: { title: titulo, body: mensaje },
    data: { pedidoId: pedido.id, evento: 'hora_recogida_actualizada' },
    android: {
      priority: 'high',
      notification: { channelId: 'agilu_pedidos', sound: 'default' },
    },
    apns: { payload: { aps: { sound: 'default' } } },
  });
  const invalidos = envio.responses
    .map((r, i) =>
      !r.success && TOKEN_INVALIDO.has(r.error?.code) ? tokens[i] : null,
    )
    .filter(Boolean);
  if (invalidos.length > 0) {
    await dataConnect.executeGraphql(BORRAR_TOKENS, {
      variables: { tokens: invalidos },
    });
  }
  return envio.successCount;
}

module.exports = { avisarPedidoListo, avisarCambioRecogida };
