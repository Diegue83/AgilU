import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class TemaController extends ChangeNotifier {
  static const clavePreferencia = 'tema_apariencia';

  TemaController({ThemeMode mode = ThemeMode.system}) : _mode = mode;

  ThemeMode _mode;
  ThemeMode get mode => _mode;

  static Future<TemaController> cargar() async {
    final preferencias = await SharedPreferences.getInstance();
    final guardado = preferencias.getString(clavePreferencia);
    final mode = switch (guardado) {
      'light' => ThemeMode.light,
      'dark' => ThemeMode.dark,
      _ => ThemeMode.system,
    };
    return TemaController(mode: mode);
  }

  Future<void> cambiar(ThemeMode mode) async {
    if (mode == _mode) return;
    final preferencias = await SharedPreferences.getInstance();
    final guardado = await preferencias.setString(clavePreferencia, mode.name);
    if (!guardado) {
      throw Exception('No se pudo guardar la preferencia del tema.');
    }
    _mode = mode;
    notifyListeners();
  }
}
