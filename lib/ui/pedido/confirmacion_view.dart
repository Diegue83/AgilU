import '../../data/repositories/notificador.dart';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:provider/provider.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../core/codigo_qr.dart';
import '../../core/reglas_pedido.dart';
import '../../core/routes.dart';
import '../../data/models/pedido.dart';
import '../../data/models/pedido_panel.dart';
import '../../data/models/ticket.dart';
import '../../data/repositories/pedido_repository.dart';
import '../comun/imagen_comprobante.dart';
import 'ticket_view_model.dart';

/// Confirmación de compra: solo muestra la lista de tickets; cada fila abre su
/// detalle por separado.
class ConfirmacionView extends StatelessWidget {
  final ResultadoPedido resultado;
  const ConfirmacionView({super.key, required this.resultado});

  @override
  Widget build(BuildContext context) {
    final tickets = [resultado, ...resultado.otros];
    return Scaffold(
      appBar: AppBar(
        title: Text(
            tickets.length == 1 ? 'Pedido realizado' : 'Pedidos realizados'),
        automaticallyImplyLeading: false,
      ),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          Text(tickets.length == 1
              ? 'Tu ticket está pendiente.'
              : 'Estos son los tickets pendientes de cada estación.'),
          const SizedBox(height: 8),
          for (final ticket in tickets)
            Card(
              child: ListTile(
                leading: const Icon(Icons.receipt_long_outlined),
                title: Text('${ticket.folio} · ${ticket.estacion}'),
                subtitle: Text(
                  '${ticket.pagoAlRecoger ? 'Paga al recoger' : 'Pendiente de pago'}'
                  ' · Recoge ${ReglasPedido.formatearHora(ticket.recogerA)}'
                  ' · Preparación ${ticket.preparacionMinutos} min'
                  ' · \$${ticket.total.toStringAsFixed(2)}',
                ),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => Navigator.push(
                  context,
                  MaterialPageRoute(
                      builder: (_) => TicketView(pedidoId: ticket.id)),
                ),
              ),
            ),
          if (resultado.aviso != null) ...[
            const SizedBox(height: 8),
            Text(
              resultado.aviso!,
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          ],
          const SizedBox(height: 16),
          OutlinedButton(
            onPressed: () => Navigator.pushNamedAndRemoveUntil(
                context, Routes.menu, (_) => false),
            child: const Text('Volver al menú'),
          ),
        ],
      ),
    );
  }
}

/// HU-08 y HU-22: instrucciones de pago, carga del comprobante y recibo.
class TicketView extends StatelessWidget {
  final String pedidoId;

  /// Los demás pedidos que salieron del mismo carrito.
  final List<ResultadoPedido> otros;
  final String? aviso;
  const TicketView(
      {super.key, required this.pedidoId, this.otros = const [], this.aviso});

  @override
  Widget build(BuildContext context) {
    return ChangeNotifierProvider(
      create: (ctx) => TicketViewModel(ctx.read<PedidoRepository>(), pedidoId,
          avisos: ctx.read<Notificador>()),
      child: _Ticket(otros: otros, aviso: aviso),
    );
  }
}

class _Ticket extends StatelessWidget {
  final List<ResultadoPedido> otros;
  final String? aviso;
  const _Ticket({this.otros = const [], this.aviso});

  Future<void> _subir(BuildContext context, TicketViewModel vm) async {
    final archivo = await ImagePicker().pickImage(
      source: ImageSource.gallery,
      maxWidth: 1600,
      maxHeight: 1600,
      imageQuality: 80,
    );
    if (archivo == null) return;
    final bytes = await archivo.readAsBytes();
    final tipo = archivo.name.toLowerCase().endsWith('.png')
        ? 'image/png'
        : 'image/jpeg';
    await vm.subirComprobante(bytes, tipo);
  }

