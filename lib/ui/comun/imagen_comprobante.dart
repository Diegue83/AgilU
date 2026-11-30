import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:provider/provider.dart';

import '../../data/repositories/pagos_repository.dart';

/// Muestra un comprobante guardado como URL o en el bucket privado.
class ImagenComprobante extends StatefulWidget {
  final String ubicacion;
  const ImagenComprobante({super.key, required this.ubicacion});

  @override
  State<ImagenComprobante> createState() => _ImagenComprobanteState();
}

class _ImagenComprobanteState extends State<ImagenComprobante> {
  late final Future<Uint8List>? _bytes = widget.ubicacion.startsWith('http')
      ? null
      : context.read<PagosRepository>().comprobante(widget.ubicacion);

  static const _error = Text('No se pudo mostrar el comprobante.');

  @override
  Widget build(BuildContext context) {
    final bytes = _bytes;
    if (bytes == null) {
      return Image.network(widget.ubicacion,
          height: 220,
          fit: BoxFit.contain,
          errorBuilder: (_, __, ___) => _error);
    }
    return FutureBuilder<Uint8List>(
      future: bytes,
      builder: (context, snap) {
        if (snap.hasError) return _error;
        if (!snap.hasData) {
          return const SizedBox(
              height: 220, child: Center(child: CircularProgressIndicator()));
        }
        return Image.memory(snap.data!,
            height: 220,
            fit: BoxFit.contain,
            errorBuilder: (_, __, ___) => _error);
      },
    );
  }
}
