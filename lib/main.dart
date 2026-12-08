import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import 'app.dart';
import 'core/app_config.dart';
import 'core/conector.dart';
import 'core/routes.dart';
import 'core/tema_controller.dart';
import 'data/repositories/actualizacion_repository.dart';
import 'data/repositories/almacen_archivos.dart';
import 'data/repositories/auth_repository.dart';
import 'data/repositories/avisos_repository.dart';
import 'data/repositories/bandeja_repository.dart';
import 'data/repositories/cafeteria_repository.dart';
import 'data/repositories/contadores_repository.dart';
import 'data/repositories/dataconnect_menu_repository.dart';
import 'data/repositories/dataconnect_pedido_repository.dart';
import 'data/repositories/estacion_repository.dart';
import 'data/repositories/firebase_auth_repository.dart';
import 'data/repositories/foto_repository.dart';
import 'data/repositories/historial_repository.dart';
import 'data/repositories/menu_con_cache.dart';
import 'data/repositories/menu_repository.dart';
import 'data/repositories/notificador.dart';
import 'data/repositories/pagos_repository.dart';
import 'data/repositories/panel_repository.dart';
import 'data/repositories/pedido_repository.dart';
import 'data/repositories/producto_repository.dart';
import 'data/repositories/perfil_repository.dart';
import 'data/repositories/personal_repository.dart';
import 'data/repositories/reporte_repository.dart';
import 'firebase_options.dart';
import 'ui/cart/cart_view_model.dart';
import 'ui/comun/actualizacion.dart';
import 'ui/comun/contadores.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  if (AppConfig.usarFirebase) {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
    if (AppConfig.usarEmuladores) {
      const host = AppConfig.hostFirebaseLocal;
      await FirebaseAuth.instance.useAuthEmulator(host, 9099);
      conectorAgilu.dataConnect.useDataConnectEmulator(host, 9399);
      FirebaseFunctions.instanceFor(region: 'us-east4')
          .useFunctionsEmulator(host, 5001);
    }
  }

  // Capa de datos: se elige la implementación según AppConfig.
  final PerfilRepository perfiles = AppConfig.usarFirebase
      ? DataConnectPerfilRepository()
      : MockPerfilRepository();
  final AuthRepository auth = AppConfig.usarFirebase
      ? FirebaseAuthRepository(perfil: perfiles)
      : MockAuthRepository();
  // Comprobantes y fotos en Supabase Storage cuando está configurado; si no,
  // por Cloud Functions. Cada petición lleva el token de Firebase.
  final AlmacenArchivos? almacen = AppConfig.usarFirebase &&
          AppConfig.usarSupabase
      ? SupabaseAlmacen(
          url: AppConfig.supabaseUrl,
          llave: AppConfig.supabaseKey,
          token: () async => FirebaseAuth.instance.currentUser?.getIdToken(),
        )
      : null;
  String? uidActual() => FirebaseAuth.instance.currentUser?.uid;

  final sesion = await auth.sesionGuardada();
  final perfil = sesion == null
      ? null
      : await perfiles.miPerfil().then((p) => p, onError: (_) => null);
  final tema = await TemaController.cargar();

  runApp(
    MultiProvider(
      providers: [
        ChangeNotifierProvider<TemaController>.value(value: tema),
        Provider<AuthRepository>.value(value: auth),
        Provider<PerfilRepository>.value(value: perfiles),
        Provider<ReporteRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectReporteRepository()
              : MockReporteRepository(),
        ),
        Provider<AvisosRepository>(
          create: (_) => AppConfig.usarFirebase
              ? FcmAvisosRepository()
              : MockAvisosRepository(),
        ),
        Provider<HistorialRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectHistorialRepository()
              : MockHistorialRepository(),
        ),
        Provider<BandejaRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectBandejaRepository()
              : MockBandejaRepository(),
        ),
        Provider<PersonalRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectPersonalRepository()
              : MockPersonalRepository(),
        ),
        Provider<AdminRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectAdminRepository()
              : MockAdminRepository(),
        ),
        Provider<EstacionRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectEstacionRepository()
              : MockEstacionRepository(),
        ),
        Provider<PagosRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectPagosRepository(almacen: almacen)
              : MockPagosRepository(),
        ),
        Provider<PanelRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectPanelRepository()
              : MockPanelRepository(),
        ),
        Provider<CafeteriaRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectCafeteriaRepository()
              : MockCafeteriaRepository(),
        ),
        Provider<FotoRepository>(
          create: (_) => !AppConfig.usarFirebase
              ? MockFotoRepository()
              : almacen != null
                  ? SupabaseFotoRepository(almacen, uid: uidActual)
                  : CloudFunctionsFotoRepository(),
        ),
        Provider<ProductoRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectProductoRepository()
              : MockProductoRepository(),
        ),
        Provider<MenuRepository>(
          // Guarda la última copia para mostrar el menú sin conexión.
          create: (_) => AppConfig.usarFirebase
              ? MenuConCache(DataConnectMenuRepository())
              : MockMenuRepository(),
        ),
        Provider<PedidoRepository>(
          create: (_) => AppConfig.usarFirebase
              ? DataConnectPedidoRepository(almacen: almacen, uid: uidActual)
              : MockPedidoRepository(),
        ),
        Provider<Notificador>(
          create: (_) => AppConfig.usarFirebase && AppConfig.usarSupabase
              ? SupabaseNotificador(
                  url: AppConfig.supabaseUrl,
                  llave: AppConfig.supabaseKey,
                  token: () async =>
                      FirebaseAuth.instance.currentUser?.getIdToken(),
                )
              : MockNotificador(),
        ),
        // Puntos rojos de la navegación.
        ChangeNotifierProvider(
          create: (_) => ContadoresController(AppConfig.usarFirebase
              ? DataConnectContadoresRepository()
              : MockContadoresRepository()),
        ),
        // Estado compartido del carrito.
        ChangeNotifierProvider(
            create: (ctx) => CartViewModel(avisos: ctx.read<Notificador>())),
        // Actualización desde los releases de GitHub (solo el APK de Android).
        ChangeNotifierProvider(
          create: (_) => ActualizacionController(
            GitHubActualizacionRepository(
                repositorio: AppConfig.repositorioReleases),
            soportada: !kIsWeb &&
                defaultTargetPlatform == TargetPlatform.android &&
                !AppConfig.esVersionPlay,
          ),
        ),
      ],
      child: AgilUApp(
          rutaInicial:
              sesion == null ? Routes.login : Routes.inicioPara(perfil)),
    ),
  );
}