  Future<void> _confirmarCancelar(
      BuildContext context, TicketViewModel vm, TicketPedido t) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text('¿Cancelar el pedido ${t.folio}?'),
        content: Text(t.pagado
            ? 'Tu pago ya se validó. Al cancelar, pide tu reembolso en la '
                'cafetería mostrando el folio.'
            : 'El pedido se cancela y ya no tienes que pagarlo.'),
        actions: [
          TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('No')),
          FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Sí, cancelar')),
        ],
      ),
    );
    if (ok == true) await vm.cancelar();
  }

  @override
  Widget build(BuildContext context) {
    final vm = context.watch<TicketViewModel>();
    final t = vm.ticket;
    return Scaffold(
      appBar: AppBar(
        title: Text(t?.pagado ?? false ? 'Recibo' : 'Ticket de pago'),
        automaticallyImplyLeading: false,
        actions: [
          IconButton(
            tooltip: 'Actualizar',
            icon: const Icon(Icons.refresh),
            onPressed: vm.cargar,
          ),
        ],
      ),
      body: vm.cargando && t == null
          ? const Center(child: CircularProgressIndicator())
          : t == null
              ? Center(child: Text(vm.error ?? ''))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    if (otros.isNotEmpty || aviso != null)
                      Card(
                        color: Theme.of(context).colorScheme.secondaryContainer,
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (otros.isNotEmpty) ...[
                                Text(
                                  'Tickets de esta compra (${otros.length + 1})',
                                  style: Theme.of(context).textTheme.titleSmall,
                                ),
                                const SizedBox(height: 4),
                                const Text(
                                    'Cada estación cobra y entrega su pedido.'),
                                ListTile(
                                  contentPadding: EdgeInsets.zero,
                                  title: Text(
                                      '${t.folio} · ${t.estacion ?? 'Cafetería'}'),
                                  subtitle: Text(
                                      '${t.etiquetaEstado} · \$${t.total.toStringAsFixed(2)}'),
                                  trailing: const Icon(Icons.receipt_long),
                                ),
                                for (final o in otros)
                                  ListTile(
                                    contentPadding: EdgeInsets.zero,
                                    title: Text('${o.folio} · ${o.estacion}'),
                                    subtitle: Text(
                                      '${o.pagoAlRecoger ? 'Pendiente · paga al recoger' : 'Pendiente de pago'} · '
                                      '\$${o.total.toStringAsFixed(2)}',
                                    ),
                                    trailing: const Icon(Icons.chevron_right),
                                    onTap: () => Navigator.push(
                                      context,
                                      MaterialPageRoute(
                                          builder: (_) =>
                                              TicketView(pedidoId: o.id)),
                                    ),
                                  ),
                              ],
                              if (aviso != null)
                                Text(aviso!,
                                    style: TextStyle(
                                        color: Theme.of(context)
                                            .colorScheme
                                            .error)),
                            ],
                          ),
                        ),
                      ),
                    if (t.pasoActual != null) ...[
                      PasosPedido(
                          paso: t.pasoActual!,
                          etiquetaPago: t.alRecoger ? 'Al recoger' : 'Pago'),
                      const SizedBox(height: 12),
                    ],
                    Center(
                      child: Chip(
                        avatar: Icon(switch (t.estado) {
                          EstadoPedido.cancelado => Icons.cancel_outlined,
                          EstadoPedido.noRecogido => Icons.event_busy,
                          _ when t.pagado => Icons.check_circle,
                          _ => Icons.hourglass_bottom,
                        }),
                        label: Text(t.etiquetaEstado),
                      ),
                    ),
                    const SizedBox(height: 8),
                    const Text('Folio', textAlign: TextAlign.center),
                    SelectableText(
                      t.folio,
                      textAlign: TextAlign.center,
                      style: Theme.of(context)
                          .textTheme
                          .displaySmall
                          ?.copyWith(fontWeight: FontWeight.bold),
                    ),
                    Text(t.detalleRecogida, textAlign: TextAlign.center),
                    if (t.recogidaAjustada)
                      const Text(
                        'La hora estimada se ajustó al comenzar la preparación.',
                        textAlign: TextAlign.center,
                      ),
                    if (t.preparacionMinutos > 0)
                      Text(
                        'Preparación estimada: ${t.preparacionMinutos} min',
                        textAlign: TextAlign.center,
                      ),
                    const Divider(height: 32),
                    for (final l in t.lineas)
                      Row(
                        children: [
                          Expanded(
                              child: Text('${l.cantidad} × ${l.producto}')),
                          Text('\$${l.subtotal.toStringAsFixed(2)}'),
                        ],
                      ),
                    const Divider(),
                    Row(
                      children: [
                        Expanded(
                            child: Text('Total',
                                style:
                                    Theme.of(context).textTheme.titleMedium)),
                        Text('\$${t.total.toStringAsFixed(2)}',
                            style: Theme.of(context).textTheme.titleMedium),
                      ],
                    ),
                    if (t.muestraCodigo) ...[
                      const SizedBox(height: 16),
                      Card(
                        color: Theme.of(context).colorScheme.primaryContainer,
                        child: Padding(
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            children: [
                              QrImageView(
                                key: const Key('qr-entrega'),
                                data: CodigoQr(t.id, t.codigoEntrega!).texto,
                                size: 180,
                                backgroundColor: Colors.white,
                              ),
                              const SizedBox(height: 8),
                              const Text('Código de entrega'),
                              Text(
                                t.codigoEntrega!,
                                key: const Key('codigo-entrega'),
                                style: Theme.of(context)
                                    .textTheme
                                    .displayMedium
                                    ?.copyWith(letterSpacing: 8),
                              ),
                              const Text(
                                'Dicta o muestra este código en el mostrador para recoger tu pedido. '
                                'No lo compartas.',
                                textAlign: TextAlign.center,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                    if (t.debe) ...[
                      const SizedBox(height: 12),
                      Card(
                        color: Theme.of(context).colorScheme.errorContainer,
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: Text(
                            t.estado == EstadoPedido.noRecogido
                                ? 'Debes \$${t.total.toStringAsFixed(2)} de este pedido. '
                                    'Págalo en la cafetería para que tu confianza se recupere.'
                                : 'Paga \$${t.total.toStringAsFixed(2)} en la cafetería al recoger. '
                                    'Si no lo recoges queda como adeudo y baja tu confianza.',
                          ),
                        ),
                      ),
                    ],
                    if (t.pagadoEn != null)
                      Text(
                          'Pagado el ${t.pagadoEn!.day}/${t.pagadoEn!.month} a las ${ReglasPedido.formatearHora(t.pagadoEn!)}'),
                    if (t.esperaComprobante) ...[
                      const SizedBox(height: 16),
                      _Instrucciones(ticket: t),
                      if (t.motivoRechazo != null) ...[
                        const SizedBox(height: 8),
                        Text(
                          'Tu comprobante anterior fue rechazado: ${t.motivoRechazo}',
                          style: TextStyle(
                              color: Theme.of(context).colorScheme.error),
                        ),
                      ],
                    ],
                    if (t.estado == EstadoPedido.pagoEnRevision) ...[
                      const SizedBox(height: 16),
                      const Text(
                        'Recibimos tu comprobante. La cafetería lo está revisando; '
                        'tu pedido entra a cocina en cuanto se valide.',
                        textAlign: TextAlign.center,
                      ),
                    ],
                    if (t.comprobanteUrl != null) ...[
                      const SizedBox(height: 12),
                      Text('Comprobante enviado',
                          style: Theme.of(context).textTheme.titleSmall),
                      const SizedBox(height: 6),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(8),
                        child: ImagenComprobante(ubicacion: t.comprobanteUrl!),
                      ),
                    ],
                    if (t.puedeSubirComprobante) ...[
                      const SizedBox(height: 12),
                      FilledButton.icon(
                        onPressed:
                            vm.subiendo ? null : () => _subir(context, vm),
                        icon: Icon(t.comprobanteUrl == null
                            ? Icons.upload_file
                            : Icons.edit),
                        label: Text(t.comprobanteUrl == null
                            ? 'Subir comprobante'
                            : 'Cambiar comprobante'),
                      ),
                    ],
                    if (vm.subiendo) const LinearProgressIndicator(),
                    if (vm.error != null) ...[
                      const SizedBox(height: 8),
                      Text(vm.error!,
                          style: TextStyle(
                              color: Theme.of(context).colorScheme.error)),
                    ],
                    if (t.estado == EstadoPedido.cancelado && vm.estabaPagado)
                      const Padding(
                        padding: EdgeInsets.only(top: 12),
                        child: Text(
                          'Tu pedido ya estaba pagado: pide tu reembolso en la '
                          'cafetería mostrando este folio.',
                          textAlign: TextAlign.center,
                        ),
                      ),
                    const SizedBox(height: 24),
                    OutlinedButton(
                      onPressed: () => Navigator.pushNamedAndRemoveUntil(
                          context, Routes.menu, (_) => false),
                      child: const Text('Volver al menú'),
                    ),
                    if (t.sePuedeCancelar)
                      TextButton.icon(
                        onPressed: vm.cancelando
                            ? null
                            : () => _confirmarCancelar(context, vm, t),
                        icon: const Icon(Icons.cancel_outlined),
                        label: const Text('Cancelar pedido'),
                        style: TextButton.styleFrom(
                            foregroundColor:
                                Theme.of(context).colorScheme.error),
                      ),
                  ],
                ),
    );
  }
}

