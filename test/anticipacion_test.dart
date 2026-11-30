import 'package:agilu/data/models/cafeteria.dart';
import 'package:agilu/data/models/producto.dart';
import 'package:agilu/ui/cart/cart_view_model.dart';
import 'package:flutter_test/flutter_test.dart';

const _central = Cafeteria(
  id: 'c1',
  nombre: 'Central',
  aperturaMinutos: 8 * 60,
  cierreMinutos: 14 * 60,
  anticipacionMinutos: 60,
  intervaloMinutos: 30,
);
const _torta = Producto(
    id: 't',
    nombre: 'Torta',
    descripcion: '',
    precio: 50,
    categoria: 'C',
    cafeteriaId: 'c1');
const _agua = Producto(
    id: 'a',
    nombre: 'Agua',
    descripcion: '',
    precio: 15,
    categoria: 'B',
    cafeteriaId: 'c1',
    preparacionInmediata: true);

void main() {
  final ahora = DateTime(2026, 11, 10, 10, 10);

  CartViewModel carrito(Cafeteria c, List<Producto> productos) {
    final vm = CartViewModel(ahora: () => ahora)..configurarCafeteria(c);
    for (final p in productos) {
      vm.agregar(p);
    }
    return vm;
  }

  test('oculta las horas que no cumplen la anticipación mínima', () {
    final f = carrito(_central, [_torta]).franjas;
    expect(f.every((x) => !x.muyPronto), isTrue);
    expect(f.first.hora, DateTime(2026, 11, 10, 11, 30));
  });

  test('elegir una hora muy cercana muestra el aviso de la anticipación', () {
    final vm = carrito(_central, [_torta])
      ..elegirHora(DateTime(2026, 11, 10, 10, 30));
    expect(vm.validar(),
        'La preparación requiere al menos 60 minutos. Elige otra hora.');
  });

  test(
      'si la cocina lo permite, un pedido solo de inmediatos no pide anticipación',
      () {
    final c = _central.copiar(permitirInmediatos: true);
    final vm = carrito(c, [_agua]);
    expect(vm.anticipacionMinutos, 0);
    expect(vm.franjas.first.elegible, isTrue);
    expect(vm.franjas.first.hora, DateTime(2026, 11, 10, 10, 30));
  });

  test('con un platillo en el pedido vuelve a aplicar la anticipación', () {
    final c = _central.copiar(permitirInmediatos: true);
    expect(carrito(c, [_agua, _torta]).anticipacionMinutos, 60);
  });

  test('sin la opción de la cocina, ni los inmediatos se libran', () {
    expect(carrito(_central, [_agua]).anticipacionMinutos, 60);
  });

  test('suma por unidad dentro de cada estación y usa la más lenta', () {
    const guisado = Producto(
      id: 'g',
      nombre: 'Guisado',
      descripcion: '',
      precio: 40,
      categoria: 'Comida',
      cafeteriaId: 'c1',
      estacion: 'Guisados',
      preparacionMinutos: 30,
    );
    const tortaLenta = Producto(
      id: 't2',
      nombre: 'Torta especial',
      descripcion: '',
      precio: 60,
      categoria: 'Comida',
      cafeteriaId: 'c1',
      estacion: 'Tortas',
      preparacionMinutos: 45,
    );
    final vm = carrito(_central, [guisado, guisado, tortaLenta, tortaLenta]);
    expect(vm.minutosRecogidaMinimos, 90);
    expect(vm.horasDisponibles.first, DateTime(2026, 11, 10, 12));
  });
}
