import 'dart:typed_data';

import 'package:agilu/data/models/estacion.dart';
import 'package:agilu/data/models/producto.dart';
import 'package:agilu/data/repositories/foto_repository.dart';
import 'package:agilu/data/repositories/producto_repository.dart';
import 'package:agilu/ui/encargado/productos/producto_form_view_model.dart';
import 'package:flutter_test/flutter_test.dart';

class _RepoQueFalla extends MockProductoRepository {
  @override
  Future<void> crear(DatosProducto datos) async =>
      throw Exception('El precio debe ser mayor a 0');
}

const _estaciones = [
  Estacion(id: 'e1', nombre: 'Tortas'),
  Estacion(id: 'e2', nombre: 'Cerrada', activo: false),
];

void main() {
  test('solo ofrece estaciones activas', () {
    final vm = ProductoFormViewModel(MockProductoRepository(), _estaciones);
    expect(vm.estaciones.map((e) => e.id), ['e1']);
  });

  test('valida nombre, precio mayor a 0 y sección', () {
    final vm = ProductoFormViewModel(MockProductoRepository(), _estaciones);
    final e = vm.validar(' ', '0', null);
    expect(e.nombre, 'El nombre es obligatorio.');
    expect(e.precio, 'El precio debe ser mayor a 0.');
    expect(e.estacion, 'Elige una estación.');
    expect(
        vm.validar('Torta', 'abc', 'e1').precio, 'Escribe un precio válido.');
    expect(vm.validar('Torta', '45,50', 'e1').hayErrores, isFalse);
    expect(vm.validar('Torta', '45', 'e1', preparacionMinutos: '0').preparacion,
        'Escribe un tiempo mayor a 0 minutos.');
  });

  test('guarda con los datos limpios', () async {
    final repo = MockProductoRepository();
    final vm = ProductoFormViewModel(repo, _estaciones);
    final ok = await vm.guardar(
      nombre: '  Torta cubana ',
      descripcion: '',
      precio: '\$65',
      estacionId: 'e1',
      disponible: true,
      preparacionMinutos: '25',
    );
    expect(ok, isTrue);
    final p = repo.productos.last;
    expect(p.nombre, 'Torta cubana');
    expect(p.precio, 65);
    expect(p.estacionId, 'e1');
    expect(p.preparacionMinutos, 25);
  });

  test('con errores no llama al repositorio', () async {
    final repo = MockProductoRepository();
    final antes = repo.productos.length;
    final vm = ProductoFormViewModel(repo, _estaciones);
    expect(
      await vm.guardar(
          nombre: '',
          descripcion: '',
          precio: '10',
          estacionId: 'e1',
          disponible: true),
      isFalse,
    );
    expect(repo.productos, hasLength(antes));
  });

  test('si el servidor rechaza, muestra su motivo', () async {
    final vm = ProductoFormViewModel(_RepoQueFalla(), _estaciones);
    final ok = await vm.guardar(
        nombre: 'Torta',
        descripcion: '',
        precio: '10',
        estacionId: 'e1',
        disponible: true);
    expect(ok, isFalse);
    expect(vm.error, 'El precio debe ser mayor a 0');
    expect(vm.guardando, isFalse);
  });

  test('al editar ofrece la estación actual aunque esté desactivada', () {
    const p = Producto(
        id: '9',
        nombre: 'Agua',
        descripcion: '',
        precio: 15,
        categoria: 'B',
        estacionId: 'e2');
    final vm =
        ProductoFormViewModel(MockProductoRepository(), _estaciones, actual: p);
    expect(vm.editando, isTrue);
    expect(vm.estaciones.map((e) => e.id), ['e1', 'e2']);
  });

  test('editar actualiza el producto existente sin crear otro', () async {
    final repo = MockProductoRepository();
    final antes = repo.productos.length;
    final original = repo.productos.firstWhere((p) => p.id == '2');
    final vm = ProductoFormViewModel(repo, _estaciones, actual: original);
    final ok = await vm.guardar(
      nombre: 'Molletes',
      descripcion: 'Con frijoles',
      precio: '42',
      estacionId: 'e1',
      disponible: true,
    );
    expect(ok, isTrue);
    expect(repo.productos, hasLength(antes));
    final editado = repo.productos.firstWhere((p) => p.id == '2');
    expect(editado.precio, 42);
    expect(editado.descripcion, 'Con frijoles');
    expect(editado.cafeteriaId, original.cafeteriaId);
  });

  test('eliminar quita el producto que se edita', () async {
    final repo = MockProductoRepository();
    final original = repo.productos.firstWhere((p) => p.id == '2');
    final vm = ProductoFormViewModel(repo, _estaciones, actual: original);
    expect(await vm.eliminar(), isTrue);
    expect(repo.productos.any((p) => p.id == '2'), isFalse);
  });

  test('en un alta no hay nada que eliminar', () async {
    final vm = ProductoFormViewModel(MockProductoRepository(), _estaciones);
    expect(await vm.eliminar(), isFalse);
  });

  test('subir foto guarda la URL que devuelve el servidor', () async {
    final repo = MockProductoRepository();
    final vm = ProductoFormViewModel(repo, _estaciones,
        actual: repo.productos.first, fotos: MockFotoRepository());
    expect(vm.puedeTenerFoto, isTrue);
    expect(
        await vm.subirFoto(
            Uint8List.fromList([0xff, 0xd8, 0xff]), 'image/jpeg'),
        isTrue);
    expect(vm.urlImagen, 'https://ejemplo.test/productos/1.jpg');
  });

  test('si el servidor rechaza la foto se explica el motivo', () async {
    final repo = MockProductoRepository();
    final vm = ProductoFormViewModel(repo, _estaciones,
        actual: repo.productos.first, fotos: _FotosQueFallan());
    expect(await vm.subirFoto(Uint8List(3), 'image/jpeg'), isFalse);
    expect(vm.error, 'La foto pesa más de 1 MB.');
    expect(vm.urlImagen, isNull);
  });

  test('en un alta todavía no se puede subir foto', () {
    final vm = ProductoFormViewModel(MockProductoRepository(), _estaciones,
        fotos: MockFotoRepository());
    expect(vm.puedeTenerFoto, isFalse);
  });
}

class _FotosQueFallan implements FotoRepository {
  @override
  Future<String> subir(String productoId, Uint8List bytes, String tipo) async =>
      throw Exception('La foto pesa más de 1 MB.');
}
