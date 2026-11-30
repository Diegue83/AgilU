const PEDIDOS_PENDIENTES = `
  query PedidosPendientes {
    pedidos(where: {
      estado: { eq: "pendiente" }
      recordatorioPreparacionEnviado: { eq: false }
    }) {
      id
      folio
      recogerA
      tiempoPreparacionMinutos
      puestoId
      cafeteria {
        nombre
        usuarios_on_cafeteria {
          id
          puestoId
          avisoPedidoListo
          rol {
            rolPermisos_on_rol {
              permiso { codigoAccion }
            }
          }
          dispositivoTokens_on_usuario { token }
        }
      }
    }
  }
`;

const RECLAMAR = `
  mutation ReclamarRecordatorio($id: UUID!) {
    pedido_update(first: {
      where: {
        id: { eq: $id }
        estado: { eq: "pendiente" }
        recordatorioPreparacionEnviado: { eq: false }
      }
    }, data: { recordatorioPreparacionEnviado: true }) {
      id
    }
  }
`;

const GUARDAR_AVISOS = `
  mutation GuardarAvisosPreparacion($avisos: [Notificacion_Data!]!) {
    notificacion_insertMany(data: $avisos)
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

const permisoAtencion = (usuario) =>
  (usuario.rol?.rolPermisos_on_rol ?? []).some(
    (x) => x.permiso.codigoAccion === 'pedidos.atender',
  );

const atiendeEstacion = (usuario, pedido) =>
  !usuario.puestoId || !pedido.puestoId || usuario.puestoId === pedido.puestoId;

async function avisarPreparacionPendiente(dataConnect, messaging, ahora = new Date()) {
  const resultado = await dataConnect.executeGraphql(PEDIDOS_PENDIENTES);
  let enviados = 0;

  for (const pedido of resultado.data.pedidos ?? []) {
    const recogerA = new Date(pedido.recogerA).getTime();
    const tiempoPreparacion = Number(pedido.tiempoPreparacionMinutos) || 0;
    if (recogerA - tiempoPreparacion * 60_000 > ahora.getTime()) continue;

    const personal = (pedido.cafeteria.usuarios_on_cafeteria ?? [])
      .filter((u) => permisoAtencion(u) && atiendeEstacion(u, pedido));
    if (personal.length === 0) continue;

    const reclamado = await dataConnect.executeGraphql(RECLAMAR, {
      variables: { id: pedido.id },
    });
    if (!reclamado.data.pedido_update) continue;

    const folio = `AGU-${String(pedido.folio).padStart(5, '0')}`;
    const titulo = 'Hora de iniciar preparación';
    const mensaje = `Comienza a preparar ${folio} para alcanzar la hora de recogida estimada.`;
    await dataConnect.executeGraphql(GUARDAR_AVISOS, {
      variables: {
        avisos: personal.map((usuario) => ({
          usuarioId: usuario.id,
          pedidoId: pedido.id,
          titulo,
          mensaje,
        })),
      },
    });

    const tokens = [
      ...new Set(
        personal
          .filter((u) => u.avisoPedidoListo !== false)
          .flatMap((u) =>
            (u.dispositivoTokens_on_usuario ?? []).map((t) => t.token),
          ),
      ),
    ];
    if (tokens.length === 0) continue;

    const envio = await messaging.sendEachForMulticast({
      tokens,
      notification: { title: titulo, body: mensaje },
      data: { pedidoId: pedido.id, evento: 'recordatorio_preparacion' },
      android: {
        priority: 'high',
        notification: { channelId: 'agilu_pedidos', sound: 'default' },
      },
      apns: { payload: { aps: { sound: 'default' } } },
    });
    enviados += envio.successCount;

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
  }

  return enviados;
}

module.exports = { avisarPreparacionPendiente };
