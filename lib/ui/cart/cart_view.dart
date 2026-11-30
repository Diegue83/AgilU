import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../core/reglas_pedido.dart';
import '../../core/routes.dart';
import '../../data/repositories/auth_repository.dart';
import '../../data/repositories/pedido_repository.dart';
import 'cart_view_model.dart';

class CartView extends StatelessWidget {
  const CartView({super.key});

  Future<void> _confirmar(BuildContext context, CartViewModel vm) async {
    final problema = vm.validar();
    if (problema != null) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(problema)));
      return;
    }

    final acepta = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('¿Confirmar pedido?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            for (final i in vm.items)
              Text('${i.cantidad} × ${i.producto.nombre}'),
            const Divider(),
            Text('Total: \$${vm.total.toStringAsFixed(2)}'),
            Text(
                'Recoges hoy a las ${ReglasPedido.formatearHora(vm.recogerA!)}'),
            if (vm.porEstacion.length > 1) ...[
              const SizedBox(height: 8),
              Text(
                  'Se harán ${vm.porEstacion.length} pedidos, uno por estación '
                  '(${vm.porEstacion.keys.join(', ')}); cada una cobra el suyo.'),
            ],
            if (vm.pagoAlRecoger)
              const Text('Pagas en la cafetería al recoger. Si no lo recoges, '
                  'queda como adeudo y baja tu confianza.'),
            const SizedBox(height: 8),
            const Text(
              'La hora es estimada y puede retrasarse según cuándo comience la preparación.',
              style: TextStyle(fontSize: 12),
            ),
            for (final estacion in vm.porEstacion.entries)
              Text(
                '${estacion.key}: ${estacion.value.fold<int>(0, (m, i) => m + i.producto.minutosPreparacion * i.cantidad)} min de preparación',
                style: const TextStyle(fontSize: 12),
              ),
            const SizedBox(height: 8),
            const Text(
              'Una vez que el encargado empiece a prepararlo ya no podrás cancelarlo.',
              style: TextStyle(fontSize: 12),
            ),
          ],
        ),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Revisar')),
          FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Enviar pedido')),
        ],
      ),
    );
    if (acepta != true || !context.mounted) return;

    final nav = Navigator.of(context);
    final resultado = await vm.confirmar(
      context.read<AuthRepository>(),
      context.read<PedidoRepository>(),
    );
    if (resultado != null) {
      nav.pushReplacementNamed(Routes.confirmacion, arguments: resultado);
    }
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<CartViewModel>();
    final franjas = vm.franjas;
    final libres = franjas.where((f) => f.elegible).map((f) => f.hora).toList();

    return Scaffold(
      appBar: AppBar(title: const Text('Mi carrito')),
      body: vm.vacio
          ? const Center(child: Text('Tu carrito está vacío'))
          : Column(
              children: [
                Expanded(
                  child: ListView(
                    children: [
                      for (final item in vm.items)
                        ListTile(
                          title: Text(item.producto.nombre),
                          subtitle: Text(
                              '\$${item.precioUnitario.toStringAsFixed(2)} c/u'),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                icon: const Icon(Icons.remove_circle_outline),
                                onPressed: () => vm.quitarUno(item.producto.id),
                              ),
                              Text('${item.cantidad}'),
                              IconButton(
                                icon: const Icon(Icons.add_circle_outline),
                                onPressed: () => vm.agregar(item.producto),
                              ),
                              IconButton(
                                icon: const Icon(Icons.delete_outline),
                                onPressed: () => vm.eliminar(item.producto.id),
                              ),
                            ],
                          ),
                        ),
                      const Divider(),
                      Padding(
                        padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                        child: libres.isEmpty
                            ? const Text(
                                'Ya no hay horarios que permitan la anticipación y preparación estimadas.')
                            : DropdownButtonFormField<DateTime>(
                                value: libres.contains(vm.recogerA)
                                    ? vm.recogerA
                                    : null,
                                decoration: const InputDecoration(
                                  labelText: '¿A qué hora recoges? (hoy)',
                                  border: OutlineInputBorder(),
                                ),
                                items: [
                                  for (final f in franjas)
                                    DropdownMenuItem(
                                      value: f.hora,
                                      enabled: f.elegible,
                                      child: Text(f.muyPronto
                                          ? '${ReglasPedido.formatearHora(f.hora)} (menos de ${vm.anticipacionMinutos} min)'
                                          : f.llena
                                              ? '${ReglasPedido.formatearHora(f.hora)} (llena)'
                                              : ReglasPedido.formatearHora(
                                                  f.hora)),
                                    ),
                                ],
                                onChanged: vm.elegirHora,
                              ),
                      ),
                      if (vm.minutosRecogidaMinimos > 0)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 4, 16, 0),
                          child: Text(
                            'Elige una hora con al menos ${vm.minutosRecogidaMinimos} minutos para anticipación y preparación. La hora estimada puede ajustarse cuando la cocina comience.',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ),
                      if (vm.puedePagarAlRecoger)
                        SwitchListTile(
                          title: const Text('Pagar al recoger'),
                          subtitle: const Text(
                              'Tienes 100 de confianza: paga en la cafetería '
                              'sin transferencia.'),
                          value: vm.pagoAlRecoger,
                          onChanged: vm.elegirPagoAlRecoger,
                        )
                      else if (vm.confianza != null)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(16, 8, 16, 0),
                          child: Text(
                            vm.confianza!.creditosAbiertos > 0
                                ? 'Tienes un pedido a pagar al recoger sin pagar; '
                                    'este se paga por transferencia.'
                                : 'Con 100 de confianza puedes pagar al recoger '
                                    '(tienes ${vm.confianza!.puntos}).',
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ),
                      Padding(
                        padding: const EdgeInsets.all(16),
                        child: TextField(
                          maxLength: 200,
                          maxLines: 2,
                          decoration: const InputDecoration(
                            labelText: 'Notas para la cafetería (opcional)',
                            border: OutlineInputBorder(),
                          ),
                          onChanged: vm.escribirNotas,
                        ),
                      ),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Text('Total',
                              style: Theme.of(context).textTheme.titleLarge),
                          Text('\$${vm.total.toStringAsFixed(2)}',
                              style: Theme.of(context).textTheme.titleLarge),
                        ],
                      ),
                      if (vm.error != null) ...[
                        const SizedBox(height: 8),
                        Text(vm.error!,
                            style: TextStyle(
                                color: Theme.of(context).colorScheme.error)),
                      ],
                      const SizedBox(height: 12),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: vm.enviando || libres.isEmpty
                              ? null
                              : () => _confirmar(context, vm),
                          child: vm.enviando
                              ? const SizedBox(
                                  height: 20,
                                  width: 20,
                                  child:
                                      CircularProgressIndicator(strokeWidth: 2))
                              : const Text('Confirmar pedido'),
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
    );
  }
}