class _Instrucciones extends StatelessWidget {
  final TicketPedido ticket;
  const _Instrucciones({required this.ticket});

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Cómo pagar', style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 8),
            Text('1. Transfiere \$${ticket.total.toStringAsFixed(2)} a:'),
            if (ticket.banco != null) Text('Banco: ${ticket.banco}'),
            if (ticket.clabe != null) SelectableText('CLABE: ${ticket.clabe}'),
            if (ticket.titular != null) Text('Titular: ${ticket.titular}'),
            const SizedBox(height: 8),
            const Text('2. Escribe esta referencia como concepto:'),
            SelectableText(ticket.referencia,
                style: Theme.of(context).textTheme.titleLarge),
            const SizedBox(height: 8),
            const Text('3. Sube aquí la captura o foto del comprobante.'),
          ],
        ),
      ),
    );
  }
}

/// Paso a paso del pedido: Pago → Recibido → Preparando → Listo → Entregado.
class PasosPedido extends StatelessWidget {
  final int paso;
  final String etiquetaPago;
  const PasosPedido(
      {super.key, required this.paso, this.etiquetaPago = 'Pago'});

  @override
  Widget build(BuildContext context) {
    final esquema = Theme.of(context).colorScheme;
    final nombres = [etiquetaPago, ...TicketPedido.pasos.skip(1)];
    return Semantics(
      label: 'Estado del pedido: ${nombres[paso]}',
      child: Row(
        children: [
          for (final (i, nombre) in nombres.indexed) ...[
            if (i > 0)
              Expanded(
                child: Container(
                  height: 2,
                  margin: const EdgeInsets.only(bottom: 18),
                  color: i <= paso ? esquema.primary : esquema.outlineVariant,
                ),
              ),
            Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                CircleAvatar(
                  radius: 12,
                  backgroundColor: i <= paso
                      ? esquema.primary
                      : esquema.surfaceContainerHighest,
                  child: i < paso
                      ? Icon(Icons.check, size: 14, color: esquema.onPrimary)
                      : Text('${i + 1}',
                          style: TextStyle(
                              fontSize: 12,
                              color: i == paso
                                  ? esquema.onPrimary
                                  : esquema.onSurfaceVariant)),
                ),
                const SizedBox(height: 4),
                Text(nombre,
                    key: Key('paso-$i'),
                    style: TextStyle(
                        fontSize: 11,
                        fontWeight:
                            i == paso ? FontWeight.bold : FontWeight.normal)),
              ],
            ),
          ],
        ],
      ),
    );
  }
}
