import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

/// Abre una página (aviso de privacidad, términos) en el navegador del
/// teléfono. Si no se puede, avisa con la dirección para copiarla.
Future<void> abrirEnlace(BuildContext context, String url) async {
  final mensajero = ScaffoldMessenger.of(context);
  var abierto = false;
  try {
    abierto =
        await launchUrl(Uri.parse(url), mode: LaunchMode.externalApplication);
  } catch (_) {}
  if (!abierto) {
    mensajero.showSnackBar(
        SnackBar(content: Text('No se pudo abrir la página: $url')));
  }
}
