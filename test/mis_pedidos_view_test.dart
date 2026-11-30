import 'package:agilu/data/models/pedido_panel.dart';
import 'package:agilu/data/models/ticket.dart';
import 'package:agilu/data/repositories/auth_repository.dart';
import 'package:agilu/data/repositories/notificador.dart';
import 'package:agilu/data/repositories/pedido_repository.dart';
import 'package:agilu/ui/pedido/mis_pedidos_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:provider/provider.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _Auth extends MockAuthRepository {
  @override
  String? get uidActual => 'alumno-1';
}

TicketPedido _ticket(String id, EstadoPedido estado) => TicketPedido(
      id: id,
      folio: 'AGU-$id',
      referencia: 'AGU-$id',
      estado: estado,
      recogerA: DateTime(2026, 11, 30, 12),
      total: 35,
      cafeteria: 'Central',
    );

void main() {
  testWidgets(
      'el estado se distingue y el pedido nuevo queda gris hasta abrirlo',
      (tester) async {
    SharedPreferences.setMockInitialValues({
      'pedidos_abiertos_alumno-1': ['p2']
    });
    final pedidos = MockPedidoRepository()
      ..tickets['p1'] = _ticket('p1', EstadoPedido.porPagar)
      ..tickets['p2'] = _ticket('p2', EstadoPedido.preparando);

    await tester.pumpWidget(
      MultiProvider(
        providers: [
          Provider<AuthRepository>.value(value: _Auth()),
          Provider<PedidoRepository>.value(value: pedidos),
          Provider<Notificador>.value(value: MockNotificador()),
        ],
        child: const MaterialApp(home: MisPedidosView()),
      ),
    );
    await tester.pumpAndSettle();

    final esquema =
        Theme.of(tester.element(find.byType(MisPedidosView))).colorScheme;
    final nuevo =
        tester.widget<Card>(find.byKey(const Key('pedido-container-p1')));
    final abierto =
        tester.widget<Card>(find.byKey(const Key('pedido-container-p2')));
    expect(nuevo.color, esquema.surfaceContainerHighest);
    expect(abierto.color, isNull);
    expect(find.text('NUEVO'), findsOneWidget);
    expect(find.text('Por pagar'), findsOneWidget);
    expect(find.text('Preparando'), findsOneWidget);

    await tester.tap(find.byKey(const Key('pedido-row-p1')));
    await tester.pumpAndSettle();
    final preferencias = await SharedPreferences.getInstance();
    expect(preferencias.getStringList('pedidos_abiertos_alumno-1'),
        containsAll(['p1', 'p2']));
  });
}
