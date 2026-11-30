import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../core/reglas_pedido.dart';
import '../../core/routes.dart';
import '../../data/models/pedido_panel.dart';
import '../../data/models/ticket.dart';
import '../../data/repositories/auth_repository.dart';
import '../../data/repositories/menu_repository.dart';
import '../../data/repositories/pedido_repository.dart';
import '../cart/cart_view_model.dart';
import 'confirmacion_view.dart';

/// Pedidos del alumno con su estado; al tocar uno se abre su ticket.
class MisPedidosView extends StatefulWidget {
  const MisPedidosView({super.key});

  @override
  State<MisPedidosView> createState() => _MisPedidosViewState();
}

class _MisPedidosViewState extends State<MisPedidosView> {
  late Future<List<ResumenPedido>> _pedidos;
  late Future<Set<String>> _abiertos;
  late final String _claveAbiertos;

  @override
  void initState() {
    super.initState();
    _pedidos = context.read<PedidoRepository>().misPedidos();
    final uid = context.read<AuthRepository>().uidActual ?? 'sin-usuario';
    _claveAbiertos = 'pedidos_abiertos_$uid';
    _abiertos = _leerAbiertos();
  }

  Future<Set<String>> _leerAbiertos() async {
    final preferencias = await SharedPreferences.getInstance();
    return preferencias.getStringList(_claveAbiertos)?.toSet() ?? {};
  }

  Future<void> _abrirPedido(ResumenPedido pedido) async {
    final abiertos = await _abiertos;
    if (!mounted) return;
    if (abiertos.add(pedido.id)) {
      setState(() {
        _abiertos = Future.value(abiertos);
      });
      try {
        final preferencias = await SharedPreferences.getInstance();
        final guardado =
            await preferencias.setStringList(_claveAbiertos, abiertos.toList());
        if (!guardado) throw StateError('No se guardó el pedido abierto.');
      } catch (_) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(
              content: Text('No se pudo guardar el estado del pedido.')));
        }
      }
    }
    if (!mounted) return;
    await Navigator.push(
      context,
      MaterialPageRoute(builder: (_) => TicketView(pedidoId: pedido.id)),
    );
  }

  bool _pedidoActivo(ResumenPedido pedido) => !const [
        EstadoPedido.entregado,
        EstadoPedido.cancelado,
        EstadoPedido.noRecogido,
      ].contains(pedido.estado);

  /// Carga en el carrito lo de un pedido anterior que hoy sigue a la venta.
  Future<void> _volverAPedir(ResumenPedido p) async {
    final menu = context.read<MenuRepository>();
    final carrito = context.read<CartViewModel>();
    final mensajero = ScaffoldMessenger.of(context);
    final nav = Navigator.of(context);
    try {
      final productos = await menu.observarMenu().first;
      final cafeterias = await menu.cafeterias();
      carrito.configurarCafeteria(
          cafeterias.where((c) => c.id == p.cafeteriaId).firstOrNull);
      final faltan = carrito.volverAPedir(p.lineas, productos);
      if (carrito.vacio) {
        mensajero.showSnackBar(SnackBar(
            content: Text(carrito.error ??
                'Ninguno de esos productos está a la venta hoy.')));
        return;
      }
      if (faltan.isNotEmpty) {
        mensajero.showSnackBar(
            SnackBar(content: Text('No se agregó: ${faltan.join(', ')}.')));
      }
      nav.pushNamed(Routes.carrito);
    } catch (_) {
      mensajero.showSnackBar(const SnackBar(
          content: Text('No se pudo cargar el menú. Intenta de nuevo.')));
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Mis pedidos')),
      body: FutureBuilder<List<ResumenPedido>>(
        future: _pedidos,
        builder: (context, snap) {
          if (snap.connectionState != ConnectionState.done) {
            return const Center(child: CircularProgressIndicator());
          }
          if (snap.hasError) {
            return const Center(
                child: Text('No se pudieron cargar tus pedidos.'));
          }
          final lista = snap.data!;
          if (lista.isEmpty) {
            return const Center(child: Text('Aún no has hecho pedidos.'));
          }
          return FutureBuilder<Set<String>>(
            future: _abiertos,
            builder: (context, abiertosSnap) {
              if (abiertosSnap.connectionState != ConnectionState.done) {
                return const Center(child: CircularProgressIndicator());
              }
              if (abiertosSnap.hasError) {
                return const Center(
                    child: Text('No se pudo cargar el estado de tus pedidos.'));
              }
              final abiertos = abiertosSnap.data!;
              return ListView(
                children: [
                  for (final p in lista)
                    _PedidoListTile(
                      pedido: p,
                      nuevo: _pedidoActivo(p) && !abiertos.contains(p.id),
                      onTap: () => _abrirPedido(p),
                      onVolverAPedir: () => _volverAPedir(p),
                    ),
                ],
              );
            },
          );
        },
      ),
    );
  }
}

