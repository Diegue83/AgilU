import '../../core/app_config.dart';

class Producto {
  final String id;
  final String nombre;
  final String descripcion;
  final double precio;
  final String categoria;
  final bool disponible;
  final String cafeteriaId;
  final String estacionId;
  final String estacion;
  final int estacionOrden;
  final String? urlImagen;
  final double? precioOferta;
  final DateTime? ofertaHasta;
  final bool esEspecialidad;
  final bool preparacionInmediata;
  final int preparacionMinutos;

  /// Si se descuentan existencias al pedirlo.
  final bool controlarStock;
  final int existencias;

  /// Con pocas existencias el menú avisa "Últimas N".
  static const umbralUltimas = 5;

  const Producto({
    required this.id,
    required this.nombre,
    required this.descripcion,
    required this.precio,
    required this.categoria,
    this.disponible = true,
    this.cafeteriaId = AppConfig.cafeteriaPorDefecto,
    this.estacionId = '',
    this.estacion = '',
    this.estacionOrden = 0,
    this.urlImagen,
    this.precioOferta,
    this.ofertaHasta,
    this.esEspecialidad = false,
    this.preparacionInmediata = false,
    this.preparacionMinutos = 10,
    this.controlarStock = false,
    this.existencias = 0,
  });

  /// Disponible y, si controla existencias, con al menos una.
  bool get disponibleAhora =>
      disponible && (!controlarStock || existencias > 0);

  bool get agotadoPorExistencias => controlarStock && existencias <= 0;

  bool get ultimasUnidades =>
      controlarStock && existencias > 0 && existencias <= umbralUltimas;

  /// Etiqueta de estado del menú: disponible, últimas unidades o agotado.
  String get etiquetaExistencias => !disponible || agotadoPorExistencias
      ? 'Agotado'
      : ultimasUnidades
          ? (existencias == 1 ? 'Última unidad' : 'Últimas $existencias')
          : 'Disponible';

  /// HU-21: la oferta vale mientras no llegue su fecha de término.
  bool ofertaVigente(DateTime ahora) =>
      precioOferta != null &&
      ofertaHasta != null &&
      ahora.isBefore(ofertaHasta!);

  /// Precio que se cobra en este momento.
  double precioEn(DateTime ahora) =>
      ofertaVigente(ahora) ? precioOferta! : precio;

  bool destacadoEn(DateTime ahora) => ofertaVigente(ahora) || esEspecialidad;

  int get minutosPreparacion => preparacionInmediata ? 0 : preparacionMinutos;

  /// Sección del menú: la estación si la hay, si no la categoría.
  String get seccion => estacion.isNotEmpty ? estacion : categoria;

  factory Producto.fromMap(Map<String, dynamic> map, String id) => Producto(
        id: id,
        nombre: (map['nombre'] ?? '') as String,
        descripcion: (map['descripcion'] ?? '') as String,
        precio: ((map['precio'] ?? 0) as num).toDouble(),
        categoria: (map['categoria'] ?? 'General') as String,
        disponible: (map['disponible'] ?? true) as bool,
        preparacionInmediata: (map['preparacionInmediata'] ?? false) as bool,
        preparacionMinutos: ((map['preparacionMinutos'] ?? 10) as num).toInt(),
        cafeteriaId:
            (map['cafeteriaId'] ?? AppConfig.cafeteriaPorDefecto) as String,
        estacionId: (map['estacionId'] ?? '') as String,
        estacion: (map['estacion'] ?? '') as String,
        estacionOrden: ((map['estacionOrden'] ?? 0) as num).toInt(),
      );

  Map<String, dynamic> toMap() => {
        'nombre': nombre,
        'descripcion': descripcion,
        'precio': precio,
        'categoria': categoria,
        'disponible': disponible,
        'preparacionInmediata': preparacionInmediata,
        'preparacionMinutos': preparacionMinutos,
        'cafeteriaId': cafeteriaId,
        'estacionId': estacionId,
        'estacion': estacion,
        'estacionOrden': estacionOrden,
      };
}
