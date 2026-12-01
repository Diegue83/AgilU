import 'dart:async';

import '../avisos/avisos_view.dart';
import '../comun/contadores.dart';
import '../cuenta/cuenta_view.dart';
import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/routes.dart';
import '../../data/models/perfil.dart';
import '../../data/repositories/auth_repository.dart';
import '../../data/repositories/avisos_repository.dart';
import '../../data/repositories/menu_repository.dart';
import '../../data/repositories/perfil_repository.dart';
import '../../data/repositories/pedido_repository.dart';
import '../cart/cart_view_model.dart';
import '../comun/foto_producto.dart';
import '../pedido/mis_pedidos_view.dart';
import 'tutorial_alumno.dart';
import 'menu_view_model.dart';

class MenuView extends StatelessWidget {
  const MenuView({super.key});

  @override
  Widget build(BuildContext context) {
    return ConContadores(child: _menu(context));
  }

  Widget _menu(BuildContext context) {
    return ChangeNotifierProvider(
      create: (ctx) => MenuViewModel(ctx.read<MenuRepository>(),
          pedidos: ctx.read<PedidoRepository>()),
      child: const _MenuScaffold(),
    );
  }
}

class _MenuScaffold extends StatefulWidget {
  const _MenuScaffold();

  @override
  State<_MenuScaffold> createState() => _MenuScaffoldState();
}

