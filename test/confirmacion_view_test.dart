import 'package:agilu/data/models/pedido.dart';
import 'package:agilu/ui/pedido/confirmacion_view.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('la confirmación lista tickets sin mostrar comprobantes',
      (tester) async {
    final recogida = DateTime(2026, 11, 10, 12);
    await tester.pumpWidget(MaterialApp(
      home: ConfirmacionView(
        resultado: ResultadoPedido(
          id: 'pedido-1',
          folio: 'AGU-00001',
          recogerA: recogida,
          total: 45,
          estacion: 'Tortas',
          preparacionMinutos: 30,
          otros: [
            ResultadoPedido(
              id: 'pedido-2',
              folio: 'AGU-00002',
              recogerA: recogida,
              total: 20,
              estacion: 'Bebidas',
              preparacionMinutos: 5,
            ),
          ],
        ),
      ),
    ));

    expect(find.text('AGU-00001 · Tortas'), findsOneWidget);
    expect(find.text('AGU-00002 · Bebidas'), findsOneWidget);
    expect(find.textContaining('Preparación 30 min'), findsOneWidget);
    expect(find.text('Subir comprobante'), findsNothing);
    expect(find.byType(TicketView), findsNothing);
  });
}
