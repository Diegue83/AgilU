library agilu_connector;
import 'package:firebase_data_connect/firebase_data_connect.dart';
import 'package:flutter/foundation.dart';
import 'dart:convert';

part 'crear_perfil.dart';

part 'crear_pedido.dart';

part 'crear_cafeteria.dart';

part 'crear_puesto.dart';

part 'asignar_rol.dart';

part 'crear_producto.dart';

part 'crear_estacion.dart';

part 'editar_estacion.dart';

part 'activar_estacion.dart';

part 'editar_cobro_estacion.dart';

part 'eliminar_estacion.dart';

part 'crear_mi_producto.dart';

part 'editar_mi_producto.dart';

part 'establecer_disponibilidad.dart';

part 'eliminar_mi_producto.dart';

part 'publicar_oferta.dart';

part 'quitar_oferta.dart';

part 'editar_mi_cafeteria.dart';

part 'avanzar_pedido.dart';

part 'validar_pago.dart';

part 'entregar_pedido.dart';

part 'cobrar_adeudo.dart';

part 'marcar_no_recogido.dart';

part 'registrar_dispositivo.dart';

part 'olvidar_dispositivo.dart';

part 'editar_mis_avisos.dart';

part 'editar_mi_perfil.dart';

part 'eliminar_mi_cuenta.dart';

part 'marcar_avisos_leidos.dart';

part 'cancelar_pedido.dart';

part 'cancelar_mi_pedido.dart';

part 'enviar_comprobante.dart';

part 'guardar_foto_producto.dart';

part 'cafeterias_admin.dart';

part 'personal_admin.dart';

part 'crear_cafeteria_admin.dart';

part 'editar_cafeteria_admin.dart';

part 'asignar_rol_admin.dart';

part 'permisos_disponibles.dart';

part 'roles_admin.dart';

part 'crear_rol_admin.dart';

part 'editar_rol_admin.dart';

part 'eliminar_rol_admin.dart';

part 'dar_permiso_admin.dart';

part 'quitar_permiso_admin.dart';

part 'mi_personal.dart';

part 'agregar_empleado.dart';

part 'quitar_empleado.dart';

part 'asignar_estacion.dart';

part 'cafeterias_para_registro.dart';

part 'crear_perfil_empleado.dart';

part 'solicitudes_pendientes.dart';

part 'aprobar_solicitud.dart';

part 'rechazar_solicitud.dart';

part 'listar_menu.dart';

part 'mi_perfil.dart';

part 'mi_pedido.dart';

part 'mis_pedidos.dart';

part 'mis_estaciones.dart';

part 'mis_productos.dart';

part 'listar_cafeterias.dart';

part 'ocupacion_franjas.dart';

part 'diagnosticar_pedido.dart';

part 'mi_cafeteria.dart';

part 'panel_pedidos.dart';

part 'pagos_por_validar.dart';

part 'mi_confianza.dart';

part 'adeudos_por_cobrar.dart';

part 'mis_notificaciones.dart';

part 'reporte_cafeteria.dart';

part 'historial_pedidos.dart';

part 'mis_pendientes.dart';