class _PedidoListTile extends StatelessWidget {
  final ResumenPedido pedido;
  final bool nuevo;
  final VoidCallback onTap;
  final VoidCallback onVolverAPedir;

  const _PedidoListTile({
    required this.pedido,
    required this.nuevo,
    required this.onTap,
    required this.onVolverAPedir,
  });

  Color _colorEstado(BuildContext context) => switch (pedido.estado) {
        EstadoPedido.porPagar ||
        EstadoPedido.cancelado =>
          Theme.of(context).colorScheme.error,
        EstadoPedido.pagoEnRevision => Colors.orange.shade800,
        EstadoPedido.pendiente => Theme.of(context).colorScheme.primary,
        EstadoPedido.preparando => Colors.deepPurple,
        EstadoPedido.listo => Colors.green.shade700,
        EstadoPedido.entregado ||
        EstadoPedido.noRecogido =>
          Theme.of(context).colorScheme.outline,
      };

  IconData get _iconoEstado => switch (pedido.estado) {
        EstadoPedido.porPagar => Icons.payments_outlined,
        EstadoPedido.pagoEnRevision => Icons.hourglass_top,
        EstadoPedido.pendiente => Icons.receipt_long,
        EstadoPedido.preparando => Icons.restaurant,
        EstadoPedido.listo => Icons.check_circle_outline,
        EstadoPedido.entregado => Icons.done_all,
        EstadoPedido.noRecogido => Icons.event_busy,
        EstadoPedido.cancelado => Icons.cancel_outlined,
      };

  @override
  Widget build(BuildContext context) {
    final colorEstado = _colorEstado(context);
    final esquema = Theme.of(context).colorScheme;
    return Card(
      key: Key('pedido-container-${pedido.id}'),
      color: nuevo ? esquema.surfaceContainerHighest : null,
      margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 4),
      child: ListTile(
        key: Key('pedido-row-${pedido.id}'),
        leading: CircleAvatar(
          backgroundColor: colorEstado.withValues(alpha: 0.12),
          child: Icon(_iconoEstado, color: colorEstado),
        ),
        title: Row(
          children: [
            Expanded(
              child: Text('${pedido.folio} · ${pedido.cafeteria}',
                  maxLines: 1, overflow: TextOverflow.ellipsis),
            ),
            if (nuevo)
              Container(
                margin: const EdgeInsets.only(left: 8),
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: esquema.onSurfaceVariant.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Text('NUEVO',
                    style: Theme.of(context).textTheme.labelSmall),
              ),
          ],
        ),
        subtitle: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              key: Key('pedido-estado-${pedido.id}'),
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
              decoration: BoxDecoration(
                color: colorEstado.withValues(alpha: 0.08),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(_iconoEstado, color: colorEstado, size: 16),
                  const SizedBox(width: 4),
                  Text(pedido.estado.etiqueta,
                      style: Theme.of(context)
                          .textTheme
                          .labelMedium
                          ?.copyWith(color: colorEstado)),
                ],
              ),
            ),
            Text('Recoge ${ReglasPedido.formatearHora(pedido.recogerA)}'),
          ],
        ),
        trailing: pedido.sePuedeRepetir
            ? TextButton.icon(
                onPressed: onVolverAPedir,
                icon: const Icon(Icons.replay),
                label: const Text('Volver a pedir'),
              )
            : Text('\$${pedido.total.toStringAsFixed(2)}'),
        onTap: onTap,
      ),
    );
  }
}
