part of 'agilu.dart';

class DiagnosticarPedidoVariablesBuilder {
  String cafeteriaId;
  Timestamp recogerA;
  AnyValue items;
  Optional<bool> _pagoAlRecoger =
      Optional.optional(nativeFromJson, nativeToJson);
  Optional<String> _grupo = Optional.optional(nativeFromJson, nativeToJson);

  final FirebaseDataConnect _dataConnect;
  DiagnosticarPedidoVariablesBuilder pagoAlRecoger(bool? t) {
    _pagoAlRecoger.value = t;
    return this;
  }

  DiagnosticarPedidoVariablesBuilder grupo(String? t) {
    _grupo.value = t;
    return this;
  }

  DiagnosticarPedidoVariablesBuilder(
    this._dataConnect, {
    required this.cafeteriaId,
    required this.recogerA,
    required this.items,
  });
  Deserializer<DiagnosticarPedidoData> dataDeserializer =
      (dynamic json) => DiagnosticarPedidoData.fromJson(jsonDecode(json));
  Serializer<DiagnosticarPedidoVariables> varsSerializer =
      (DiagnosticarPedidoVariables vars) => jsonEncode(vars.toJson());
  Future<QueryResult<DiagnosticarPedidoData, DiagnosticarPedidoVariables>>
      execute() {
    return ref().execute();
  }

  QueryRef<DiagnosticarPedidoData, DiagnosticarPedidoVariables> ref() {
    DiagnosticarPedidoVariables vars = DiagnosticarPedidoVariables(
      cafeteriaId: cafeteriaId,
      recogerA: recogerA,
      items: items,
      pagoAlRecoger: _pagoAlRecoger,
      grupo: _grupo,
    );
    return _dataConnect.query(
        "DiagnosticarPedido", dataDeserializer, varsSerializer, vars);
  }
}

@immutable
class DiagnosticarPedidoData {
  final AnyValue? diagnostico;
  DiagnosticarPedidoData.fromJson(dynamic json)
      : diagnostico = json['diagnostico'] == null
            ? null
            : AnyValue.fromJson(json['diagnostico']);
  @override
  bool operator ==(Object other) {
    if (identical(this, other)) {
      return true;
    }
    if (other.runtimeType != runtimeType) {
      return false;
    }

    final DiagnosticarPedidoData otherTyped = other as DiagnosticarPedidoData;
    return diagnostico == otherTyped.diagnostico;
  }

  @override
  int get hashCode => diagnostico.hashCode;

  Map<String, dynamic> toJson() {
    Map<String, dynamic> json = {};
    if (diagnostico != null) {
      json['diagnostico'] = diagnostico!.toJson();
    }
    return json;
  }

  DiagnosticarPedidoData({
    this.diagnostico,
  });
}

@immutable
class DiagnosticarPedidoVariables {
  final String cafeteriaId;
  final Timestamp recogerA;
  final AnyValue items;
  late final Optional<bool> pagoAlRecoger;
  late final Optional<String> grupo;
  @Deprecated(
      'fromJson is deprecated for Variable classes as they are no longer required for deserialization.')
  DiagnosticarPedidoVariables.fromJson(Map<String, dynamic> json)
      : cafeteriaId = nativeFromJson<String>(json['cafeteriaId']),
        recogerA = Timestamp.fromJson(json['recogerA']),
        items = AnyValue.fromJson(json['items']) {
    pagoAlRecoger = Optional.optional(nativeFromJson, nativeToJson);
    pagoAlRecoger.value = json['pagoAlRecoger'] == null
        ? null
        : nativeFromJson<bool>(json['pagoAlRecoger']);

    grupo = Optional.optional(nativeFromJson, nativeToJson);
    grupo.value =
        json['grupo'] == null ? null : nativeFromJson<String>(json['grupo']);
  }
  @override
  bool operator ==(Object other) {
    if (identical(this, other)) {
      return true;
    }
    if (other.runtimeType != runtimeType) {
      return false;
    }

    final DiagnosticarPedidoVariables otherTyped =
        other as DiagnosticarPedidoVariables;
    return cafeteriaId == otherTyped.cafeteriaId &&
        recogerA == otherTyped.recogerA &&
        items == otherTyped.items &&
        pagoAlRecoger == otherTyped.pagoAlRecoger &&
        grupo == otherTyped.grupo;
  }

  @override
  int get hashCode => Object.hashAll([
        cafeteriaId.hashCode,
        recogerA.hashCode,
        items.hashCode,
        pagoAlRecoger.hashCode,
        grupo.hashCode
      ]);

  Map<String, dynamic> toJson() {
    Map<String, dynamic> json = {};
    json['cafeteriaId'] = nativeToJson<String>(cafeteriaId);
    json['recogerA'] = recogerA.toJson();
    json['items'] = items.toJson();
    if (pagoAlRecoger.state == OptionalState.set) {
      json['pagoAlRecoger'] = pagoAlRecoger.toJson();
    }
    if (grupo.state == OptionalState.set) {
      json['grupo'] = grupo.toJson();
    }
    return json;
  }

  DiagnosticarPedidoVariables({
    required this.cafeteriaId,
    required this.recogerA,
    required this.items,
    required this.pagoAlRecoger,
    required this.grupo,
  });
}
