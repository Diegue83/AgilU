import 'package:flutter/material.dart';

class TutorialAlumnoDialog extends StatefulWidget {
  const TutorialAlumnoDialog({super.key});

  @override
  State<TutorialAlumnoDialog> createState() => _TutorialAlumnoDialogState();
}

class _TutorialAlumnoDialogState extends State<TutorialAlumnoDialog> {
  static const _pasos = [
    (
      icono: Icons.restaurant_menu,
      titulo: 'Explora el menú',
      descripcion:
          'Busca por nombre o categoría y consulta el tiempo estimado de preparación.',
    ),
    (
      icono: Icons.shopping_bag_outlined,
      titulo: 'Arma tu pedido',
      descripcion:
          'Agrega productos, elige una hora de recogida y revisa los tickets de cada estación.',
    ),
    (
      icono: Icons.receipt_long,
      titulo: 'Dale seguimiento',
      descripcion:
          'Consulta el estado en Mis pedidos. Puedes subir o reemplazar el comprobante mientras el pago está en revisión.',
    ),
  ];

  final _pagina = PageController();
  int _pasoActual = 0;

  @override
  void dispose() {
    _pagina.dispose();
    super.dispose();
  }

  void _siguiente() {
    if (_pasoActual == _pasos.length - 1) {
      Navigator.of(context).pop(true);
      return;
    }
    _pagina.nextPage(
      duration: const Duration(milliseconds: 220),
      curve: Curves.easeOut,
    );
  }

  @override
  Widget build(BuildContext context) {
    final paso = _pasos[_pasoActual];
    final colores = Theme.of(context).colorScheme;

    return PopScope(
      canPop: false,
      child: Dialog(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        'Guía rápida · ${_pasoActual + 1} de ${_pasos.length}',
                        style: Theme.of(context).textTheme.labelLarge,
                      ),
                    ),
                    TextButton(
                      key: const Key('tutorial-omitir'),
                      onPressed: () => Navigator.of(context).pop(true),
                      child: const Text('Omitir'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                CircleAvatar(
                  radius: 34,
                  backgroundColor: colores.primaryContainer,
                  child: Icon(paso.icono, size: 34, color: colores.primary),
                ),
                const SizedBox(height: 16),
                Text(
                  paso.titulo,
                  key: const Key('tutorial-titulo'),
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 8),
                SizedBox(
                  height: 94,
                  child: PageView(
                    key: const Key('tutorial-paginas'),
                    controller: _pagina,
                    onPageChanged: (pagina) =>
                        setState(() => _pasoActual = pagina),
                    children: [
                      for (final item in _pasos)
                        Center(
                          child: Text(
                            item.descripcion,
                            textAlign: TextAlign.center,
                            style: Theme.of(context).textTheme.bodyMedium,
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (var i = 0; i < _pasos.length; i++)
                      Container(
                        key: Key('tutorial-indicador-$i'),
                        width: i == _pasoActual ? 18 : 7,
                        height: 7,
                        margin: const EdgeInsets.symmetric(horizontal: 3),
                        decoration: BoxDecoration(
                          color: i == _pasoActual
                              ? colores.primary
                              : colores.outlineVariant,
                          borderRadius: BorderRadius.circular(8),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    key: const Key('tutorial-siguiente'),
                    onPressed: _siguiente,
                    child: Text(
                      _pasoActual == _pasos.length - 1
                          ? 'Comenzar'
                          : 'Siguiente',
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
