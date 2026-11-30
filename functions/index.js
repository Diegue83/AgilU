const { onMutationExecuted } = require('firebase-functions/dataconnect');
const { onCall, HttpsError } = require('firebase-functions/https');
const { logger } = require('firebase-functions');
const { initializeApp } = require('firebase-admin/app');
const { getDataConnect } = require('firebase-admin/data-connect');
const { getStorage } = require('firebase-admin/storage');

const { cancelarSiQuedoAgotado } = require('./cancelaciones');
const { subirFoto, ErrorDeFoto } = require('./fotos');
const { subirComprobante } = require('./comprobantes');
const { cerrarDia } = require('./cierre');
const { avisarPedidoListo, avisarCambioRecogida } = require('./avisos');
const { avisarPreparacionPendiente } = require('./recordatorios');
const { getMessaging } = require('firebase-admin/messaging');
const { onSchedule } = require('firebase-functions/scheduler');

initializeApp();

const SERVICIO = {
  serviceId: 'agilu-a232a-service',
  location: 'us-east4',
};

// Debe coincidir con la ubicación del servicio en dataconnect/dataconnect.yaml.
const DISPARADOR = {
  service: SERVICIO.serviceId,
  connector: 'agilu',
  region: SERVICIO.location,
};

async function alAgotarse(event) {
  const cancelados = await cancelarSiQuedoAgotado(event, getDataConnect(SERVICIO));
  if (cancelados > 0) {
    logger.info('Pedidos cancelados por producto agotado', {
      productoId: event.data.payload.variables.id,
      cancelados,
    });
  }
}

exports.cancelarAlAgotar = onMutationExecuted(
  { ...DISPARADOR, operation: 'EstablecerDisponibilidad' },
  alAgotarse,
);

exports.cancelarAlEditarAgotado = onMutationExecuted(
  { ...DISPARADOR, operation: 'EditarMiProducto' },
  alAgotarse,
);

// HU-20: la app envía la foto ya reducida; aquí se valida tipo, tamaño y que
// el producto sea de la cafetería del encargado antes de guardarla.
exports.subirFotoProducto = onCall(
  { region: SERVICIO.location, maxInstances: 5 },
  async (req) => {
    try {
      return await subirFoto(
        {
          uid: req.auth?.uid,
          productoId: req.data?.productoId,
          imagenBase64: req.data?.imagenBase64,
          tipo: req.data?.tipo,
        },
        { dataConnect: getDataConnect(SERVICIO), bucket: getStorage().bucket() },
      );
    } catch (e) {
      if (e instanceof ErrorDeFoto) throw new HttpsError(e.codigo, e.message);
      logger.error('No se pudo guardar la foto', { error: e.message });
      throw new HttpsError('internal', 'No se pudo guardar la foto.');
    }
  },
);

// HU-08: el alumno sube el comprobante de su transferencia.
exports.subirComprobantePago = onCall(
  { region: SERVICIO.location, maxInstances: 5 },
  async (req) => {
    try {
      return await subirComprobante(
        {
          uid: req.auth?.uid,
          pedidoId: req.data?.pedidoId,
          imagenBase64: req.data?.imagenBase64,
          tipo: req.data?.tipo,
        },
        { dataConnect: getDataConnect(SERVICIO), bucket: getStorage().bucket() },
      );
    } catch (e) {
      if (e instanceof ErrorDeFoto) throw new HttpsError(e.codigo, e.message);
      logger.error('No se pudo guardar el comprobante', { error: e.message });
      throw new HttpsError('internal', 'No se pudo guardar el comprobante.');
    }
  },
);

// HU-23: cierre del día a las 23:55 hora de la cafetería.
exports.cerrarDia = onSchedule(
  { schedule: '55 23 * * *', timeZone: 'America/Mexico_City', region: SERVICIO.location },
  async () => {
    const r = await cerrarDia(getDataConnect(SERVICIO));
    logger.info('Cierre del día', r);
  },
);

// Avisa una vez cuando llega la hora de iniciar la preparación estimada.
exports.recordatorioPreparacion = onSchedule(
  {
    schedule: 'every 1 minutes',
    timeZone: 'America/Mexico_City',
    region: SERVICIO.location,
  },
  async () => {
    const enviados = await avisarPreparacionPendiente(
      getDataConnect(SERVICIO),
      getMessaging(),
    );
    logger.info('Recordatorios de preparación', { enviados });
  },
);

// HU-05: aviso push "pedido listo". Escucha AvanzarPedido; las mutaciones que
// ejecuta (notificacion_insert, dispositivoToken_deleteMany) no lo disparan.
exports.avisarPedidoListo = onMutationExecuted(
  { ...DISPARADOR, operation: 'AvanzarPedido' },
  async (event) => {
    if (event.data.payload.variables?.estado === 'preparando') {
      const enviados = await avisarCambioRecogida(event, {
        dataConnect: getDataConnect(SERVICIO),
        messaging: getMessaging(),
      });
      logger.info('Aviso de cambio de hora de recogida', {
        pedidoId: event.data.payload.variables?.id,
        enviados,
      });
      return;
    }
    const enviados = await avisarPedidoListo(event, {
      dataConnect: getDataConnect(SERVICIO),
      messaging: getMessaging(),
    });
    logger.info('Aviso de pedido listo', { pedidoId: event.data.payload.variables?.id, enviados });
  },
);