class _MenuScaffoldState extends State<_MenuScaffold> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance
        .addPostFrameCallback((_) => _mostrarTutorialAlumno());
  }

  Future<void> _mostrarTutorialAlumno() async {
    final uid = context.read<AuthRepository>().uidActual;
    if (uid == null || uid.isEmpty) return;

    try {
      final perfil = await context.read<PerfilRepository>().miPerfil();
      if (!mounted || perfil?.rol != RolUsuario.alumno) return;

      final preferencias = await SharedPreferences.getInstance();
      final clave = 'tutorial_alumno_v1_1_2_$uid';
      if (preferencias.getBool(clave) == true || !mounted) return;

      final completado = await showDialog<bool>(
        context: context,
        barrierDismissible: false,
        builder: (_) => const TutorialAlumnoDialog(),
      );
      if (!mounted || completado != true) return;

      final guardado = await preferencias.setBool(clave, true);
      if (!guardado && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('La guía podría volver a mostrarse la próxima vez.'),
        ));
      }
    } on Exception catch (error) {
      debugPrint('No se pudo mostrar o guardar la guía del alumno: $error');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
          content: Text('No se pudo abrir la guía de funciones.'),
        ));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<MenuViewModel>();
    final carrito = context.watch<CartViewModel>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Menú de hoy'),
        actions: [
          IconButton(
            tooltip: 'Mis pedidos',
            icon: IconoConPunto(Icons.receipt_long,
                context.watch<ContadoresController>().actual.listos),
            onPressed: () => Navigator.push(context,
                MaterialPageRoute(builder: (_) => const MisPedidosView())),
          ),
          const BotonAvisos(),
          const BotonMiCuenta(),
          IconButton(
            tooltip: 'Cerrar sesión',
            icon: const Icon(Icons.logout),
            onPressed: () async {
              final auth = context.read<AuthRepository>();
              await context
                  .read<AvisosRepository>()
                  .olvidar()
                  .then((_) {}, onError: (Object _) {});
              await auth.cerrarSesion();
              carrito.limpiar();
              if (context.mounted) {
                Navigator.pushNamedAndRemoveUntil(
                    context, Routes.login, (_) => false);
              }
            },
          ),
        ],
      ),
      body: Builder(builder: (_) {
        if (vm.cargando) {
          return const Center(child: CircularProgressIndicator());
        }
        if (vm.error != null) {
          return Center(child: Text(vm.error!));
        }
        return Column(
          children: [
            if (vm.cafeterias.length > 1)
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 0),
                child: DropdownButtonFormField<String>(
                  initialValue: vm.cafeteriaSeleccionada,
                  decoration: const InputDecoration(labelText: 'Cafetería'),
                  items: [
                    for (final c in vm.cafeterias)
                      DropdownMenuItem(value: c.id, child: Text(c.nombre)),
                  ],
                  onChanged: (id) {
                    if (id != null) vm.seleccionarCafeteria(id);
                  },
                ),
              ),
            if (vm.avisoSinConexion != null)
              MaterialBanner(
                leading: const Icon(Icons.cloud_off),
                content: Text(vm.avisoSinConexion!),
                actions: const [SizedBox.shrink()],
              ),
            if (vm.avisoConfianza != null)
              MaterialBanner(
                leading: const Icon(Icons.warning_amber),
                content: Text(vm.avisoConfianza!),
                actions: const [SizedBox.shrink()],
              ),
            if (vm.aviso != null)
              MaterialBanner(
                leading: const Icon(Icons.info_outline),
                content: Text(vm.aviso!),
                actions: const [SizedBox.shrink()],
              ),
            if (vm.destacados.isNotEmpty)
              SizedBox(
                height: 92,
                child: ListView(
                  key: const Key('destacados'),
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.fromLTRB(12, 8, 12, 0),
                  children: [
                    for (final p in vm.destacados)
                      Card(
                        color: Theme.of(context).colorScheme.secondaryContainer,
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 8),
                          child: Column(
                            mainAxisAlignment: MainAxisAlignment.center,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                  p.ofertaVigente(vm.ahora)
                                      ? 'Oferta'
                                      : 'Especialidad',
                                  style:
                                      Theme.of(context).textTheme.labelSmall),
                              Text(p.nombre,
                                  style:
                                      Theme.of(context).textTheme.titleSmall),
                              Text(
                                  '\$${p.precioEn(vm.ahora).toStringAsFixed(2)}'),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
              child: TextField(
                onChanged: vm.buscar,
                textInputAction: TextInputAction.search,
                decoration: const InputDecoration(
                  prefixIcon: Icon(Icons.search),
                  hintText: 'Buscar en el menú',
                  isDense: true,
                  border: OutlineInputBorder(),
                ),
              ),
            ),
            SizedBox(
              height: 56,
              child: ListView(
                scrollDirection: Axis.horizontal,
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                children: [
                  _chip('Todos', vm.categoriaSeleccionada == null,
                      () => vm.seleccionarCategoria(null)),
                  for (final c in vm.categorias)
                    _chip(c, vm.categoriaSeleccionada == c,
                        () => vm.seleccionarCategoria(c)),
                ],
              ),
            ),
            if (vm.productosVisibles.isEmpty && vm.busqueda.isNotEmpty)
              Padding(
                padding: const EdgeInsets.all(24),
                child: Text('Nada en el menú coincide con "${vm.busqueda}".'),
              ),
            Expanded(
              child: ListView.separated(
                itemCount: vm.productosVisibles.length,
                separatorBuilder: (_, __) => const Divider(height: 1),
                itemBuilder: (_, i) {
                  final p = vm.productosVisibles[i];
                  return ListTile(
                    enabled: p.disponibleAhora,
                    leading: FotoProducto(url: p.urlImagen),
                    title: Text(p.nombre),
                    subtitle: p.disponibleAhora
                        ? Text.rich(TextSpan(children: [
                            if (p.ultimasUnidades)
                              TextSpan(
                                  text: '${p.etiquetaExistencias} · ',
                                  style: TextStyle(
                                      color: Colors.orange.shade800,
                                      fontWeight: FontWeight.bold)),
                            TextSpan(
                              text: p.preparacionInmediata
                                  ? 'Preparación inmediata'
                                  : 'Preparación estimada: ${p.preparacionMinutos} min',
                            ),
                            if (p.descripcion.isNotEmpty)
                              TextSpan(text: ' · ${p.descripcion}'),
                          ]))
                        : Text(p.agotadoPorExistencias
                            ? 'Agotado'
                            : 'No disponible por ahora'),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if (p.ofertaVigente(vm.ahora))
                          Text('\$${p.precio.toStringAsFixed(2)} ',
                              style: const TextStyle(
                                  decoration: TextDecoration.lineThrough,
                                  color: Colors.grey)),
                        Text('\$${p.precioEn(vm.ahora).toStringAsFixed(2)}'),
                        IconButton(
                          icon: const Icon(Icons.add_circle_outline),
                          onPressed: p.disponibleAhora && vm.puedePedir
                              ? () {
                                  carrito.configurarCafeteria(vm.cafeteria);
                                  if (!carrito.agregar(p)) {
                                    ScaffoldMessenger.of(context).showSnackBar(
                                        SnackBar(
                                            content: Text(carrito.error!)));
                                  }
                                }
                              : null,
                        ),
                      ],
                    ),
                  );
                },
              ),
            ),
          ],
        );
      }),
      floatingActionButton: carrito.cantidadTotal == 0
          ? null
          : FloatingActionButton.extended(
              onPressed: () {
                carrito.cargarOcupacion(context.read<PedidoRepository>());
                carrito.cargarConfianza(context.read<PedidoRepository>());
                Navigator.pushNamed(context, Routes.carrito);
              },
              icon: const Icon(Icons.shopping_cart),
              label: Text(
                  'Carrito (${carrito.cantidadTotal}) · \$${carrito.total.toStringAsFixed(2)}'),
            ),
    );
  }

  Widget _chip(String label, bool selected, VoidCallback onTap) => Padding(
        padding: const EdgeInsets.only(right: 8),
        child: ChoiceChip(
          label: Text(label),
          selected: selected,
          onSelected: (_) => onTap(),
        ),
      );
}