class AgiluConnector {
  
  
  CrearPerfilVariablesBuilder crearPerfil ({required String nombre, }) {
    return CrearPerfilVariablesBuilder(dataConnect, nombre: nombre,);
  }
  
  
  CrearPedidoVariablesBuilder crearPedido ({required String id, required String cafeteriaId, required Timestamp recogerA, required dynamic items, }) {
    return CrearPedidoVariablesBuilder(dataConnect, id: id,cafeteriaId: cafeteriaId,recogerA: recogerA,items: items,);
  }
  
  
  CrearCafeteriaVariablesBuilder crearCafeteria ({required String nombre, }) {
    return CrearCafeteriaVariablesBuilder(dataConnect, nombre: nombre,);
  }
  
  
  CrearPuestoVariablesBuilder crearPuesto ({required String nombre, required String cafeteriaId, }) {
    return CrearPuestoVariablesBuilder(dataConnect, nombre: nombre,cafeteriaId: cafeteriaId,);
  }
  
  
  AsignarRolVariablesBuilder asignarRol ({required String correo, required String rol, }) {
    return AsignarRolVariablesBuilder(dataConnect, correo: correo,rol: rol,);
  }
  
  
  CrearProductoVariablesBuilder crearProducto ({required String nombre, required double precio, required int cantidadEnStock, required String categoria, required String puestoId, }) {
    return CrearProductoVariablesBuilder(dataConnect, nombre: nombre,precio: precio,cantidadEnStock: cantidadEnStock,categoria: categoria,puestoId: puestoId,);
  }
  
  
  CrearEstacionVariablesBuilder crearEstacion ({required String nombre, required int orden, }) {
    return CrearEstacionVariablesBuilder(dataConnect, nombre: nombre,orden: orden,);
  }
  
  
  EditarEstacionVariablesBuilder editarEstacion ({required String id, required String nombre, required int orden, required bool activo, }) {
    return EditarEstacionVariablesBuilder(dataConnect, id: id,nombre: nombre,orden: orden,activo: activo,);
  }
  
  
  ActivarEstacionVariablesBuilder activarEstacion ({required String id, required bool activo, }) {
    return ActivarEstacionVariablesBuilder(dataConnect, id: id,activo: activo,);
  }
  
  
  EditarCobroEstacionVariablesBuilder editarCobroEstacion ({required String id, }) {
    return EditarCobroEstacionVariablesBuilder(dataConnect, id: id,);
  }
  
  
  EliminarEstacionVariablesBuilder eliminarEstacion ({required String id, }) {
    return EliminarEstacionVariablesBuilder(dataConnect, id: id,);
  }
  
  
  CrearMiProductoVariablesBuilder crearMiProducto ({required String nombre, required double precio, required String puestoId, required bool disponible, required int tiempoPreparacionMinutos, }) {
    return CrearMiProductoVariablesBuilder(dataConnect, nombre: nombre,precio: precio,puestoId: puestoId,disponible: disponible,tiempoPreparacionMinutos: tiempoPreparacionMinutos,);
  }
  
  
  EditarMiProductoVariablesBuilder editarMiProducto ({required String id, required String nombre, required double precio, required String puestoId, required bool disponible, required int tiempoPreparacionMinutos, }) {
    return EditarMiProductoVariablesBuilder(dataConnect, id: id,nombre: nombre,precio: precio,puestoId: puestoId,disponible: disponible,tiempoPreparacionMinutos: tiempoPreparacionMinutos,);
  }
  
  
  EstablecerDisponibilidadVariablesBuilder establecerDisponibilidad ({required String id, required bool disponible, }) {
    return EstablecerDisponibilidadVariablesBuilder(dataConnect, id: id,disponible: disponible,);
  }
  
  
  EliminarMiProductoVariablesBuilder eliminarMiProducto ({required String id, }) {
    return EliminarMiProductoVariablesBuilder(dataConnect, id: id,);
  }
  
  
  PublicarOfertaVariablesBuilder publicarOferta ({required String id, required double precioOferta, required Timestamp hasta, required bool esEspecialidad, }) {
    return PublicarOfertaVariablesBuilder(dataConnect, id: id,precioOferta: precioOferta,hasta: hasta,esEspecialidad: esEspecialidad,);
  }
  
  
  QuitarOfertaVariablesBuilder quitarOferta ({required String id, }) {
    return QuitarOfertaVariablesBuilder(dataConnect, id: id,);
  }
  
  
  EditarMiCafeteriaVariablesBuilder editarMiCafeteria ({required int aperturaMinutos, required int cierreMinutos, required int anticipacionMinutos, required int intervaloMinutos, required int capacidadPorFranja, required bool permitirInmediatos, }) {
    return EditarMiCafeteriaVariablesBuilder(dataConnect, aperturaMinutos: aperturaMinutos,cierreMinutos: cierreMinutos,anticipacionMinutos: anticipacionMinutos,intervaloMinutos: intervaloMinutos,capacidadPorFranja: capacidadPorFranja,permitirInmediatos: permitirInmediatos,);
  }
  
  
  AvanzarPedidoVariablesBuilder avanzarPedido ({required String id, required String estado, }) {
    return AvanzarPedidoVariablesBuilder(dataConnect, id: id,estado: estado,);
  }
  
  
  ValidarPagoVariablesBuilder validarPago ({required String id, required bool aprobado, }) {
    return ValidarPagoVariablesBuilder(dataConnect, id: id,aprobado: aprobado,);
  }
  
  
  EntregarPedidoVariablesBuilder entregarPedido ({required String id, required String codigo, }) {
    return EntregarPedidoVariablesBuilder(dataConnect, id: id,codigo: codigo,);
  }
  
  
  CobrarAdeudoVariablesBuilder cobrarAdeudo ({required String id, }) {
    return CobrarAdeudoVariablesBuilder(dataConnect, id: id,);
  }
  
  
  MarcarNoRecogidoVariablesBuilder marcarNoRecogido ({required String id, }) {
    return MarcarNoRecogidoVariablesBuilder(dataConnect, id: id,);
  }
  
  
  RegistrarDispositivoVariablesBuilder registrarDispositivo ({required String token, required String plataforma, }) {
    return RegistrarDispositivoVariablesBuilder(dataConnect, token: token,plataforma: plataforma,);
  }
  
  
  OlvidarDispositivoVariablesBuilder olvidarDispositivo ({required String token, }) {
    return OlvidarDispositivoVariablesBuilder(dataConnect, token: token,);
  }
  
  
  EditarMisAvisosVariablesBuilder editarMisAvisos ({required bool pedidoListo, required bool pagos, required bool personal, }) {
    return EditarMisAvisosVariablesBuilder(dataConnect, pedidoListo: pedidoListo,pagos: pagos,personal: personal,);
  }
  
  
  EditarMiPerfilVariablesBuilder editarMiPerfil ({required String nombre, }) {
    return EditarMiPerfilVariablesBuilder(dataConnect, nombre: nombre,);
  }
  
  
  EliminarMiCuentaVariablesBuilder eliminarMiCuenta () {
    return EliminarMiCuentaVariablesBuilder(dataConnect, );
  }
  
  
  MarcarAvisosLeidosVariablesBuilder marcarAvisosLeidos () {
    return MarcarAvisosLeidosVariablesBuilder(dataConnect, );
  }
  
  
  CancelarPedidoVariablesBuilder cancelarPedido ({required String id, }) {
    return CancelarPedidoVariablesBuilder(dataConnect, id: id,);
  }
  
  
  CancelarMiPedidoVariablesBuilder cancelarMiPedido ({required String id, }) {
    return CancelarMiPedidoVariablesBuilder(dataConnect, id: id,);
  }
  
  
  EnviarComprobanteVariablesBuilder enviarComprobante ({required String pedidoId, required String ruta, }) {
    return EnviarComprobanteVariablesBuilder(dataConnect, pedidoId: pedidoId,ruta: ruta,);
  }
  
  
  GuardarFotoProductoVariablesBuilder guardarFotoProducto ({required String id, required String url, }) {
    return GuardarFotoProductoVariablesBuilder(dataConnect, id: id,url: url,);
  }
  
  
  CafeteriasAdminVariablesBuilder cafeteriasAdmin () {
    return CafeteriasAdminVariablesBuilder(dataConnect, );
  }
  
  
  PersonalAdminVariablesBuilder personalAdmin () {
    return PersonalAdminVariablesBuilder(dataConnect, );
  }
  
  
  CrearCafeteriaAdminVariablesBuilder crearCafeteriaAdmin ({required String nombre, }) {
    return CrearCafeteriaAdminVariablesBuilder(dataConnect, nombre: nombre,);
  }
  
  
  EditarCafeteriaAdminVariablesBuilder editarCafeteriaAdmin ({required String id, required String nombre, required bool activa, }) {
    return EditarCafeteriaAdminVariablesBuilder(dataConnect, id: id,nombre: nombre,activa: activa,);
  }
  
  
  AsignarRolAdminVariablesBuilder asignarRolAdmin ({required String correo, required String rol, }) {
    return AsignarRolAdminVariablesBuilder(dataConnect, correo: correo,rol: rol,);
  }
  
  
  PermisosDisponiblesVariablesBuilder permisosDisponibles () {
    return PermisosDisponiblesVariablesBuilder(dataConnect, );
  }
  
  
  RolesAdminVariablesBuilder rolesAdmin () {
    return RolesAdminVariablesBuilder(dataConnect, );
  }
  
  
  CrearRolAdminVariablesBuilder crearRolAdmin ({required String nombre, }) {
    return CrearRolAdminVariablesBuilder(dataConnect, nombre: nombre,);
  }
  
  
  EditarRolAdminVariablesBuilder editarRolAdmin ({required String rolId, }) {
    return EditarRolAdminVariablesBuilder(dataConnect, rolId: rolId,);
  }
  
  
  EliminarRolAdminVariablesBuilder eliminarRolAdmin ({required String rolId, }) {
    return EliminarRolAdminVariablesBuilder(dataConnect, rolId: rolId,);
  }
  
  
  DarPermisoAdminVariablesBuilder darPermisoAdmin ({required String rolId, required String codigo, }) {
    return DarPermisoAdminVariablesBuilder(dataConnect, rolId: rolId,codigo: codigo,);
  }
  
  
  QuitarPermisoAdminVariablesBuilder quitarPermisoAdmin ({required String rolId, required String codigo, }) {
    return QuitarPermisoAdminVariablesBuilder(dataConnect, rolId: rolId,codigo: codigo,);
  }
  
  
  MiPersonalVariablesBuilder miPersonal () {
    return MiPersonalVariablesBuilder(dataConnect, );
  }
  
  
  AgregarEmpleadoVariablesBuilder agregarEmpleado ({required String correo, }) {
    return AgregarEmpleadoVariablesBuilder(dataConnect, correo: correo,);
  }
  
  
  QuitarEmpleadoVariablesBuilder quitarEmpleado ({required String usuarioId, }) {
    return QuitarEmpleadoVariablesBuilder(dataConnect, usuarioId: usuarioId,);
  }
  
  
  AsignarEstacionVariablesBuilder asignarEstacion ({required String usuarioId, }) {
    return AsignarEstacionVariablesBuilder(dataConnect, usuarioId: usuarioId,);
  }
  
  
  CafeteriasParaRegistroVariablesBuilder cafeteriasParaRegistro () {
    return CafeteriasParaRegistroVariablesBuilder(dataConnect, );
  }
  
  
  CrearPerfilEmpleadoVariablesBuilder crearPerfilEmpleado ({required String nombre, required String cafeteriaId, }) {
    return CrearPerfilEmpleadoVariablesBuilder(dataConnect, nombre: nombre,cafeteriaId: cafeteriaId,);
  }
  
  
  SolicitudesPendientesVariablesBuilder solicitudesPendientes () {
    return SolicitudesPendientesVariablesBuilder(dataConnect, );
  }
  
  
  AprobarSolicitudVariablesBuilder aprobarSolicitud ({required String usuarioId, }) {
    return AprobarSolicitudVariablesBuilder(dataConnect, usuarioId: usuarioId,);
  }
  
  
  RechazarSolicitudVariablesBuilder rechazarSolicitud ({required String usuarioId, }) {
    return RechazarSolicitudVariablesBuilder(dataConnect, usuarioId: usuarioId,);
  }
  
  
  ListarMenuVariablesBuilder listarMenu () {
    return ListarMenuVariablesBuilder(dataConnect, );
  }
  
  
  MiPerfilVariablesBuilder miPerfil () {
    return MiPerfilVariablesBuilder(dataConnect, );
  }
  
  
  MiPedidoVariablesBuilder miPedido ({required String id, }) {
    return MiPedidoVariablesBuilder(dataConnect, id: id,);
  }
  
  
  MisPedidosVariablesBuilder misPedidos () {
    return MisPedidosVariablesBuilder(dataConnect, );
  }
  
  
  MisEstacionesVariablesBuilder misEstaciones () {
    return MisEstacionesVariablesBuilder(dataConnect, );
  }
  
  
  MisProductosVariablesBuilder misProductos () {
    return MisProductosVariablesBuilder(dataConnect, );
  }
  
  
  ListarCafeteriasVariablesBuilder listarCafeterias () {
    return ListarCafeteriasVariablesBuilder(dataConnect, );
  }
  
  
  OcupacionFranjasVariablesBuilder ocupacionFranjas ({required String cafeteriaId, }) {
    return OcupacionFranjasVariablesBuilder(dataConnect, cafeteriaId: cafeteriaId,);
  }
  
  
  DiagnosticarPedidoVariablesBuilder diagnosticarPedido ({required String cafeteriaId, required Timestamp recogerA, required dynamic items, }) {
    return DiagnosticarPedidoVariablesBuilder(dataConnect, cafeteriaId: cafeteriaId,recogerA: recogerA,items: items,);
  }
  
  
  MiCafeteriaVariablesBuilder miCafeteria () {
    return MiCafeteriaVariablesBuilder(dataConnect, );
  }
  
  
  PanelPedidosVariablesBuilder panelPedidos ({required Timestamp desde, required Timestamp hasta, }) {
    return PanelPedidosVariablesBuilder(dataConnect, desde: desde,hasta: hasta,);
  }
  
  
  PagosPorValidarVariablesBuilder pagosPorValidar () {
    return PagosPorValidarVariablesBuilder(dataConnect, );
  }
  
  
  MiConfianzaVariablesBuilder miConfianza () {
    return MiConfianzaVariablesBuilder(dataConnect, );
  }
  
  
  AdeudosPorCobrarVariablesBuilder adeudosPorCobrar () {
    return AdeudosPorCobrarVariablesBuilder(dataConnect, );
  }
  
  
  MisNotificacionesVariablesBuilder misNotificaciones () {
    return MisNotificacionesVariablesBuilder(dataConnect, );
  }
  
  
  ReporteCafeteriaVariablesBuilder reporteCafeteria ({required Timestamp desde, required Timestamp hasta, }) {
    return ReporteCafeteriaVariablesBuilder(dataConnect, desde: desde,hasta: hasta,);
  }
  
  
  HistorialPedidosVariablesBuilder historialPedidos ({required Timestamp desde, required Timestamp hasta, }) {
    return HistorialPedidosVariablesBuilder(dataConnect, desde: desde,hasta: hasta,);
  }
  
  
  MisPendientesVariablesBuilder misPendientes () {
    return MisPendientesVariablesBuilder(dataConnect, );
  }
  

  static ConnectorConfig connectorConfig = ConnectorConfig(
    'us-east4',
    'agilu',
    'agilu-a232a-service',
  );

  AgiluConnector({required this.dataConnect});
  static AgiluConnector get instance {
    
    return AgiluConnector(
        dataConnect: FirebaseDataConnect.instanceFor(
            connectorConfig: connectorConfig,
            
            sdkType: CallerSDKType.generated));
  }

  FirebaseDataConnect dataConnect;
}
